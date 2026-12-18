/**
 * @module Payments/MamoPay
 * @title Mamo Pay Payment Adapter
 * @description This adapter implements the {@link PaymentAdapter} interface to handle Mamo Pay payment processing.
 * It supports both live and sandbox environments with automatic webhook setup.
 *
 * ## Features
 * - Support for both Live and Sandbox (Test) modes
 * - Automatic webhook creation and management
 * - Multi-currency support with exchange rate conversion
 * - Duplicate transaction detection
 * - Secure payment verification via API callback
 * - Dynamic payment link generation
 *
 * ## Configuration
 * - **slug**: "mamo-pay"
 * - **label**: "Mamo Pay"
 * - **Settings**: API keys for both live and test modes, webhook ID storage
 *
 * ## API Integration
 * - Creates payment links via Mamo API
 * - Handles webhooks for charge completion
 * - Verifies transactions server-side before confirming payment
 * - Supports custom actions like dynamic payment link creation
 *
 */

import { PaymentAdapter } from "../types";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";
import { getExchangeRate } from "@/amerta/core/utilities/get-exchange-rate";
import { getCurrencyByCode } from "@/amerta/core/utilities/get-currency-by-code";
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency";
import { getOrderById } from "@/amerta/core/utilities/get-order-by-id";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import { saveOrderPayment } from "@/amerta/core/utilities/save-order-payment";
import { Customer, Order, PaymentMethod } from "@/payload-types";

/**
 * Mamo Pay Payment Adapter
 *
 * @remarks
 * This adapter implements the {@link PaymentAdapter} interface to handle Mamo Pay payment processing.
 * It supports both live and sandbox environments with automatic webhook setup.
 *
 * ## Features
 * - Support for both Live and Sandbox (Test) modes
 * - Automatic webhook creation and management
 * - Multi-currency support with exchange rate conversion
 * - Duplicate transaction detection
 * - Secure payment verification via API callback
 * - Dynamic payment link generation
 *
 * ## Configuration
 * - **slug**: "mamo-pay"
 * - **label**: "Mamo Pay"
 * - **Settings**: API keys for both live and test modes, webhook ID storage
 *
 * ## API Integration
 * - Creates payment links via Mamo API
 * - Handles webhooks for charge completion
 * - Verifies transactions server-side before confirming payment
 * - Supports custom actions like dynamic payment link creation
 *
 */
const MAMO_LIVE_URL = "https://business.mamopay.com/manage_api/v1";
const MAMO_SANDBOX_URL = "https://sandbox.dev.business.mamopay.com/manage_api/v1";

/**
 * Picks sandbox or live for a request. Sandbox when the global "Enable Sandbox Mode" is on,
 * or when the order itself is a test order (placed by a test customer) — so testers can
 * use the sandbox on a live store without affecting real customers.
 */
function getMamoEnv(settings: any, order?: { isTest?: boolean | null } | null) {
  const isTestMode = !!settings?.testMode || !!order?.isTest;
  return {
    isTestMode,
    apiKey: isTestMode ? settings?.testApiKey : settings?.liveApiKey,
    baseUrl: isTestMode ? MAMO_SANDBOX_URL : MAMO_LIVE_URL,
  };
}

/*
 * Subscriptions with Mamo. TO BE TESTED IN MAMO'S SANDBOX; card saving may need Mamo to enable it per merchant
 * account (recurring / merchant-initiated payments).
 * - A link for an order with subscription items is created with `save_card: "required"`, so Mamo keeps the card.
 * - After the payment, the charge (GET /charges/{id}) carries the saved card's `card_id`; only that id is kept.
 * - A renewal charges it with POST /payments { card_id, amount, currency }.
 */

/** True when an order needs its card saved for later: it has subscription items, or it renews a subscription */
const isSubscriptionOrder = (order?: Order | null) => !!order && (!!order.subscription || (order.items || []).some((item: any) => item.subscription?.every));

