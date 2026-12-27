/**
 * @module Collections/Cart
 * @title Cart Collection
 * @description This module defines the Cart collection, which manages shopping cart data for the e-commerce functionality in Amerta. It includes fields for cart items, customer information, and cart status, as well as API endpoints for cart operations like adding items, updating quantities, and applying coupons.
 */
import { admins } from "@/amerta/access/admins";
import { CollectionAfterChangeHook, CollectionConfig } from "payload";
import { getCartHandler } from "./handlers/get-cart";
import { addCartItem } from "./handlers/add-cart-item";
import { removeCartItem } from "./handlers/remove-cart-item";
import { updateItemQuantity } from "./handlers/update-item-quantity";
import { clearCart } from "./handlers/clear-cart";
import { applyCoupon } from "./handlers/apply-coupon";
import { removeCoupon } from "./handlers/remove-coupon";
import { checkAbandoned } from "./hooks/check-abandoned";
import { generateCartId } from "@/amerta/core/utilities/get-cart";
import { activityField, addActivity, keepStoredValue } from "@/amerta/fields/activity";

import { L } from "@/amerta/i18n/admin";
const itemKey = (item: any) => {
  const product = typeof item?.product === "object" ? item?.product?.id : item?.product;
  const variant = (item?.variantOptions || []).map((v: any) => `${v?.option?.id || v?.option}:${v?.value}`).sort().join("|");
  return `${product}#${variant}`;
};
const productId = (item: any) => (typeof item?.product === "object" ? item?.product?.id : item?.product);

/** The cart's Activity timeline: items added or removed, quantities, coupons, status. */
const logCartActivity: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  try {
    const before = new Map<string, any>(((operation === "update" ? previousDoc?.items : []) || []).map((item: any) => [itemKey(item), item]));
    const after = new Map<string, any>((doc.items || []).map((item: any) => [itemKey(item), item]));
    const changes: { item: any; from: number; to: number }[] = [];
    for (const [key, item] of after) {
      const from = before.get(key)?.quantity || 0;
      if (from !== (item.quantity || 0)) changes.push({ item, from, to: item.quantity || 0 });
    }
    for (const [key, item] of before) if (!after.has(key)) changes.push({ item, from: item.quantity || 0, to: 0 });

    let names: Record<string, string> = {};
    if (changes.length) {
      const ids = [...new Set(changes.map((c) => productId(c.item)).filter(Boolean))];
      const found = await req.payload.find({ collection: "products", where: { id: { in: ids } }, limit: ids.length, depth: 0, pagination: false, select: { title: true } as any }).catch(() => ({ docs: [] as any[] }));
      names = Object.fromEntries(found.docs.map((p: any) => [p.id, p.title]));
    }
    const nameOf = (item: any) => (typeof item?.product === "object" && item.product?.title) || names[productId(item)] || "@common_product";

    const by = doc.customer ? "@common_customer" : "@common_visitor";
    for (const { item, from, to } of changes) {
      const product = nameOf(item);
      if (from === 0) await addActivity(req.payload, "cart", doc.id, { kind: "cart", key: "activity_cartAdded", values: { quantity: to, product }, by });
      else if (to === 0) await addActivity(req.payload, "cart", doc.id, { kind: "cart", key: "activity_cartRemoved", values: { product }, by });
      else await addActivity(req.payload, "cart", doc.id, { kind: "cart", key: "activity_cartChanged", values: { product, from, to }, by });
    }

    const coupon = (value: any) => (typeof value === "object" ? value?.id : value) || null;
    if (operation === "update" && coupon(previousDoc?.appliedCoupon) !== coupon(doc.appliedCoupon)) {
      await addActivity(req.payload, "cart", doc.id, { kind: "cart", key: doc.appliedCoupon ? "activity_cartCouponApplied" : "activity_cartCouponRemoved", by });
    }
    if (operation === "update" && previousDoc?.status && previousDoc.status !== doc.status) {
      await addActivity(req.payload, "cart", doc.id, { kind: "cart", key: "activity_cartStatus", values: { status: `@cartStatus_${doc.status}` }, by: "@common_automatic" });
    }
  } catch (e) {
    console.error("Cart activity failed", e);
  }
  return doc;
};

