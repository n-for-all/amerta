/**
 * @module Collections/PaymentMethods
 * @title Payment Methods Collection
 * @description This module defines the Payment Methods collection for Amerta, including settings, confirmation, and execution of payment actions.
 */

import { admins } from "@/amerta/access/admins";
import { PAYMENT_ADAPTERS } from "@/amerta/payments";
import { CollectionConfig, Field } from "payload";
import { getPaymentMethods, stripPaymentSecrets } from "./handlers/get-payment-methods";
import { checkRole } from "@/amerta/access/checkRole";
import { executePaymentMethodAction } from "./handlers/execute-payment-method-action";
import { saveAdapterSettings } from "./hooks/save-adapter-settings";
import { filterCurrencies } from "./filters/filter-currencies";
import { preventDuplicate } from "./hooks/prevent-duplicate";
import { camelSlug } from "@/amerta/utilities/camelSlug";
import { executePaymentMethodConfirm } from "./handlers/execute-payment-method-confirm";

import { L } from "@/amerta/i18n/admin";

/** A gateway's secret settings, by name (the same rule stripPaymentSecrets uses): secret and API keys, webhook secrets. */
const SECRET_SETTING_FIELD = /(secret|apikey|webhook)/i;

export const PaymentMethods: CollectionConfig = {
  slug: "payment-method",
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "label", "type", "active"],
    group: "Ecommerce",
  },
  access: {
    read: () => true,
    create: admins,
    update: admins,
    delete: admins,
  },
  hooks: {
    beforeChange: [preventDuplicate, saveAdapterSettings],
    // read is public (the checkout lists methods), so secret keys are removed from anything served over
    // REST/GraphQL to non-admins. Server code reads through the local API and still gets them.
    afterRead: [({ doc, req }) => (req.payloadAPI === "local" || checkRole(["admin"], req.user as any) ? doc : stripPaymentSecrets(doc))],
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
          admin: {
            description: L("payments_internalNameForThePaymentMethod"),
          },
        },
        {
          name: "label",
          label: L("mcpKeys_label"),
          type: "text",
          required: true,
          localized: true,
          admin: {
            description: L("payments_labelVisibleToCustomersAtCheckout"),
          },
        },
      ],
    },
    {
      name: "type",
      label: L("label_type"),
      type: "select",
      required: true,
      unique: true,
      options: PAYMENT_ADAPTERS.map((adapter) => ({
        label: adapter.label,
        value: adapter.slug,
      })),
      admin: {
        description: L("payments_typeOfPaymentMethod"),
      },
    },
    ...PAYMENT_ADAPTERS.map(
      (adapter): Field => ({
        name: `${camelSlug(adapter.slug)}Settings`, // e.g. "stripeSettings"
        type: "group",
        // Keys and webhook secrets: administrators only, for reading too. Removing them after reading (above) was not
        // enough: anyone could still filter the public list by them (?where[stripeSettings.secretKey][like]=sk_live_a)
        // and work a key out one character at a time. Payload refuses a filter on a field the reader may not read.
        fields: adapter.settingsFields.map((field) =>
          "name" in field && SECRET_SETTING_FIELD.test(field.name) ? ({ ...field, access: { ...field.access, read: admins } } as Field) : field,
        ),
        admin: {
          // Only show this group if the 'type' dropdown matches this adapter
          condition: (data) => data?.type === adapter.slug,
        },
      }),
    ),
    {
      name: "salesChannels",
      label: L("collection_salesChannel"),
      type: "relationship",
      relationTo: "sales-channel",
      hasMany: true,
      required: true,
      admin: {
        description: L("payments_thisPaymentMethodWillOnlyBe"),
      },
    },
    {
      name: "currencies",
      type: "relationship",
      relationTo: "currency",
      label: L("payments_supportedCurrenciesByThePaymentGateway"),
      hasMany: true,
      filterOptions: filterCurrencies,
      admin: {
        description: L("payments_ifTheSalesChannelCurrencyIs"),
        condition: (data) => !!data?.salesChannels,
      },
    },
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "textarea",
      admin: {
        description: L("payments_internalDescriptionOfThisPaymentMethod"),
      },
    },
    {
      name: "publicDescription",
      label: L("label_publicDescription"),
      type: "textarea",
      localized: true,
      admin: {
        description: L("payments_descriptionVisibleToCustomers"),
      },
    },
    {
      name: "active",
      label: L("cartStatus_active"),
      type: "checkbox",
      defaultValue: true,
      admin: {
        position: "sidebar",
        description: L("payments_enableOrDisableThisPaymentMethod"),
      },
    },
    {
      name: "order",
      label: L("label_sortOrder"),
      type: "number",
      defaultValue: 0,
      admin: {
        position: "sidebar",
        description: L("payments_orderOfThisPaymentMethodIn"),
      },
    },
    {
      name: "icons",
      label: L("label_icons"),
      type: "array",
      fields: [
        {
          name: "image",
          label: L("label_image"),
          type: "upload",
          relationTo: "media",
          localized: true,
          required: true,
        },
      ],
      admin: {
        description: L("payments_imagesIconsForThisPaymentMethod"),
        position: "sidebar",
      },
    },
  ],
  endpoints: [
    {
      path: "/get",
      method: "get",
      handler: getPaymentMethods,
    },
    {
      path: "/action",
      method: "post",
      handler: executePaymentMethodAction,
    },
    {
      path: "/confirm",
      method: "post",
      handler: executePaymentMethodConfirm,
    },
  ],
};
