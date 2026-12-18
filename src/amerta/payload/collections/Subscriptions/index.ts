/**
 * @module Collections/Subscriptions
 * @title Subscriptions Collection
 * @description Products a customer gets again and again ("Subscribe and save"). The shop renews each subscription
 * itself (see renewal.ts): it makes the order like any other and charges the card the customer saved with the
 * payment provider. Only the provider's references to that card are kept here, never card details.
 */

import type { Access, CollectionConfig } from "payload";
import { admins } from "@/amerta/access/admins";
import { checkRole } from "@/amerta/access/checkRole";
import { addressField } from "@/amerta/fields/addressField";
import { frequencyFields } from "@/amerta/fields/subscriptionField";
import type { User } from "@/payload-types";
import { withGuard } from "@/amerta/utilities/withGuard";
import { mySubscriptions, customerAction } from "./handlers/customer";
import { adminAction, runNow } from "./handlers/admin";
import { readLink, useLink } from "./handlers/link";
import { numberSubscription } from "./hooks/numberSubscription";

/** Admins see every subscription; a signed-in customer only their own */
const adminsOrCustomer: Access = ({ req: { user } }) => {
  if (checkRole(["admin"], user as User)) return true;
  if (user?.collection === "customers") return { customer: { equals: user.id } };
  return false;
};

export const SUBSCRIPTION_STATUSES = [
  { label: "Active", value: "active" },
  { label: "Paused", value: "paused" },
  { label: "Cancelled", value: "cancelled" },
  { label: "Waiting for payment", value: "waiting_payment" },
  { label: "Waiting for the customer to approve the payment", value: "waiting_authentication" },
] as const;

