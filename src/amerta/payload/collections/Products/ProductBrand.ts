/**
 * @module Collections/Products/ProductBrand
 * @title Product Brand Collection
 * @description This module defines the collections related to the product brand functionality in Amerta, including brand details, logos, and associated sales channels.
 */

import { slugField } from "@/amerta/fields/slug";
import { CollectionConfig } from "payload";
import { admins } from "@/amerta/access/admins";
import { adminsOrPublished } from "@/amerta/access/adminsOrPublished";

import { L } from "@/amerta/i18n/admin";
export const ProductBrand: CollectionConfig = {
  slug: "product-brands",
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title"],
    group: "Products",
  },
  access: {
    // Unpublished (draft) ones are for admins only, like products: a visitor listed them through /api
    read: adminsOrPublished,
    readVersions: admins,
  },
  versions: {
    drafts: true,
    maxPerDoc: 5,
  },
  fields: [
    {
      name: "title",
      label: L("label_title"),
      type: "text",
      required: true,
      localized: true,
    },
    ...slugField(),
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "textarea",
      localized: true,
    },
    {
      name: "logo",
      label: L("label_logo"),
      type: "upload",
      relationTo: "product-media",
    },
    {
      label: L("collection_salesChannel"),
      name: "salesChannels",
      type: "relationship",
      relationTo: "sales-channel",
      hasMany: true,
      defaultValue: async ({ req }) => {
        const defaultSalesChannels = await req.payload.find({
          collection: "sales-channel",
          where: {
            enabled: {
              equals: "1",
            },
          },
        });
        if (!defaultSalesChannels || defaultSalesChannels.docs.length == 0) {
          return [];
        }
        return defaultSalesChannels.docs.map((s) => s.id);
      },
      admin: {
        position: "sidebar",
        description: L("products_thisBrandWillOnlyBeAvailable"),
      },
      required: true,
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
          ({ value }) => {
            if (!value) {
              return new Date();
            }
            return value;
          },
        ],
      },
    },
    {
      name: "updatedAt",
      label: L("label_updatedAt"),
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
};
