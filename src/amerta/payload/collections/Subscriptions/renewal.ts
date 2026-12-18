/**
 * @module Collections/Subscriptions
 * @title Subscription engine
 * @description Everything that happens to a subscription: it starts when its first order is paid, it renews on its
 * date (an order made like any other, then the saved card is charged), failed payments are tried again after 1, 3
 * and 7 days before it is paused, reminders go out before each renewal, and the customer or the shop can skip, pause,
 * resume or cancel it. The payment provider only charges a card; which provider it is doesn't matter here.
 */

import { getPayload, type Payload } from "payload";
import configPromise from "@payload-config";
import type { Currency, Order, PaymentMethod, SalesChannel, Subscription } from "@/payload-types";
import { getPaymentAdapter } from "@/amerta/payments";
import type { SavedPaymentRef } from "@/amerta/payments/types";
import { addFrequency, cleanFrequency, frequencyDays, frequencyKey, getSubscriptionOffer, offersSubscription, sameFrequency, subscriberPrice, type Frequency } from "@/amerta/core/utilities/subscriptions";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency";
import { getExchangeRate } from "@/amerta/core/utilities/get-exchange-rate";
import { getProductPrice } from "@/amerta/core/utilities/get-product-price";
import { getAllProductOptions } from "@/amerta/core/utilities/get-product-options";
import { findMatchingVariant, isInStock } from "@/amerta/core/utilities/is-in-stock";
import { calculateShippingById } from "@/amerta/core/utilities/calculate-shipping-by-id";
import { calculateTax } from "@/amerta/core/utilities/calculate-tax";
import { unitPrice } from "@/amerta/core/utilities/cart";
import { saveOrderPayment } from "@/amerta/core/utilities/save-order-payment";
import { createOrderKey } from "@/amerta/core/utilities/create-order-key";
import { getURL } from "@/amerta/utilities/getURL";
import { sendSubscriptionEmail } from "@/amerta/utilities/emails/sendSubscriptionEmail";

const DAY = 24 * 60 * 60 * 1000;
/** A declined renewal is tried again this many days after each failure; after the last one it is paused */
export const RETRY_DAYS = [1, 3, 7];

type By = "customer" | "shop" | "system";
type Sub = Subscription & Record<string, any>;

const idOf = (value: any): string | null => (value == null ? null : typeof value === "object" ? String(value.id) : String(value));
const round = (n: number) => Math.round(n * 100) / 100;
const getPayloadInstance = () => getPayload({ config: configPromise });
const settingsOf = async (payload: Payload) => ((await payload.findGlobal({ slug: "ecommerce-settings", depth: 0 }).catch(() => null)) as any)?.subscriptions || {};

/** One line of the subscription's record of changes */
const event = (by: By, action: string, note?: string | null) => ({ at: new Date().toISOString(), by, action, note: note || null });
const withEvent = (sub: Sub, by: By, action: string, note?: string | null) => [...(sub.events || []).map((e: any) => ({ ...e })), event(by, action, note)].slice(-200);

async function saveSub(payload: Payload, sub: Sub, data: Record<string, any>): Promise<Sub> {
  return (await payload.update({ collection: "subscriptions", id: sub.id, data: data as any, depth: 1, overrideAccess: true, context: { subscriptionEngine: true } })) as Sub;
}

async function loadSub(payload: Payload, id: string): Promise<Sub | null> {
  return (await payload.findByID({ collection: "subscriptions", id, depth: 1, overrideAccess: true }).catch(() => null)) as Sub | null;
}

/** Payment providers keep only the currencies a payment method takes: the amount in one it takes (as at checkout) */
async function amountForMethod(order: Order, method: PaymentMethod): Promise<{ amount: number; currencyCode: string; currency: Currency }> {
  const salesChannel = (await getSalesChannel()) as SalesChannel;
  const customerCurrency = order.customerCurrency as Currency;
  const supported = (method.currencies || []).filter((c): c is Currency => typeof c === "object");
  const found = supported.find((c) => c.code?.toLowerCase() === customerCurrency?.code?.toLowerCase());
  if (found || !supported.length) return { amount: round(order.customerTotal), currencyCode: String(customerCurrency.code).toUpperCase(), currency: customerCurrency };
  const first = supported[0]!;
  return { amount: round(order.customerTotal * getExchangeRate(customerCurrency, first, salesChannel)), currencyCode: String(first.code).toUpperCase(), currency: first };
}

