/**
 * @module Collections/Shipping
 * @title Shipping Collection
 * @description This module defines the collections related to the shipping functionality in Amerta, including shipping methods, supported countries, and related handlers.
 */

import type { CollectionConfig } from "payload";
import { admins } from "@/amerta/access/admins";
import { getShippingMethods } from "./handlers/get-shipping-methods";
import { getSupportedCountries } from "./handlers/get-supported-countries";

import { L } from "@/amerta/i18n/admin";
export const Shipping: CollectionConfig = {
  slug: "shipping",
  labels: {
    plural: "Shipping Methods",
    singular: "Shipping Method",
  },
  admin: {
    useAsTitle: "name",
    group: "Ecommerce",
    defaultColumns: ["name", "country", "citiesType", "cost", "active"],
  },
  access: {
    read: () => true,
    create: admins,
    update: admins,
    delete: admins,
  },
  fields: [
    {
      name: "name",
      label: L("cron_name"),
      type: "text",
      required: true,
      admin: {
        description: L("shipping_eGStandardShippingExpressDelivery"),
      },
    },
    {
      name: "label",
      label: L("mcpKeys_label"),
      type: "text",
      required: true,
      localized: true,
      admin: {
        description: L("shipping_labelDisplayedToCustomersEGStandard"),
      },
    },
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "text",
      localized: true,
      admin: {
        description: L("shipping_optionalDescriptionOfTheShippingMethod"),
      },
    },
    {
      name: "country",
      label: L("collection_country_one"),
      type: "relationship",
      relationTo: "country",
      required: true,
      admin: {
        description: L("shipping_selectTheCountryThisShippingMethod"),
      },
    },
    {
      name: "citiesType",
      label: L("label_citiesType"),
      type: "select",
      required: true,
      options: [
        {
          label: L("label_allCities"),
          value: "all",
        },
        {
          label: L("label_specificCities"),
          value: "specific",
        },
      ],
      admin: {
        description: L("shipping_chooseWhetherThisAppliesToAll"),
      },
    },
    {
      name: "specificCities",
      label: L("label_specificCities"),
      type: "array",
      admin: {
        condition: (data) => data.citiesType === "specific",
        description: L("shipping_defineSpecificCitiesForThisShipping"),
      },
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "city",
              label: L("label_city"),
              type: "text",
              required: true,
              localized: true,
              admin: {
                description: L("label_cityName"),
              },
            },
            {
              name: "code",
              label: L("label_code"),
              type: "text",
              required: true,
              admin: {
                description: L("shipping_cityCodeOrSlugToMatch"),
              },
            },
          ],
        },
        {
          type: "row",
          fields: [
            {
              name: "cost",
              label: L("label_cost"),
              type: "number",
              required: true,
              min: 0,
              admin: {
                description: L("shipping_shippingCostForThisCityEG"),
                step: 0.01,
              },
            },
            {
              name: "estimatedDaysMin",
              label: L("label_estimatedDaysMin"),
              type: "number",
              required: true,
              min: 1,
              admin: {
                description: L("label_minimumDeliveryDays"),
              },
            },
            {
              name: "estimatedDaysMax",
              label: L("label_estimatedDaysMax"),
              type: "number",
              required: true,
              min: 1,
              admin: {
                description: L("label_maximumDeliveryDays"),
              },
            },
          ],
        },
        {
          type: "row",
          fields: [
            {
              name: "active",
              label: L("cartStatus_active"),
              type: "checkbox",
              defaultValue: true,
              admin: {
                description: L("shipping_enableOrDisableShippingToThis"),
              },
            },
            {
              name: "freeThreshold",
              label: L("label_freeThreshold"),
              type: "number",
              min: 0,
              admin: {
                description: L("shipping_orderAmountForFreeShippingOptional"),
                step: 0.01,
              },
            },
          ],
        },
      ],
    },
    {
      type: "row",
      admin: {
        condition: (data) => data.citiesType === "all",
      },
      fields: [
        {
          name: "cost",
          label: L("label_cost"),
          type: "number",
          required: true,
          min: 0,
          admin: {
            description: L("shipping_shippingCostInCurrencyUnitsEG"),
            step: 0.01,
          },
        },
        {
          name: "estimatedDaysMin",
          label: L("label_estimatedDaysMin"),
          type: "number",
          required: true,
          min: 1,
          admin: {
            description: L("label_minimumDeliveryDays"),
          },
        },
        {
          name: "estimatedDaysMax",
          label: L("label_estimatedDaysMax"),
          type: "number",
          required: true,
          min: 1,
          admin: {
            description: L("label_maximumDeliveryDays"),
          },
        },
      ],
    },
    {
      name: "taxable",
      label: L("label_taxable"),
      type: "checkbox",
      defaultValue: false,
      admin: {
        description: L("shipping_whetherThisShippingCostIsSubject"),
      },
    },
    {
      name: "taxRate",
      label: L("collection_taxRate_one"),
      type: "number",
      min: 0,
      max: 100,
      admin: {
        condition: (data) => data.taxable === true,
        description: L("shipping_taxRateAsPercentageEG87"),
        step: 0.01,
      },
    },
    {
      name: "freeThreshold",
      label: L("label_freeThreshold"),
      type: "number",
      min: 0,
      admin: {
        condition: (data) => data.citiesType === "all",
        description: L("shipping_orderAmountAboveWhichShippingIs"),
        step: 0.01,
      },
    },
    {
      name: "active",
      label: L("cartStatus_active"),
      type: "checkbox",
      defaultValue: true,
      admin: {
        position: "sidebar",
        description: L("shipping_enableOrDisableThisShippingMethod"),
      },
    },
    {
      name: "salesChannel",
      label: L("label_salesChannel"),
      type: "relationship",
      relationTo: "sales-channel",
      required: true,
      admin: {
        position: "sidebar",
        description: L("shipping_thisShippingMethodWillOnlyBe"),
      },
    },
    {
      name: "sortOrder",
      label: L("label_sortOrder"),
      type: "number",
      defaultValue: 0,
      admin: {
        position: "sidebar",
        description: L("shipping_orderInWhichToDisplayShipping"),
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
  endpoints: [
    {
      path: "/supported-countries",
      method: "get",
      handler: getSupportedCountries,
    },
    {
      path: "/get",
      method: "get",
      handler: getShippingMethods,
    },
  ],
};
