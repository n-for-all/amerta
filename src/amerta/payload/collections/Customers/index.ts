/**
 * @module Collections/Customers
 * @title Customers Collection
 * @description This module defines the collections related to the customers functionality in Amerta, including customer details, authentication, and related handlers.
 */

import { type CollectionConfig } from "payload";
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
  access: {
    read: adminsAndCustomer,
    create: anyone,
    update: adminsAndCustomer,
    delete: admins,
  },
  fields: [
    {
      name: "name",
      type: "text",
      required: true,
    },
    {
      name: "description",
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
  access: {
    read: adminsAndCustomer,
    create: anyone,
    update: adminsAndCustomer,
    delete: admins,
  },
  fields: [
    {
      name: "name",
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
            const decoded = jwt.verify(token, payload.secret) as { id: string };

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
    {
      type: "row",
      fields: [
        {
          name: "firstName",
          type: "text",
        },
        {
          name: "lastName",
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
              type: "text",
            },
          ],
        },
        {
          label: "Contact Email (guest checkout email)",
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
          label: "Addresses",
          type: "array",
          interfaceName: "Address",
          labels: {
            singular: "Address",
            plural: "Addresses",
          },
          fields: [addressField],
        },
      ],
    },
    {
      name: "groups",
      label: "Customer Groups",
      type: "relationship",
      relationTo: "customer-groups",
      hasMany: true,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "tags",
      label: "Customer Tags",
      type: "relationship",
      relationTo: "customer-tags",
      hasMany: true,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "orders",
      label: "Orders",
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
      label: "Guest Orders",
      type: "join",
      collection: "orders",
      on: "claimedBy",
      defaultSort: "-createdAt",
      defaultLimit: 10,
      admin: {
        defaultColumns: ["orderId", "createdAt", "orderedBy", "status", "isTest"],
        allowCreate: false,
        condition: (data) => data?.hasAccount !== "0",
        description: "Orders placed as a guest with this email. They stay on their guest record and show here once the customer has verified the email and signed in.",
      },
    },
    {
      name: "guestAccounts",
      label: "Guest Checkouts",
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
      label: "Metafields",
      type: "array",
      admin: {
        description: "Plugin metadata and custom attributes",
      },
      fields: [
        {
          name: "namespace",
          type: "text",
          required: true,
          admin: {
            description: "Namespace (e.g. LoyaltyCircle)",
          },
        },
        {
          name: "key",
          type: "text",
          required: true,
          admin: {
            description: "Metafield key (e.g. account)",
          },
        },
        {
          name: "value",
          type: "json",
          required: true,
          admin: {
            description: "JSON value",
          },
        },
      ],
    },
    {
      name: "createdAt",
      label: "Created At",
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
      label: "Test customer",
      type: "checkbox",
      defaultValue: false,
      access: {
        create: admins,
        update: admins,
      },
      admin: {
        position: "sidebar",
        description: "Orders by this customer are paid through the payment gateway's sandbox and marked as TEST. Everything else (emails, loyalty, stock, n8n, tracking) runs as a live order.",
      },
    },
    {
      name: "hasAccount",
      label: "Has Account",
      type: "select",
      admin: {
        position: "sidebar",
      },
      defaultValue: "1",
      options: [
        {
          label: "Yes",
          value: "1",
        },
        {
          label: "No",
          value: "0",
        },
      ],
    },
    {
      name: "parentAccount",
      label: "Linked Account",
      type: "relationship",
      relationTo: "customers",
      admin: {
        readOnly: true,
        position: "sidebar",
        condition: (data) => data?.hasAccount === "0",
        description: "The verified account with this guest's email. Set when that customer signs in.",
      },
    },
    {
      name: "lastLoginAt",
      label: "Last Login",
      type: "date",
      admin: {
        readOnly: true,
        position: "sidebar",
        date: { pickerAppearance: "dayAndTime" },
        description: "Empty if the customer has never signed in.",
      },
    },
    {
      name: "updatedAt",
      label: "Updated At",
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
      type: "text",
      admin: { hidden: true },
    },
    {
      name: "webauthnRegistrationChallengeCreatedAt",
      type: "date",
      admin: { hidden: true },
    },
    {
      name: "webauthnAuthenticationChallenge",
      type: "text",
      admin: { hidden: true },
    },
    {
      name: "webauthnAuthenticationChallengeCreatedAt",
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
