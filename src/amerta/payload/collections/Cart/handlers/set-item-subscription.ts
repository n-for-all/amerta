/**
 * @module Collections/Cart/Handlers
 * @title Set Item Subscription Handler
 * @description Switches a cart line between a one-off purchase and a subscription (or another frequency), from the cart.
 */

import { createCartIfNotExists } from "@/amerta/core/utilities/create-cart-if-not-exists";
import { getCart } from "@/amerta/core/utilities/get-cart";
import { cleanFrequency, getSubscriptionOffer, offersSubscription, sameFrequency } from "@/amerta/core/utilities/subscriptions";
import { variantsMatch } from "@/amerta/core/utilities/variants-match";
import { createTranslator } from "@/amerta/core/utilities/translation";
import { printf } from "fast-printf";
import { PayloadRequest } from "payload";
import z from "zod";

const schema = z.object({
  itemId: z.string().min(1),
  // null: buy it once
  subscription: z.object({ every: z.number().int().min(1).max(365), unit: z.enum(["day", "week", "month"]) }).nullable(),
  locale: z.string().optional(),
});

export const setItemSubscription = async (req: PayloadRequest) => {
  try {
    //@ts-expect-error req.cookies is not typed
    const cartIdCookie = req.cookies.get("cartId")?.value;
    if (!cartIdCookie || !cartIdCookie.startsWith("cart_")) {
      return Response.json({ items: [] }, { status: 200 });
    }

    const body = await req.json!();
    const __ = await createTranslator(body?.locale);
    const validation = schema.safeParse(body);
    if (!validation.success) {
      return Response.json({ error: __("Error updating your cart") }, { status: 400 });
    }

    const { itemId } = validation.data;
    const subscription = validation.data.subscription ? cleanFrequency(validation.data.subscription) : null;
    const cart = await getCart(cartIdCookie, body.locale);
    const line: any = (cart.items || []).find((item: any) => item.id === itemId);
    if (!line) {
      return Response.json({ error: __("Cart item not found") }, { status: 404 });
    }

    const product: any = typeof line.product === "object" ? line.product : await req.payload.findByID({ collection: "products", id: line.product, depth: 0 });
    if (subscription) {
      const settings: any = await req.payload.findGlobal({ slug: "ecommerce-settings", depth: 0 }).catch(() => null);
      const variant = product.type === "variant" ? (product.variants || []).find((v: any) => variantsMatch(Object.entries(v.variant || {}).map(([option, value]: [string, any]) => ({ option, value: value?.value })), line.variantOptions || [])) : null;
      const offer = getSubscriptionOffer(product, variant);
      if (!settings?.subscriptions?.enabled || !offersSubscription(offer) || !offer.frequencies.some((f) => sameFrequency(f, subscription))) {
        return Response.json({ error: printf(__("%s can't be bought as a subscription"), product.title) }, { status: 400 });
      }
    }

    // When the cart already has the same product the new way, the two lines become one
    const twin: any = (cart.items || []).find((item: any) => item.id !== itemId && (typeof item.product === "object" ? item.product.id : item.product) === product.id && variantsMatch(item.variantOptions || [], line.variantOptions || []) && sameFrequency(cleanFrequency(item.subscription), subscription));
    const items = (cart.items || [])
      .filter((item: any) => item.id !== itemId)
      .map((item: any) => (twin && item.id === twin.id ? { ...item, quantity: item.quantity + line.quantity } : item));
    if (!twin) {
      const index = (cart.items || []).findIndex((item: any) => item.id === itemId);
      items.splice(index, 0, { ...line, subscription });
    }

    await createCartIfNotExists(cart.id);
    const saved = await req.payload.update({ collection: "cart", where: { cartId: { equals: cart.id } }, data: { items } });
    if (saved.errors.length > 0) throw new Error(saved.errors.map((err) => err.message).join(", "));

    return Response.json({ cart: await getCart(cart.id, body.locale) });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
};
