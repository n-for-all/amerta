/**
 * @module Collections/Payments
 * @title Payments Collection
 * @description This module defines the collections related to the payments functionality in Amerta, including payment details, status, gateways, and related handlers.
 */

import { admins } from "@/amerta/access/admins";
import { CollectionConfig } from "payload";
import { PaymentMethods } from "./PaymentMethods";
import { executeWebhook } from "./PaymentMethods/handlers/execute-webhook";
import { executePaymentMethodCallback } from "./PaymentMethods/handlers/execute-payment-method-callback";

import { L } from "@/amerta/i18n/admin";
export const Payments: CollectionConfig = {
  slug: "payments",
  admin: {
    useAsTitle: "transactionId",
    defaultColumns: ["order", "amount", "status", "gateway"],
  },
  access: {
    read: admins,
    update: admins,
    delete: admins,
    create: () => false,
  },
  fields: [
    {
      name: "order",
      label: L("collection_orders_one"),
      type: "relationship",
      relationTo: "orders",
      required: true,
    },
    {
      type: "row",
      fields: [
        {
          name: "amount",
          label: L("label_amount"),
          type: "number",
          required: true,
          admin: {
            description: L("payments_amountPaidInTheCustomerCurrency"),
          },
        },
        {
          name: "currency",
          label: L("collection_currency_one"),
          relationTo: "currency",
          type: "relationship",
          required: true,
          admin: {
            description: L("payments_customerCurrencyUsedForThisPayment"),
          },
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "amountInDefaultCurrency",
          label: L("payments_amountInDefaultCurrency"),
          type: "number",
          required: true,
          admin: {
            description: L("payments_amountConvertedToSalesChannelSDefault"),
          },
        },
        {
          name: "defaultCurrency",
          label: L("label_defaultCurrency"),
          relationTo: "currency",
          type: "relationship",
          admin: {
            description: L("payments_salesChannelSDefaultCurrencyAtTime"),
          },
        },
      ],
    },
    {
      name: "status",
      label: L("cron_status"),
      type: "select",
      options: ["pending", "success", "failed", "refunded"],
      defaultValue: "pending",
    },
    {
      name: "gateway",
      label: L("label_gateway"),
      type: "text",
    },
    {
      name: "paymentMethod",
      label: L("label_paymentMethod"),
      type: "relationship",
      relationTo: "payment-method",
      required: true,
    },
    {
      name: "transactionId",
      label: L("label_transactionId"),
      type: "text",
    },
    {
      name: "rawResponse",
      label: L("label_rawResponse"),
      type: "json",
    },
    {
      name: "salesChannel",
      label: L("label_salesChannel"),
      type: "relationship",
      relationTo: "sales-channel",
      required: true,
      admin: {
        position: "sidebar",
        description: L("payments_thisPaymentMethodWillOnlyBe"),
      },
    },
  ],
  endpoints: [
    {
      path: "/action/:locale/:orderId/callback", 
      method: "get",
      handler: executePaymentMethodCallback,
    },
    {
      path: "/:name/webhook",
      method: "post",
      handler: executeWebhook,
    },
  ],
};

export default [PaymentMethods, Payments];
