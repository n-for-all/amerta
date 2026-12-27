/**
 * @module Collections/Currencies
 * @title Currencies Collection
 * @description This module defines the collections related to the currencies functionality in Amerta, including currency codes, symbols, formatting, and status.
 */

import type { CollectionConfig } from "payload";

import { L } from "@/amerta/i18n/admin";
export const Currencies: CollectionConfig = {
  slug: "currency",
  labels: {
    plural: "Currencies",
    singular: "Currency",
  },
  admin: {
    // hidden: true,
    group: "Ecommerce",
    useAsTitle: "name",
    // Enabled ones first ("1" before "0"), then by name
    defaultColumns: ["name", "code", "symbol", "symbolNative", "enabled"],
  },
  defaultSort: ["-enabled", "name"],
  access: {
    read: () => true,
  },
  fields: [
    {
      name: "name",
      label: L("cron_name"),
      type: "text",
    },
    {
      type: "row",
      fields: [
        {
          name: "code",
          label: L("label_code"),
          type: "text",
        },
        {
          name: "symbol",
          label: L("label_symbol"),
          type: "text",
        },
        {
          name: "symbolNative",
          label: L("label_symbolNative"),
          type: "text",
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "decimalDigits",
          label: L("label_decimalDigits"),
          type: "number",
        },
        {
          name: "rounding",
          label: L("label_rounding"),
          type: "number",
        },
      ],
    },

    {
      name: "raw_rounding",
      label: L("label_rawRounding"),
      type: "json",
    },
    {
      name: "format",
      label: L("label_format"),
      type: "text",
      admin: { description: L("currencies_useAmountAsAPlaceholderFor") },
    },
    {
      name: "enabled",
      label: L("label_enabled"),
      type: "select",
      admin: {
        position: "sidebar",
      },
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
