/**
 * @module Collections/PaymentMethods/Handlers
 * @title Get Payment Methods
 * @description This module defines the handler for fetching payment methods in the Payment Methods collection in Amerta, including settings, confirmation, and execution of payment actions.
 */

import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";

const sendUncachedResponse = (status: number, body: any) => {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
};

/**
 * Gateway settings that must never reach a browser: secret/API keys and webhook secrets.
 * Publishable keys, test-mode flags and COD instructions stay (the checkout needs them).
 */
const SECRET_SETTING = /(secret|apikey|webhook)/i;

export function stripPaymentSecrets<T extends Record<string, any>>(doc: T): T {
  if (!doc || typeof doc !== "object") return doc;
  const clean: Record<string, any> = { ...doc };
  for (const [key, value] of Object.entries(clean)) {
    if (key.endsWith("Settings") && value && typeof value === "object") {
      clean[key] = Object.fromEntries(Object.entries(value).filter(([name]) => !SECRET_SETTING.test(name)));
    }
  }
  return clean as T;
}

/** Never for a browser, wherever they sit in a document: keys, secrets, passwords, sign-in data */
const NOT_FOR_BROWSER = /secret|api_?key|webhook|password|^hash$|^salt$|token|passkey|webauthn|challenge|^sessions$|loginAttempts|lockUntil/i;

/** All a shop page needs of a customer record */
const CUSTOMER_FOR_BROWSER = ["id", "email", "contact_email", "hasAccount", "firstName", "lastName"];

/**
 * A copy of a document that is safe to hand to a client component (everything passed to one is written into the
 * page's source). The local API returns documents whole, with gateway keys on a populated payment method and the
 * whole customer on an order or cart, so anything read with it goes through here before it leaves the server:
 * secret-named fields are dropped at any depth, and a populated customer is cut down to its name and emails.
 */
export function forBrowser<T>(value: T): T {
  const walk = (item: any): any => {
    if (Array.isArray(item)) return item.map(walk);
    if (!item || typeof item !== "object" || item instanceof Date) return item;
    const isCustomer = "hasAccount" in item && "email" in item;
    const clean: Record<string, any> = {};
    for (const [key, inner] of Object.entries(item)) {
      if (NOT_FOR_BROWSER.test(key)) continue;
      if (isCustomer && !CUSTOMER_FOR_BROWSER.includes(key)) continue;
      clean[key] = walk(inner);
    }
    return clean;
  };
  return walk(value);
}

export const getPaymentMethods = async (req) => {
  const { payload } = req;
  try {
    const salesChannel = await getSalesChannel();
    if (!salesChannel) {
      return sendUncachedResponse(400, {
        success: false,
        error: "Sales channel not found",
      });
    }
    const response = await payload.find({
      collection: "payment-method",
      where: {
        active: {
          equals: true,
        },
        salesChannels: {
          equals: salesChannel.id || "",
        },
      },
      limit: 100,
      sort: ["order"],
    });

    return sendUncachedResponse(200, {
      success: true,
      data: response.docs.map((doc) => stripPaymentSecrets(doc)),
    });
  } catch (error) {
    console.error("Error fetching payment methods:", error);
    return sendUncachedResponse(500, {
      success: false,
      error: "Failed to fetch active payment methods",
    });
  }
};
