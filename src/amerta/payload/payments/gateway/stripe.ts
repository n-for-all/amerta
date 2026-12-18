/**
 * @module Payments/Stripe
 * @title Stripe Payment Adapter
 * @description This adapter implements the {@link PaymentAdapter} interface to handle credit card payments via Stripe.
 * It supports both frontend (Client Secret) and backend payment processing with automatic webhook setup.
 *
 * ## Features
 * - PCI-compliant credit card processing
 * - Support for multiple payment methods (cards, wallets, etc.)
 * - Automatic webhook creation and management
 * - Multi-currency support with zero-decimal currency handling
 * - Duplicate transaction detection
 * - Server-side payment intent management
 * - Currency conversion with exchange rates
 *
 * ## Configuration
 * - **slug**: "stripe"
 * - **label**: "Credit Card (Stripe)"
 * - **Settings**: Publishable key, secret key, webhook ID, webhook secret
 *
 * ## Payment Flow
 * 1. Frontend creates/updates payment intent using client secret
 * 2. User completes payment on frontend with Stripe Elements
 * 3. Stripe sends webhook to confirm payment
 * 4. Backend processes webhook, verifies transaction, and updates order
 * 5. User is redirected to order confirmation page
 *
 * ## Webhook Events Handled
 * - `payment_intent.succeeded` - Payment successfully completed
 * - `payment_intent.payment_failed` - Payment failed
 * - `charge.refunded` - Payment refunded
 *
 */

import { getServerSideURL } from "@/amerta/utilities/getURL";
import { PaymentAdapter } from "../types";
import Stripe from "stripe";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";
import { getExchangeRate } from "@/amerta/core/utilities/get-exchange-rate";
import { getCurrencyByCode } from "@/amerta/core/utilities/get-currency-by-code";
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency";
import { saveOrderPayment } from "@/amerta/core/utilities/save-order-payment";
import { sendRefundedOrderEmail } from "@/amerta/utilities/emails/sendOrderEmail";
import { Customer, Order } from "@/payload-types";
import { getOrderById } from "@/amerta/core/utilities/get-order-by-id";
const ZERO_DECIMAL_CURRENCIES = ["jpy", "krw", "ugx", "vnd", "clp", "pyg", "xaf", "xof", "bif", "djf", "gnf", "kmf", "mga", "rwf", "vuv", "xpf"];

/**
 * Stripe Payment Adapter
 *
 * @remarks
 * This adapter implements the {@link PaymentAdapter} interface to handle credit card payments via Stripe.
 * It supports both frontend (Client Secret) and backend payment processing with automatic webhook setup.
 *
 * ## Features
 * - PCI-compliant credit card processing
 * - Support for multiple payment methods (cards, wallets, etc.)
 * - Automatic webhook creation and management
 * - Multi-currency support with zero-decimal currency handling
 * - Duplicate transaction detection
 * - Server-side payment intent management
 * - Currency conversion with exchange rates
 *
 * ## Configuration
 * - **slug**: "stripe"
 * - **label**: "Credit Card (Stripe)"
 * - **Settings**: Publishable key, secret key, webhook ID, webhook secret
 *
 * ## Payment Flow
 * 1. Frontend creates/updates payment intent using client secret
 * 2. User completes payment on frontend with Stripe Elements
 * 3. Stripe sends webhook to confirm payment
 * 4. Backend processes webhook, verifies transaction, and updates order
 * 5. User is redirected to order confirmation page
 *
 * ## Webhook Events Handled
 * - `payment_intent.succeeded` - Payment successfully completed
 * - `payment_intent.payment_failed` - Payment failed
 * - `charge.refunded` - Payment refunded
 * - `charge.dispute.created` - A customer disputed a subscription payment: the subscription's record is sent as evidence
 *
 * ## Subscriptions
 * The shop renews subscriptions itself; Stripe only keeps the card. A checkout with subscription items gets a Stripe
 * Customer and `setup_future_usage: "off_session"`, so the card is saved with Stripe for later; the subscription keeps
 * only the customer (cus_…) and payment method (pm_…) ids. Renewals charge that card with an off-session PaymentIntent.
 */
/**
 * Live or test credentials. Test is used for test orders (placed by a "Test customer"), so testers can
 * pay with Stripe test cards on a live store. A store whose main key is already sk_test_ stays fully test.
 */
/** True when an order needs its card saved for later: it has subscription items, or it renews a subscription */
const isSubscriptionOrder = (order?: Order | null) => !!order && (!!order.subscription || (order.items || []).some((item: any) => item.subscription?.every));