/** The saved card's references, as kept on a subscription */
const savedOf = (sub: Sub): SavedPaymentRef | null =>
  sub.payment?.methodRef ? { provider: sub.payment.provider || "", customerRef: sub.payment.customerRef || null, methodRef: sub.payment.methodRef, label: sub.payment.label || null, testMode: !!sub.payment.testMode } : null;

/* -------------------------------------------------------------------------------------------------------------
 * Starting a subscription, and recording a paid renewal
 * ----------------------------------------------------------------------------------------------------------- */

/**
 * Called when an order's payment succeeded (see save-order-payment.ts). A renewal order brings its subscription
 * back to active; a checkout order with subscription items starts one subscription per frequency.
 */
export async function onOrderPaid(args: { orderId: string; transactionId: string; raw: any; paymentMethodId: string; automatic?: boolean }) {
  const payload = await getPayloadInstance();
  const order = (await payload.findByID({ collection: "orders", id: args.orderId, depth: 1, overrideAccess: true }).catch(() => null)) as Order | null;
  if (!order) return;
  const method = (typeof order.paymentMethod === "object" ? order.paymentMethod : await payload.findByID({ collection: "payment-method", id: args.paymentMethodId, depth: 1 })) as PaymentMethod;
  const adapter = getPaymentAdapter(method.type);
  const saved = adapter?.getSavedPayment ? await adapter.getSavedPayment({ order, raw: args.raw, method, transactionId: args.transactionId }).catch((error) => (console.error("Could not read the saved card:", error), null)) : null;

  const renewing = idOf(order.subscription);
  if (renewing) {
    await renewalPaid(payload, renewing, order, saved, !!args.automatic);
    return;
  }

  const lines = (order.items || []).filter((item: any) => item.subscription?.every);
  if (!lines.length) return;
  const already = await payload.find({ collection: "subscriptions", where: { firstOrder: { equals: order.id } }, limit: 1, depth: 0, overrideAccess: true });
  if (already.totalDocs) return;

  // One subscription per frequency: everything that comes every month travels together
  const groups = new Map<string, { frequency: Frequency; items: any[] }>();
  for (const line of lines as any[]) {
    const frequency = cleanFrequency(line.subscription);
    if (!frequency) continue;
    const key = frequencyKey(frequency);
    if (!groups.has(key)) groups.set(key, { frequency, items: [] });
    groups.get(key)!.items.push(line);
  }

  const created: Sub[] = [];
  for (const { frequency, items } of groups.values()) {
    const now = new Date();
    const sub = (await payload.create({
      collection: "subscriptions",
      overrideAccess: true,
      depth: 1,
      data: {
        customer: idOf(order.orderedBy)!,
        status: "active",
        isTest: !!order.isTest,
        locale: order.subscriptionConsent?.locale || null,
        frequency,
        nextDate: addFrequency(now, frequency).toISOString(),
        items: items.map((line: any) => ({
          product: idOf(line.product)!,
          quantity: line.quantity || 1,
          discount: line.subscription?.discount || 0,
          // Kept as plain { option: id, value } pairs (the order keeps them as they were in the cart)
          variantOptions: Array.isArray(line.metaData) && line.metaData.length ? line.metaData.map((o: any) => ({ option: idOf(o.option), value: o.value })) : null,
          variantText: line.variantText || null,
          price: line.price,
        })),
        shippingMethod: idOf(order.shippingMethod)!,
        address: stripIds(order.address),
        billingAddress: stripIds(order.billingAddress || order.address),
        paymentMethod: method.id,
        currency: idOf(order.customerCurrency),
        payment: saved ? { ...saved } : { provider: method.type },
        startedAt: now.toISOString(),
        lastActivityAt: now.toISOString(),
        consent: { text: order.subscriptionConsent?.text || "", acceptedAt: order.subscriptionConsent?.acceptedAt || null, ip: order.subscriptionConsent?.ip || "", userAgent: order.subscriptionConsent?.userAgent || "", locale: order.subscriptionConsent?.locale || "" },
        firstOrder: order.id,
        orders: [order.id],
        failedAttempts: 0,
        events: [event("customer", "started", `Order #${order.orderId}`)],
      } as any,
    })) as Sub;
    created.push(sub);
  }

  if (created[0]) {
    await payload.update({ collection: "orders", id: order.id, data: { subscription: created[0].id } as any, overrideAccess: true, context: { inventoryAdjustment: true } }).catch(() => null);
  }
  for (const sub of created) await sendSubscriptionEmail("customer_subscription_started", sub, { amount: estimateAmount(sub, order) });
}

