import { admins } from "@/amerta/access/admins";
import { at, L, S } from "@/amerta/i18n/admin";
/**
 * @module Collections/EmailTemplates
 * @title Email Templates Collection
 * @description This module defines the collections related to the email templates functionality in Amerta, including template content, categories, and notification settings.
 */

import { APIError, CollectionConfig } from "payload";

export const ADMIN_EMAILS = ["new_order", "cancelled_order", "failed_order", "new_account"] as const;

export const EMAIL_OPTIONS = [
  { label: L("emailType_new_order"), value: "new_order", for: "admin" },
  { label: L("emailType_cancelled_order"), value: "cancelled_order", for: "admin" },
  { label: L("emailType_customer_cancelled_order"), value: "customer_cancelled_order", for: "customer" },
  { label: L("emailType_failed_order"), value: "failed_order", for: "admin" },
  { label: L("emailType_customer_failed_order"), value: "customer_failed_order", for: "customer" },
  { label: L("emailType_customer_on_hold_order"), value: "customer_on_hold_order", for: "customer" },
  { label: L("emailType_customer_processing_order"), value: "customer_processing_order", for: "customer" },
  { label: L("emailType_customer_completed_order"), value: "customer_completed_order", for: "customer" },
  { label: L("emailType_customer_shipped_order"), value: "customer_shipped_order", for: "customer" },
  { label: L("emailType_customer_refunded_order"), value: "customer_refunded_order", for: "customer" },
  { label: L("emailType_customer_invoice"), value: "customer_invoice", for: "customer" },
  { label: L("emailType_new_account"), value: "new_account", for: "admin" },
  { label: L("emailType_customer_new_account"), value: "customer_new_account", for: "customer" },
  { label: L("emailType_customer_verify_email"), value: "customer_verify_email", for: "customer" },
  { label: L("emailType_customer_reset_password"), value: "customer_reset_password", for: "customer" },
  { label: L("emailType_customer_login_code"), value: "customer_login_code", for: "customer" },
  { label: L("emailType_customer_abandoned_order"), value: "customer_abandoned_order", for: "customer" },
  { label: L("emailType_customer_abandoned_cart"), value: "customer_abandoned_cart", for: "customer" },
] as const;

export const CUSTOMER_EMAILS = EMAIL_OPTIONS.filter((option) => !option.for || option.for !== "admin").map((option) => option.value);

export const EmailTemplates: CollectionConfig = {
  slug: "email-templates",
  admin: {
    useAsTitle: "type",

    defaultColumns: ["type", "category", "enabled"],
    group: "Ecommerce",
    description: S("emailTemplates_description"),
    pagination: {
      defaultLimit: 50,
      limits: [50, 100],
    },
  },
  access: {
    // Administrators only, for reading too: the store's own code renders emails with the local API, which does not ask
    read: admins,
    create: admins,
    update: admins,
    delete: admins,
  },
  hooks: {
    // Signing in with an email code needs this template, so it always stays in the list (it can be changed, not removed)
    beforeDelete: [
      async ({ req, id }) => {
        const doc = await req.payload.findByID({ collection: "email-templates", id, depth: 0, req }).catch(() => null);
        if ((doc as any)?.type === "customer_login_code") throw new APIError(at("emailTemplates_loginCodeKept", null, req), 400, undefined, true);
      },
    ],
  },
  fields: [
    {
      name: "body",
      type: "code",
      label: L("emailTemplates_body"),
      required: true,
      admin: {
        language: "html",
        components: {
          Field: "@/amerta/components/EmailTemplate/index#EmailBuilder",
        },
      },
    },
    {
      name: "category",
      type: "text",
      virtual: true,
      admin: {
        hidden: true,
      },
      hooks: {
        afterRead: [
          ({ data, req }) => {
            if (!data?.type) return "";

            const adminTypes = ADMIN_EMAILS;

            if (adminTypes.includes(data.type)) return at("emailTemplates_categoryAdmin", null, req);

            return at("emailTemplates_categoryCustomer", null, req);
          },
        ],
      },
    },
    {
      name: "enabled",
      type: "checkbox",
      label: L("emailTemplates_enabled"),
      defaultValue: true,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "type",
      type: "select",
      required: true,
      unique: true,
      label: L("emailTemplates_type"),
      admin: {
        position: "sidebar",
        description: L("emailTemplates_typeDescription"),
      },
      validate: async (value, { id, req }: { id?: string | number; req: any }) => {
        if (!value) return true;
        const existingDocs = await req.payload.find({
          collection: "email-templates",
          where: {
            type: { equals: value },

            id: { not_equals: id },
          },
          limit: 1,
        });

        if (existingDocs.totalDocs > 0) {
          return at("emailTemplates_typeInUse", null, req);
        }

        return true;
      },
      options: [...EMAIL_OPTIONS],
    },
    {
      name: "subject",
      type: "textarea",
      required: true,
      localized: true,
      label: L("emailTemplates_subject"),
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "staffRecipients",
      type: "relationship",
      relationTo: "users",
      hasMany: true,
      label: L("emailTemplates_staffRecipients"),
      admin: {
        position: "sidebar",
        description: L("emailTemplates_staffRecipientsDescription"),
        condition: (data, siblingData) => {
          const adminTypes = ["new_order", "cancelled_order", "failed_order", "new_account"];
          return adminTypes.includes(siblingData.type);
        },
      },
    },
    {
      name: "bccAddress",
      type: "text",
      label: L("emailTemplates_bcc"),
      admin: {
        position: "sidebar",
        placeholder: "archive@store.com",
        description: L("emailTemplates_bccDescription"),
        condition: (data, siblingData) => {
          const internalOnly = ["new_order", "cancelled_order"];
          return !internalOnly.includes(siblingData.type);
        },
      },
    },
  ],
};