/** The customer's address for Stripe, which needs one to keep a card for later */
const emailOf = (order: Order) => {
  const customer = order.orderedBy as Customer | undefined;
  if (!customer || typeof customer !== "object") return undefined;
  return (customer.hasAccount === "1" ? customer.email : customer.contact_email) || customer.email || undefined;
};

/** "visa •••• 4242", for people */
const cardLabel = (pm: Stripe.PaymentMethod | null | undefined) => (pm?.card ? `${pm.card.brand} •••• ${pm.card.last4}` : pm?.type || null);

/**
 * The Stripe Customer a subscription order's card is saved to: the one the subscription already has (a renewal paid
 * by link), or a new one with the customer's name and email.
 */
async function stripeCustomerFor(stripe: Stripe, order: Order): Promise<string> {
  const subscription: any = order.subscription && typeof order.subscription === "object" ? order.subscription : null;
  if (subscription?.payment?.customerRef) return subscription.payment.customerRef;
  const customer = order.orderedBy as Customer | undefined;
  const created = await stripe.customers.create({
    email: emailOf(order),
    name: [order.billingAddress?.firstName || customer?.firstName, order.billingAddress?.lastName || customer?.lastName].filter(Boolean).join(" ") || undefined,
    metadata: { amertaCustomerId: typeof customer === "object" && customer ? String(customer.id) : String(order.orderedBy || "") },
  });
  return created.id;
}

const ZERO = (currency: string) => ZERO_DECIMAL_CURRENCIES.includes(currency.toLowerCase());
const toMinor = (amount: number, currency: string) => (ZERO(currency) ? Math.round(amount) : Math.round(amount * 100));
const toMain = (amount: number, currency: string) => (ZERO(currency) ? amount : amount / 100);

function getStripeEnv(settings: any, isTest: boolean) {
  const s = settings || {};
  return isTest
    ? { isTest: true, secretKey: s.testSecretKey as string | undefined, publishableKey: s.testPublishableKey as string | undefined }
    : { isTest: false, secretKey: s.secretKey as string | undefined, publishableKey: s.publishableKey as string | undefined };
}

