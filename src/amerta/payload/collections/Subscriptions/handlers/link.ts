/**
 * @module Collections/Subscriptions/Handlers
 * @title Emailed subscription links
 * @description The links in the subscription emails work without signing in; the signed token is the permission.
 * GET /api/subscriptions/link?token=… tells the page what the link is for; POST /api/subscriptions/link { token }
 * does it. Opening a link never changes anything by itself (mail scanners open links), the customer confirms with a click.
 */

import type { PayloadRequest } from "payload";
import type { Currency, PaymentMethod } from "@/payload-types";
import { sendUncachedResponse } from "@/amerta/utilities/sendUncachedResponse";
import { createTranslator } from "@/amerta/core/utilities/translation";
import { readLinkToken } from "../tokens";
import { applySubscriptionAction } from "../renewal";
import { forCustomer } from "./customer";

const idOf = (value: any): string | null => (value == null ? null : typeof value === "object" ? String(value.id) : String(value));

export const readLink = async (req: PayloadRequest) => {
  const url = new URL(req.url || "", "http://localhost");
  const locale = url.searchParams.get("locale") || undefined;
  const __ = await createTranslator(locale);
  const link = readLinkToken(url.searchParams.get("token"));
  if (!link) return sendUncachedResponse(400, { error: __("This link has expired or is not valid. Please sign in to manage your subscription.") });

  const sub: any = await req.payload.findByID({ collection: "subscriptions", id: link.s, depth: 2, overrideAccess: true, ...(locale && { locale: locale as any }) }).catch(() => null);
  if (!sub) return sendUncachedResponse(404, { error: __("Subscription not found") });
  const settings: any = await req.payload.findGlobal({ slug: "ecommerce-settings", depth: 0 });

  // A link to pay a renewal: the order, and its payment method as the checkout shows it
  let order: any = null;
  if (link.a === "pay" && link.o) {
    const found: any = await req.payload.findByID({ collection: "orders", id: link.o, depth: 2, overrideAccess: true }).catch(() => null);
    if (found && idOf(found.subscription) === String(sub.id)) {
      const method = found.paymentMethod as PaymentMethod;
      order = {
        id: found.id,
        orderId: found.orderId,
        status: found.status,
        total: found.total,
        customerTotal: found.customerTotal,
        exchangeRate: found.exchangeRate,
        currency: found.customerCurrency as Currency,
        country: (found.billingAddress?.country as any)?.iso_2 || (found.address?.country as any)?.iso_2 || null,
        paymentMethod: method ? { id: method.id, name: method.name, label: method.label, type: method.type, publicDescription: method.publicDescription || "", icons: method.icons || [] } : null,
      };
    }
  }

  return sendUncachedResponse(200, { action: link.a, subscription: forCustomer(sub), order, canCancel: settings?.subscriptions?.customersCanCancel !== false });
};

export const useLink = async (req: PayloadRequest) => {
  const body: any = (await req.json?.().catch(() => ({}))) || {};
  const __ = await createTranslator(body.locale);
  const link = readLinkToken(body.token);
  if (!link) return sendUncachedResponse(400, { error: __("This link has expired or is not valid. Please sign in to manage your subscription.") });
  if (!["skip", "cancel", "confirm"].includes(link.a)) return sendUncachedResponse(400, { error: __("Unknown action") });

  const result = await applySubscriptionAction(link.s, { action: link.a as "skip" | "cancel" | "confirm" }, "customer");
  if ("error" in result) return sendUncachedResponse(400, { error: __(result.error) });
  return sendUncachedResponse(200, { subscription: forCustomer(result.subscription) });
};
