/**
 * @module Collections/TaxRates
 * @title Tax Rates Collection
 * @description This module defines the collections related to the tax rates functionality in Amerta, including tax rate details, country-specific rates, and related handlers.
 */

import type { CollectionConfig } from "payload";
import { getByCountry } from "./handlers/get-by-country";
import { uniqueDefault } from "./hooks/unique-default";

import { L, S } from "@/amerta/i18n/admin";
export const TaxRates: CollectionConfig = {
  slug: "tax-rate",
  labels: {
    plural: "Tax Rates",
    singular: "Tax Rate",
  },
  admin: {
    defaultColumns: ["name", "country", "rate", "code"],
    group: "Ecommerce",
    useAsTitle: "name",
  },
  access: {
    read: () => true,
  },
  hooks: {
    beforeChange: [uniqueDefault],
  },
  fields: [
    {
      name: "name",
      label: L("cron_name"),
      type: "text",
      required: true,
    },
    {
      name: "taxType",
      label: L("label_taxType"),
      type: "select",
      required: true,
      defaultValue: "default",
      options: [
        {
          label: L("label_defaultTax"),
          value: "default",
        },
        {
          label: L("label_specificCountryTax"),
          value: "specific",
        },
      ],
      admin: {
        description: L("taxRates_chooseIfThisIsADefault"),
      },
    },
    {
      name: "countries",
      type: "relationship",
      relationTo: "country",
      hasMany: true,
      required: true,
      filterOptions: async ({ req }) => {
        const { payload } = req;
        try {
          // Fetch all shipping methods to get their countries
          const shippingMethods = await payload.find({
            collection: "shipping",
            depth: 1,
            limit: 1000,
          });

          // Extract unique country IDs from shipping methods
          const countryIds = new Set<string>();
          shippingMethods.docs.forEach((method: any) => {
            if (method.country) {
              const countryId = typeof method.country === "string" ? method.country : method.country.id;
              if (countryId) countryIds.add(countryId);
            }
          });

          // Return filter to only show these countries
          return {
            id: {
              in: Array.from(countryIds),
            },
          };
        } catch (error) {
          console.error("Error fetching shipping method countries:", error);
          return {
            id: {
              in: [],
            },
          };
        }
      },
      label: L("label_shippingCountries"),
      admin: {
        description: L("taxRates_selectCountriesFromShippingMethods"),
        condition: (data) => data.taxType === "specific",
      },
    },
    {
      name: "rate",
      label: L("label_rate"),
      type: "number",
      admin: { placeholder: S("label_inPercentage") },
    },
    {
      name: "code",
      label: L("label_code"),
      type: "text",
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
  endpoints: [
    {
      path: "/get-by-country",
      method: "get",
      handler: getByCountry,
    },
  ],
};