/** About what one renewal costs, in the customer's currency, from what was paid at checkout */
function estimateAmount(sub: Sub, order: Order) {
  const lines = (sub.items || []).reduce((sum: number, item: any) => sum + (item.price || 0) * (item.quantity || 1), 0);
  const taxRate = order.subtotal - (order.discountTotal || 0) > 0 ? (order.tax || 0) / Math.max(1, order.subtotal - (order.discountTotal || 0) + (order.shippingTotal || 0)) : 0;
  return round((lines + (order.shippingTotal || 0)) * (1 + taxRate) * (order.exchangeRate || 1));
}

const stripIds = (address: any) => {
  if (!address || typeof address !== "object") return null;
  const rest = { ...address };
  delete rest.id;
  delete rest.countryName;
  return { ...rest, country: idOf(rest.country) };
};

/** A renewal order was paid: automatically, or by the customer through the link */
async function renewalPaid(payload: Payload, subscriptionId: string, order: Order, saved: SavedPaymentRef | null, automatic: boolean) {
  const sub = await loadSub(payload, subscriptionId);
  if (!sub) return;
  const orders = Array.from(new Set([...(sub.orders || []).map(idOf), String(order.id)].filter(Boolean))) as string[];
  const data: Record<string, any> = {
    status: sub.status === "cancelled" ? "cancelled" : "active",
    statusReason: null,
    failedAttempts: 0,
    nextRetryAt: null,
    lastError: null,
    pendingOrder: null,
    orders,
    events: withEvent(sub, automatic ? "system" : "customer", "renewed", `Order #${order.orderId}`),
    items: (sub.items || []).map((item: any) => {
      const line = (order.items || []).find((l: any) => idOf(l.product) === idOf(item.product));
      return { ...item, product: idOf(item.product), price: line ? line.price : item.price };
    }),
  };
  // Paid by the customer: that counts as activity, and the card they used becomes the subscription's card
  if (!automatic) {
    data.lastActivityAt = new Date().toISOString();
    data.needsConfirmation = false;
  }
  if (saved && (!sub.payment?.methodRef || sub.cardUpdateRequested || saved.methodRef !== sub.payment?.methodRef)) {
    const previous = savedOf(sub);
    data.payment = { ...saved };
    data.cardUpdateRequested = false;
    if (previous && previous.methodRef !== saved.methodRef) await forgetCard(payload, sub, previous);
  }
  const updated = await saveSub(payload, sub, data);
  await sendSubscriptionEmail("customer_subscription_renewed", updated, { order });
}

/** Removes a card at the provider, unless another subscription still renews with it */
async function forgetCard(payload: Payload, sub: Sub, saved: SavedPaymentRef) {
  try {
    const others = await payload.find({
      collection: "subscriptions",
      where: { and: [{ id: { not_equals: sub.id } }, { "payment.methodRef": { equals: saved.methodRef } }, { status: { not_equals: "cancelled" } }] },
      limit: 1,
      depth: 0,
      overrideAccess: true,
    });
    if (others.totalDocs) return;
    const method = (typeof sub.paymentMethod === "object" ? sub.paymentMethod : await payload.findByID({ collection: "payment-method", id: String(sub.paymentMethod), depth: 0 })) as PaymentMethod;
    await getPaymentAdapter(method.type)?.deleteSaved?.({ saved, method, isTest: !!sub.isTest });
  } catch (error) {
    console.error(`Subscription ${sub.reference}: the saved card could not be removed at the provider`, error);
  }
}

/* -------------------------------------------------------------------------------------------------------------
 * Renewing
 * ----------------------------------------------------------------------------------------------------------- */

