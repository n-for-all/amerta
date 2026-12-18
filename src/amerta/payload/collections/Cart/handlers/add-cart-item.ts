/**
 * @module Collections/Cart/Handlers
 * @title Add Cart Item Handler
 * @description This handler adds an item to the cart. It validates the request, checks product availability, and updates the cart accordingly.
 */

import { Cart } from "@/payload-types";
import { CartWithCalculations } from "@/amerta/core/types";
import { createCartIfNotExists } from "@/amerta/core/utilities/create-cart-if-not-exists";
import { getCart } from "@/amerta/core/utilities/get-cart";
import { getAllProductOptions } from "@/amerta/core/utilities/get-product-options";
import { getProductPrice } from "@/amerta/core/utilities/get-product-price";
import { availableQuantity, isInStock, resolveBundleChoices } from "@/amerta/core/utilities/is-in-stock";
import { variantsMatch } from "@/amerta/core/utilities/variants-match";
import { PayloadRequest } from "payload";
import z from "zod";
import { createTranslator } from "@/amerta/core/utilities/translation";
import { DEFAULT_LOCALE } from "@/amerta/localization/locales";
import { printf } from "fast-printf";
import { cleanFrequency, getSubscriptionOffer, offersSubscription, sameFrequency } from "@/amerta/core/utilities/subscriptions";

const variantOptionSchema = z.object({
  option: z.string(),
  value: z.string(),
});

const addToCartSchema = z.object({
  product: z.string().min(1, "Product ID is required"),
  quantity: z.number().int().positive().optional().default(1),
  variantOptions: z.array(variantOptionSchema).optional(),
  // Bundles: the product chosen for each choice ({ group: choice id, product: product id }) or plain product ids
  bundleChoices: z.array(z.union([z.string(), z.object({ group: z.string().optional(), product: z.string() })])).optional(),
  locale: z.string().optional(),
  // Bought as a subscription: how often it renews (left out for a one-off purchase)
  subscription: z.object({ every: z.number().int().min(1).max(365), unit: z.enum(["day", "week", "month"]) }).nullable().optional(),
});

