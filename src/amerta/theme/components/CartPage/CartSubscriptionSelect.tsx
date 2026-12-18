"use client";

import { useState } from "react";
import { Loader2, Repeat } from "lucide-react";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";
import { CartWithCalculations } from "@/amerta/core/types";
import { setItemSubscription } from "@/amerta/core/utilities/cart.client";
import { findMatchingVariant } from "@/amerta/core/utilities/is-in-stock";
import { cleanFrequency, describeFrequency, frequencyKey, getSubscriptionOffer } from "@/amerta/core/utilities/subscriptions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/amerta/theme/ui/select";
import { cn } from "@/amerta/utilities/ui";

type Line = NonNullable<CartWithCalculations["items"]>[number] & { subscription?: any; subscriptionDiscount?: number };

/** The line's subscription, as a short label: "Every month · save 10%" (for the checkout summary and the mini cart) */
export function CartSubscriptionLabel({ item, className }: { item: Line; className?: string }) {
  const { __ } = useEcommerce();
  const frequency = cleanFrequency(item.subscription);
  if (!frequency) return null;
  const save = item.subscriptionDiscount ? ` · ${__("save")} ${item.subscriptionDiscount}%` : "";
  return (
    <p className={cn("mt-1 flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400", className)}>
      <Repeat className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span className="first-letter:uppercase">{describeFrequency(frequency, __)}</span>
      {save}
    </p>
  );
}

/** In the cart: buy a line once, or switch it to a subscription (and choose how often) */
export function CartSubscriptionSelect({ item, cart, onCartUpdate, onError }: { item: Line; cart: CartWithCalculations; onCartUpdate: (cart: CartWithCalculations) => void; onError: (message: string) => void }) {
  const { __, locale } = useEcommerce();
  const [saving, setSaving] = useState(false);
  const product: any = typeof item.product === "object" ? item.product : null;
  if (!product || !cart.subscriptionsAvailable || product.type === "bundle") return null;
  const variant = product.type === "variant" ? findMatchingVariant(product, (item.variantOptions || []).map((o: any) => ({ option: typeof o.option === "object" ? o.option.id : o.option, value: o.value }))) : null;
  const offer = getSubscriptionOffer(product, variant);
  if (!offer.enabled || !offer.frequencies.length) return null;
  const current = cleanFrequency(item.subscription);

  const change = async (key: string) => {
    const frequency = key === "once" ? null : offer.frequencies.find((f) => frequencyKey(f) === key) || null;
    setSaving(true);
    const { cart: updated, error } = await setItemSubscription(String(item.id), frequency, locale);
    setSaving(false);
    if (error) onError(error.message);
    if (updated) {
      onCartUpdate(updated);
      localStorage.setItem("cart", JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent("cartUpdated", { detail: updated }));
    }
  };

  return (
    <div className="mt-3 flex items-center gap-2">
      {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Repeat className="h-4 w-4 text-zinc-500" aria-hidden />}
      <Select value={current ? frequencyKey(current) : "once"} onValueChange={change} disabled={saving}>
        <SelectTrigger className="h-9 w-full max-w-64 bg-white text-xs dark:bg-zinc-950" aria-label={__("Purchase options")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="once">{__("One-time purchase")}</SelectItem>
          {offer.frequencies.map((f) => (
            <SelectItem key={frequencyKey(f)} value={frequencyKey(f)}>
              {__("Deliver")} {describeFrequency(f, __)}
              {offer.discount > 0 ? ` (${__("save")} ${offer.discount}%)` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
