import { getPayload } from "payload";
import configPromise from "@payload-config";
import { Currency, Customer, Order, Subscription } from "@/payload-types";
import { SUBSCRIPTION_EMAILS } from "@/amerta/collections/EmailTemplates";
import emailTemplates from "@/amerta/core/data/email-templates.json";
import { generateEmailTemplate } from "./generateEmailTemplate";
import { describeFrequency, frequencyDays, cleanFrequency } from "@/amerta/core/utilities/subscriptions";
import { createTranslator } from "@/amerta/core/utilities/translation";
import { formatPrice } from "@/amerta/core/utilities/format-price";
import { subscriptionLink } from "@/amerta/collections/Subscriptions/tokens";

export type SubscriptionEmail = (typeof SUBSCRIPTION_EMAILS)[number];

/** A store made before subscriptions existed gets the template added to its Email Templates, so it can be changed there */
async function ensureTemplate(payload: any, type: SubscriptionEmail) {
  const kept = await payload.find({ collection: "email-templates", where: { type: { equals: type } }, limit: 1, depth: 0 });
  if (kept.totalDocs) return;
  const fallback = (emailTemplates as any[]).find((template) => template.type === type);
  if (fallback) await payload.create({ collection: "email-templates", data: { type, subject: fallback.subject, body: fallback.body, enabled: true } });
}

/**
 * Sends one of the subscription emails to the subscription's customer. The links in it (skip, cancel, confirm, pay,
 * manage) are signed, so they work without signing in. Never throws: an email that can't be sent must not stop a renewal.
 * `extra` adds to what the template can show, e.g. the order, the amount, why a payment failed.
 */
export async function sendSubscriptionEmail(type: SubscriptionEmail, subscription: Subscription, extra: { order?: Order | null; amount?: number | null; reason?: string | null; nextRetryAt?: string | null; needsAuthentication?: boolean } = {}) {
  try {
    const payload = await getPayload({ config: configPromise });
    const customer = (typeof subscription.customer === "object" ? subscription.customer : await payload.findByID({ collection: "customers", id: subscription.customer, depth: 0 })) as Customer;
    if (!customer) return false;

    await ensureTemplate(payload, type).catch((error) => console.error(`Could not add the "${type}" email template:`, error));

    const settings: any = await payload.findGlobal({ slug: "ecommerce-settings", depth: 0 });
    const locale = subscription.locale || subscription.consent?.locale || undefined;
    const __ = await createTranslator(locale);
    const frequency = cleanFrequency(subscription.frequency);
    const currency = (subscription.currency && typeof subscription.currency === "object" ? subscription.currency : subscription.currency ? await payload.findByID({ collection: "currency", id: subscription.currency, depth: 0 }).catch(() => null) : null) as Currency | null;
    const order = extra.order || null;
    // Amounts: the order's, as the customer pays it, or an estimate from the items
    const amount = extra.amount ?? (order ? order.customerTotal : null);
    const amountText = amount !== null && amount !== undefined ? formatPrice(amount, (order?.customerCurrency as Currency) || currency, 1) : "";

    const items = await Promise.all(
      (subscription.items || []).map(async (item) => {
        const product: any = typeof item.product === "object" ? item.product : await payload.findByID({ collection: "products", id: item.product, depth: 0, ...(locale && { locale: locale as any }) }).catch(() => null);
        return { title: product?.title || "", variantText: item.variantText || "", quantity: item.quantity };
      }),
    );

    const reminderDays = frequency && frequencyDays(frequency) >= 28 ? settings?.subscriptions?.reminderDaysLong : settings?.subscriptions?.reminderDays;
    const id = String(subscription.id);
    const { sendTemplate } = await generateEmailTemplate(type);
    await sendTemplate({
      customer,
      props: {
        title: __("Your subscription"),
        user: customer,
        subscription: { ...subscription, items },
        order,
        amountText,
        frequencyText: frequency ? describeFrequency(frequency, __) : "",
        reminderDays: reminderDays ?? null,
        canCancel: settings?.subscriptions?.customersCanCancel !== false,
        needsConfirmation: !!subscription.needsConfirmation,
        needsAuthentication: !!extra.needsAuthentication,
        reason: extra.reason || "",
        nextRetryAt: extra.nextRetryAt || null,
        manageUrl: subscriptionLink(id, "manage", locale),
        skipUrl: subscriptionLink(id, "skip", locale),
        cancelUrl: subscriptionLink(id, "cancel", locale),
        confirmUrl: subscriptionLink(id, "confirm", locale),
        payUrl: order ? subscriptionLink(id, "pay", locale, { orderId: String(order.id) }) : "",
      },
    });
    return true;
  } catch (error) {
    console.error(`Subscription email "${type}" could not be sent:`, error);
    return false;
  }
}
