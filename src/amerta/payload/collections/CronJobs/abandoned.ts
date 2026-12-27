/**
 * @module Collections/CronJobs
 * @title Abandoned order and cart reminders
 * @description
 * - Abandoned order: the customer reached payment and left, so the order is saved but pending. Before each email the
 *   payment gateway is asked whether they paid after all (if so the payment is recorded and nothing is sent).
 *   The email links to /checkout/continue/<order key>, which pays that same order.
 * - Abandoned cart: a signed-in customer left items in the cart without reaching payment.
 * Each reminder is claimed in the database before it is sent (remindersSent goes up by one only if it hasn't
 * changed), so two runs at once can't send it twice. Unsubscribed addresses are never emailed.
 */
import crypto from "node:crypto";
import type { Payload, PayloadRequest } from "payload";
import emailTemplates from "@/amerta/core/data/email-templates.json";
import { generateEmailTemplate } from "@/amerta/utilities/emails/generateEmailTemplate";
import { createOrderKey } from "@/amerta/core/utilities/create-order-key";
import { getServerSideURL, getURL } from "@/amerta/utilities/getURL";
import { getCart } from "@/amerta/core/utilities/get-cart";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency";
import { addActivity, withActivityActor } from "@/amerta/fields/activity";
import { lookupAndRecordPayment } from "../Orders/handlers/check-status";
import type { CronJobDefinition } from "./runner";
import { at, type AdminKey } from "@/amerta/i18n/admin";

type Result = "sent" | "skipped" | "paid" | "failed";
/** What happened to one reminder. The note is a dictionary key with values (a value starting with "@" is itself a key), or plain text such as an error */
export type Outcome = { sent: boolean; result: Result; noteKey?: AdminKey; noteValues?: Record<string, string | number>; note?: string };

export const RESULT_KEYS: Record<Result, AdminKey> = { sent: "reminder_sent", skipped: "reminder_skipped", paid: "reminder_paidAfterAll", failed: "reminder_failed" };
const fillKeys = (values: Record<string, string | number> | undefined, req?: PayloadRequest) =>
  values ? Object.fromEntries(Object.entries(values).map(([name, value]) => [name, typeof value === "string" && value.startsWith("@") ? at(value.slice(1) as AdminKey, null, req) : value])) : undefined;
/** The outcome in words ("Sent", "Skipped"…), in the language of `req`, else the store's default */
export const resultText = (outcome: Outcome, req?: PayloadRequest) => at(RESULT_KEYS[outcome.result], null, req);
/** The outcome's note in words */
export const noteText = (outcome: Outcome, req?: PayloadRequest) => (outcome.noteKey ? at(outcome.noteKey, fillKeys(outcome.noteValues, req), req) : outcome.note || "");

const STATUS_KEYS: Record<string, AdminKey> = { pending: "orderStatus_pending", processing: "orderStatus_processing", shipped: "orderStatus_shipped", completed: "orderStatus_completed", cancelled: "orderStatus_cancelled", refunded: "orderStatus_refunded", "on-hold": "orderStatus_onHold" };

const model = (payload: Payload, slug: string) => (payload.db as any)?.collections?.[slug];
const lower = (value: unknown) => String(value || "").trim().toLowerCase();

async function ecommerceSettings(payload: Payload): Promise<any> {
  return payload.findGlobal({ slug: "ecommerce-settings" as any, depth: 0, overrideAccess: true }).catch(() => ({}));
}

/** Stores made before these templates existed get them the first time one is needed (switched on) */
async function ensureTemplate(payload: Payload, type: "customer_abandoned_order" | "customer_abandoned_cart") {
  const found = await payload.find({ collection: "email-templates", where: { type: { equals: type } }, limit: 1, depth: 0, overrideAccess: true });
  if (found.totalDocs) return;
  const fallback = (emailTemplates as any[]).find((template) => template.type === type);
  if (fallback) await payload.create({ collection: "email-templates", data: { ...fallback, enabled: true } as any, overrideAccess: true });
}

// ---------- Unsubscribe ----------

const sign = (secret: string, email: string) => crypto.createHmac("sha256", secret).update(`reminders:${email}`).digest("base64url").slice(0, 32);
export const unsubscribeUrl = (payload: Payload, email: string) => `${getServerSideURL()}/api/customers/stop-reminders?e=${encodeURIComponent(Buffer.from(lower(email)).toString("base64url"))}&s=${sign(payload.secret, lower(email))}`;

