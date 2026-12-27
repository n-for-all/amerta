/**
 * @module Collections/Customers
 * @title Customers Collection
 * @description This module defines the collections related to the customers functionality in Amerta, including customer details, authentication, and related handlers.
 */

import { type CollectionConfig } from "payload";

/** Signed in to the admin. Fields below that decide what a customer may see or get are set by staff only through
 *  /api (a customer editing their own account cannot); the shop's own code uses the local API, which does not ask. */
const staffOnly = ({ req }: { req: { user?: { collection?: string } | null } }) => isStaff(req.user);
import { admins } from "../../access/admins";
import { anyone } from "../../access/anyone";
import adminsAndCustomer from "./access/adminsAndCustomer";
import { phoneField } from "../../fields/phoneField";
import { addressField } from "@/amerta/fields/addressField";
import { getURL } from "@/amerta/utilities/getURL";
import { generateVerificationEmail } from "@/amerta/utilities/emails/generateVerificationEmail";
import { generatePasswordResetEmail } from "@/amerta/utilities/emails/generatePasswordResetEmail";
import { sendNewAccountEmail } from "@/amerta/utilities/emails/sendNewAccountEmail";
import { verifyEmail } from "./handlers/verify-email";
import { stopRemindersHandler } from "@/amerta/collections/CronJobs/abandoned";
import { getOrders } from "./handlers/get-orders";
import { getMeHandler } from "./handlers/get-me";
import registerOptions from "./handlers/webauthn/register-options";
import registerVerify from "./handlers/webauthn/register-verify";
import authOptions from "./handlers/webauthn/auth-options";
import authVerify from "./handlers/webauthn/auth-verify";
import { deletePasskeyHandler, listPasskeysHandler } from "./handlers/webauthn/passkeys";
import { afterCustomerSignIn, sendLoginCode, verifyLoginCode } from "./handlers/login-code";
import { completePhoneAccount, sendPhoneCode, verifyPhoneCode } from "./handlers/phone-code";
import jwt from "jsonwebtoken";
import { parse } from "cookie";
import { cookies } from "next/headers";
import { CUSTOMER_AUTH_TOKEN } from "@/amerta/constants";
import { processAppCustomerHooks } from "@/amerta/apps/appHooks";

import { L } from "@/amerta/i18n/admin";
import { isStaff } from "@/amerta/access/checkRole";
const cookieOptions = {
  path: "/",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  maxAge: 60 * 60 * 24 * 7, // 1 week
};

