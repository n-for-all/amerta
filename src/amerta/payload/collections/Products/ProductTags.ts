/**
 * @module Collections/Products/ProductTags
 * @title Product Tags
 * @description This module defines the collections related to the product tags functionality in Amerta, including tag details, descriptions, and associated metadata.
 */

import { slugField } from "@/amerta/fields/slug";
import { CollectionConfig } from "payload";
import { admins } from "@/amerta/access/admins";
import { adminsOrPublished } from "@/amerta/access/adminsOrPublished";

import { L } from "@/amerta/i18n/admin";
export const ProductTags: CollectionConfig = {
  slug: "product-tags",
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name"],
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
      name: "name",
      label: L("cron_name"),
      type: "text",
      required: true,
      localized: true,
    },
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "textarea",
      localized: true,
    },
    {
      name: "image",
      label: L("label_image"),
      type: "upload",
      relationTo: "product-media",
    },
    ...slugField("name"),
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
