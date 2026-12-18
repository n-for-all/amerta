/**
 * @module Collections/Subscriptions/Handlers
 * @title Customer subscription endpoints
 * @description A signed-in customer's own subscriptions (GET /api/subscriptions/mine) and what they change on them
 * (POST /api/subscriptions/:id/action): skip, pause, resume, cancel, how often, the items, and the card.
 */

import type { PayloadRequest } from "payload";
import type { PaymentMethod } from "@/payload-types";
import { getPaymentAdapter } from "@/amerta/payments";
import { sendUncachedResponse } from "@/amerta/utilities/sendUncachedResponse";
import { createTranslator } from "@/amerta/core/utilities/translation";
import { allowedFrequencies, applySubscriptionAction, type SubscriptionAction } from "../renewal";

const idOf = (value: any): string | null => (value == null ? null : typeof value === "object" ? String(value.id) : String(value));

/** What a customer may see of a subscription: the provider's references to the card stay on the server */
export function forCustomer(sub: any) {
  const rest = { ...(sub || {}) };
  const payment = rest.payment;
  for (const key of ["payment", "consent", "events", "reminders", "counter"]) delete rest[key];
  const method = typeof sub?.paymentMethod === "object" ? sub.paymentMethod : null;
  return {
    ...rest,
    payment: { label: payment?.label || null, provider: payment?.provider || null },
    paymentMethod: method ? { id: method.id, label: method.label, name: method.name, type: method.type } : idOf(sub?.paymentMethod),
  };
}

const customerOf = (req: PayloadRequest) => (req.user && req.user.collection === "customers" ? req.user : null);

export const mySubscriptions = async (req: PayloadRequest) => {
  const customer = customerOf(req);
  if (!customer) return sendUncachedResponse(401, { error: "Please sign in" });
  const locale = (req.query as any)?.locale;
  const found = await req.payload.find({
    collection: "subscriptions",
    where: { customer: { equals: customer.id } },
    depth: 2,
    limit: 100,
    sort: "-createdAt",
    ...(locale && { locale }),
    overrideAccess: true,
  });
  const settings: any = await req.payload.findGlobal({ slug: "ecommerce-settings", depth: 0 });
  const docs = await Promise.all(
    found.docs.map(async (sub: any) => {
      const method = typeof sub.paymentMethod === "object" ? (sub.paymentMethod as PaymentMethod) : null;
      const adapter = method ? getPaymentAdapter(method.type) : null;
      return {
        ...forCustomer(sub),
        allowedFrequencies: await allowedFrequencies(req.payload, sub),
        // The card can be changed on the spot, or else the next renewal is paid by link with the new card
        cardUpdate: adapter?.startCardUpdate ? "now" : adapter?.chargeSaved ? "next" : null,
      };
    }),
  );
  return sendUncachedResponse(200, { docs, canCancel: settings?.subscriptions?.customersCanCancel !== false });
};

export const customerAction = async (req: PayloadRequest) => {
  const customer = customerOf(req);
  const body: any = (await req.json?.().catch(() => ({}))) || {};
  const __ = await createTranslator(body.locale);
  if (!customer) return sendUncachedResponse(401, { error: __("Please sign in") });

  const id = String(req.routeParams?.id || "");
  const sub: any = await req.payload.findByID({ collection: "subscriptions", id, depth: 1, overrideAccess: true }).catch(() => null);
  if (!sub || idOf(sub.customer) !== String(customer.id)) return sendUncachedResponse(404, { error: __("Subscription not found") });

  const method = typeof sub.paymentMethod === "object" ? (sub.paymentMethod as PaymentMethod) : null;
  const adapter = method ? getPaymentAdapter(method.type) : null;
  const saved = sub.payment?.methodRef ? { provider: sub.payment.provider, customerRef: sub.payment.customerRef, methodRef: sub.payment.methodRef, label: sub.payment.label, testMode: sub.payment.testMode } : null;

  let change: SubscriptionAction | null = null;
  try {
    switch (body.action) {
      case "skip":
      case "pause":
      case "resume":
      case "cancel":
      case "confirm":
        change = { action: body.action };
        break;
      case "frequency":
        change = { action: "frequency", frequency: body.frequency };
        break;
      case "items":
        change = { action: "items", items: Array.isArray(body.items) ? body.items : [] };
        break;
      case "card-start": {
        // The storefront's card form needs this to save a new card with the provider
        if (!adapter?.startCardUpdate || !method || !saved) return sendUncachedResponse(400, { error: __("The card can't be changed here.") });
        const started = await adapter.startCardUpdate({ saved, method, isTest: !!sub.isTest, email: (customer as any).email });
        return sendUncachedResponse(200, { ...started, method: { id: method.id, type: method.type } });
      }
      case "card-finish": {
        if (!adapter?.finishCardUpdate || !method || !saved || typeof body.reference !== "string") return sendUncachedResponse(400, { error: __("The card can't be changed here.") });
        const next = await adapter.finishCardUpdate({ saved, method, isTest: !!sub.isTest, reference: body.reference });
        change = { action: "card", saved: next };
        break;
      }
      case "card-next":
        change = { action: "cardByLink" };
        break;
    }
  } catch (error: any) {
    console.error("Subscription card change failed:", error);
    return sendUncachedResponse(400, { error: __("The card could not be saved. Please try again.") });
  }
  if (!change) return sendUncachedResponse(400, { error: __("Unknown action") });

  const result = await applySubscriptionAction(id, change, "customer");
  if ("error" in result) return sendUncachedResponse(400, { error: __(result.error) });
  return sendUncachedResponse(200, { subscription: forCustomer(result.subscription) });
};