export const StripeAdapter: PaymentAdapter = {
  slug: "stripe",
  label: "Credit Card (Stripe)",

  settingsFields: [
    {
      name: "publishableKey",
      type: "text",
      required: true,
    },
    {
      name: "secretKey",
      type: "text",
      required: true,
      admin: {
        description: "Stripe Secret Key (sk_...)",
      },
    },
    {
      name: "webhookId",
      type: "text",
    },
    {
      name: "webhookSecret",
      type: "text",
    },
    {
      name: "testPublishableKey",
      type: "text",
      label: "Test Publishable Key",
      admin: {
        description: "Stripe test key (pk_test_...). Used only for orders by customers marked as Test customer.",
      },
    },
    {
      name: "testSecretKey",
      type: "text",
      label: "Test Secret Key",
      admin: {
        description: "Stripe test key (sk_test_...). Used only for orders by customers marked as Test customer.",
      },
    },
    {
      name: "testWebhookId",
      type: "text",
      admin: { readOnly: true },
    },
    {
      name: "testWebhookSecret",
      type: "text",
      admin: { readOnly: true },
    },
  ],

  isTestModeConfigured: (method) => !!(method.stripeSettings?.testSecretKey && method.stripeSettings?.testPublishableKey),

  /**
   * What happened to this order's payment on Stripe. Checkout's PaymentIntents carry metadata.orderId;
   * each intent's charges are the card attempts, with Stripe's decline reason.
   */
  async lookupPayment(order, method) {
    const env = getStripeEnv(method.stripeSettings, !!order.isTest);
    if (!env.secretKey) throw new Error(`Stripe ${env.isTest ? "test" : "live"} secret key is missing`);
    const stripe = new Stripe(env.secretKey);

    // Search is indexed within about a minute of a change
    const { data: intents } = await stripe.paymentIntents.search({ query: `metadata['orderId']:'${String(order.id).replace(/'/g, "")}'`, limit: 20 });
    if (!intents.length) {
      return { state: "not_started", summary: "No Stripe payment was started for this order: the customer never submitted the card form (or it was less than a minute ago).", testMode: env.isTest, attempts: [] };
    }

    const toMain = (amount: number, currency: string) => (ZERO_DECIMAL_CURRENCIES.includes(currency.toLowerCase()) ? amount : amount / 100);
    const chargeLists = await Promise.all(intents.map((pi) => stripe.charges.list({ payment_intent: pi.id, limit: 20 }).then((r) => r.data).catch(() => [] as Stripe.Charge[])));
    const attempts = chargeLists.flat().map((c) => {
      const card = c.payment_method_details?.card;
      const reason = c.failure_message ? [c.failure_message, c.outcome?.reason && `(${c.outcome.reason})`].filter(Boolean).join(" ") : null;
      return {
        id: c.id,
        status: c.status,
        amount: toMain(c.amount, c.currency),
        currencyCode: c.currency.toUpperCase(),
        date: new Date(c.created * 1000).toISOString(),
        error: reason || (c.status === "failed" ? c.outcome?.seller_message || null : null),
        card: card ? `${card.brand} •••• ${card.last4}` : null,
      };
    });

    const succeeded = intents.find((pi) => pi.status === "succeeded");
    if (succeeded) {
      return {
        state: "paid",
        summary: `Paid on Stripe (${succeeded.id}).`,
        testMode: env.isTest,
        attempts,
        paid: { transactionId: succeeded.id, amount: toMain(succeeded.amount_received || succeeded.amount, succeeded.currency), currencyCode: succeeded.currency.toUpperCase(), raw: succeeded },
      };
    }
    if (intents.some((pi) => pi.status === "processing")) {
      return { state: "processing", summary: "Stripe is still confirming the payment (e.g. a bank transfer or a delayed card check).", testMode: env.isTest, attempts };
    }
    const lastError = intents.map((pi) => pi.last_payment_error).find(Boolean);
    if (attempts.some((a) => a.status === "failed") || lastError) {
      const reason = lastError ? [lastError.message, lastError.decline_code && `(${lastError.decline_code})`].filter(Boolean).join(" ") : attempts.find((a) => a.error)?.error;
      return { state: "failed", summary: `Stripe declined the payment${reason ? `: ${reason}` : "."}`, testMode: env.isTest, attempts };
    }
    if (intents.some((pi) => pi.status === "requires_action")) {
      return { state: "abandoned", summary: "The customer started paying but didn't finish the bank's verification (3-D Secure).", testMode: env.isTest, attempts };
    }
    return { state: "abandoned", summary: "The card form was loaded but no card was submitted: the customer left before paying.", testMode: env.isTest, attempts };
  },

  /**
   * Validates payment settings and creates webhook on save
   *
   * @param options - Configuration object containing the settings data
   * @param options.data - The payment settings to validate and process
   *
   * @returns The processed settings data with webhook credentials if newly created
   *
   * @remarks
   * This method performs several important tasks:
   * 1. Returns early if webhook credentials are already configured
   * 2. Skips webhook creation for test keys (sk_test_*) to prevent failures
   * 3. Automatically creates a webhook endpoint on Stripe if using live keys
   * 4. Stores webhook ID and secret in settings for signature verification
   * 5. Subscribes to relevant payment events for order synchronization
   *
   * @throws May throw errors from Stripe API if webhook creation fails
   */
  async onSaveSettings({ data }) {
    const settings = data.stripeSettings;
    if (!settings) return data;
    // No trailing slash: Next redirects it (308) and Stripe counts a redirect as a failed delivery
    const webhookUrl = getServerSideURL() + "/api/payments/stripe/webhook";
    const events: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = ["payment_intent.succeeded", "payment_intent.payment_failed", "charge.refunded", "charge.dispute.created"];

    // Live endpoint (skipped when the main key is itself a test key)
    if (settings.secretKey && !settings.secretKey.startsWith("sk_test_") && !(settings.webhookSecret && settings.webhookId)) {
      const stripe = new Stripe(settings.secretKey);
      const endpoint = await stripe.webhookEndpoints.create({ url: webhookUrl, enabled_events: events, description: "Production Order Sync" });
      settings.webhookSecret = endpoint.secret;
      settings.webhookId = endpoint.id;
    } else if (settings.secretKey && !settings.secretKey.startsWith("sk_test_") && settings.webhookId) {
      // An endpoint made before disputes were listened to gets the new event (subscription dispute evidence)
      await new Stripe(settings.secretKey).webhookEndpoints.update(settings.webhookId, { enabled_events: events }).catch((err) => console.error("Failed to update the Stripe webhook's events:", err?.message || err));
    }

    // Test endpoint for test orders (Stripe test and live mode have separate webhooks)
    if (settings.testSecretKey && !(settings.testWebhookSecret && settings.testWebhookId)) {
      try {
        const stripe = new Stripe(settings.testSecretKey);
        const endpoint = await stripe.webhookEndpoints.create({ url: webhookUrl, enabled_events: events, description: "Test Order Sync" });
        settings.testWebhookSecret = endpoint.secret;
        settings.testWebhookId = endpoint.id;
      } catch (err) {
        // Don't block saving (e.g. a localhost URL can't be registered)
        console.error("Failed to create Stripe test webhook:", err);
      }
    } else if (settings.testSecretKey && settings.testWebhookId) {
      await new Stripe(settings.testSecretKey).webhookEndpoints.update(settings.testWebhookId, { enabled_events: events }).catch((err) => console.error("Failed to update the Stripe test webhook's events:", err?.message || err));
    }

    return data;
  },

  /**
   * Handles incoming webhooks from Stripe
   *
   * @param req - The webhook request object containing headers and body data
   *
   * @returns Response object with status 200 on success, error status on failure
   *
   * @remarks
   * This method:
   * 1. Validates the webhook signature using Stripe's secret key
   * 2. Handles payment_intent.succeeded events to confirm successful payments
   * 3. Extracts order ID from payment intent metadata
   * 4. Performs currency conversion from transaction currency to default store currency
   * 5. Handles zero-decimal currencies (JPY, KRW, etc.) correctly
   * 6. Detects and ignores duplicate transactions
   * 7. Saves payment record to database
   *
   * ## Webhook Events Handled
   * - `payment_intent.succeeded` - Processes successful payment
   * - `payment_intent.payment_failed` - Logged but not actively processed
   * - `charge.refunded` - A full refund marks the payment and the order refunded; a partial one is noted on the payment
   *
   * ## Zero-Decimal Currencies
   * Stripe uses different decimal precision for certain currencies. This method
   * automatically handles the conversion based on the {@link ZERO_DECIMAL_CURRENCIES} list.
   *
   * @throws Does not throw errors; returns appropriate HTTP error responses
   */
  async handleWebhook(req) {
    const payload = req.payload;

    const salesChannel = await getSalesChannel();
    const paymentMethod = await payload.find({
      collection: "payment-method",
      where: { type: { equals: "stripe" }, salesChannels: { equals: salesChannel?.id || "" } },
      limit: 1,
    });

    if (paymentMethod.totalDocs === 0) {
      return new Response("Stripe payment method not found", { status: 404 });
    }

    const method = paymentMethod.docs[0];
    if (!method || (!method.stripeSettings?.secretKey && !method.stripeSettings?.testSecretKey)) {
      return new Response("Stripe Secret Key is not configured in this payment method", { status: 500 });
    }

    const signature = req.headers.get("stripe-signature");
    const bodyText = await req.text();

    // The signature proves the event came from Stripe. Live and test mode have different
    // endpoint secrets, so try live first, then test.
    let event: Stripe.Event | null = null;
    let verifiedWithTestSecret = false;
    let verifiedKey = "";
    const candidates = [
      { key: method.stripeSettings?.secretKey, secret: method.stripeSettings?.webhookSecret, isTest: false },
      { key: method.stripeSettings?.testSecretKey, secret: method.stripeSettings?.testWebhookSecret, isTest: true },
    ];
    let lastError = "No webhook secret configured";
    for (const c of candidates) {
      if (!c.secret || !c.key) continue;
      try {
        event = new Stripe(c.key).webhooks.constructEvent(bodyText, signature!, c.secret);
        verifiedWithTestSecret = c.isTest;
        verifiedKey = c.key;
        break;
      } catch (err: any) {
        lastError = err.message;
      }
    }
    if (!event) {
      return new Response(`Webhook Error: ${lastError}`, { status: 400 });
    }

    if (event.type === "payment_intent.succeeded") {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      const { metadata, amount, currency: stripeCurrency } = paymentIntent;

      if (!metadata?.orderId) {
        console.error("Webhook Error: Missing Order ID in payment intent metadata", paymentIntent);
        return new Response("Missing Order ID", { status: 400 });
      }

      // A test-mode payment may only pay a test order
      if (verifiedWithTestSecret) {
        const order = await payload.findByID({ collection: "orders", id: metadata.orderId, depth: 0 }).catch(() => null);
        if (!order?.isTest) {
          console.error(`Stripe Webhook: test-mode payment for non-test order ${metadata.orderId} ignored`);
          return new Response(JSON.stringify({ received: true, status: "ignored" }), { status: 200 });
        }
      }

      try {
        const salesChannel = await getSalesChannel();
        const currencyDoc = await getCurrencyByCode(stripeCurrency, salesChannel!);
        if (!currencyDoc) {
          console.error("Webhook Error: Currency not found for code", stripeCurrency);
          return new Response("Currency Not Found", { status: 400 });
        }

        const defaultCurrency = getDefaultCurrency(salesChannel!);

        const isZeroDecimal = ZERO_DECIMAL_CURRENCIES.includes(stripeCurrency.toLowerCase());

        let amountInMainUnits = amount;
        if (!isZeroDecimal) {
          amountInMainUnits = amount / 100;
        }

        let finalAmount = amountInMainUnits;

        const exchangeRate = getExchangeRate(defaultCurrency, currencyDoc, salesChannel!);

        finalAmount = amountInMainUnits / exchangeRate;
        finalAmount = Math.round(finalAmount * 100) / 100;

        const existingTx = await req.payload.find({
          collection: "payments",
          where: { transactionId: { equals: paymentIntent.id } },
        });

        if (existingTx.totalDocs > 0) {
          return new Response(JSON.stringify({ received: true }), { status: 200 });
        }

        await saveOrderPayment({
          transactionId: paymentIntent.id,
          gateway: "stripe",
          amount: finalAmount,
          currency: currencyDoc?.id,
          status: "success",
          orderId: metadata.orderId,
          rawResponse: paymentIntent,
          paymentMethodId: method.id,
          // A subscription renewal the shop charged by itself (normally already recorded when the charge returned)
          automatic: metadata.renewal === "1",
        });
      } catch (dbError: any) {
        console.error(dbError);
        return new Response("DB Error", { status: 500 });
      }
    }

    if (event.type === "charge.refunded") {
      // A refund made at Stripe, from its dashboard or its API. A full refund marks the payment and the
      // order refunded, which also puts the stock back and tells the customer. A partial refund is noted
      // on the payment and the order stays as it is.
      const charge = event.data.object as Stripe.Charge;
      const intentId = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
      if (!intentId) {
        return new Response(JSON.stringify({ received: true, status: "ignored" }), { status: 200 });
      }

      try {
        const found = await payload.find({ collection: "payments", where: { transactionId: { equals: intentId } }, limit: 1, depth: 0 });
        const payment = found.docs[0];
        if (!payment) {
          // Not a payment of this shop's orders (the Stripe account may serve other things too)
          return new Response(JSON.stringify({ received: true, status: "ignored" }), { status: 200 });
        }

        const orderId = typeof payment.order === "string" ? payment.order : payment.order?.id;
        const order = orderId ? await payload.findByID({ collection: "orders", id: orderId, depth: 1 }).catch(() => null) : null;

        // A test-mode refund may only touch a test order
        if (verifiedWithTestSecret && !order?.isTest) {
          console.error(`Stripe Webhook: test-mode refund for non-test order ${orderId} ignored`);
          return new Response(JSON.stringify({ received: true, status: "ignored" }), { status: 200 });
        }

        const fully = charge.refunded === true;
        const kept = payment.rawResponse && typeof payment.rawResponse === "object" && !Array.isArray(payment.rawResponse) ? payment.rawResponse : {};
        await payload.update({
          collection: "payments",
          id: payment.id,
          data: {
            ...(fully ? { status: "refunded" as const } : {}),
            rawResponse: { ...kept, refund: { chargeId: charge.id, amountRefunded: charge.amount_refunded, amount: charge.amount, currency: charge.currency, full: fully, at: new Date().toISOString() } },
          },
        });

        // Stripe may send the same event again: an order already refunded is left alone
        if (fully && order && order.status !== "refunded") {
          await payload.update({ collection: "orders", id: order.id, data: { status: "refunded" } });
          if (order.orderedBy && typeof order.orderedBy === "object") {
            await sendRefundedOrderEmail(order.orderedBy as Customer, order);
          }
        }
      } catch (dbError: any) {
        console.error(dbError);
        return new Response("DB Error", { status: 500 });
      }
    }

    if (event.type === "charge.dispute.created") {
      // A customer disputed a payment. When it belongs to a subscription, what the shop kept (the consent given at
      // checkout, the reminders sent, the earlier paid renewals) is sent to Stripe as evidence.
      const dispute = event.data.object as Stripe.Dispute;
      const intentId = typeof dispute.payment_intent === "string" ? dispute.payment_intent : dispute.payment_intent?.id;
      try {
        const found = intentId ? await payload.find({ collection: "payments", where: { transactionId: { equals: intentId } }, limit: 1, depth: 0 }) : null;
        const orderId = found?.docs[0] ? (typeof found.docs[0].order === "string" ? found.docs[0].order : found.docs[0].order?.id) : null;
        const order = orderId ? await payload.findByID({ collection: "orders", id: orderId, depth: 1 }).catch(() => null) : null;
        const { subscriptionOfOrder, disputeRecord } = await import("@/amerta/collections/Subscriptions/renewal");
        const subscription = order ? await subscriptionOfOrder(payload, order) : null;
        if (!order || !subscription || (verifiedWithTestSecret && !order.isTest)) {
          return new Response(JSON.stringify({ received: true, status: "ignored" }), { status: 200 });
        }
        const record = await disputeRecord(payload, subscription);
        const customer = order.orderedBy as Customer;
        const settings: any = await payload.findGlobal({ slug: "ecommerce-settings", depth: 0 });
        const limit = (text: string) => text.slice(0, 19000);
        await new Stripe(verifiedKey).disputes.update(dispute.id, {
          evidence: {
            customer_email_address: emailOf(order),
            customer_name: [order.billingAddress?.firstName, order.billingAddress?.lastName].filter(Boolean).join(" ") || customer?.displayName || undefined,
            customer_purchase_ip: record.ip || undefined,
            product_description: limit(`Subscription ${subscription.reference}: ${(subscription.items || []).map((item: any) => `${item.quantity} x ${typeof item.product === "object" ? item.product?.title : ""}${item.variantText ? ` (${item.variantText})` : ""}`).join(", ")}, renewing ${subscription.frequency?.every} ${subscription.frequency?.unit}(s). Order #${order.orderId}.`),
            service_date: String(order.paidAt || order.createdAt).slice(0, 10),
            cancellation_policy_disclosure: limit(`Before paying, the customer had to tick a box with this text: "${record.consentText}". ${settings?.subscriptions?.customersCanCancel === false ? "Customers can skip or pause any time in their account." : "Customers can skip, pause or cancel any time in their account, and with one-click links in every reminder email."}`),
            cancellation_rebuttal: limit(subscription.status === "cancelled" ? `The subscription was cancelled on ${String(subscription.cancelledAt || "").slice(0, 10)}; this payment was made before that.` : "The customer had not cancelled the subscription when this payment was made, and did not use the skip or cancel links in the reminder sent before it."),
            access_activity_log: limit(record.changes.join("\n")),
            uncategorized_text: limit(record.summary),
          },
          submit: true,
        });
      } catch (err: any) {
        console.error("Stripe Webhook: dispute evidence could not be sent", err?.message || err);
      }
    }

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  },

  /**
   * Confirms a Stripe payment (frontend-handled flow)
   *
   * @param orderAmount - The total amount to be paid
   * @param orderCurrency - The currency code (e.g., "USD")
   * @param orderId - The order identifier
   * @param redirectUrl - URL to redirect user after payment confirmation
   * @param locale - The user's locale/language
   * @param order - The complete order object
   *
   * @returns Confirmation object with success status and redirect URL
   *
   * @remarks
   * This method returns early without complex processing because:
   * 1. Stripe handles all payment processing on the frontend
   * 2. The actual payment confirmation is handled via webhook
   * 3. User is redirected to order confirmation page immediately
   * 4. Webhook processing updates the order payment status asynchronously
   *
   * The real payment validation happens in {@link handleWebhook} when Stripe
   * sends the `payment_intent.succeeded` event.
   */
  async confirm(orderAmount, orderCurrency, orderId, redirectUrl) {
    //! stripe handles everything in the frontend, so we just need to redirect only to order received and wait for the webhook to update the order status and payment transaction.
    return {
      success: true,
      redirectUrl,
    };
  },

  canChargeSaved: (method) => !!(method.stripeSettings?.secretKey || method.stripeSettings?.testSecretKey),

  /**
   * The card saved while paying a subscription order: the PaymentIntent (kept on the payment) names the Stripe
   * Customer and the payment method. A card saved without a customer is attached to a new one, so it can be charged later.
   */
  async getSavedPayment({ order, raw, method }) {
    const env = getStripeEnv(method.stripeSettings, !!order.isTest);
    if (!env.secretKey || !raw || typeof raw !== "object") return null;
    const stripe = new Stripe(env.secretKey);
    const intent = raw.object === "payment_intent" ? (raw as Stripe.PaymentIntent) : null;
    const pmId = intent ? (typeof intent.payment_method === "string" ? intent.payment_method : intent.payment_method?.id) : null;
    if (!intent || !pmId) return null;
    let customerId = typeof intent.customer === "string" ? intent.customer : intent.customer?.id || null;
    const pm = await stripe.paymentMethods.retrieve(pmId).catch(() => null);
    if (!customerId) {
      customerId = await stripeCustomerFor(stripe, order);
      await stripe.paymentMethods.attach(pmId, { customer: customerId });
    }
    return { provider: "stripe", customerRef: customerId, methodRef: pmId, label: cardLabel(pm), testMode: env.isTest };
  },

  /**
   * A renewal: an off-session PaymentIntent on the saved card. When the bank wants the customer to approve it
   * (authentication_required), the customer is emailed a link to pay; any other decline is tried again later.
   */
  async chargeSaved({ saved, method, amount, currencyCode, order, subscriptionId, isTest }) {
    const env = getStripeEnv(method.stripeSettings, isTest);
    if (!env.secretKey) return { status: "failed", message: `Stripe ${isTest ? "test" : "live"} secret key is missing` };
    const stripe = new Stripe(env.secretKey);
    const currency = currencyCode.toLowerCase();
    try {
      const intent = await stripe.paymentIntents.create(
        {
          customer: saved.customerRef || undefined,
          payment_method: saved.methodRef,
          amount: toMinor(amount, currency),
          currency,
          off_session: true,
          confirm: true,
          description: `Order #${order.orderId} (subscription renewal)`,
          metadata: { orderId: String(order.id), subscriptionId, renewal: "1" },
        },
        // The same renewal order is charged once a day at most, even when a run is repeated (a retry comes on a later day)
        { idempotencyKey: `renewal-${order.id}-${saved.methodRef}-${new Date().toISOString().slice(0, 10)}` },
      );
      if (intent.status === "succeeded") return { status: "paid", transactionId: intent.id, amount: toMain(intent.amount_received || intent.amount, currency), currencyCode: currency.toUpperCase(), raw: intent };
      if (intent.status === "requires_action") return { status: "requires_action", transactionId: intent.id, message: "The bank asks the customer to approve the payment", raw: intent };
      if (intent.status === "processing") return { status: "failed", message: "The payment is still being processed by the bank; it will be checked again", raw: intent };
      return { status: "failed", message: intent.last_payment_error?.message || `Payment ${intent.status}`, raw: intent };
    } catch (err: any) {
      const error = err?.raw || err;
      if (error?.code === "authentication_required") {
        return { status: "requires_action", transactionId: error?.payment_intent?.id || null, message: "The bank asks the customer to approve the payment", raw: error?.payment_intent };
      }
      return { status: "failed", message: [error?.message, error?.decline_code && `(${error.decline_code})`].filter(Boolean).join(" ") || "Payment declined", raw: error?.payment_intent };
    }
  },

  /** A cancelled subscription's card is taken off the Stripe Customer */
  async deleteSaved({ saved, method, isTest }) {
    const env = getStripeEnv(method.stripeSettings, isTest);
    if (!env.secretKey) return;
    await new Stripe(env.secretKey).paymentMethods.detach(saved.methodRef);
  },

  /** Changing the card: a SetupIntent the storefront's card form confirms */
  async startCardUpdate({ saved, method, isTest }) {
    const env = getStripeEnv(method.stripeSettings, isTest);
    if (!env.secretKey || !saved.customerRef) throw new Error("This subscription has no Stripe customer");
    const intent = await new Stripe(env.secretKey).setupIntents.create({ customer: saved.customerRef, usage: "off_session", automatic_payment_methods: { enabled: true } });
    return { clientSecret: intent.client_secret!, publishableKey: env.publishableKey || null };
  },

  /** The SetupIntent the card form confirmed: it must have succeeded, for this subscription's Stripe Customer */
  async finishCardUpdate({ saved, method, isTest, reference }) {
    const env = getStripeEnv(method.stripeSettings, isTest);
    if (!env.secretKey) throw new Error("Stripe secret key is missing");
    const stripe = new Stripe(env.secretKey);
    const intent = await stripe.setupIntents.retrieve(reference);
    const customerId = typeof intent.customer === "string" ? intent.customer : intent.customer?.id;
    const pmId = typeof intent.payment_method === "string" ? intent.payment_method : intent.payment_method?.id;
    if (intent.status !== "succeeded" || !pmId || customerId !== saved.customerRef) throw new Error("The new card was not confirmed");
    const pm = await stripe.paymentMethods.retrieve(pmId).catch(() => null);
    return { provider: "stripe", customerRef: customerId, methodRef: pmId, label: cardLabel(pm), testMode: env.isTest };
  },

  /**
   * Executes custom payment actions for Stripe
   *
   * @param actionName - The name of the action to execute
   * @param actionData - Data object containing parameters for the action
   * @param method - The payment method configuration object
   *
   * @returns Action result object, or null if action is not supported
   *
   * @throws Error if secret key is missing from payment method settings
   *
   * @remarks
   * Supported actions:
   * - **createPaymentIntent**: Creates a new Stripe PaymentIntent for checkout
   *   - Params: `amount`, `currencyCode`, `orderId`
   *   - Returns: `{ clientSecret }`
   *   - Enables automatic payment methods for maximum compatibility
   * - **updatePaymentIntent**: Updates an existing PaymentIntent with new amount
   *   - Params: `amount`, `currencyCode`, `orderId`, `paymentIntentId`
   *   - Returns: `{ clientSecret }`
   *   - Creates new intent if update fails
   * - **getClientSettings**: Retrieves client-side configuration
   *   - Returns: `{ publishableKey }`
   *
   * ## Amount Handling
   * Amounts are converted to Stripe's minor units (cents) automatically:
   * - Regular currencies: multiplied by 100 (e.g., 99.99 USD → 9999 cents)
   * - Zero-decimal currencies: used as-is (e.g., 9999 JPY → 9999)
   *
   * @example
   * ```typescript
   * // Create a payment intent
   * const { clientSecret } = await executeAction('createPaymentIntent', {
   *   amount: 99.99,
   *   currencyCode: 'usd',
   *   orderId: 'order-123'
   * }, stripeMethod);
   *
   * // Get publishable key for frontend
   * const { publishableKey } = await executeAction('getClientSettings', {}, stripeMethod);
   * ```
   */
  async executeAction(actionName, actionData, method, context) {
    const env = getStripeEnv(method.stripeSettings, !!context?.isTest);
    const secretKey = env.secretKey;

    if (!secretKey) {
      throw new Error(env.isTest ? "Stripe Test Secret Key is missing in payment method settings." : "Stripe Secret Key is missing in payment method settings.");
    }

    const stripe = new Stripe(secretKey);

    switch (actionName) {
      case "createPaymentIntent": {
        const { amount, currencyCode, orderId } = actionData;
        // A cart with subscriptions: the card is kept with Stripe for the renewals (the customer is added once the order exists)
        const order = orderId ? await getOrderById({ id: String(orderId) }).catch(() => null) : null;
        const forSubscription = !!actionData.subscription || isSubscriptionOrder(order);

        const intent = await stripe.paymentIntents.create({
          amount: Math.round(amount * 100),
          currency: currencyCode!,
          automatic_payment_methods: {
            enabled: true,
          },
          ...(forSubscription && { setup_future_usage: "off_session" as const }),
          ...(order && isSubscriptionOrder(order) && { customer: await stripeCustomerFor(stripe, order) }),
          metadata: {
            orderId: orderId || "",
          },
        });

        return { clientSecret: intent.client_secret };
      }
      case "updatePaymentIntent": {
        const { amount, currencyCode, orderId, paymentIntentId } = actionData;
        try {
          // Once the order exists: a subscription order's card is saved to a Stripe Customer for the renewals
          const order = orderId ? await getOrderById({ id: String(orderId) }).catch(() => null) : null;
          let subscriptionFields: Partial<Stripe.PaymentIntentUpdateParams> = {};
          if (isSubscriptionOrder(order)) {
            const current = await stripe.paymentIntents.retrieve(paymentIntentId);
            subscriptionFields = { setup_future_usage: "off_session", ...(!current.customer && { customer: await stripeCustomerFor(stripe, order!) }) };
          }
          const updatedIntent = await stripe.paymentIntents.update(paymentIntentId, {
            amount: Math.round(amount * 100),
            currency: currencyCode!,
            ...subscriptionFields,
            metadata: {
              orderId: orderId || "",
            },
          });
          return { clientSecret: updatedIntent.client_secret };
        } catch (error) {
          console.warn("Failed to update intent, creating new one", error);
        }
        break;
      }

      case "getClientSettings":
        return {
          publishableKey: env.publishableKey,
        };
    }

    return null;
  },
};