/** Makes the renewal order: today's prices less the subscriber discount, stock checked, delivery and tax as at checkout */
async function createRenewalOrder(payload: Payload, sub: Sub): Promise<Order | { problem: string }> {
  const options = await getAllProductOptions();
  const lines: any[] = [];
  const missing: string[] = [];
  for (const item of sub.items || []) {
    const product: any = await payload.findByID({ collection: "products", id: idOf(item.product)!, depth: 0, overrideAccess: true }).catch(() => null);
    const variantOptions = Array.isArray(item.variantOptions) ? (item.variantOptions as any[]) : [];
    if (!product || product._status !== "published" || !isInStock(product, variantOptions, item.quantity || 1)) {
      missing.push(product?.title || "a product");
      continue;
    }
    const pricing = getProductPrice(product, variantOptions, options);
    const base = unitPrice({ price: pricing.price, salePrice: pricing.salePrice });
    if (!base) {
      missing.push(product.title);
      continue;
    }
    const discount = Number(item.discount) || 0;
    const image = product.images?.[0] ? idOf(product.images[0]) : null;
    lines.push({
      product: product.id,
      image,
      quantity: item.quantity || 1,
      price: subscriberPrice(base, discount),
      metaData: variantOptions.length ? variantOptions : null,
      subscription: { every: sub.frequency?.every, unit: sub.frequency?.unit, discount },
    });
  }
  if (!lines.length) return { problem: `Nothing could be sent: ${missing.join(", ")} not available` };

  const subtotal = round(lines.reduce((sum, line) => sum + line.price * line.quantity, 0));
  const address: any = sub.address || {};
  const shipping = await calculateShippingById(idOf(sub.shippingMethod)!, idOf(address.country)!, address.city || "", subtotal);
  const tax = await calculateTax(idOf(address.country)!, subtotal);
  const salesChannel = (await getSalesChannel()) as SalesChannel;
  const defaultCurrency = getDefaultCurrency(salesChannel);
  const currency = (typeof sub.currency === "object" && sub.currency ? sub.currency : defaultCurrency) as Currency;
  let exchangeRate = 1;
  try {
    exchangeRate = getExchangeRate(defaultCurrency, currency, salesChannel);
  } catch {
    exchangeRate = 1;
  }
  const total = subtotal + shipping.total + tax.taxAmount;

  const order = (await payload.create({
    collection: "orders",
    overrideAccess: true,
    depth: 1,
    data: {
      orderedBy: idOf(sub.customer)!,
      status: "pending",
      isTest: !!sub.isTest,
      subscription: sub.id,
      discountTotal: 0,
      subtotal,
      shippingTotal: shipping.total,
      isFreeShipping: shipping.isFree,
      tax: tax.taxAmount,
      total,
      paymentMethod: idOf(sub.paymentMethod)!,
      shippingMethod: idOf(sub.shippingMethod)!,
      orderNote: missing.length ? `Subscription ${sub.reference}: left out (not available) ${missing.join(", ")}` : "",
      exchangeRate,
      customerCurrency: currency.id,
      customerTotal: total * exchangeRate,
      salesChannel: salesChannel.id,
      items: lines,
      address: stripIds(sub.address),
      billingAddress: stripIds(sub.billingAddress || sub.address),
    } as any,
  })) as Order;
  return order;
}

/** Tries to take the money for a renewal order. The subscription's state follows what happened. */
async function chargeRenewal(payload: Payload, sub: Sub, order: Order, settings: any): Promise<void> {
  const method = (typeof sub.paymentMethod === "object" ? sub.paymentMethod : await payload.findByID({ collection: "payment-method", id: String(sub.paymentMethod), depth: 1 })) as PaymentMethod;
  const adapter = getPaymentAdapter(method?.type);
  const saved = savedOf(sub);

  // Paid each time: cash on delivery renewals are simply sent; the others are emailed as a link to pay
  if (!adapter?.chargeSaved || !saved || sub.cardUpdateRequested || !method?.active) {
    if (adapter?.slug === "cod" && !sub.cardUpdateRequested && method?.active) {
      const orderKey = await createOrderKey(order);
      await adapter.confirm(order.customerTotal, (order.customerCurrency as Currency)?.code as any, order.orderId!, getURL(`/checkout/order-received/${orderKey}`, sub.locale), sub.locale || "", order);
      return;
    }
    if (!settings.allowPayByLink && !sub.cardUpdateRequested) {
      await failure(payload, sub, order, "The payment method can't charge a saved card");
      return;
    }
    const updated = await saveSub(payload, sub, { status: "waiting_payment", statusReason: "Waiting for the customer to pay by link", pendingOrder: order.id, events: withEvent(sub, "system", "payment link sent", `Order #${order.orderId}`) });
    await sendSubscriptionEmail("customer_subscription_payment_due", updated, { order });
    return;
  }

  const { amount, currencyCode, currency } = await amountForMethod(order, method);
  let result;
  try {
    result = await adapter.chargeSaved({ saved, method, amount, currencyCode, order, subscriptionId: String(sub.id), isTest: !!sub.isTest });
  } catch (error: any) {
    result = { status: "failed" as const, message: error?.message || String(error) };
  }

  if (result.status === "paid") {
    const salesChannel = (await getSalesChannel()) as SalesChannel;
    const defaultCurrency = getDefaultCurrency(salesChannel);
    let rate = 1;
    try {
      rate = getExchangeRate(defaultCurrency, currency, salesChannel);
    } catch {
      rate = 1;
    }
    await saveOrderPayment({
      transactionId: result.transactionId,
      gateway: method.type,
      amount: round(result.amount / rate),
      currency: currency.id,
      status: "success",
      orderId: order.id,
      rawResponse: result.raw,
      paymentMethodId: method.id,
      automatic: true,
    });
    return;
  }

  if (result.status === "requires_action") {
    const updated = await saveSub(payload, sub, {
      status: "waiting_authentication",
      statusReason: "The bank asks the customer to approve the payment",
      pendingOrder: order.id,
      lastError: result.message,
      events: withEvent(sub, "system", "payment needs approval", result.message),
    });
    await sendSubscriptionEmail("customer_subscription_payment_due", updated, { order, needsAuthentication: true });
    return;
  }

  await failure(payload, sub, order, result.message);
}

