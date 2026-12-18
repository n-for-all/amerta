/**
 * Payment Types and Interfaces Module
 * 
 * This module defines the core types and interfaces used throughout the payment system.
 * It provides type definitions for payment results, adapters, and payment gateway integration.
 * 
 * @module Payments/Types
 */

import { Order, PaymentMethod } from "@/payload-types";

/** Server-decided context passed to gateway actions. */
export type PaymentContext = { isTest: boolean };

/**
 * Represents the result of a payment operation.
 * 
 * The result can have one of three states:
 * - `success`: Payment completed successfully with a transaction ID
 * - `redirect`: Payment requires user redirect to an external URL (e.g., for authentication)
 * - `pending`: Payment is pending confirmation with an optional session ID
 * 
 * @example
 * // Successful payment
 * const result: PaymentResult = {
 *   status: "success",
 *   transactionId: "txn_123456"
 * };
 * 
 * @example
 * // Redirect required
 * const result: PaymentResult = {
 *   status: "redirect",
 *   url: "https://payment-gateway.com/pay",
 *   sessionId: "sess_789"
 * };
 */
export type PaymentResult =
  | {
      status: "success";
      transactionId: string;
    }
  | {
      status: "redirect";
      url: string;
      sessionId?: string;
    }
  | {
      status: "pending";
      message: string;
      transactionId: string;
    };

/**
 * Payment Adapter Interface
 * 
 * Defines the contract for payment gateway adapters. Each payment provider
 * (Stripe, PayPal, etc.) must implement this interface to integrate with the system.
 * 
 * @interface PaymentAdapter
 * 
 * @property {string} slug - Unique identifier for the payment adapter (e.g., "stripe", "paypal")
 * @property {string} label - Human-readable name of the payment provider
 * 
 * @property {Field[]} settingsFields - Dynamic form fields for payment provider configuration
 * 
 * @property {Function} onSaveSettings - Callback when payment settings are saved
 * @property {Function} executeAction - Execute a payment action (charge, refund, etc.)
 * @property {Function} confirm - Confirm payment after customer submission
 * @property {Function} [handleWebhook] - Optional webhook handler for payment notifications
 * @property {Function} [callback] - Optional server-side callback for payment gateway confirmations
 * 
 * @example
 * // Implementing a payment adapter
 * const stripeAdapter: PaymentAdapter = {
 *   slug: "stripe",
 *   label: "Stripe",
 *   settingsFields: [...],
 *   onSaveSettings: async (args) => { ... },
 *   executeAction: async (action, data, method) => { ... },
 *   confirm: async (amount, currency, orderNumber, redirectUrl, locale, order) => { ... }
 * };
 */
export interface PaymentAdapter {
  slug: string;
  label: string;

  settingsFields: Field[];

  /**
   * Called when payment settings are saved in the admin panel.
   * Use this to validate and process payment method configuration.
   * 
   * @param args.data - The payment method data being saved
   * @param args.operation - The database operation (create or update)
   * @param args.originalDoc - The original document (for updates)
   * @param args.req - The Payload request object
   * @returns Promise resolving to any processed data
   */
  onSaveSettings: (args: { data: Partial<PaymentMethod>; operation: CreateOrUpdateOperation; originalDoc?: T; req: PayloadRequest }) => Promise<any>;

  /**
   * Execute a payment action on the payment gateway.
   * 
   * @param actionName - The action to perform (e.g., "charge", "authorize", "refund")
   * @param actionData - Data for the action including amount and optional currency code
   * @param method - The payment method configuration
   * @returns Promise resolving to the action result
   */
  /**
   * `context.isTest` is decided server-side (order.isTest, or the logged-in test customer before
   * the order exists). Gateways that support test mode must use their sandbox/test credentials when it is true.
   */
  executeAction: (actionName: string, actionData: { amount: number; currencyCode?: string; [key: string]: any }, method: PaymentMethod, context?: PaymentContext) => Promise<any>;

  /**
   * Test orders (placed by a "Test customer") are only allowed on gateways that return true here,
   * i.e. sandbox/test credentials are configured, or no real money moves (e.g. COD).
   * Gateways without this method cannot be used for test orders.
   */
  isTestModeConfigured?: (method: PaymentMethod) => boolean;

  /**
   * Confirm a payment after the customer submits payment details.
   * Called after the customer completes payment on the frontend.
   * 
   * @param amount - The payment amount in the smallest currency unit (e.g., cents)
   * @param currency - The currency code (e.g., "USD", "EUR")
   * @param orderNumber - The order number for reference
   * @param redirectUrl - The URL to redirect to after payment
   * @param locale - The customer's locale
   * @param order - The complete order object
   * @returns Promise with success status and redirect URL
   */
  confirm: (
    amount: number,
    currency: Currency,
    orderNumber: string,
    redirectUrl: string,
    locale: string,
    order: Order,
  ) => Promise<{
    success: boolean;
    redirectUrl: string;
  }>;

  /**
   * Optional webhook handler for payment notifications.
   * Called when the payment gateway sends webhook events to the server.
   * 
   * @param req - The Payload request object containing webhook data
   * @returns Promise resolving to an HTTP response
   */
  handleWebhook?: (req: PayloadRequest) => Promise<Response>;

