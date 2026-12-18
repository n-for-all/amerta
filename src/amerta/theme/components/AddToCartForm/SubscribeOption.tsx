"use client";

import { Repeat } from "lucide-react";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";
import { formatPrice } from "@/amerta/core/utilities/format-price";
import { describeFrequency, frequencyKey, subscriberPrice, type Frequency, type SubscriptionOffer } from "@/amerta/core/utilities/subscriptions";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/amerta/theme/ui/select";
import { cn } from "@/amerta/utilities/ui";

/**
 * "One-time purchase" or "Subscribe and save": shown on a product page when the product (or the chosen variant)
 * is offered as a subscription. `value` is the chosen frequency, or null to buy it once.
 */
export function SubscribeOption({ offer, value, onChange, unitPrice, className }: { offer: SubscriptionOffer; value: Frequency | null; onChange: (value: Frequency | null) => void; unitPrice: number; className?: string }) {
  const { __, currency, exchangeRate } = useEcommerce();
  const frequencies = offer.frequencies;
  if (!offer.enabled || !frequencies.length) return null;
  const subscribed = !!value;
  const price = (amount: number) => formatPrice(amount, currency, exchangeRate);

  const option = (active: boolean) =>
    cn(
      "flex w-full cursor-pointer items-start gap-3 rounded-lg border p-4 text-start transition-colors",
      active ? "border-zinc-900 ring-1 ring-zinc-900 dark:border-white/60 dark:ring-white/30" : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-700 dark:hover:border-zinc-600",
    );
  const dot = (active: boolean) => cn("mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border", active ? "border-zinc-900 dark:border-white" : "border-zinc-400");

  return (
    <div className={cn("flex flex-col gap-3", className)} role="radiogroup" aria-label={__("Purchase options")}>
      <button type="button" role="radio" aria-checked={!subscribed} className={option(!subscribed)} onClick={() => onChange(null)}>
        <span className={dot(!subscribed)}>{!subscribed && <span className="h-2 w-2 rounded-full bg-zinc-900 dark:bg-white" />}</span>
        <span className="flex-1">
          <span className="block text-sm font-medium uppercase">{__("One-time purchase")}</span>
        </span>
        <span className="text-sm">{price(unitPrice)}</span>
      </button>

      <div className={option(subscribed)} role="radio" aria-checked={subscribed} tabIndex={0} onClick={() => !subscribed && onChange(frequencies[0]!)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !subscribed && onChange(frequencies[0]!)}>
        <span className={dot(subscribed)}>{subscribed && <span className="h-2 w-2 rounded-full bg-zinc-900 dark:bg-white" />}</span>
        <span className="flex flex-1 flex-col gap-2">
          <span className="flex items-center gap-2 text-sm font-medium uppercase">
            <Repeat className="h-4 w-4" aria-hidden />
            {offer.discount > 0 ? `${__("Subscribe and save")} ${offer.discount}%` : __("Subscribe")}
          </span>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">{__("Delivered on a schedule. Skip, pause or cancel any time.")}</span>
          {subscribed && frequencies.length > 1 && (
            <span onClick={(e) => e.stopPropagation()}>
              <Select value={frequencyKey(value)} onValueChange={(key) => onChange(frequencies.find((f) => frequencyKey(f) === key) || frequencies[0]!)}>
                <SelectTrigger className="mt-1 h-10 w-full bg-white dark:bg-zinc-950" aria-label={__("Deliver")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {frequencies.map((f) => (
                    <SelectItem key={frequencyKey(f)} value={frequencyKey(f)}>
                      {__("Deliver")} {describeFrequency(f, __)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </span>
          )}
          {subscribed && frequencies.length === 1 && (
            <span className="text-xs">
              {__("Deliver")} {describeFrequency(frequencies[0]!, __)}
            </span>
          )}
        </span>
        <span className="flex flex-col items-end text-sm">
          {offer.discount > 0 && <span className="text-zinc-400 line-through">{price(unitPrice)}</span>}
          <span>{price(subscriberPrice(unitPrice, offer.discount))}</span>
        </span>
      </div>
    </div>
  );
}