/** A declined renewal: tried again after 1, 3 and 7 days, then paused */
async function failure(payload: Payload, sub: Sub, order: Order, message: string) {
  const attempts = (Number(sub.failedAttempts) || 0) + 1;
  const wait = RETRY_DAYS[attempts - 1];
  const nextRetryAt = wait ? new Date(Date.now() + wait * DAY).toISOString() : null;
  const updated = await saveSub(payload, sub, {
    status: wait ? "waiting_payment" : "paused",
    statusReason: wait ? `Payment declined, trying again on ${nextRetryAt!.slice(0, 10)}` : "Paused after the payment was declined several times",
    pausedAt: wait ? sub.pausedAt : new Date().toISOString(),
    failedAttempts: attempts,
    nextRetryAt,
    lastError: String(message || "").slice(0, 500),
    pendingOrder: order.id,
    events: withEvent(sub, "system", wait ? "payment failed" : "paused after failed payments", message),
  });
  await sendSubscriptionEmail("customer_subscription_payment_failed", updated, { order, reason: message, nextRetryAt });
}

/** Renews one subscription that is due: makes its order, moves its date on, and charges it */
async function renew(payload: Payload, sub: Sub, settings: any) {
  const frequency = cleanFrequency(sub.frequency);
  if (!frequency) return;

  // Not confirmed when asked: paused instead of renewed
  if (sub.needsConfirmation) {
    await saveSub(payload, sub, { status: "paused", pausedAt: new Date().toISOString(), statusReason: "Paused: the customer did not confirm they still want it", events: withEvent(sub, "system", "paused", "Not confirmed after a long time without activity") });
    return;
  }

  // The next date moves on now, so a second run can't renew the same period twice
  let next = addFrequency(sub.nextDate || new Date(), frequency);
  while (next.getTime() <= Date.now()) next = addFrequency(next, frequency);
  sub = await saveSub(payload, sub, { nextDate: next.toISOString() });

  const order = await createRenewalOrder(payload, sub);
  if ("problem" in order) {
    await saveSub(payload, sub, { events: withEvent(sub, "system", "skipped", order.problem) });
    return;
  }
  await chargeRenewal(payload, sub, order, settings);
}

/** Tries a declined renewal again, on the same order */
async function retry(payload: Payload, sub: Sub, settings: any) {
  const orderId = idOf(sub.pendingOrder);
  const order = orderId ? ((await payload.findByID({ collection: "orders", id: orderId, depth: 1, overrideAccess: true }).catch(() => null)) as Order | null) : null;
  if (!order || order.status !== "pending") {
    await saveSub(payload, sub, { status: "active", statusReason: null, nextRetryAt: null, pendingOrder: null, failedAttempts: 0 });
    return;
  }
  await chargeRenewal(payload, sub, order, settings);
}

/** The email before a renewal, with links to skip or cancel (and to confirm, after a long time without activity) */
async function remind(payload: Payload, sub: Sub, settings: any) {
  const frequency = cleanFrequency(sub.frequency);
  if (!frequency || !sub.nextDate) return;
  const days = frequencyDays(frequency) >= 28 ? (settings.reminderDaysLong ?? 7) : (settings.reminderDays ?? 3);
  if (!days) return;
  // A reminder for a period shorter than the reminder time would arrive before the last delivery: only half the period then
  const lead = Math.min(days, Math.max(1, Math.floor(frequencyDays(frequency) / 2))) * DAY;
  const due = new Date(sub.nextDate).getTime();
  if (due - Date.now() > lead || due <= Date.now()) return;
  const forDate = new Date(sub.nextDate).toISOString().slice(0, 10);
  if ((sub.reminders || []).some((r: any) => String(r.forDate || "").slice(0, 10) === forDate)) return;

  const months = Number(settings.confirmAfterMonths) || 0;
  const lastActivity = new Date(sub.lastActivityAt || sub.startedAt || sub.createdAt).getTime();
  const needsConfirmation = months > 0 && Date.now() - lastActivity > months * 30 * DAY;

  const updated = await saveSub(payload, sub, {
    needsConfirmation,
    reminders: [...(sub.reminders || []).map((r: any) => ({ ...r })), { sentAt: new Date().toISOString(), forDate }].slice(-100),
  });
  await sendSubscriptionEmail("customer_subscription_reminder", updated);
}