async function unsubscribed(payload: Payload, email: string) {
  const found = await payload.find({
    collection: "customers",
    where: { and: [{ remindersOptOut: { equals: true } }, { or: [{ email: { equals: lower(email) } }, { contact_email: { like: lower(email) } }] }] },
    limit: 5,
    depth: 0,
    overrideAccess: true,
    select: { email: true, contact_email: true } as any,
  });
  return found.docs.some((c: any) => lower(c.email) === lower(email) || lower(c.contact_email) === lower(email));
}

/** GET /api/customers/stop-reminders?e=…&s=…: the Unsubscribe link in reminder emails */
export async function stopRemindersHandler(req: PayloadRequest) {
  const q: any = req.query || {};
  const page = (title: string, text: string, status = 200) =>
    new Response(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="font-family:-apple-system,Helvetica,Arial,sans-serif;max-width:480px;margin:80px auto;padding:0 20px;color:#333"><h1 style="font-size:22px">${title}</h1><p>${text}</p></body></html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
  let email = "";
  try {
    email = lower(Buffer.from(String(q.e || ""), "base64url").toString("utf8"));
  } catch {}
  const expected = email ? sign(req.payload.secret, email) : "";
  const given = String(q.s || "");
  if (!email || given.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return page("Link not valid", "This unsubscribe link isn't valid. Please use the link from the latest email.", 400);

  const found = await req.payload.find({
    collection: "customers",
    where: { or: [{ email: { equals: email } }, { contact_email: { like: email } }] },
    limit: 100,
    depth: 0,
    overrideAccess: true,
    select: { email: true, contact_email: true } as any,
  });
  for (const c of found.docs as any[]) {
    if (lower(c.email) === email || lower(c.contact_email) === email) await model(req.payload, "customers")?.updateOne({ _id: c.id }, { $set: { remindersOptOut: true } }, { timestamps: false });
  }
  return page("You're unsubscribed", "You won't get reminder emails about unfinished orders or carts any more. Emails about orders you place are still sent.");
}

// ---------- Abandoned order ----------

const REMINDABLE = ["abandoned", "not_started", "failed"];

/**
 * Sends the Abandoned Order email for one order, if it really is waiting for payment. Used by the order action
 * (manual) and the cron job (automatic).
 */
export async function sendAbandonedOrderEmail(payload: Payload, orderId: string, opts: { manual?: boolean } = {}): Promise<Outcome> {
  const order: any = await payload.findByID({ collection: "orders", id: orderId, depth: 2, overrideAccess: true }).catch(() => null);
  if (!order) return { sent: false, result: "skipped", noteKey: "reminder_orderNotFound" };
  if (order.status !== "pending") return { sent: false, result: "skipped", noteKey: "reminder_orderNotPending", noteValues: { status: STATUS_KEYS[order.status] ? `@${STATUS_KEYS[order.status]}` : order.status } };
  const method = typeof order.paymentMethod === "object" ? order.paymentMethod : null;
  if (method?.type === "cod") return { sent: false, result: "skipped", noteKey: "reminder_cod" };

  // Did they pay after all? Never tell someone who paid that they forgot
  const lookup = await lookupAndRecordPayment(payload, order);
  if ("error" in lookup) return { sent: false, result: "skipped", noteKey: lookup.noLookup ? "reminder_cantConfirm" : "reminder_gatewayUnreachable", noteValues: { error: lookup.error } };
  if (lookup.result.state === "paid") return { sent: false, result: "paid", noteKey: lookup.recorded ? "reminder_paymentRecorded" : "reminder_alreadyPaid" };
  if (!REMINDABLE.includes(lookup.result.state)) return { sent: false, result: "skipped", noteKey: "reminder_paymentState", noteValues: { state: lookup.result.state } };

  const customer = typeof order.orderedBy === "object" ? order.orderedBy : null;
  const email = customer ? (customer.hasAccount === "1" ? customer.email : customer.contact_email) : "";
  if (!email) return { sent: false, result: "skipped", noteKey: "reminder_noEmail" };
  if (await unsubscribed(payload, email)) return { sent: false, result: "skipped", noteKey: "reminder_unsubscribed", noteValues: { email } };

  // Claim it: counts up only if nobody else just did
  const before = Number(order.remindersSent || 0);
  const claimed = await model(payload, "orders").updateOne({ _id: order.id, $or: [{ remindersSent: before }, ...(before === 0 ? [{ remindersSent: { $exists: false } }, { remindersSent: null }] : [])] }, { $set: { lastReminderAt: new Date() }, $inc: { remindersSent: 1 } }, { timestamps: false });
  if (!claimed?.modifiedCount) return { sent: false, result: "skipped", noteKey: "reminder_claimedElsewhere" };

  try {
    await ensureTemplate(payload, "customer_abandoned_order");
    const { sendTemplate } = await generateEmailTemplate("customer_abandoned_order");
    const continueUrl = getURL(`/checkout/continue/${encodeURIComponent(await createOrderKey(order))}`);
    await sendTemplate({ customer, props: { user: customer, order, continueUrl, unsubscribeUrl: unsubscribeUrl(payload, email) } });
    return { sent: true, result: "sent", noteKey: opts.manual ? "reminder_orderSentNoteManual" : "reminder_orderSentNote", noteValues: { count: before + 1, email } };
  } catch (e: any) {
    // Not sent: give the claim back so the next run can try again
    await model(payload, "orders").updateOne({ _id: order.id }, { $set: { lastReminderAt: order.lastReminderAt || null }, $inc: { remindersSent: -1 } }, { timestamps: false });
    const turnedOff = /not found or not enabled/.test(String(e?.message));
    return turnedOff ? { sent: false, result: "failed", noteKey: "reminder_orderTemplateOff" } : { sent: false, result: "failed", note: e?.message || String(e) };
  }
}

export const abandonedOrdersJob: CronJobDefinition = {
  key: "abandoned-orders",
  name: at("reminder_ordersJobName"),
  description: at("reminder_ordersJobDescription"),
  everyMinutes: 5,
  offReason: async (payload) => ((await ecommerceSettings(payload))?.abandonedOrders?.enabled ? null : at("abandoned_offInSettings")),
  run: async (ctx) => {
    const settings = (await ecommerceSettings(ctx.payload))?.abandonedOrders || {};
    const now = Date.now();
    const first = Math.max(15, Number(settings.firstAfterMinutes ?? 60)) * 60_000;
    const second = Math.max(0, Number(settings.secondAfterHours ?? 24)) * 3_600_000;
    const maxAge = Math.max(1, Number(settings.maxAgeDays ?? 3)) * 86_400_000;
    const most = second > 0 ? 2 : 1;

    const candidates = await ctx.payload.find({
      collection: "orders",
      where: {
        and: [
          { status: { equals: "pending" } },
          { createdAt: { greater_than: new Date(now - maxAge).toISOString() } },
          { createdAt: { less_than_equal: new Date(now - first).toISOString() } },
          { or: [{ remindersSent: { less_than: most } }, { remindersSent: { exists: false } }] },
        ],
      },
      sort: "createdAt",
      limit: 100,
      depth: 0,
      overrideAccess: true,
      select: { orderId: true, createdAt: true, remindersSent: true, lastReminderAt: true } as any,
    });

    let sent = 0, paid = 0, skipped = 0, failed = 0, checked = 0;
    for (const order of candidates.docs as any[]) {
      if (await ctx.shouldStop()) break;
      const count = Number(order.remindersSent || 0);
      // The second email waits until `second` after the order, and at least an hour after the first
      if (count >= 1 && (now - new Date(order.createdAt).getTime() < second || (order.lastReminderAt && now - new Date(order.lastReminderAt).getTime() < 3_600_000))) continue;
      checked++;
      const outcome = await sendAbandonedOrderEmail(ctx.payload, order.id);
      if (outcome.sent) sent++;
      else if (outcome.result === "paid") paid++;
      else if (outcome.result === "failed") failed++;
      else skipped++;
      ctx.log({ label: at("reminder_orderLabel", { orderId: order.orderId }), result: resultText(outcome), note: noteText(outcome), url: `/admin/collections/orders/${order.id}` });
    }
    const parts = [at("reminder_partSent", { count: sent }), paid ? at("reminder_partPaid", { count: paid }) : "", skipped ? at("reminder_partSkipped", { count: skipped }) : "", failed ? at("reminder_partFailed", { count: failed }) : ""].filter(Boolean).join(at("reminder_partsJoin"));
    return { summary: checked ? at(checked === 1 ? "reminder_checkedOrder" : "reminder_checkedOrders", { count: checked, parts }) : at("reminder_nothing") };
  },
};

// ---------- Abandoned cart ----------

async function sendAbandonedCartEmail(payload: Payload, cart: any): Promise<Outcome> {
  const customer: any = typeof cart.customer === "object" ? cart.customer : await payload.findByID({ collection: "customers", id: cart.customer, depth: 0, overrideAccess: true }).catch(() => null);
  if (!customer || customer.hasAccount === "0" || !customer.email) return { sent: false, result: "skipped", noteKey: "reminder_noCustomerOnCart" };
  if (await unsubscribed(payload, customer.email)) return { sent: false, result: "skipped", noteKey: "reminder_unsubscribed", noteValues: { email: customer.email } };

  // Reached checkout since? Then it's an order (reminded as an abandoned order if unpaid), not a cart
  const since = new Date(new Date(cart.updatedAt).getTime() - 60_000).toISOString();
  const orders = await payload.find({ collection: "orders", where: { and: [{ or: [{ orderedBy: { equals: customer.id } }, { claimedBy: { equals: customer.id } }] }, { createdAt: { greater_than: since } }] }, limit: 1, depth: 0, overrideAccess: true, select: { id: true } as any });
  if (orders.docs.length) return { sent: false, result: "skipped", noteKey: "reminder_orderedSince" };

  const full = await getCart(cart.cartId).catch(() => null);
  const items = ((full?.items || []) as any[])
    .filter((item) => item && typeof item.product === "object")
    .map((item) => ({ name: item.product.title, variantText: (item.variantOptions || []).map((v: any) => v?.value).filter(Boolean).join(", "), quantity: item.quantity, price: Number(item.salePrice || item.price || 0) * Number(item.quantity || 1) }));
  if (!items.length) return { sent: false, result: "skipped", noteKey: "reminder_cartEmpty" };

  const before = Number(cart.remindersSent || 0);
  const claimed = await model(payload, "cart").updateOne({ _id: cart.id, $or: [{ remindersSent: before }, ...(before === 0 ? [{ remindersSent: { $exists: false } }, { remindersSent: null }] : [])] }, { $set: { lastReminderAt: new Date() }, $inc: { remindersSent: 1 } }, { timestamps: false });
  if (!claimed?.modifiedCount) return { sent: false, result: "skipped", noteKey: "reminder_claimedElsewhere" };

  try {
    await ensureTemplate(payload, "customer_abandoned_cart");
    const { sendTemplate } = await generateEmailTemplate("customer_abandoned_cart");
    const salesChannel = await getSalesChannel();
    const currency = salesChannel ? getDefaultCurrency(salesChannel as any)?.code?.toUpperCase() : "";
    await sendTemplate({ customer, props: { user: customer, cart: { id: cart.id }, items, currency, cartUrl: getURL("/cart"), unsubscribeUrl: unsubscribeUrl(payload, customer.email) } });
    return { sent: true, result: "sent", noteKey: "reminder_cartSentNote", noteValues: { email: customer.email } };
  } catch (e: any) {
    await model(payload, "cart").updateOne({ _id: cart.id }, { $set: { lastReminderAt: cart.lastReminderAt || null }, $inc: { remindersSent: -1 } }, { timestamps: false });
    const turnedOff = /not found or not enabled/.test(String(e?.message));
    return turnedOff ? { sent: false, result: "failed", noteKey: "reminder_cartTemplateOff" } : { sent: false, result: "failed", note: e?.message || String(e) };
  }
}

export const abandonedCartsJob: CronJobDefinition = {
  key: "abandoned-carts",
  name: at("reminder_cartsJobName"),
  description: at("reminder_cartsJobDescription"),
  everyMinutes: 15,
  offReason: async (payload) => ((await ecommerceSettings(payload))?.abandonedCarts?.enabled ? null : at("abandoned_offInSettings")),
  run: async (ctx) => {
    const settings = (await ecommerceSettings(ctx.payload))?.abandonedCarts || {};
    const now = Date.now();
    const after = Math.max(1, Number(settings.afterHours ?? 3)) * 3_600_000;
    const maxAge = Math.max(1, Number(settings.maxAgeDays ?? 7)) * 86_400_000;

    const candidates = await ctx.payload.find({
      collection: "cart",
      where: {
        and: [
          { status: { equals: "active" } },
          { customer: { exists: true } },
          { "items.product": { exists: true } },
          { updatedAt: { greater_than: new Date(now - maxAge).toISOString() } },
          { updatedAt: { less_than_equal: new Date(now - after).toISOString() } },
        ],
      },
      sort: "updatedAt",
      limit: 100,
      depth: 0,
      overrideAccess: true,
    });

    let sent = 0, skipped = 0, failed = 0, checked = 0;
    for (const cart of candidates.docs as any[]) {
      if (await ctx.shouldStop()) break;
      // One reminder each time the cart goes idle: skip if already reminded since it last changed
      if (cart.lastReminderAt && new Date(cart.lastReminderAt).getTime() >= new Date(cart.updatedAt).getTime()) continue;
      checked++;
      const outcome = await sendAbandonedCartEmail(ctx.payload, cart);
      if (outcome.sent) sent++;
      else if (outcome.result === "failed") failed++;
      else skipped++;
      ctx.log({ label: at("reminder_cartLabel", { cartId: cart.cartId }), result: resultText(outcome), note: noteText(outcome), url: `/admin/collections/cart/${cart.id}` });
    }
    const parts = [at("reminder_partSent", { count: sent }), skipped ? at("reminder_partSkipped", { count: skipped }) : "", failed ? at("reminder_partFailed", { count: failed }) : ""].filter(Boolean).join(at("reminder_partsJoin"));
    return { summary: checked ? at(checked === 1 ? "reminder_checkedCart" : "reminder_checkedCarts", { count: checked, parts }) : at("reminder_nothing") };
  },
};

/**
 * Cart cleanup: deletes empty carts once they have been idle a day (by default), and carts with items once they have
 * been idle longer than the follow-up window (never before the abandoned cart reminder had its chance). Nothing
 * links to a cart (orders keep their own copy of the items), and a visitor whose cart is gone just gets a new one.
 */
export const cartCleanupJob: CronJobDefinition = {
  key: "cart-cleanup",
  name: at("cleanup_jobName"),
  description: at("cleanup_jobDescription"),
  everyMinutes: 60,
  offReason: async (payload) => ((await ecommerceSettings(payload))?.cartCleanup?.enabled === false ? at("cleanup_offInSettings") : null),
  run: async (ctx) => {
    const all = (await ecommerceSettings(ctx.payload)) || {};
    const settings = all.cartCleanup || {};
    const reminders = all.abandonedCarts || {};
    const emptyHours = Math.max(1, Number(settings.emptyAfterHours ?? 24));
    // Carts with items stay at least as long as the abandoned cart reminders look back
    const keepDays = Math.max(1, Number(settings.deleteAfterDays ?? 30), reminders.enabled ? Number(reminders.maxAgeDays ?? 7) : 0);
    const carts = model(ctx.payload, "cart");
    const now = Date.now();
    const emptyFilter = { updatedAt: { $lt: new Date(now - emptyHours * 3_600_000) }, $or: [{ items: { $exists: false } }, { items: { $size: 0 } }] };
    const oldFilter = { updatedAt: { $lt: new Date(now - keepDays * 86_400_000) } };

    const BATCH = 200;
    const MAX_BATCHES = 25; // up to 5,000 carts per run; the rest go in the next run
    let empty = 0, old = 0;
    for (const [filter, kind] of [[emptyFilter, "empty"], [oldFilter, "old"]] as const) {
      for (let batch = 0; batch < MAX_BATCHES; batch++) {
        if (await ctx.shouldStop()) break;
        const docs: any[] = await carts.find(filter, { cartId: 1, items: 1, updatedAt: 1 }).sort({ updatedAt: 1 }).limit(BATCH).lean();
        if (!docs.length) break;
        await carts.deleteMany({ _id: { $in: docs.map((d) => d._id) } });
        for (const d of docs) {
          const idleDays = Math.floor((now - new Date(d.updatedAt).getTime()) / 86_400_000);
          const count = d.items?.length || 0;
          ctx.log({
            label: at("reminder_cartLabel", { cartId: d.cartId }),
            result: at("cleanup_deleted"),
            note: count ? at("cleanup_noteItems", { count, days: idleDays }) : at("cleanup_noteEmpty", { days: idleDays }),
          });
        }
        if (kind === "empty") empty += docs.length;
        else old += docs.length;
        if (docs.length < BATCH) break;
      }
    }
    if (!empty && !old) return { summary: at("cleanup_nothing") };
    return { summary: at("cleanup_summary", { empty, old, days: keepDays }) };
  },
};

/** The order action "Send abandoned order email": same checks as the automatic one, logged as sent by the staff member */
export const sendAbandonedOrderEmailManually = (payload: Payload, orderId: string, by: string) => withActivityActor(by, () => sendAbandonedOrderEmail(payload, orderId, { manual: true }));

export { addActivity };
