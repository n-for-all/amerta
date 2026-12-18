/**
 * @module Subscriptions
 * @title Subscription helpers
 * @description What a product offers as "Subscribe and save", how often a subscription renews, and the wording shown to
 * the customer. Shared by the storefront and the server, so it imports nothing from either.
 */

export type FrequencyUnit = "day" | "week" | "month";
export type Frequency = { every: number; unit: FrequencyUnit };

/** What one product (or one of its variants) offers to subscribers */
export type SubscriptionOffer = { enabled: boolean; frequencies: Frequency[]; discount: number };

const UNITS: FrequencyUnit[] = ["day", "week", "month"];

/** A frequency as read from a form, a cart line or the database: whole numbers only, at least every 1 day. */
export function cleanFrequency(value: any): Frequency | null {
  if (!value || typeof value !== "object") return null;
  const every = Math.floor(Number(value.every));
  const unit = value.unit as FrequencyUnit;
  if (!Number.isFinite(every) || every < 1 || every > 365 || !UNITS.includes(unit)) return null;
  return { every, unit };
}

export const frequencyKey = (frequency: Frequency | null | undefined) => (frequency ? `${frequency.every}-${frequency.unit}` : "");
export const sameFrequency = (a: Frequency | null | undefined, b: Frequency | null | undefined) => frequencyKey(a) === frequencyKey(b);

/**
 * The product's offer, with a variant's own settings taking over where it has them. A variant can turn
 * subscriptions off for itself, or give its own frequencies and discount.
 */
export function getSubscriptionOffer(product: any, variant?: any): SubscriptionOffer {
  const own = product?.subscription || {};
  const base: SubscriptionOffer = {
    enabled: !!own.enabled,
    frequencies: ((own.frequencies || []) as any[]).map(cleanFrequency).filter(Boolean) as Frequency[],
    discount: Math.min(100, Math.max(0, Number(own.discount) || 0)),
  };
  const override = variant?.subscription;
  if (!base.enabled || !override || !override.mode || override.mode === "inherit") return base;
  if (override.mode === "off") return { ...base, enabled: false };
  const frequencies = ((override.frequencies || []) as any[]).map(cleanFrequency).filter(Boolean) as Frequency[];
  return {
    enabled: true,
    frequencies: frequencies.length ? frequencies : base.frequencies,
    discount: override.discount === null || override.discount === undefined || override.discount === "" ? base.discount : Math.min(100, Math.max(0, Number(override.discount) || 0)),
  };
}

/** True when the offer can actually be bought: turned on with at least one frequency */
export const offersSubscription = (offer: SubscriptionOffer) => offer.enabled && offer.frequencies.length > 0;

/** The unit price a subscriber pays: the price the shop charges today (after sale), less the subscription discount */
export const subscriberPrice = (unitPrice: number, discount: number) => Math.round(unitPrice * (1 - Math.min(100, Math.max(0, discount)) / 100) * 100) / 100;

/** The date one period after `from`. Months keep the day of the month where they can (31 Jan + 1 month = 28/29 Feb). */
export function addFrequency(from: Date | string, frequency: Frequency, times = 1): Date {
  const date = new Date(from);
  if (frequency.unit === "day") date.setUTCDate(date.getUTCDate() + frequency.every * times);
  else if (frequency.unit === "week") date.setUTCDate(date.getUTCDate() + frequency.every * 7 * times);
  else {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + frequency.every * times);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
  }
  return date;
}

/** Roughly how many days one period lasts (a month counts as 30) */
export const frequencyDays = (frequency: Frequency) => frequency.every * (frequency.unit === "day" ? 1 : frequency.unit === "week" ? 7 : 30);

type Translate = (text: string) => string;
const fill = (text: string, ...values: (string | number)[]) => values.reduce<string>((out, value) => out.replace("%s", String(value)), text);

/** "every month", "every 2 weeks", in the shopper's language. Each wording is its own translatable text. */
export function describeFrequency(frequency: Frequency, __: Translate = (t) => t): string {
  if (frequency.every === 1) return frequency.unit === "day" ? __("every day") : frequency.unit === "week" ? __("every week") : __("every month");
  return fill(frequency.unit === "day" ? __("every %s days") : frequency.unit === "week" ? __("every %s weeks") : __("every %s months"), frequency.every);
}

/**
 * The words the customer agrees to at checkout, e.g. "You'll be charged AED 120.00 every month until you cancel.
 * You can skip, pause or cancel any time in your account." The same text is saved with the order and the subscription.
 * `charges` lists each renewal amount (already formatted with its currency) with its frequency.
 */
export function consentText(charges: { amount: string; frequency: Frequency }[], canCancel: boolean, __: Translate = (t) => t): string {
  const parts = charges.map((charge) => fill(__("%s %s"), charge.amount, describeFrequency(charge.frequency, __)));
  const list = parts.length > 1 ? parts.slice(0, -1).join(", ") + " " + __("and") + " " + parts[parts.length - 1] : parts[0] || "";
  const first = fill(canCancel ? __("You'll be charged %s until you cancel.") : __("You'll be charged %s while your subscription is active."), list);
  const second = canCancel ? __("You can skip, pause or cancel any time in your account.") : __("You can skip or pause any time in your account.");
  return `${first} ${second}`;
}