let running = false;

/**
 * The daily run: reminders, renewals that are due, and declined payments to try again. Safe to run more than
 * once a day; what was done is not done again.
 */
export async function runSubscriptions(payload?: Payload): Promise<{ reminded: number; renewed: number; retried: number; errors: number; skipped?: string }> {
  const out = { reminded: 0, renewed: 0, retried: 0, errors: 0 };
  if (running) return { ...out, skipped: "already running" };
  running = true;
  try {
    payload = payload || (await getPayloadInstance());
    const settings = await settingsOf(payload);
    // Turned off with "pause them all": nothing renews (they were paused when it was turned off)
    if (!settings.enabled && settings.whenOff === "pause") return { ...out, skipped: "subscriptions are off" };

    const each = async (where: any, work: (sub: Sub) => Promise<void>, counter: keyof typeof out) => {
      let page = 1;
      for (;;) {
        const found = await payload!.find({ collection: "subscriptions", where, depth: 1, limit: 50, page, overrideAccess: true, sort: "nextDate" });
        for (const sub of found.docs as Sub[]) {
          try {
            await work(sub);
            out[counter]++;
          } catch (error) {
            out.errors++;
            console.error(`Subscription ${sub.reference}: ${String(counter)} failed`, error);
          }
        }
        if (!found.hasNextPage) break;
        page++;
      }
    };

    const now = new Date();
    const soon = new Date(now.getTime() + 31 * DAY).toISOString();
    await each({ and: [{ status: { equals: "active" } }, { nextDate: { greater_than: now.toISOString() } }, { nextDate: { less_than_equal: soon } }] }, (sub) => remind(payload!, sub, settings), "reminded");
    await each({ and: [{ status: { equals: "active" } }, { nextDate: { less_than_equal: now.toISOString() } }] }, (sub) => renew(payload!, sub, settings), "renewed");
    await each({ and: [{ status: { equals: "waiting_payment" } }, { nextRetryAt: { less_than_equal: now.toISOString() } }] }, (sub) => retry(payload!, sub, settings), "retried");
    return out;
  } finally {
    running = false;
  }
}

/* -------------------------------------------------------------------------------------------------------------
 * What the customer or the shop can do
 * ----------------------------------------------------------------------------------------------------------- */

export type SubscriptionAction =
  | { action: "skip" }
  | { action: "pause" }
  | { action: "resume" }
  | { action: "cancel"; reason?: string }
  | { action: "confirm" }
  | { action: "date"; date: string }
  | { action: "frequency"; frequency: Frequency }
  | { action: "items"; items: { index: number; quantity?: number; variantOptions?: { option: string; value: string }[]; remove?: boolean }[] }
  | { action: "card"; saved: SavedPaymentRef }
  | { action: "cardByLink" };

/** The frequencies every item of the subscription still offers */
export async function allowedFrequencies(payload: Payload, sub: Sub): Promise<Frequency[]> {
  let allowed: Frequency[] | null = null;
  for (const item of sub.items || []) {
    const product: any = typeof item.product === "object" ? item.product : await payload.findByID({ collection: "products", id: idOf(item.product)!, depth: 0 }).catch(() => null);
    if (!product) continue;
    const variant = product.type === "variant" ? findMatchingVariant(product, (item.variantOptions as any) || []) : null;
    const offer = getSubscriptionOffer(product, variant);
    const list = offersSubscription(offer) ? offer.frequencies : [];
    allowed = allowed === null ? list : allowed.filter((f) => list.some((g) => sameFrequency(f, g)));
  }
  return allowed || [];
}

/**
 * Changes a subscription. Returns the error to show, or the updated subscription. `by` says who did it: the
 * customer (in their account or through an emailed link), the shop (in the admin) or the system.
 */