let __ = (text: string) => text; // default no-op translator
export const addCartItem = async (req: PayloadRequest) => {
  try {
    //@ts-expect-error req.cookies is not typed
    const cartIdCookie = req.cookies.get("cartId")?.value;
    const body = await req.json!();
    const cart: CartWithCalculations | null = await getCart(cartIdCookie, body?.locale);

    const validation = addToCartSchema.safeParse(body);
    __ = await createTranslator(body?.locale || DEFAULT_LOCALE);

    if (!validation.success) {
      console.error("Add to cart validation errors:", validation.error);
      return Response.json({ error: __("Error adding item to cart") }, { status: 400 });
    }

    const { product, quantity = 1, variantOptions, bundleChoices: wantedChoices } = validation.data;
    const subscription = validation.data.subscription ? cleanFrequency(validation.data.subscription) : null;
    const productDoc = await req.payload.findByID({
      collection: "products",
      id: product,
    });

    if (!productDoc || productDoc._status !== "published") {
      return Response.json({ error: __("Product not found") }, { status: 404 });
    }

    if (productDoc.notSoldSeparately) {
      return Response.json({ error: printf(__("%s is only sold as part of a bundle"), productDoc.title) }, { status: 400 });
    }

    // Bundles: every choice needs an allowed, published product
    let bundleChoices: { group: string; product: string }[] = [];
    if (productDoc.type === "bundle") {
      const resolved = resolveBundleChoices(productDoc, wantedChoices as any);
      const missing = resolved.find((c) => !c.chosen || c.chosen._status !== "published");
      if (missing) {
        return Response.json({ error: printf(__("Please choose: %s"), missing.label) }, { status: 400 });
      }
      bundleChoices = resolved.map((c) => ({ group: c.group, product: c.chosen!.id }));
    }
    const choiceKey = (list?: any[] | null) => (list || []).map((c) => `${c.group}:${typeof c.product === "string" ? c.product : c.product?.id}`).sort().join("|");

    const items: Cart["items"] = cart?.items || [];
    const existingItemIndex = items!.findIndex((item: any) => {
      const itemProductId = typeof item.product === "string" ? item.product : item.product.id;
      // The same product once and on subscription (or on two frequencies) are separate lines
      if (itemProductId === product && sameFrequency(cleanFrequency(item.subscription), subscription)) {
        if (productDoc.type === "variant") {
          return variantsMatch(item.variantOptions, variantOptions);
        }
        if (productDoc.type === "bundle") {
          return choiceKey(item.bundleChoices) === choiceKey(bundleChoices);
        }
        return true;
      }
      return false;
    });

    const allOptions = await getAllProductOptions();

    if (!variantOptions || variantOptions.length === 0) {
      if (productDoc.type === "variant") {
        const productOptions = Array.from(new Set((productDoc.variants || []).flatMap(({ variant }) => Object.keys(variant || {}))));
        const optionsLabels = productOptions.map((optionId) => {
          const option = allOptions.find((opt) => opt.id === optionId);
          return option ? option.label : optionId;
        });

        return Response.json({ error: printf(__(`Please select a variant from: %s to add this product cart`), optionsLabels.join(", ")) }, { status: 400 });
      }
    } else {
      //check if all variant options are valid
      const productOptions = Array.from(new Set((productDoc.variants || []).flatMap(({ variant }) => Object.keys(variant || {}))));
      for (const vo of variantOptions) {
        if (!productOptions.includes(vo.option)) {
          return Response.json({ error: printf(__(`Invalid variant option: %s`), vo.option) }, { status: 400 });
        }
      }
    }

    const inCart = existingItemIndex >= 0 ? items![existingItemIndex]!.quantity : 0;
    if (!isInStock(productDoc, variantOptions, inCart + quantity, bundleChoices)) {
      // e.g. a one-of-a-kind item that is already in the cart: say so instead of "out of stock"
      const available = availableQuantity(productDoc, variantOptions, bundleChoices);
      if (inCart > 0 && Number.isFinite(available) && available > 0 && available <= inCart) {
        return Response.json({ error: printf(__("%s is already in your cart. Only %s available."), productDoc.title, String(available)) }, { status: 400 });
      }
      return Response.json({ error: printf(__("%s is out of stock"), productDoc.title) }, { status: 400 });
    }

    if (existingItemIndex >= 0) {
      items![existingItemIndex]!.quantity += quantity;
    } else {
      const pricing = getProductPrice(productDoc, variantOptions, allOptions);
      if (pricing.price === 0) {
        console.error("Pricing is 0 for this variant:", pricing, variantOptions, productDoc.variants);
        return Response.json({ error: printf(__(`Selected variant is out of stock`)) }, { status: 400 });
      }
      
      // A subscription must be one the product (or the chosen variant) offers, while the shop offers subscriptions
      if (subscription) {
        const settings: any = await req.payload.findGlobal({ slug: "ecommerce-settings", depth: 0 }).catch(() => null);
        const variant = productDoc.type === "variant" ? (productDoc.variants || []).find((v) => variantsMatch(Object.entries(v.variant || {}).map(([option, value]: [string, any]) => ({ option, value: value?.value })), variantOptions || [])) : null;
        const offer = getSubscriptionOffer(productDoc, variant);
        if (!settings?.subscriptions?.enabled || !offersSubscription(offer) || !offer.frequencies.some((f) => sameFrequency(f, subscription))) {
          return Response.json({ error: printf(__("%s can't be bought as a subscription"), productDoc.title) }, { status: 400 });
        }
      }

      items!.push({ product: productDoc, price: pricing.price, salePrice: pricing.salePrice, quantity, variantOptions: variantOptions || [], bundleChoices, subscription: subscription || undefined });
    }

    // if this passes it will return correct items wth pricing
    await createCartIfNotExists(cart!.id);

    const newCart = await req.payload.update({
      collection: "cart",
      where: { cartId: { equals: cart!.id } },
      data: { items: items, status: "active" },
    });



    if (newCart.errors.length > 0) {
      // Throw the first error found so your catch block handles it
      const message = newCart.errors.map((err) => err.message).join(", ");
      throw new Error(message);
    }

    const populatedCart = await getCart(cart.id, body?.locale);
    return Response.json(
      { cart: populatedCart },
      {
        headers: {
          "Set-Cookie": `cartId=${cart.id}; Path=/; HttpOnly; SameSite=Strict`,
        },
      },
    );
  } catch (error: any) {
    console.error("error", error);
    return Response.json({ error: __("Error adding item to cart") }, { status: 500 });
  }
};
