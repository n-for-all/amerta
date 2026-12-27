/**
 * @module Payments/Functions
 * @title Get Payment Adapters
 * @description This module provides utility functions related to payment adapters, including retrieving available payment adapters and fetching a specific adapter by its slug. It serves as a central point for managing payment gateway integrations within the Amerta application.
 */

import { StripeAdapter } from "./gateway/stripe";
import { CODAdapter } from "./gateway/cod";
import { PaymentAdapter } from "./types";
import { MamoPayAdapter } from "./gateway/mamo";


/**
 * List of available payment adapters in the system.
 * Each adapter implements the {@link PaymentAdapter} interface and represents a different payment gateway integration.
 */
export const PAYMENT_ADAPTERS: PaymentAdapter[] = [StripeAdapter, CODAdapter, MamoPayAdapter];

/**
 * Gets a payment adapter by its slug.
 *
 * @param slug - The unique identifier for the payment adapter (e.g., "stripe", "cod")
 * @returns The payment adapter matching the provided slug, or undefined if not found
 */
export const getPaymentAdapter = (slug: string): PaymentAdapter | undefined => PAYMENT_ADAPTERS.find((a) => a.slug === slug);

/**
 * Decides whether a payment runs in test mode. Server-side only — never trust the client:
 * - once the order exists: its `isTest` flag (set at creation from the customer)
 * - before that (e.g. Stripe loading its Payment Element on checkout): the logged-in customer's "Test customer" flag
 */
export const isTestPayment = (order?: { isTest?: boolean | null } | null, user?: any): boolean => {
  if (order) return !!order.isTest;
  return !!(user && user.collection === "customers" && user.isTestCustomer);
};

/**
 * Whether a payment covers the order: `paid` in the store's main currency, against the order's total (also in it).
 * Gateways are told the amount by the browser, or a shopper can pay a link they changed, so a confirmed payment
 * alone does not make an order paid. A little is allowed for rounding between currencies.
 */
export const coversOrder = (order: { total?: number | null } | null | undefined, paid: number): boolean => {
  const due = Number(order?.total) || 0;
  return Number.isFinite(paid) && paid + 0.05 + due * 0.005 >= due;
};