export async function applySubscriptionAction(subscriptionId: string, change: SubscriptionAction, by: By): Promise<{ error: string } | { subscription: Sub }> {
  const payload = await getPayloadInstance();
  const sub = await loadSub(payload, subscriptionId);
  if (!sub) return { error: "Subscription not found" };
  const settings = await settingsOf(payload);
  const frequency = cleanFrequency(sub.frequency);
  const now = new Date().toISOString();
  const activity = by === "customer" ? { lastActivityAt: now, needsConfirmation: false } : {};

  if (sub.status === "cancelled" && change.action !== "cancel") return { error: "This subscription is cancelled." };

  switch (change.action) {
    case "skip": {
      if (!frequency || !["active", "paused"].includes(sub.status)) return { error: "Only an active or paused subscription can skip a delivery." };
      const next = addFrequency(sub.nextDate || now, frequency);
      return { subscription: await saveSub(payload, sub, { nextDate: next.toISOString(), ...activity, events: withEvent(sub, by, "skipped a delivery", `Next renewal ${next.toISOString().slice(0, 10)}`) }) };
    }
    case "pause": {
      if (sub.status === "paused") return { subscription: sub };
      return { subscription: await saveSub(payload, sub, { status: "paused", statusReason: by === "customer" ? "Paused by the customer" : by === "shop" ? "Paused by the shop" : "Paused", pausedAt: now, nextRetryAt: null, ...activity, events: withEvent(sub, by, "paused") }) };
    }
    case "resume": {
      if (sub.status === "active") return { subscription: sub };
      if (by === "customer" && !settings.enabled && settings.whenOff === "pause") return { error: "Subscriptions are paused by the shop for now. Please try again later." };
      // Back on its schedule; a renewal date that went by while paused becomes tomorrow
      const next = sub.nextDate && new Date(sub.nextDate).getTime() > Date.now() + DAY ? new Date(sub.nextDate) : new Date(Date.now() + DAY);
      return {
        subscription: await saveSub(payload, sub, { status: "active", statusReason: null, pausedAt: null, failedAttempts: 0, nextRetryAt: null, pendingOrder: null, nextDate: next.toISOString(), ...activity, events: withEvent(sub, by, "resumed") }),
      };
    }
    case "cancel": {
      if (by === "customer" && settings.customersCanCancel === false) return { error: "Please contact us to cancel this subscription. You can pause it any time." };
      if (sub.status === "cancelled") return { subscription: sub };
      const updated = await saveSub(payload, sub, { status: "cancelled", statusReason: change.reason || (by === "customer" ? "Cancelled by the customer" : by === "shop" ? "Cancelled by the shop" : "Cancelled"), cancelledAt: now, nextRetryAt: null, ...activity, events: withEvent(sub, by, "cancelled", change.reason) });
      const saved = savedOf(sub);
      if (saved) await forgetCard(payload, sub, saved);
      await sendSubscriptionEmail("customer_subscription_cancelled", updated, { reason: change.reason });
      return { subscription: updated };
    }
    case "confirm":
      return { subscription: await saveSub(payload, sub, { lastActivityAt: now, needsConfirmation: false, events: withEvent(sub, by, "confirmed") }) };
    case "date": {
      const date = new Date(change.date);
      if (Number.isNaN(date.getTime()) || date.getTime() < Date.now() - DAY) return { error: "Please choose a date from today on." };
      return { subscription: await saveSub(payload, sub, { nextDate: date.toISOString(), ...activity, events: withEvent(sub, by, "moved the next renewal", date.toISOString().slice(0, 10)) }) };
    }
    case "frequency": {
      const wanted = cleanFrequency(change.frequency);
      const allowed = await allowedFrequencies(payload, sub);
      if (!wanted || (by === "customer" && !allowed.some((f) => sameFrequency(f, wanted)))) return { error: "This frequency is not offered for these products." };
      return { subscription: await saveSub(payload, sub, { frequency: wanted, ...activity, events: withEvent(sub, by, "changed how often", frequencyKey(wanted)) }) };
    }
    case "items": {
      const items = (sub.items || []).map((item: any) => ({ ...item, product: idOf(item.product) }));
      for (const edit of change.items || []) {
        const item = items[edit.index];
        if (!item) return { error: "Item not found" };
        if (edit.remove) {
          item._remove = true;
          continue;
        }
        if (edit.quantity !== undefined) {
          const quantity = Math.floor(Number(edit.quantity));
          if (!(quantity >= 1 && quantity <= 99)) return { error: "Please choose a quantity from 1 to 99." };
          item.quantity = quantity;
        }
        if (edit.variantOptions) {
          const product: any = await payload.findByID({ collection: "products", id: item.product, depth: 0 }).catch(() => null);
          const variant = product?.type === "variant" ? findMatchingVariant(product, edit.variantOptions as any) : null;
          if (!product || (product.type === "variant" && !variant)) return { error: "This option is not available." };
          const offer = getSubscriptionOffer(product, variant);
          if (!offersSubscription(offer) || (frequency && !offer.frequencies.some((f) => sameFrequency(f, frequency)))) return { error: "This option can't be had on this subscription." };
          const options = await getAllProductOptions();
          item.variantOptions = edit.variantOptions;
          item.variantText = edit.variantOptions.map((o) => `${options.find((opt) => opt.id === o.option)?.name || ""}: ${o.value}`).join(", ");
          item.discount = offer.discount;
        }
      }
      const kept = items.filter((item: any) => !item._remove);
      if (!kept.length) return { error: "A subscription needs at least one item. Cancel it instead." };
      return { subscription: await saveSub(payload, sub, { items: kept, ...activity, events: withEvent(sub, by, "changed the items") }) };
    }
    case "card": {
      const previous = savedOf(sub);
      const updated = await saveSub(payload, sub, { payment: { ...change.saved }, cardUpdateRequested: false, ...activity, events: withEvent(sub, by, "changed the card", change.saved.label) });
      if (previous && previous.methodRef !== change.saved.methodRef) await forgetCard(payload, sub, previous);
      return { subscription: updated };
    }
    case "cardByLink":
      return { subscription: await saveSub(payload, sub, { cardUpdateRequested: true, ...activity, events: withEvent(sub, by, "asked to pay the next renewal with a new card") }) };
  }
  return { error: "Unknown action" };
}

