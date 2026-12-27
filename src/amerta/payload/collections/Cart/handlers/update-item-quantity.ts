/**
 * @module Collections/Cart/Handlers
 * @title Update Item Quantity Handler
 * @description This handler updates the quantity of an item in the cart. It validates the request, checks item existence, and updates the cart accordingly.
 */

import { createCartIfNotExists } from "@/amerta/core/utilities/create-cart-if-not-exists";
import { getCart } from "@/amerta/core/utilities/get-cart";
import { isInStock } from "@/amerta/core/utilities/is-in-stock";
import { createTranslator } from "@/amerta/core/utilities/translation";
import { printf } from "fast-printf";
import { PayloadRequest } from "payload";
import z from "zod";

const updateQuantitySchema = z.object({
  itemId: z.string().min(1, "Item ID is required"),
  quantity: z.number().int().min(0),
  locale: z.string().optional(),
});

export const updateItemQuantity = async (req: PayloadRequest) => {
  try {
    //@ts-expect-error req.cookies is not typed
    const cartIdCookie = req.cookies.get("cartId")?.value;
    if (!cartIdCookie || !cartIdCookie.startsWith("cart_")) {
      return Response.json({ items: [] }, { status: 200 });
    }

    const body = await req.json!();
    const __ = await createTranslator(body?.locale);
    const validation = updateQuantitySchema.safeParse(body);

    if (!validation.success) {
      console.error("Update quantity validation errors:", validation.error);
      return Response.json({ error: __("Error updating item quantity") }, { status: 400 });
    }

    const { itemId, quantity } = validation.data;
    const cart = await getCart(cartIdCookie, body.locale);

    let items = cart.items || [];
    if (items.length === 0) {
      return Response.json({ cart: cart });
    }

    const itemToUpdate = items.find((item: any) => {
      return item.id === itemId;
    });

    if (!itemToUpdate) {
      return Response.json({ error: __("Cart item not found") }, { status: 404 });
    }

    const productDoc = await req.payload.findByID({
      collection: "products",
      id: typeof itemToUpdate.product === "string" ? itemToUpdate.product : itemToUpdate.product.id,
    });

    if (!productDoc) {
      return Response.json({ error: __("Product not found"), code: "PRODUCT_NOT_FOUND" }, { status: 404 });
    }

    if (!isInStock(productDoc, itemToUpdate.variantOptions, quantity, itemToUpdate.bundleChoices)) {
      return Response.json({ error: printf(__("%s is out of stock"), productDoc.title), code: "OUT_OF_STOCK" }, { status: 400 });
    }

    if (quantity <= 0) {
      // Remove item if quantity is 0 or less
      items = (cart.items || []).filter((item: any) => {
        return item.id !== itemId;
      });

      await createCartIfNotExists(cart!.id);

      const newCart = await req.payload.update({
        collection: "cart",
        where: { cartId: { equals: cart.id } },
        data: { items, ...(req.user?.collection === "customers" ? { customer: req.user.id } : {}) },
      });

      if (newCart.errors.length > 0) {
        // Throw the first error found so your catch block handles it
        const message = newCart.errors.map((err) => err.message).join(", ");
        throw new Error(message);
      }
      // Populate full product data
      const populatedCart = await getCart(cart.id, body.locale);
      return Response.json({ cart: populatedCart });
    }

    items = (cart.items || []).map((item: any) => {
      if (item.id === itemId) {
        return { ...item, quantity };
      }
      return item;
    });

    await createCartIfNotExists(cart!.id);

    const newCart = await req.payload.update({
      collection: "cart",
      where: { cartId: { equals: cart.id } },
      data: { items, ...(req.user?.collection === "customers" ? { customer: req.user.id } : {}) },
    });
    if (newCart.errors.length > 0) {
      const message = newCart.errors.map((err) => err.message).join(", ");
      throw new Error(message);
    }

    const populatedCart = await getCart(cart.id, body.locale);

    return Response.json({ cart: populatedCart });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
};