const CustomerTags: CollectionConfig = {
  slug: "customer-tags",
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name"],
    group: "Ecommerce",
    hidden: true,
  },
  // Staff only: anyone could add one through /api. Staff give them to customers; cart rules and coupons use them.
  access: {
    read: staffOnly,
    create: staffOnly,
    update: staffOnly,
    delete: admins,
  },
  fields: [
    {
      name: "name",
      label: L("cron_name"),
      type: "text",
      required: true,
    },
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "textarea",
    },
  ],
};
const CustomerGroups: CollectionConfig = {
  slug: "customer-groups",
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name"],
    group: "Ecommerce",
    hidden: true,
  },
  // Staff only: anyone could add one through /api. Staff give them to customers; cart rules and coupons use them.
  access: {
    read: staffOnly,
    create: staffOnly,
    update: staffOnly,
    delete: admins,
  },
  fields: [
    {
      name: "name",
      label: L("cron_name"),
      type: "text",
    },
  ],
};
const Customers: CollectionConfig = {
  slug: "customers",
  // The admin's quick search finds a customer by name as well as email
  custom: { search: { fields: ["firstName", "lastName", "contact_email"], detail: ["firstName", "lastName"], order: 3 } },
  admin: {
    useAsTitle: "email",
    defaultColumns: ["firstName", "lastName", "email"],
  },
  auth: {
    // disableLocalStrategy: true,
    strategies: [
      {
        name: "amerta-customer-strategy",
        authenticate: async ({ payload, headers }) => {
          const cookies = parse(headers.get("cookie") || "");
          const token = cookies[CUSTOMER_AUTH_TOKEN];
          if (!token) return { user: null };

          try {
            const decoded = jwt.verify(token, payload.secret) as { id: string; collection?: string };
            // Only a customer's own token: other tokens signed with the same secret (staff) carry another collection's ids
            if (decoded.collection !== "customers") return { user: null };

            const user = await payload.findByID({
              collection: "customers",
              id: decoded.id,
              depth: 0,
            });

            if (user) {
              return {
                user: {
                  ...user,
                  collection: "customers",
                  _strategy: "amerta-customer-strategy",
                },
              };
            }
          } catch (err) {
            return { user: null };
          }

          return { user: null };
        },
      },
    ],
    cookies: {
      secure: process.env.NODE_ENV === "production",
    },
    verify: {
      generateEmailHTML: async ({ token, user, req }) => {
        const defaultLocale =
          (req.payload.config.localization as { defaultLocale: string })
            ?.defaultLocale || "en";

        const locale = req.locale || defaultLocale;
        const url = getURL(`/verify-email?token=${token}`, locale);
        const template = await generateVerificationEmail(user, url);

        return template.html;
      },
      generateEmailSubject: async ({ token, user, req }) => {
        const defaultLocale =
          (req.payload.config.localization as { defaultLocale: string })
            ?.defaultLocale || "en";

        const locale = req.locale || defaultLocale;
        const url = getURL(`/verify-email?token=${token}`, locale);
        const template = await generateVerificationEmail(user, url);

        return template.subject;
      },
    },
    forgotPassword: {
      generateEmailHTML: async ({ token, user, req } = {}) => {
        if (!token || !user || !req) {
          return "<h1>Error</h1><p>Invalid password reset request.</p>";
        }

        const defaultLocale =
          (req.payload.config.localization as { defaultLocale: string })
            ?.defaultLocale || "en";

        const locale = req.locale || defaultLocale;
        const resetPasswordUrl = getURL(
          `/reset-password?token=${token}`,
          locale,
        );
        const template = await generatePasswordResetEmail(
          user,
          resetPasswordUrl,
        );

        return template.html;
      },
      generateEmailSubject: async ({ token, user, req } = {}) => {
        if (!token || !user || !req) {
          return "<h1>Error</h1><p>Invalid password reset request.</p>";
        }

        const defaultLocale =
          (req.payload.config.localization as { defaultLocale: string })
            ?.defaultLocale || "en";

        const locale = req.locale || defaultLocale;
        const resetPasswordUrl = getURL(
          `/reset-password?token=${token}`,
          locale,
        );
        const template = await generatePasswordResetEmail(
          user,
          resetPasswordUrl,
        );
        return template.subject;
      },
    },
  },
  hooks: {
    beforeChange: [
      // A customer who changes their email address has to verify the new one: being verified for one address
      // must not carry over to another (guest orders follow a verified address)
      ({ data, originalDoc, operation, req }) => {
        if (operation !== "update" || isStaff(req.user) || !data?.email || !originalDoc?.email) return data;
        if (String(data.email).trim().toLowerCase() !== String(originalDoc.email).trim().toLowerCase()) data._verified = false;
        return data;
      },
    ],
    afterLogin: [
      async ({ user, token, req }) => {
        const cookieStore = await cookies();
        cookieStore.set(CUSTOMER_AUTH_TOKEN, token, cookieOptions);
        await afterCustomerSignIn(req.payload, user);
        return {
          ...user,
          verified: user._verified || false,
          loginTime: new Date().toISOString(),
        };
      },
    ],
    afterChange: [
      async ({ doc, operation, req }) => {
        //! don't send email if an admin is creating the user
        if (operation !== "create" || req.user || doc.hasAccount != "1")
          return doc;

        await sendNewAccountEmail(doc);
        return doc;
      },
      processAppCustomerHooks,
    ],
    afterLogout: [
      async () => {
        const cookieStore = await cookies();
        cookieStore.set(CUSTOMER_AUTH_TOKEN, "", {
          path: "/",
          maxAge: 0,
        });
      },
    ],
  },
  access: {
    read: adminsAndCustomer,
    create: anyone,
    update: adminsAndCustomer,
    delete: admins,
    admin: () => {
      return false;
    },
  },
  fields: [
    // Payload's own "email verified" flag, which by default anyone signed in may set, the customer on themselves
    // included. Guest orders are linked to a verified account, so only staff may set it through /api; the shop's
    // own code (verification link, email and phone codes) uses the local API, which does not ask.
    {
      name: "_verified",
      type: "checkbox",
      access: { create: staffOnly, update: staffOnly },
    },
    {
      type: "row",
      fields: [
        {
          name: "firstName",
          label: L("label_firstName"),
          type: "text",
        },
        {
          name: "lastName",
          label: L("label_lastName"),
          type: "text",
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "displayName",
              label: L("label_displayName"),
              type: "text",
            },
          ],
        },
        {
          label: L("customers_contactEmailGuestCheckoutEmail"),
          name: "contact_email",
          type: "email",
          required: false,
        },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "email",
          label: L("label_email"),
          type: "email",
          required: true,
        },
        phoneField,
      ],
    },
    {
      label: false,
      name: "address",
      type: "group",
      fields: [
        {
          name: "items",
          label: L("label_addresses"),
          type: "array",
          interfaceName: "Address",
          labels: {
            singular: L("label_address"),
            plural: L("label_addresses"),
          },
          fields: [addressField],
        },
      ],
    },
    {
      name: "groups",
      access: { create: staffOnly, update: staffOnly },
      label: L("collection_customerGroups"),
      type: "relationship",
      relationTo: "customer-groups",
      hasMany: true,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "tags",
      access: { create: staffOnly, update: staffOnly },
      label: L("collection_customerTags"),
      type: "relationship",
      relationTo: "customer-tags",
      hasMany: true,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "orders",
      label: L("customers_orders"),
      type: "join",
      collection: "orders",
      on: "orderedBy",
      defaultSort: "-createdAt",
      defaultLimit: 10,
      admin: {
        defaultColumns: ["orderId", "createdAt", "status", "isTest"],
        allowCreate: false,
      },
    },
    {
      // Guest checkouts made with this account's email, claimed once the email is verified and they sign in
      name: "claimedOrders",
      label: L("customers_guestOrders"),
      type: "join",
      collection: "orders",
      on: "claimedBy",
      defaultSort: "-createdAt",
      defaultLimit: 10,
      admin: {
        defaultColumns: ["orderId", "createdAt", "orderedBy", "status", "isTest"],
        allowCreate: false,
        condition: (data) => data?.hasAccount !== "0",
        description: L("customers_guestOrdersDescription"),
      },
    },
    {
      name: "guestAccounts",
      label: L("customers_guestCheckouts"),
      type: "join",
      collection: "customers",
      on: "parentAccount",
      defaultSort: "-createdAt",
      defaultLimit: 10,
      admin: {
        defaultColumns: ["displayName", "contact_email", "createdAt"],
        allowCreate: false,
        condition: (data) => data?.hasAccount !== "0",
      },
    },
    {
      name: "metafields",
      access: { create: staffOnly, update: staffOnly },
      label: L("label_metafields"),
      type: "array",
      admin: {
        description: L("customers_pluginMetadataAndCustomAttributes"),
      },
      fields: [
        {
          name: "namespace",
          label: L("label_namespace"),
          type: "text",
          required: true,
          admin: {
            description: L("customers_namespaceEGLoyaltycircle"),
          },
        },
        {
          name: "key",
          label: L("label_key"),
          type: "text",
          required: true,
          admin: {
            description: L("customers_metafieldKeyEGAccount"),
          },
        },
        {
          name: "value",
          label: L("label_value"),
          type: "json",
          required: true,
          admin: {
            description: L("label_jsonValue"),
          },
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
      name: "isTestCustomer",
      label: L("label_testCustomer"),
      type: "checkbox",
      defaultValue: false,
      access: {
        create: admins,
        update: admins,
      },
      admin: {
        position: "sidebar",
        description: L("customers_ordersByThisCustomerArePaid"),
      },
    },
    {
      name: "hasAccount",
      access: { create: staffOnly, update: staffOnly },
      label: L("label_hasAccount"),
      type: "select",
      admin: {
        position: "sidebar",
      },
      defaultValue: "1",
      options: [
        {
          label: L("label_yes"),
          value: "1",
        },
        {
          label: L("label_no"),
          value: "0",
        },
      ],
    },
    {
      name: "remindersOptOut",
      label: L("reminders_optOut"),
      type: "checkbox",
      defaultValue: false,
      access: { update: admins },
      admin: {
        position: "sidebar",
        description: L("reminders_optOutDescription"),
      },
    },
    {
      name: "parentAccount",
      access: { create: staffOnly, update: staffOnly },
      label: L("customers_linkedAccount"),
      type: "relationship",
      relationTo: "customers",
      admin: {
        readOnly: true,
        position: "sidebar",
        condition: (data) => data?.hasAccount === "0",
        description: L("customers_linkedAccountDescription"),
      },
    },
    {
      name: "lastLoginAt",
      access: { create: staffOnly, update: staffOnly },
      label: L("customers_lastLogin"),
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
        date: { pickerAppearance: "dayAndTime" },
        description: L("customers_lastLoginDescription"),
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
    {
      name: "passkeys",
      access: { create: staffOnly, update: staffOnly },
      type: "array",
      admin: { hidden: true },
      fields: [
        { name: "credentialID", type: "text" },
        { name: "publicKey", type: "text" },
        { name: "counter", type: "number" },
        { name: "transports", type: "json" },
        { name: "name", type: "text" },
        { name: "createdAt", type: "date" },
        { name: "lastUsedAt", type: "date" },
      ],
    },
    {
      name: "webauthnRegistrationChallenge",
      access: { create: staffOnly, update: staffOnly },
      type: "text",
      admin: { hidden: true },
    },
    {
      name: "webauthnRegistrationChallengeCreatedAt",
      access: { create: staffOnly, update: staffOnly },
      type: "date",
      admin: { hidden: true },
    },
    {
      name: "webauthnAuthenticationChallenge",
      access: { create: staffOnly, update: staffOnly },
      type: "text",
      admin: { hidden: true },
    },
    {
      name: "webauthnAuthenticationChallengeCreatedAt",
      access: { create: staffOnly, update: staffOnly },
      type: "date",
      admin: { hidden: true },
    },
  ],
  endpoints: [
    {
      path: "/me",
      method: "get",
      handler: getMeHandler,
    },
    {
      // The Unsubscribe link in abandoned order and cart emails
      path: "/stop-reminders",
      method: "get",
      handler: stopRemindersHandler,
    },
    {
      path: "/verify",
      method: "post",
      handler: verifyEmail,
    },
    {
      path: "/orders",
      method: "get",
      handler: getOrders,
    },
    // Sign-in code by email
    {
      path: "/login-code/send",
      method: "post",
      handler: sendLoginCode,
    },
    {
      path: "/login-code/verify",
      method: "post",
      handler: verifyLoginCode,
    },
    // Sign-in code by WhatsApp or SMS, through the store's Twilio Verify
    {
      path: "/phone-code/send",
      method: "post",
      handler: sendPhoneCode,
    },
    {
      path: "/phone-code/verify",
      method: "post",
      handler: verifyPhoneCode,
    },
    {
      path: "/phone-code/complete",
      method: "post",
      handler: completePhoneAccount,
    },
    // WebAuthn / Passkey endpoints
    {
      path: "/webauthn/register/options",
      method: "post",
      handler: registerOptions,
    },
    {
      path: "/webauthn/register/verify",
      method: "post",
      handler: registerVerify,
    },
    {
      path: "/webauthn/authenticate/options",
      method: "post",
      handler: authOptions,
    },
    {
      path: "/webauthn/authenticate/verify",
      method: "post",
      handler: authVerify,
    },
    {
      path: "/webauthn/passkeys",
      method: "get",
      handler: listPasskeysHandler,
    },
    {
      path: "/webauthn/passkeys/:id",
      method: "delete",
      handler: deletePasskeyHandler,
    },
    {
      path: "/login",
      method: "post",
      handler: async (req) => {
        const { email, password } = req.json ? await req.json() : {};
        const result = await req.payload.login({
          collection: "customers",
          data: { email, password },
          req,
        });

        const token = result.token;
        if (!token) {
          return Response.json(
            { message: "Authentication failed" },
            { status: 401 },
          );
        }

        const cookieStore = await cookies();
        cookieStore.set(CUSTOMER_AUTH_TOKEN, token, cookieOptions);

        return Response.json({ user: result.user, token });
      },
    },
  ],
  timestamps: true,
};

export { Customers, CustomerGroups, CustomerTags };