/** Turning subscriptions off with "pause them all": every running subscription is paused */
export async function pauseAllSubscriptions(payload: Payload) {
  let paused = 0;
  for (;;) {
    const found = await payload.find({ collection: "subscriptions", where: { status: { in: ["active", "waiting_payment", "waiting_authentication"] } }, depth: 0, limit: 100, overrideAccess: true });
    if (!found.docs.length) break;
    for (const sub of found.docs as Sub[]) {
      await saveSub(payload, sub, { status: "paused", statusReason: "Paused: the shop turned subscriptions off", pausedAt: new Date().toISOString(), nextRetryAt: null, events: withEvent(sub, "shop", "paused", "Subscriptions were turned off") });
      paused++;
    }
  }
  return paused;
}

/* -------------------------------------------------------------------------------------------------------------
 * Disputes
 * ----------------------------------------------------------------------------------------------------------- */

/** The subscription a paid order belongs to (its renewal, or the one its checkout started) */
export async function subscriptionOfOrder(payload: Payload, order: Order): Promise<Sub | null> {
  const id = idOf(order.subscription);
  if (id) return loadSub(payload, id);
  const found = await payload.find({ collection: "subscriptions", where: { firstOrder: { equals: order.id } }, limit: 1, depth: 1, overrideAccess: true });
  return (found.docs[0] as Sub) || null;
}

/** What the shop can show about a subscription when a payment is disputed: what was agreed, what was sent, what was paid */
export async function disputeRecord(payload: Payload, sub: Sub) {
  const paid = await payload.find({ collection: "orders", where: { id: { in: (sub.orders || []).map(idOf).filter(Boolean) } }, depth: 0, limit: 100, sort: "createdAt", overrideAccess: true });
  const consent = sub.consent || {};
  const reminders = (sub.reminders || []).map((r: any) => `${String(r.sentAt).slice(0, 10)} (for the renewal of ${String(r.forDate).slice(0, 10)})`);
  const renewals = (paid.docs as Order[]).filter((o) => ["processing", "shipped", "completed"].includes(String(o.status))).map((o) => `#${o.orderId} on ${String(o.paidAt || o.createdAt).slice(0, 10)}`);
  const changes = (sub.events || []).slice(-30).map((e: any) => `${String(e.at).slice(0, 16).replace("T", " ")} ${e.by}: ${e.action}${e.note ? ` (${e.note})` : ""}`);
  return {
    consentText: consent.text || "",
    acceptedAt: consent.acceptedAt || null,
    ip: consent.ip || null,
    userAgent: consent.userAgent || null,
    reminders,
    renewals,
    changes,
    summary: [
      `Subscription ${sub.reference}, started ${String(sub.startedAt || "").slice(0, 10)}, status ${sub.status}.`,
      `At checkout the customer ticked a required box agreeing to: "${consent.text || ""}" on ${consent.acceptedAt || "?"} from IP ${consent.ip || "?"} (${consent.userAgent || "?"}).`,
      reminders.length ? `Reminder emails with one-click skip and cancel links were sent before renewals: ${reminders.join("; ")}.` : "",
      renewals.length ? `Paid renewals before this one, not disputed: ${renewals.join(", ")}.` : "",
      changes.length ? `Record of changes: ${changes.join("; ")}.` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