/** The saved card's id in a Mamo charge: its own field, or the first part of the payment method */
const cardIdOf = (charge: any): string | null => {
  if (!charge || typeof charge !== "object") return null;
  if (typeof charge.card_id === "string" && charge.card_id) return charge.card_id;
  const method = charge.payment_method;
  if (method && typeof method === "object" && typeof method.card_id === "string") return method.card_id;
  if (typeof method === "string" && method) return method.split(/[:|,\s]/)[0] || null;
  return null;
};

export const MamoPayAdapter: PaymentAdapter = {
  slug: "mamo-pay",
  label: "Mamo Pay",

  settingsFields: [
    {
      name: "liveApiKey",
      type: "text",
      label: "Live API Key"
    },
    {
      name: "testApiKey",
      type: "text",
      label: "Sandbox Test Key"
    },
    {
      name: "testMode",
      type: "checkbox",
      label: "Enable Sandbox Mode",
      defaultValue: false,
    },
    {
      name: "webhookId",
      type: "text",
      admin: {
        readOnly: true,
        hidden: true,
      },
    },
    {
      name: "testWebhookId",
      type: "text",
      admin: {
        readOnly: true,
        hidden: true,
      },
    },
  ],

  /**
   * Validates payment settings and creates webhook on save
   *
   * @param options - Configuration object containing the settings data
   * @param options.data - The payment settings to validate and process
   *
   * @returns The processed settings data with webhook ID if newly created
   *
   * @remarks
   * This method performs several important tasks:
   * 1. Determines whether to use live or sandbox API based on testMode setting
   * 2. Automatically creates a webhook on Mamo's platform if not already created
   * 3. Stores the webhook ID in settings to prevent duplicate webhook creation
   * 4. Handles webhook creation errors gracefully without blocking settings save
   *
   * @throws Does not throw errors, but logs them for webhook creation failures
   */
  async onSaveSettings({ data }) {
    const settings = data.mamoPaySettings;
    if (!settings) return data;

    const myWebhookUrl = `${getServerSideURL()}/api/payments/mamo-pay/webhook`;

    // Webhooks created before sandbox/live were tracked separately: if sandbox mode was on,
    // the stored webhookId belongs to the sandbox account.
    if (settings.testMode && settings.webhookId && !settings.testWebhookId) {
      settings.testWebhookId = settings.webhookId;
      settings.webhookId = null;
    }

    // Register the webhook on each Mamo environment that has a key (live + sandbox),
    // so both real orders and test orders get payment confirmations.
    const register = async (apiKey: string, baseUrl: string) => {
      try {
        const response = await fetch(`${baseUrl}/webhooks`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            url: myWebhookUrl,
            events: ["charge.succeeded", "charge.failed"],
            active: true,
            name: "Order Sync",
          }),
        });
        if (!response.ok) {
          // Don't block saving settings if the webhook can't be created
          console.error(`Failed to auto-create Mamo webhook (${baseUrl}):`, await response.text());
          return null;
        }
        const webhookData = await response.json();
        return webhookData?.id || null;
      } catch (error) {
        console.error(`Error creating Mamo webhook (${baseUrl}):`, error);
        return null;
      }
    };

    if (settings.liveApiKey && !settings.webhookId) {
      settings.webhookId = (await register(settings.liveApiKey, MAMO_LIVE_URL)) || settings.webhookId;
    }
    if (settings.testApiKey && !settings.testWebhookId) {
      settings.testWebhookId = (await register(settings.testApiKey, MAMO_SANDBOX_URL)) || settings.testWebhookId;
    }

    return data;
  },

  /**
   * Handles incoming webhooks from Mamo Pay
   *
   * @param req - The webhook request object containing payload and body data
   *
   * @returns Response object with status 200 on success, error status on failure
   *
   * @remarks
   * This method:
   * 1. Validates the webhook is for a registered Mamo payment method
   * 2. Parses and validates the webhook event payload
   * 3. Only processes "captured" status events (successful payments)
   * 4. Performs currency conversion from transaction currency to default store currency
   * 5. Detects and ignores duplicate transactions
   * 6. Saves the payment record to the database
   *
   * ## Webhook Events Handled
   * - `charge.succeeded` - Payment successfully captured
   * - `charge.failed` - Payment failed (ignored, handled separately)
   *
   * @throws Does not throw errors; returns appropriate HTTP error responses
   */
  async handleWebhook(req) {
    const payload = req.payload;

    // 1. Find the Mamo Pay configuration
    const salesChannel = await getSalesChannel();
    const paymentMethod = await payload.find({
      collection: "payment-method",
      where: { type: { equals: "mamo-pay" }, salesChannels: { equals: salesChannel?.id || "" } },
      limit: 1,
    });

    if (paymentMethod.totalDocs === 0) {
      return new Response("Mamo payment method not found", { status: 404 });
    }

    const method = paymentMethod.docs[0];
    const settings = method.mamoPaySettings;
    // Confirmations can come from the live or the sandbox environment (test orders)
    if (!settings?.liveApiKey && !settings?.testApiKey) {
      return new Response("Mamo API Key configuration missing", { status: 500 });
    }

    // 2. Parse the Incoming Webhook Data
    // Mamo sends a JSON body with the transaction details
    let event: any;
    try {
      event = await req.json();
    } catch (err) {
      console.error("Webhook Error: Invalid JSON", err);
      return new Response("Invalid JSON payload", { status: 400 });
    }

    // 3. Validate Event Type (Looking for 'captured')
    // Based on PHP code: if ( 'captured' === $payment_status )
    const status = event.status;
    const transactionId = event.id; // Mamo Transaction ID
    const customData = event.custom_data; // This is where we stored woo_orderid / orderId

    if (status !== "captured") {
      // We only care about successful captures for now
      return new Response(JSON.stringify({ received: true, status: "ignored" }), { status: 200 });
    }

    if (!customData?.orderId) {
      // A subscription renewal charged by the shop (POST /payments) carries no order: it is already recorded
      if (transactionId) {
        const known = await payload.find({ collection: "payments", where: { transactionId: { equals: transactionId } }, limit: 1, depth: 0 });
        if (known.totalDocs) return new Response(JSON.stringify({ received: true, message: "Duplicate" }), { status: 200 });
      }
      console.error("Webhook Error: Missing Order ID in Mamo custom_data", event);
      return new Response("Missing Order ID", { status: 400 });
    }

    const orderId = customData.orderId;

    // SECURITY: never trust the webhook body. Anyone can POST here, so confirm the charge
    // with Mamo's API (sandbox key for test orders, live key otherwise) and use Mamo's data.
    // Mamo's custom_data.orderId is our order number (e.g. "ORD-20261115-1051"); older links may
    // carry the database id. Resolve both.
    let order: any = null;
    try {
      const byNumber = await payload.find({ collection: "orders", where: { orderId: { equals: String(orderId) } }, limit: 1, depth: 0 });
      order = byNumber.docs[0] || (/^[a-f0-9]{24}$/i.test(String(orderId)) ? await getOrderById({ id: String(orderId) }) : null);
    } catch {
      order = null;
    }
    if (!order) {
      return new Response("Order not found", { status: 404 });
    }
    const env = getMamoEnv(settings, order);
    if (!env.apiKey || !transactionId) {
      return new Response("Cannot verify payment", { status: 400 });
    }

    let verified: any;
    try {
      const verifyRes = await fetch(`${env.baseUrl}/charges/${encodeURIComponent(transactionId)}`, {
        method: "GET",
        headers: { Authorization: `Bearer ${env.apiKey}`, "Content-Type": "application/json" },
      });
      if (!verifyRes.ok) {
        console.error(`Mamo Webhook: charge ${transactionId} could not be verified (${verifyRes.status})`);
        return new Response("Payment not verified", { status: 400 });
      }
      verified = await verifyRes.json();
    } catch (err) {
      console.error("Mamo Webhook: verification request failed", err);
      return new Response("Verification failed", { status: 502 });
    }

    const verifiedOrderId = verified?.custom_data?.orderId;
    const belongsToOrder = !verifiedOrderId || [order.orderId, order.id].map(String).includes(String(verifiedOrderId));
    if (verified?.status !== "captured" || !belongsToOrder) {
      console.error(`Mamo Webhook: charge ${transactionId} not captured or belongs to another order`, { status: verified?.status, verifiedOrderId });
      return new Response(JSON.stringify({ received: true, status: "not_verified" }), { status: 200 });
    }

    const amount = verified.amount ?? event.amount; // Mamo sends 10.50 (float), not 1050 (cents)
    const currencyCode = verified.amount_currency ?? verified.currency ?? event.amount_currency ?? event.currency;

    try {
      // 4. Currency Conversion & Store Logic
      const salesChannel = await getSalesChannel();
      const currencyDoc = await getCurrencyByCode(currencyCode, salesChannel!);

      if (!currencyDoc) {
        console.error("Webhook Error: Currency not found for code", currencyCode);
        return new Response("Currency Not Found", { status: 400 });
      }

      const defaultCurrency = getDefaultCurrency(salesChannel!);
      const exchangeRate = getExchangeRate(defaultCurrency, currencyDoc, salesChannel!);

      // Calculate amount in default currency
      // Note: Mamo amounts are usually floats already, unlike Stripe
      let finalAmount = amount / exchangeRate;
      finalAmount = Math.round(finalAmount * 100) / 100;

      // 5. Check for Duplicate Transaction
      const existingTx = await req.payload.find({
        collection: "payments",
        where: { transactionId: { equals: transactionId } },
      });

      if (existingTx.totalDocs > 0) {
        return new Response(JSON.stringify({ received: true, message: "Duplicate" }), { status: 200 });
      }

      await saveOrderPayment({
        orderId: order.id,
        transactionId: transactionId,
        gateway: "mamo-pay",
        status: "success",
        amount: finalAmount,
        currency: currencyDoc?.id,
        rawResponse: event,
        paymentMethodId: method.id,
      });
    } catch (dbError: any) {
      console.error("DB Error in Mamo Webhook", dbError);
      return new Response("DB Error", { status: 500 });
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  },

  /**
   * Handles post-payment callback from Mamo Pay
   *
   * @param req - The callback request object containing URL search parameters
   * @param order - The order object with payment details
   *
   * @returns Callback result object with success status
   *
   * @remarks
   * This method:
   * 1. Extracts transaction ID from URL parameters
   * 2. Performs server-side verification with Mamo API to prevent fraud
   * 3. Checks for "captured" status from the authoritative server response
   * 4. Saves payment confirmation to database
   * 5. Returns verification result to determine if order should be confirmed
   *
   * ## Security
   * - Does not trust client-side status data
   * - Verifies all transactions with Mamo's API before confirmation
   * - Fails safely if verification cannot be completed
   */
  async callback(req: any, order: any) {

    // 1. Extract Data from GET Request (URL Params)
    // We only trust the IDs here, NOT the status.
    const url = new URL(req.url); // Assuming this is passed from the handler
    const params = url.searchParams;

    // Mamo usually sends 'chargeUID' or 'transactionId'
    const transactionId = params.get("transactionId") || params.get("chargeUID");

    if (!transactionId) {
      console.error("Mamo Callback: Missing transaction ID");
      return { success: false };
    }

    // ------------------------------------------------------------
    // 2. SECURITY CHECK: Verify with Mamo API
    // ------------------------------------------------------------
    const paymentMethod = order.paymentMethod as PaymentMethod;
    // Assuming you store your API Key in the payment method settings or ENV
    const env = getMamoEnv(paymentMethod.mamoPaySettings, order);
    const apiKey = env.apiKey || (!env.isTestMode ? process.env.MAMO_API_KEY : undefined);
    const baseUrl = env.baseUrl;


    let isVerified = false;
    let gatewayResponse = {};

    try {
      const verifyRes = await fetch(`${baseUrl}/charges/${transactionId}`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
      });

      if (!verifyRes.ok) {
        throw new Error(`Failed to verify charge: ${verifyRes.statusText}`);
      }

      const verifyData = await verifyRes.json();
      gatewayResponse = verifyData;

      // CHECK THE REAL STATUS FROM THE SERVER RESPONSE
      // Mamo's API returns the authoritative status here
      if (verifyData.status === "captured") {
        isVerified = true;
      } else {
        console.error(`Mamo Verification Failed. Expected 'captured', got '${verifyData.status}'`);
      }
    } catch (error) {
      console.error("Mamo Verification Error:", error);
      return { success: false }; // Fail safe
    }

    await saveOrderPayment({
      transactionId: transactionId,
      gateway: (order.paymentMethod as PaymentMethod).type,
      amount: order.customerTotal || 0,
      currency: order.customerCurrency,
      status: isVerified ? "success": "failed",
      orderId: order.id,
      rawResponse: gatewayResponse,
      paymentMethodId: (order.paymentMethod as PaymentMethod).id,
    });

    return { success: isVerified };
  },

  /**
   * Initiates a Mamo Pay payment link creation
   *
   * @param orderAmount - The total amount to be paid
   * @param orderCurrency - The currency code (e.g., "USD")
   * @param orderId - The order identifier
   * @param redirectUrl - URL to redirect user after payment (not used for Mamo)
   * @param locale - The user's locale/language
   * @param order - The complete order object with billing and customer details
   *
   * @returns Payment confirmation object with payment URL for redirect
   *
   * @throws Error if API key is missing from payment method settings
   *
   * @remarks
   * This method:
   * 1. Retrieves API key based on test/live mode configuration
   * 2. Extracts customer and billing information from order
   * 3. Creates a payment link via Mamo API
   * 4. Returns the payment URL for user redirect
   * 5. Stores order ID in custom_data for webhook correlation
   */
  async confirm(orderAmount, orderCurrency, orderId, redirectUrl, locale, order) {
    const settings = (order.paymentMethod as PaymentMethod).mamoPaySettings;
    const { apiKey, baseUrl } = getMamoEnv(settings, order);

    if (!apiKey) {
      throw new Error("Mamo API Key is missing in payment method settings.");
    }

    const orderCustomer = order.orderedBy as Customer;
    let email = orderCustomer?.email;
    if (orderCustomer.hasAccount != "1") {
      email = orderCustomer.contact_email!;
    }

    const payload = {
      name: `Order #${order.orderId}`,
      description: `Payment for Order #${order.orderId}`,
      amount: orderAmount, // Send float (e.g. 10.50)
      currency: orderCurrency,
      active: true,
      return_url: `${getServerSideURL()}/api/payments/action/${locale}/${order.id}/callback`,
      custom_data: {
        orderId: orderId,
      },

      first_name: order.billingAddress?.firstName || "",
      last_name: order.billingAddress?.lastName || "",
      email: email,
      // Subscriptions: Mamo keeps the card for the renewals (to be tested in Mamo's sandbox; may need enabling per merchant)
      ...(isSubscriptionOrder(order) && { save_card: "required" }),
    };


    const response = await fetch(`${baseUrl}/links`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Mamo API Error: ${errorText}`);
    }

    const data = await response.json();
    return {
      success: true,
      redirectUrl: data.payment_url,
    };
  },

  /**
   * Executes custom payment actions for Mamo Pay
   *
   * @param actionName - The name of the action to execute
   * @param actionData - Data object containing parameters for the action
   * @param method - The payment method configuration object
   *
   * @returns Action result object, or null if action is not supported
   *
   * @throws Error if API key is missing from payment method settings
   *
   * @remarks
   * Supported actions:
   * - **createPaymentLink**: Creates a new payment link dynamically
   *   - Params: `amount`, `currencyCode`, `orderId`, `billingAddress`, `redirectTo`
   *   - Returns: `{ paymentUrl, paymentLinkId }`
   * - **getClientSettings**: Retrieves client-side configuration
   *   - Returns: `{ isTestMode }`
   *
   * @example
   * ```typescript
   * const result = await executeAction('createPaymentLink', {
   *   amount: 99.99,
   *   currencyCode: 'USD',
   *   orderId: 'order-123'
   * }, paymentMethod);
   * ```
   */
  isTestModeConfigured: (method) => !!method.mamoPaySettings?.testApiKey,

  // Subscriptions: to be tested in Mamo's sandbox; card saving may need Mamo to enable it per merchant account
  canChargeSaved: (method) => !!(method.mamoPaySettings?.liveApiKey || method.mamoPaySettings?.testApiKey),

  /**
   * The card saved while paying a subscription order: the charge, as Mamo reports it, has its `card_id`.
   * To be tested in Mamo's sandbox; card saving may need Mamo to enable it per merchant account.
   */
  async getSavedPayment({ order, raw, method, transactionId }) {
    const { apiKey, baseUrl, isTestMode } = getMamoEnv(method.mamoPaySettings, order);
    let charge: any = raw;
    if (!cardIdOf(charge) && apiKey && transactionId) {
      const res = await fetch(`${baseUrl}/charges/${encodeURIComponent(transactionId)}`, { headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" } });
      if (res.ok) charge = await res.json();
    }
    const cardId = cardIdOf(charge);
    if (!cardId) return null;
    const pm = charge?.payment_method && typeof charge.payment_method === "object" ? charge.payment_method : null;
    return { provider: "mamo-pay", methodRef: cardId, label: pm ? [pm.type, pm.card_last4 && `•••• ${pm.card_last4}`].filter(Boolean).join(" ") : null, testMode: isTestMode };
  },

  /**
   * A renewal on the saved card (merchant-initiated): POST /payments { card_id, amount, currency }.
   * To be tested in Mamo's sandbox; card saving may need Mamo to enable it per merchant account.
   */
  async chargeSaved({ saved, method, amount, currencyCode, isTest }) {
    const { apiKey, baseUrl } = getMamoEnv(method.mamoPaySettings, { isTest });
    if (!apiKey) return { status: "failed", message: `Mamo ${isTest ? "sandbox" : "live"} API key is missing` };
    try {
      const res = await fetch(`${baseUrl}/payments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ card_id: saved.methodRef, amount, currency: currencyCode, send_customer_receipt: false }),
      });
      const data: any = await res.json().catch(() => ({}));
      if (res.ok && data?.status === "captured" && data?.id) {
        return { status: "paid", transactionId: String(data.id), amount: Number(data.amount ?? amount), currencyCode: String(data.amount_currency || data.currency || currencyCode).toUpperCase(), raw: data };
      }
      const message = data?.error_message || data?.messages?.join?.(", ") || data?.message || data?.error || (data?.status ? `Payment ${data.status}` : `Mamo answered ${res.status}`);
      return { status: "failed", message: String(message), raw: data };
    } catch (error: any) {
      return { status: "failed", message: error?.message || String(error) };
    }
  },
  // No deleteSaved: Mamo's API has no documented call to remove a saved card. A cancelled subscription simply stops
  // charging it; check with Mamo whether cards can be removed on request.

  /**
   * What happened to this order's payment on Mamo. Every checkout creates a payment link carrying
   * custom_data.orderId; the link's `charges` list every card attempt (captured or declined, with Mamo's error).
   */
  async lookupPayment(order, method) {
    const { apiKey, baseUrl, isTestMode } = getMamoEnv(method.mamoPaySettings, order);
    if (!apiKey) throw new Error(`Mamo ${isTestMode ? "sandbox" : "live"} API key is missing`);
    const get = async (path: string) => {
      const res = await fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" } });
      if (!res.ok) throw new Error(`Mamo API error ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return res.json();
    };

    // Links come newest first; recent orders are on the first page
    const ids = [order.orderId, order.id].filter(Boolean).map(String);
    const links: any[] = [];
    for (let page = 1; page <= 10; page++) {
      const data = await get(`/links?per_page=50&page=${page}`);
      for (const l of data?.data || []) if (ids.includes(String(l?.custom_data?.orderId))) links.push(l);
      // Stop once we're past links created before the order
      const last = (data?.data || []).at(-1);
      if (!data?.pagination_meta?.next_page || (links.length && !ids.includes(String(last?.custom_data?.orderId)))) break;
    }

    if (!links.length) {
      return { state: "not_started", summary: "No Mamo payment page was created for this order: the customer never reached the payment step.", testMode: isTestMode, attempts: [] };
    }

    const details = await Promise.all(links.map((l) => get(`/links/${encodeURIComponent(l.id)}`).catch(() => l)));
    const toDate = (d?: string) => {
      const m = d?.match(/^(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})$/);
      return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}+04:00` : d || null;
    };
    const charges = details.flatMap((l: any) => l.charges || []);
    const attempts = charges.map((c: any) => ({
      id: c.id,
      status: c.status,
      amount: Number(c.amount) || 0,
      currencyCode: c.amount_currency || "",
      date: toDate(c.created_date),
      error: c.error_message || c.error_code || null,
      card: c.payment_method ? [c.payment_method.type, c.payment_method.card_last4 && `•••• ${c.payment_method.card_last4}`].filter(Boolean).join(" ") : null,
    }));
    const paymentUrl = details[0]?.payment_url || links[0]?.payment_url || null;
    const captured = charges.find((c: any) => c.status === "captured");

    if (captured) {
      return {
        state: "paid",
        summary: `Paid on Mamo (${captured.id}).`,
        testMode: isTestMode,
        attempts,
        paymentUrl,
        paid: { transactionId: captured.id, amount: Number(captured.amount) || 0, currencyCode: captured.amount_currency, raw: captured },
      };
    }
    if (attempts.length) {
      const reason = attempts.find((a) => a.error)?.error;
      return { state: "failed", summary: `The customer tried to pay ${attempts.length} time(s) and Mamo declined it${reason ? `: ${reason}` : "."}`, testMode: isTestMode, attempts, paymentUrl };
    }
    return {
      state: "abandoned",
      summary: "The Mamo payment page was created but no card was submitted: the customer left before paying.",
      testMode: isTestMode,
      attempts,
      paymentUrl,
    };
  },

  async executeAction(actionName, actionData, method, context) {
    const settings = method.mamoPaySettings;
    const { isTestMode } = getMamoEnv(settings, context?.isTest ? { isTest: true } : null);

    switch (actionName) {
      case "createPaymentLink": {
        const { amount, currencyCode, orderId, billingAddress, redirectTo } = actionData;
        const returnUrl = `${redirectTo}`;

        const order = await getOrderById({ id: orderId || "0" });
        if (!order) {
          throw new Error("Order not found for creating Mamo payment link.");
        }

        const { apiKey, baseUrl } = getMamoEnv(settings, { isTest: !!order.isTest || !!context?.isTest });
        if (!apiKey) {
          throw new Error("Mamo API Key is missing in payment method settings.");
        }

        const payload = {
          name: `Order #${order.orderId}`,
          description: `Payment for Order #${order.orderId}`,
          amount: amount, // Send float (e.g. 10.50)
          currency: currencyCode,
          active: true,
          return_url: returnUrl,
          custom_data: {
            orderId: orderId,
          },

          first_name: billingAddress?.firstName || "",
          last_name: billingAddress?.lastName || "",
          // Subscriptions: Mamo keeps the card for the renewals (to be tested in Mamo's sandbox; may need enabling per merchant)
          ...(isSubscriptionOrder(order) && { save_card: "required" }),
        };

        const response = await fetch(`${baseUrl}/links`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`Mamo API Error: ${errorText}`);
        }

        const data = await response.json();
        return {
          paymentUrl: data.payment_url,
          paymentLinkId: data.id,
        };
      }

      case "getClientSettings":
        return {
          isTestMode: isTestMode,
        };
    }

    return null;
  },
};