export const Cart: CollectionConfig = {
  slug: "cart",
  admin: {
    useAsTitle: "cartId",
    group: "Ecommerce",
  },
  // The store reads and changes carts only through its own endpoints (/api/cart/add, /get, …), which run on the
  // server; the open API is for staff only, so nobody can list or change other people's carts
  access: {
    read: admins,
    create: admins,
    update: admins,
    delete: admins,
  },
  fields: [
    {
      name: "items",
      label: L("label_items"),
      type: "array",
      required: false,
      fields: [
        {
          name: "product",
          label: L("label_product"),
          type: "relationship",
          relationTo: "products",
          required: true,
        },
        {
          name: "quantity",
          label: L("label_quantity"),
          type: "number",
          required: true,
          min: 1,
        },
        {
          name: "price",
          label: L("label_price"),
          type: "number",
          required: true,
          admin: {
            description: L("cart_priceOfTheProductAtThe"),
          },
        },
        {
          name: "salePrice",
          label: L("label_salePrice"),
          type: "number",
          required: false,
          admin: {
            description: L("cart_salePriceOfTheProductAt"),
          },
        },
        {
          name: "variantOptions",
          label: L("label_variantOptions"),
          type: "array",
          required: false,
          fields: [
            {
              name: "option",
              label: L("label_option"),
              type: "relationship",
              relationTo: "product-options",
              required: true,
            },
            {
              name: "value",
              label: L("label_value"),
              type: "text",
              required: true,
              admin: {
                description: L("cart_selectedValueForThisOptionEG"),
              },
            },
          ],
          admin: {
            description: L("label_selectedVariantOptions"),
          },
        },
        {
          name: "bundleChoices",
          label: L("label_bundleChoices"),
          type: "array",
          required: false,
          admin: { description: L("orders_productsTheCustomerChoseForA") },
          fields: [
            { name: "group", type: "text", required: true },
            { name: "product", type: "relationship", relationTo: "products", required: true },
          ],
        },
      ],
    },
    {
      name: "cartId",
      label: L("label_cartId"),
      type: "text",
      required: true,
      unique: true,
      admin: {
        description: L("cart_uniqueCartIdentifierGeneratedAutomatically"),
        readOnly: true,
      },
      hooks: {
        beforeValidate: [
          async ({ value }) => {
            // Generate unique cart ID if not provided
            if (!value) {
              return generateCartId();
            }
            return value;
          },
        ],
      },
    },
    {
      name: "customer",
      label: L("label_customer"),
      type: "relationship",
      relationTo: "customers",
      required: false,
      admin: {
        description: L("cart_customerLinkedWhenLoggedIn"),
      },
    },
    {
      name: "sessionId",
      label: L("label_sessionId"),
      type: "text",
      required: false,
      unique: true,
      admin: {
        description: L("cart_uniqueSessionIdentifierForAnonymousCarts"),
      },
    },
    {
      name: "status",
      label: L("cron_status"),
      type: "select",
      required: true,
      defaultValue: "active",
      options: [
        {
          label: L("cartStatus_active"),
          value: "active",
        },
        {
          label: L("cartStatus_abandoned"),
          value: "abandoned",
        },
        {
          label: L("cartStatus_completed"),
          value: "completed",
        },
      ],
      admin: {
        description: L("label_cartStatus"),
      },
    },
    {
      name: "expiryDate",
      label: L("label_expiryDate"),
      type: "date",
      required: true,
      admin: {
        description: L("cart_dateWhenCartExpiresAndBecomes"),
      },
      hooks: {
        beforeValidate: [
          async ({ value }) => {
            // Set default expiry date to 30 days from now if not provided
            if (!value) {
              const expiryDate = new Date();
              expiryDate.setDate(expiryDate.getDate() + 30);
              return expiryDate.toISOString().split("T")[0];
            }
            return value;
          },
        ],
      },
    },
    {
      name: "lastReminderAt",
      label: L("reminders_lastReminded"),
      type: "date",
      hooks: { beforeChange: [keepStoredValue] },
      admin: {
        readOnly: true,
        position: "sidebar",
        date: { pickerAppearance: "dayAndTime" },
        description: L("reminders_cartLastDescription"),
      },
    },
    {
      name: "remindersSent",
      label: L("reminders_sent"),
      type: "number",
      defaultValue: 0,
      hooks: { beforeChange: [keepStoredValue] },
      admin: {
        readOnly: true,
        position: "sidebar",
      },
    },
    {
      name: "appliedCoupon",
      label: L("label_appliedCoupon"),
      type: "relationship",
      relationTo: "coupons",
      required: false,
      admin: {
        description: L("label_appliedCouponCode"),
      },
    },
    {
      name: "appliedRules",
      label: L("label_appliedRules"),
      type: "relationship",
      relationTo: "cart-rules",
      hasMany: true,
      required: false,
      admin: {
        description: L("label_appliedCartRules"),
      },
    },
    activityField("activity_cartDescription"),
  ],
  hooks: {
    beforeChange: [checkAbandoned],
    afterChange: [logCartActivity],
  },
  timestamps: true,
  labels: {
    singular: "Cart",
    plural: "Carts",
  },
  endpoints: [
    {
      path: "/get",
      method: "get",
      handler: getCartHandler,
    },
    {
      path: "/add",
      method: "post",
      handler: addCartItem,
    },
    {
      path: "/remove",
      method: "post",
      handler: removeCartItem,
    },
    {
      path: "/update-quantity",
      method: "post",
      handler: updateItemQuantity,
    },
    {
      path: "/clear",
      method: "post",
      handler: clearCart,
    },
    {
      path: "/apply-coupon",
      method: "post",
      handler: applyCoupon,
    },
    {
      path: "/remove-coupon",
      method: "post",
      handler: removeCoupon,
    },
  ],
};
