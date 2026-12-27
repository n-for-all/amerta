/**
 * @module Collections/Wishlist
 * @title Wishlist Collection
 * @description This module defines the collections related to the wishlist functionality in Amerta, including wishlist details, customer associations, and related handlers.
 */

import { customerOrAnonymous } from "@/amerta/access/customerOrAnonymous";
import { CollectionConfig } from "payload";

import { L } from "@/amerta/i18n/admin";
export const Wishlist: CollectionConfig = {
  slug: "wishlist",
  admin: {
    useAsTitle: "wishlistId",
    defaultColumns: ["wishlistId", "customer", "createdAt"],
    group: "Ecommerce",
  },
  access: {
    read: customerOrAnonymous,
    create: customerOrAnonymous,
    update: customerOrAnonymous,
    delete: customerOrAnonymous,
  },
  fields: [
    {
      name: "wishlistId",
      label: L("label_wishlistId"),
      type: "text",
      required: true,
      unique: true,
      index: true,
      admin: {
        readOnly: true,
        description: L("wishlist_uniqueWishlistIdentifierForAnonymousUsers"),
      },
      hooks: {
        beforeValidate: [
          ({ value }) => {
            if (!value) {
              return `wishlist_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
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
      index: true,
      admin: {
        position: "sidebar",
        description: L("cart_customerLinkedWhenLoggedIn"),
      },
    },
    {
      name: "sessionId",
      label: L("label_sessionId"),
      type: "text",
      required: false,
      index: true,
      admin: {
        description: L("wishlist_sessionIdentifierForAnonymousWishlists"),
      },
    },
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
          index: true,
        },
        {
          name: "addedAt",
          label: L("label_addedAt"),
          type: "date",
          admin: {
            readOnly: true,
            date: {
              pickerAppearance: "dayAndTime",
            },
          },
          hooks: {
            beforeChange: [
              ({ value }) => {
                if (!value) {
                  return new Date().toISOString();
                }
                return value;
              },
            ],
          },
        },
      ],
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data, req, operation }) => {
        if (data.customer && operation === "update") {
          const existing = await req.payload.find({
            collection: "wishlist",
            where: {
              and: [
                {
                  customer: {
                    equals: data.customer,
                  },
                },
                {
                  id: {
                    not_equals: data.id,
                  },
                },
              ],
            },
            limit: 1,
          });

          if (existing.totalDocs > 0) {
            const existingWishlist = existing.docs[0]!;
            const existingProductIds = new Set((existingWishlist.items || []).map((item: any) => (typeof item.product === "string" ? item.product : item.product.id)));

            const newItems = (data.items || []).filter((item: any) => {
              const productId = typeof item.product === "string" ? item.product : item.product.id;
              return !existingProductIds.has(productId);
            });

            if (newItems.length > 0) {
              await req.payload.update({
                collection: "wishlist",
                id: existingWishlist.id,
                data: {
                  items: [...(existingWishlist.items || []), ...newItems],
                },
              });
            }

            await req.payload.delete({
              collection: "wishlist",
              id: data.id,
            });

            throw new Error("Wishlist merged with existing customer wishlist");
          }
        }

        return data;
      },
    ],
  },
  timestamps: true,
};
