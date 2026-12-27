/**
 * @module Collections/Products/ProductReviews
 * @title Product Reviews
 * @description This module defines the collections related to the product reviews functionality in Amerta, including review details, ratings, and associated metadata.
 */

import type { CollectionConfig, PayloadRequest } from "payload";
import { submitReview } from "./handlers/submit-review";
import { admins } from "@/amerta/access/admins";

import { L, S } from "@/amerta/i18n/admin";
import { isStaff } from "@/amerta/access/checkRole";
const productIds = (value: unknown): string[] =>
  (Array.isArray(value) ? value : value ? [value] : []).map((p: any) => String(typeof p === "object" ? p?.id : p)).filter((id) => id && id !== "undefined");

/**
 * Sets each product's `rating` and `reviewCount` from its approved reviews (trashed reviews are left out),
 * so they stay right however a review is added, approved, edited, moved to another product or deleted.
 */
const updateProductRatings = async (req: PayloadRequest, ids: string[]) => {
  for (const id of new Set(ids)) {
    const { docs } = await req.payload.find({
      collection: "product-reviews",
      where: { product: { in: [id] }, status: { equals: "approved" } },
      pagination: false,
      depth: 0,
      select: { rating: true },
      req,
    });
    const reviewCount = docs.length;
    const rating = reviewCount ? docs.reduce((sum, r) => sum + (r.rating || 0), 0) / reviewCount : 0;
    try {
      await req.payload.update({ collection: "products", id, data: { rating, reviewCount }, depth: 0, req });
    } catch (error) {
      req.payload.logger.error({ err: error, msg: `Could not update the rating of product ${id}` });
    }
  }
};

const ProductReviews: CollectionConfig = {
  slug: "product-reviews",
  hooks: {
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        await updateProductRatings(req, [...productIds(doc?.product), ...productIds(previousDoc?.product)]);
        return doc;
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        await updateProductRatings(req, productIds(doc?.product));
      },
    ],
  },
  trash: true,
  admin: {
    useAsTitle: "author",
    defaultColumns: ["product", "rating", "author", "status", "createdAt"],
    group: "Products",
  },
  access: {
    // Staff see every review; everyone else only approved ones (the shop reads reviews with the local API, and
    // the review form posts to /submit below, which saves it as pending and unverified)
    read: ({ req }) => (isStaff(req.user) ? true : { status: { equals: "approved" } }),
    // Through /api only staff: a stranger could otherwise post an approved, "verified purchase" review
    create: ({ req }) => isStaff(req.user),
    update: admins,
    delete: admins,
  },
  fields: [
    {
      name: "product",
      label: L("label_product"),
      type: "relationship",
      relationTo: "products",
      hasMany: true,
      required: true,
      admin: {
        position: "sidebar",
        description: L("products_theReviewShowsOnEveryProduct"),
      },
      hooks: {
        // Reviews saved before this field allowed several products hold a single id
        afterRead: [({ value }) => (value && !Array.isArray(value) ? [value] : value)],
      },
    },
    {
      type: "tabs",
      tabs: [
        {
          label: L("label_reviewDetails"),
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "author",
                  label: L("label_author"),
                  type: "text",
                  required: true,
                  admin: {
                    placeholder: S("label_reviewerName"),
                  },
                },
                {
                  name: "email",
                  label: L("label_email"),
                  type: "email",
                  // The reviewer's address is for staff, never shown with the review
                  access: { read: ({ req }) => isStaff(req.user) },
                  admin: {
                    placeholder: "reviewer@example.com",
                  },
                },
              ],
            },
            {
              name: "rating",
              type: "number",
              required: true,
              label: L("label_rating15"),
              min: 1,
              max: 5,
              admin: {
                step: 1,
              },
            },
            {
              name: "title",
              label: L("label_title"),
              type: "text",
            },
            {
              name: "content",
              label: L("nav_content"),
              type: "textarea",
              required: true,
            },
            {
              name: "verified",
              type: "checkbox",
              label: L("label_verifiedPurchase"),
              defaultValue: false,
            },
          ],
        },
        {
          label: L("label_reviewStatus"),
          fields: [
            {
              name: "status",
              label: L("cron_status"),
              type: "select",
              required: true,
              options: [
                {
                  label: L("orderStatus_pending"),
                  value: "pending",
                },
                {
                  label: L("label_approved"),
                  value: "approved",
                },
                {
                  label: L("label_rejected"),
                  value: "rejected",
                },
              ],
              defaultValue: "pending",
              admin: {
                position: "sidebar",
              },
            },
            {
              name: "rejectionReason",
              label: L("label_rejectionReason"),
              type: "text",
              admin: {
                condition: (data) => data?.status === "rejected",
                placeholder: S("products_reasonForRejectionIfApplicable"),
              },
            },
          ],
        },
      ],
    },
    {
      name: "createdAt",
      label: L("label_createdAt"),
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
      },
      hooks: {
        beforeChange: [
          () => {
            return new Date();
          },
        ],
      },
    },
  ],
  endpoints: [
    {
      path: "/submit",
      method: "post",
      handler: submitReview,
    },
  ],
};

export default ProductReviews;