  /**
   * Optional server-side callback for payment gateway confirmations.
   * URL to redirect to /api/payments/action/:locale/:orderId/callback
   * 
   * 
   * This callback is called after the payment process completes and the gateway
   * sends a server-side confirmation. It differs from the `confirm` method in that:
   * - `confirm`: Called immediately after customer submission, before payment verification
   * - `callback`: Called when the gateway confirms payment success/failure server-side
   * 
   * Use this to update the order/payment status based on final gateway confirmation.
   * This is essential for payment gateways like Stripe and Mamo that provide
   * asynchronous payment confirmation.
   * 
   * @param req - The Payload request object
   * @param order - The order being paid
   * @returns Promise resolving to callback result
   * 
   * @example
   * callback: async (req, order) => {
   *   const paymentStatus = await stripe.retrievePaymentIntent(order.paymentIntentId);
   *   if (paymentStatus.status === "succeeded") {
   *     await updateOrderStatus(order.id, "paid");
   *   }
   * }
   */
  callback?: (req: PayloadRequest, order: Order) => Promise<any>;

  /**
   * Optional: asks the gateway what happened to an order's payment (admin "Check payment" button).
   * Read-only on the gateway side; if it reports `paid`, the endpoint records the payment on the order.
   */
  lookupPayment?: (order: Order, method: PaymentMethod) => Promise<PaymentLookup>;

  /*
   * Subscriptions. The shop renews subscriptions itself; a gateway only has to charge the card the customer saved
   * with it. Only the provider's references to that card are kept by the shop, never card details.
   * A gateway without these can still take subscriptions when the shop lets customers pay each renewal by link.
   */

  /** True when this method can charge a saved card without the customer (needed for automatic renewals) */
  canChargeSaved?: (method: PaymentMethod) => boolean;

  /**
   * After a subscription order was paid: the provider's references to the card the customer saved while paying.
   * `raw` is what the gateway answered for that payment (what was kept on the payment record).
   */
  getSavedPayment?: (args: { order: Order; raw: any; method: PaymentMethod; transactionId: string }) => Promise<SavedPaymentRef | null>;

  /** Charges a saved card for a renewal order, without the customer being there */
  chargeSaved?: (args: SavedChargeArgs) => Promise<SavedChargeResult>;

  /** Removes a saved card at the provider (when a subscription is cancelled), where its API allows */
  deleteSaved?: (args: { saved: SavedPaymentRef; method: PaymentMethod; isTest: boolean }) => Promise<void>;

  /**
   * Changing the card of a subscription on the spot: `startCardUpdate` gives the storefront what its card form
   * needs, `finishCardUpdate` checks the result with the provider and gives the new card's references.
   * Without them, a new card is taken at the next renewal, paid by link.
   */
  startCardUpdate?: (args: { saved: SavedPaymentRef; method: PaymentMethod; isTest: boolean; email?: string | null }) => Promise<{ clientSecret: string; publishableKey?: string | null }>;
  finishCardUpdate?: (args: { saved: SavedPaymentRef; method: PaymentMethod; isTest: boolean; reference: string }) => Promise<SavedPaymentRef>;
}

/** The provider's references to a card a customer saved with it */
export interface SavedPaymentRef {
  provider: string;
  /** The provider's customer, where it has one (Stripe cus_…) */
  customerRef?: string | null;
  /** The saved card itself (Stripe pm_…, Mamo card_id) */
  methodRef: string;
  /** For people, e.g. "visa •••• 4242" */
  label?: string | null;
  testMode?: boolean;
}

export interface SavedChargeArgs {
  saved: SavedPaymentRef;
  method: PaymentMethod;
  /** Main units, e.g. 120.00, in `currencyCode` */
  amount: number;
  currencyCode: string;
  order: Order;
  subscriptionId: string;
  isTest: boolean;
}

/**
 * paid: the money is taken · requires_action: the bank wants the customer to approve it (3-D Secure), so they get a link
 * failed: declined; tried again later
 */
export type SavedChargeResult =
  | { status: "paid"; transactionId: string; amount: number; currencyCode: string; raw: any }
  | { status: "requires_action"; transactionId?: string | null; message: string; raw?: any }
  | { status: "failed"; message: string; raw?: any };

/** One payment attempt as reported by the gateway */
export interface PaymentAttempt {
  id: string;
  status: string;
  amount: number; // main units, e.g. 150.00
  currencyCode: string;
  date: string | null;
  /** Why the gateway declined it, in the gateway's words */
  error?: string | null;
  card?: string | null;
}

export interface PaymentLookup {
  /**
   * paid: money captured · failed: every attempt was declined · processing: still being confirmed
   * abandoned: payment page created but nothing submitted · not_started: the customer never reached payment
   */
  state: "paid" | "failed" | "processing" | "abandoned" | "not_started";
  summary: string;
  testMode: boolean;
  attempts: PaymentAttempt[];
  /** Link the customer can use to finish paying (where the gateway has one) */
  paymentUrl?: string | null;
  /** Set when state is "paid" */
  paid?: { transactionId: string; amount: number; currencyCode: string; raw: any } | null;
}
