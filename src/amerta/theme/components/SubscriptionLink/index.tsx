"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleCheck, Loader2, Repeat } from "lucide-react";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";
import { cleanFrequency, describeFrequency } from "@/amerta/core/utilities/subscriptions";
import { formatPrice } from "@/amerta/core/utilities/format-price";
import { PaymentMethodRenderer } from "@/amerta/theme/components/Payment/PaymentMethodRenderer";
import { PaymentHandle } from "@/amerta/theme/components/Payment/gateways/types";
import { Button } from "@/amerta/theme/ui/button";
import { getURL } from "@/amerta/utilities/getURL";

/**
 * Opens a link from a subscription email: skip the next delivery, cancel, confirm, or pay a renewal. Opening the
 * link changes nothing (mail scanners open links too); the customer confirms with one click.
 */
export default function SubscriptionLink({ token }: { token: string }) {
  const { __, locale } = useEcommerce();
  const [info, setInfo] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const paymentRef = useRef<PaymentHandle>(null);

  useEffect(() => {
    fetch(`/api/subscriptions/link?token=${encodeURIComponent(token)}&locale=${encodeURIComponent(locale)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || __("This link has expired or is not valid. Please sign in to manage your subscription."));
        setInfo(data);
      })
      .catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, locale]);

  const confirm = async () => {
    setWorking(true);
    setError(null);
    try {
      const res = await fetch("/api/subscriptions/link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, locale }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || __("Something went wrong. Please try again."));
      setDone(info.action === "skip" ? __("The next delivery is skipped.") : info.action === "cancel" ? __("Your subscription is cancelled.") : __("Thank you, your subscription continues."));
      setInfo({ ...info, subscription: data.subscription });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  const pay = async () => {
    if (!paymentRef.current || !info?.order) return;
    setWorking(true);
    setError(null);
    try {
      if (!(await paymentRef.current.validate())) throw new Error(__("Please check your payment details"));
      await paymentRef.current.confirm(info.order.id);
    } catch (err: any) {
      setError(err?.message || __("Something went wrong. Please try again."));
      setWorking(false);
    }
  };

  if (!info && !error) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin" aria-label={__("Loading...")} />
      </div>
    );
  }

  const sub = info?.subscription;
  const frequency = cleanFrequency(sub?.frequency);
  const date = (value?: string | null) => (value ? new Date(value).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" }) : "");
  const title =
    info?.action === "skip" ? __("Skip the next delivery?") : info?.action === "cancel" ? __("Cancel your subscription?") : info?.action === "confirm" ? __("Keep your subscription?") : info?.action === "pay" ? __("Pay your renewal") : __("Your subscription");

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <h1 className="text-[2rem] font-medium leading-none sm:text-4xl">{title}</h1>

      {error && <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">{error}</p>}

      {sub && (
        <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
          <p className="font-medium">
            {__("Subscription")} {sub.reference}
          </p>
          {frequency && (
            <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              <Repeat className="h-4 w-4" aria-hidden />
              <span className="first-letter:uppercase">{describeFrequency(frequency, __)}</span>
            </p>
          )}
          {sub.status === "active" && sub.nextDate && (
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {__("Next renewal")}: {date(sub.nextDate)}
            </p>
          )}
          <ul className="mt-3 space-y-1 text-sm">
            {(sub.items || []).map((item: any, index: number) => (
              <li key={item.id || index}>
                {item.quantity} {typeof item.product === "object" ? item.product?.title : ""}
                {item.variantText ? ` (${item.variantText})` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {done ? (
        <p className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-800 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300">
          <CircleCheck className="h-5 w-5 shrink-0" aria-hidden />
          {done}
        </p>
      ) : info && ["skip", "cancel", "confirm"].includes(info.action) ? (
        info.action === "cancel" && !info.canCancel ? (
          <p className="text-sm">{__("Please contact us to cancel this subscription. You can pause it any time in your account.")}</p>
        ) : sub?.status === "cancelled" ? (
          <p className="text-sm">{__("This subscription is cancelled.")}</p>
        ) : (
          <Button type="button" size="lg" variant={info.action === "cancel" ? "destructive" : "default"} disabled={working} onClick={confirm}>
            {working && <Loader2 className="h-4 w-4 animate-spin" />}
            {info.action === "skip" ? __("Skip the next delivery") : info.action === "cancel" ? __("Cancel the subscription") : __("Yes, keep my subscription")}
          </Button>
        )
      ) : null}

      {info?.action === "pay" &&
        (!info.order || !info.order.paymentMethod ? (
          <p className="text-sm">{__("This renewal can't be paid here any more. Please sign in to see your subscription.")}</p>
        ) : info.order.status !== "pending" ? (
          <p className="flex items-center gap-2 text-sm">
            <CircleCheck className="h-5 w-5 text-green-600" aria-hidden />
            {__("This renewal is already paid.")}
          </p>
        ) : (
          <div className="space-y-4">
            <p className="text-sm">
              {__("Order")} #{info.order.orderId}: <strong>{formatPrice(info.order.customerTotal, info.order.currency, 1)}</strong>
            </p>
            <div className="overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
              <p className="bg-white p-4 text-sm font-semibold dark:bg-zinc-900">{info.order.paymentMethod.label}</p>
              <PaymentMethodRenderer
                ref={paymentRef}
                method={info.order.paymentMethod}
                orderId={info.order.id}
                amount={info.order.customerTotal}
                currencyCode={info.order.currency?.code || ""}
                countryCode={info.order.country || undefined}
                locale={locale}
                onError={(message) => setError(message)}
                onValid={() => setError(null)}
              />
            </div>
            <Button type="button" size="lg" className="w-full" disabled={working} onClick={pay}>
              {working && <Loader2 className="h-4 w-4 animate-spin" />}
              {__("Pay now")}
            </Button>
          </div>
        ))}

      <p className="text-sm">
        <Link className="underline" href={getURL("/account/subscriptions", locale)}>
          {__("Manage your subscriptions in your account")}
        </Link>
      </p>
    </div>
  );
}
