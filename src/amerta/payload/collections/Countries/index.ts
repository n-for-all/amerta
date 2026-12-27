/**
 * @module Collections/Countries
 * @title Countries Collection
 * @description This module defines the collections related to the countries functionality in Amerta, including country details such as name, ISO codes, and status.
 */

import type { CollectionConfig } from "payload";

import { L } from "@/amerta/i18n/admin";
export const Countries: CollectionConfig = {
  slug: "country",
  labels: {
    plural: "Countries",
    singular: "Country",
  },
  defaultSort: '-active',
  admin: {
    defaultColumns: ['display_name', 'active', 'iso_2', 'iso_3'],

    // hidden: true,
    group: "Ecommerce",
    useAsTitle: "display_name",
  },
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
      name: "display_name",
      label: L("label_displayName"),
      type: "text",
    },
    {
      name: "iso_2",
      label: L("label_iso2"),
      type: "text",
    },
    {
      name: "iso_3",
      label: L("label_iso3"),
      type: "text",
    },
    {
      name: "num_code",
      label: L("label_numCode"),
      type: "number",
    },
    {
      name: "active",
      label: L("cartStatus_active"),
      type: "select",
      admin: {
        position: "sidebar",
      },
      options: [
        {
          label: L("cartStatus_active"),
          value: "1",
        },
        {
          label: L("label_inactive"),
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
          ({ siblingData, value }) => {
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