export const Subscriptions: CollectionConfig = {
  slug: "subscriptions",
  // The admin's quick search finds a subscription by its number or its customer's name and email
  custom: { search: { fields: ["reference"], through: { field: "customer", collection: "customers" }, order: 3 } },
  labels: { singular: "Subscription", plural: "Subscriptions" },
  admin: {
    group: "Ecommerce",
    useAsTitle: "reference",
    defaultColumns: ["reference", "customer", "status", "nextDate", "frequencyText", "isTest"],
    description: "Subscriptions customers started at checkout. They renew on their own; use the buttons on a subscription to pause, resume, skip or cancel it, or change its date and items and save.",
    components: {
      edit: {
        beforeDocumentControls: ["@/amerta/components/Subscription/Actions#SubscriptionActions"],
      },
    },
  },
  access: {
    read: adminsOrCustomer,
    create: admins,
    update: admins,
    delete: admins,
  },
  hooks: {
    beforeChange: [numberSubscription],
  },
  fields: [
    {
      name: "reference",
      type: "text",
      label: "Subscription",
      unique: true,
      admin: { position: "sidebar", readOnly: true, description: "Given automatically" },
    },
    { name: "counter", type: "number", admin: { hidden: true } },
    { name: "customer", type: "relationship", relationTo: "customers", required: true, index: true, admin: { position: "sidebar" } },
    {
      name: "status",
      type: "select",
      required: true,
      defaultValue: "active",
      index: true,
      options: [...SUBSCRIPTION_STATUSES],
      admin: { position: "sidebar", description: "Use the buttons at the top to change it, so the customer is told." },
    },
    { name: "statusReason", type: "text", label: "Why", admin: { position: "sidebar", readOnly: true } },
    {
      name: "nextDate",
      type: "date",
      label: "Next renewal",
      index: true,
      admin: { position: "sidebar", date: { pickerAppearance: "dayOnly" }, description: "The day the next order is made and charged. Change it and save to move the renewal." },
    },
    { name: "isTest", type: "checkbox", label: "TEST subscription", defaultValue: false, admin: { position: "sidebar", readOnly: true, description: "Started by a test customer; renewals use the gateway's test keys." } },
    { name: "locale", type: "text", admin: { hidden: true } },
    {
      type: "tabs",
      tabs: [
        {
          label: "Details",
          fields: [
            {
              name: "frequency",
              type: "group",
              label: "Renews",
              fields: frequencyFields,
            },
            {
              name: "frequencyText",
              type: "text",
              label: "Renews",
              virtual: true,
              admin: { hidden: true },
              hooks: {
                afterRead: [({ siblingData }) => (siblingData?.frequency?.every ? `every ${siblingData.frequency.every} ${siblingData.frequency.unit}${siblingData.frequency.every > 1 ? "s" : ""}` : "")],
              },
            },
            {
              name: "items",
              type: "array",
              label: "Items",
              minRows: 1,
              admin: { description: "What each renewal sends. Prices are worked out again at every renewal from the product's price and the subscriber discount." },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "product", type: "relationship", relationTo: "products", required: true, admin: { width: "50%" } },
                    { name: "quantity", type: "number", required: true, min: 1, defaultValue: 1, admin: { width: "25%" } },
                    { name: "discount", type: "number", label: "Discount (%)", min: 0, max: 100, defaultValue: 0, admin: { width: "25%" } },
                  ],
                },
                { name: "variantOptions", type: "json", admin: { description: "The chosen options, e.g. [{ option: <option id>, value: \"250g\" }]" } },
                { name: "variantText", type: "text", label: "Variant", admin: { readOnly: true } },
                { name: "price", type: "number", label: "Unit price at the last renewal", admin: { readOnly: true } },
              ],
            },
            { name: "shippingMethod", type: "relationship", relationTo: "shipping", required: true },
            { name: "address", type: "group", label: "Shipping Address", fields: [addressField] },
            { name: "billingAddress", type: "group", label: "Billing Address", fields: [addressField] },
          ],
        },
        {
          label: "Payment",
          fields: [
            { name: "paymentMethod", type: "relationship", relationTo: "payment-method", required: true },
            { name: "currency", type: "relationship", relationTo: "currency", admin: { description: "The currency the customer pays in" } },
            {
              name: "payment",
              type: "group",
              label: "Saved card",
              admin: { description: "The payment provider's references to the card the customer saved with it. The card itself is kept by the provider only." },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "provider", type: "text", admin: { readOnly: true, width: "33%" } },
                    { name: "label", type: "text", label: "Card", admin: { readOnly: true, width: "33%" } },
                    { name: "testMode", type: "checkbox", admin: { readOnly: true, width: "33%" } },
                  ],
                },
                {
                  type: "row",
                  fields: [
                    { name: "customerRef", type: "text", label: "Provider customer", admin: { readOnly: true, width: "50%" } },
                    { name: "methodRef", type: "text", label: "Provider card reference", admin: { readOnly: true, width: "50%" } },
                  ],
                },
              ],
            },
            {
              name: "cardUpdateRequested",
              type: "checkbox",
              label: "Pay the next renewal by link",
              admin: { description: "Set when the customer asked to change their card with a provider that can't do it on the spot: the next renewal is emailed as a link, and the card used there is saved." },
            },
            {
              type: "row",
              fields: [
                { name: "failedAttempts", type: "number", defaultValue: 0, admin: { readOnly: true, width: "33%" } },
                { name: "nextRetryAt", type: "date", label: "Next try", admin: { readOnly: true, width: "33%", date: { pickerAppearance: "dayAndTime" } } },
                { name: "lastError", type: "text", label: "Last payment problem", admin: { readOnly: true, width: "33%" } },
              ],
            },
            { name: "pendingOrder", type: "relationship", relationTo: "orders", label: "Renewal waiting for payment", admin: { readOnly: true } },
          ],
        },
        {
          label: "History",
          description: "Kept as the record of what the customer agreed to and was told, e.g. to answer a dispute.",
          fields: [
            {
              type: "row",
              fields: [
                { name: "startedAt", type: "date", admin: { readOnly: true, width: "33%", date: { pickerAppearance: "dayAndTime" } } },
                { name: "pausedAt", type: "date", admin: { readOnly: true, width: "33%", date: { pickerAppearance: "dayAndTime" } } },
                { name: "cancelledAt", type: "date", admin: { readOnly: true, width: "33%", date: { pickerAppearance: "dayAndTime" } } },
              ],
            },
            {
              type: "row",
              fields: [
                { name: "lastActivityAt", type: "date", label: "Last activity of the customer", admin: { readOnly: true, width: "50%", date: { pickerAppearance: "dayAndTime" } } },
                { name: "needsConfirmation", type: "checkbox", label: "Waiting for the customer to confirm", admin: { readOnly: true, width: "50%" } },
              ],
            },
            {
              name: "consent",
              type: "group",
              label: "Consent given at checkout",
              admin: { readOnly: true },
              fields: [
                { name: "text", type: "textarea", label: "Text shown" },
                {
                  type: "row",
                  fields: [
                    { name: "acceptedAt", type: "date", label: "Accepted", admin: { width: "33%", date: { pickerAppearance: "dayAndTime" } } },
                    { name: "ip", type: "text", label: "IP address", admin: { width: "33%" } },
                    { name: "locale", type: "text", label: "Language", admin: { width: "33%" } },
                  ],
                },
                { name: "userAgent", type: "text", label: "Browser" },
              ],
            },
            { name: "firstOrder", type: "relationship", relationTo: "orders", admin: { readOnly: true } },
            { name: "orders", type: "relationship", relationTo: "orders", hasMany: true, label: "Paid renewals", admin: { readOnly: true } },
            {
              name: "reminders",
              type: "array",
              label: "Reminders sent",
              admin: { readOnly: true, initCollapsed: true },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "sentAt", type: "date", admin: { width: "50%", date: { pickerAppearance: "dayAndTime" } } },
                    { name: "forDate", type: "date", label: "For the renewal of", admin: { width: "50%" } },
                  ],
                },
              ],
            },
            {
              name: "events",
              type: "array",
              label: "Changes",
              admin: { readOnly: true, initCollapsed: true },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "at", type: "date", admin: { width: "25%", date: { pickerAppearance: "dayAndTime" } } },
                    { name: "by", type: "select", options: ["customer", "shop", "system"], admin: { width: "25%" } },
                    { name: "action", type: "text", admin: { width: "50%" } },
                  ],
                },
                { name: "note", type: "text" },
              ],
            },
          ],
        },
      ],
    },
  ],
  endpoints: [
    // A signed-in customer's own subscriptions, and what they change on them (each handler checks who asks)
    { path: "/mine", method: "get", handler: mySubscriptions },
    { path: "/:id/action", method: "post", handler: customerAction },
    // The links in the emails, which work without signing in: the signed token is the permission
    { path: "/link", method: "get", handler: readLink },
    { path: "/link", method: "post", handler: useLink },
    // Renew what is due now: an admin, or a scheduler sending SUBSCRIPTIONS_CRON_SECRET (the daily job does the same)
    { path: "/run", method: "post", handler: runNow },
    { path: "/:id/admin-action", method: "post", handler: withGuard(adminAction) },
  ],
};
