"use client";

import Link from "next/link";
import { Repeat } from "lucide-react";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";
import { CartWithCalculations } from "@/amerta/core/types";
import { unitPrice } from "@/amerta/core/utilities/cart";
import { formatPrice } from "@/amerta/core/utilities/format-price";
import { cleanFrequency, consentText, frequencyKey, type Frequency } from "@/amerta/core/utilities/subscriptions";
import { Checkbox } from "@/amerta/theme/ui/checkbox";
import { getURL } from "@/amerta/utilities/getURL";

/**
 * What each renewal will cost, by frequency: the subscription lines, with delivery and tax as in this order.
 * Coupons and offers of this order are not counted: they are for this order only.
 */
export function renewalCharges(cart: CartWithCalculations | null, shippingCost: number, taxRate: number): { amount: number; frequency: Frequency }[] {
  const groups = new Map<string, { amount: number; frequency: Frequency }>();
  for (const item of (cart?.items || []) as any[]) {
    const frequency = cleanFrequency(item.subscription);
    if (!frequency) continue;
    const key = frequencyKey(frequency);
    const group = groups.get(key) || { amount: 0, frequency };
    group.amount += unitPrice(item) * (item.quantity || 1);
    groups.set(key, group);
  }
  return Array.from(groups.values()).map((group) => ({ frequency: group.frequency, amount: (group.amount + shippingCost) * (1 + taxRate) }));
}

/** The words the customer agrees to, in their language and currency */
export function useSubscriptionConsentText(cart: CartWithCalculations | null, shippingCost: number, taxRate: number, canCancel: boolean) {
  const { __, currency, exchangeRate } = useEcommerce();
  const charges = renewalCharges(cart, shippingCost, taxRate);
  if (!charges.length) return "";
  return consentText(
    charges.map((charge) => ({ amount: formatPrice(charge.amount, currency, exchangeRate), frequency: charge.frequency })),
    canCancel,
    __,
  );
}

/**
 * At checkout, when the cart has subscriptions: a required box with exactly what will be charged and how often.
 * Without an account it asks the customer to sign in first, since subscriptions are managed in the account.
 */
export function SubscriptionConsent({ text, checked, onChange, signedIn, error }: { text: string; checked: boolean; onChange: (checked: boolean) => void; signedIn: boolean; error?: string | null }) {
  const { __, locale } = useEcommerce();
  if (!text) return null;

  if (!signedIn) {
    return (
      <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
        <p className="flex items-start gap-2">
          <Repeat className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{__("Your cart has a subscription. Please sign in or create an account to continue, so you can manage it later.")}</span>
        </p>
        <p className="mt-3 flex gap-4 ps-6">
          <Link className="font-medium underline" href={`${getURL("/login", locale)}?redirect=${encodeURIComponent(getURL("/checkout", locale))}`}>
            {__("Log in")}
          </Link>
          <Link className="font-medium underline" href={`${getURL("/create-account", locale)}?redirect=${encodeURIComponent(getURL("/checkout", locale))}`}>
            {__("Create account")}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div className="mb-4">
      <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-700">
        <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(value) => onChange(value === true)} aria-required="true" aria-invalid={!!error} />
        <span>{text}</span>
      </label>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
