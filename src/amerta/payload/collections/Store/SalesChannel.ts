/**
 * @module Collections/Store/SalesChannel
 * @title Sales Channel Collection
 * @description This module defines the Sales Channel collection, including its fields, access control, and hooks.
 */

import { CollectionConfig } from "payload";

import { L, at } from "@/amerta/i18n/admin";
export const SalesChannel: CollectionConfig = {
  slug: "sales-channel",
  labels: {
    plural: "Sales Channels",
    singular: "Sales Channel",
  },
  admin: {
    group: "Ecommerce",
    useAsTitle: "name",
  },
  access: {
    read: () => true,
  },
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "name",
          label: L("cron_name"),
          type: "text",
          required: true,
        },
        {
          name: "enabled",
          label: L("label_enabled"),
          type: "select",
          required: true,
          options: [
            {
              label: L("label_enabled"),
              value: "1",
            },
            {
              label: L("label_disabled"),
              value: "0",
            },
          ],
        },
      ],
    },
    {
      name: "currencies",
      label: L("collection_currency"),
      type: "array",
      required: true,
      maxRows: 6,
      hooks: {
        beforeChange: [
          ({ value, req }) => {
            if (!value || !Array.isArray(value)) return value;

            // Count how many currencies are marked as default
            const defaultCount = value.filter((currency) => currency.isDefault === true).length;

            if (defaultCount > 1) {
              throw new Error(at("store_onlyOneDefaultCurrency", null, req));
            }

            if (defaultCount === 0 && value.length > 0) {
              throw new Error(at("store_needDefaultCurrency", null, req));
            }

            return value;
          },
        ],
      },
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "currency",
              label: L("collection_currency_one"),
              type: "relationship",
              relationTo: "currency",
            },
            {
              name: "exchangeRate",
              label: L("label_exchangeRate"),
              type: "number",
              admin: {
                description: L("store_exchangeRateRelativeToUsdImportant"),
              },
            },
            {
              name: "isDefault",
              label: L("label_isDefault"),
              type: "checkbox",
              admin: {
                style: {
                  alignSelf: "end",
                },
              },
            },
          ],
        },
      ],
    },
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "textarea",
      localized: true,
    },
    {
      name: "isDefault",
      label: L("label_isDefault"),
      type: "checkbox",
      unique: true,
      admin: {
        description: L("store_onlyOneSalesChannelCanBe"),
        position: "sidebar",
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
    },
    {
      name: "updatedAt",
      label: L("label_updatedAt"),
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
      },
    },
  ],
};
