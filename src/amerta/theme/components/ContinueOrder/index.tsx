"use client";

import React, { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { CircleAlert, Loader2 } from "lucide-react";
import type { Currency, Order } from "@/payload-types";
import type { PaymentMethod } from "@/amerta/core/types";
import type { PaymentHandle } from "@/amerta/theme/components/Payment/gateways/types";
import { Payments } from "@/amerta/theme/components/Payment/Payments";
import { Form } from "@/amerta/theme/ui/form";
import { Button } from "@/amerta/theme/ui/button";
import { formatPrice } from "@/amerta/core/utilities/format-price";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";

/** Pays an order that was left at payment, with the payment method chosen at checkout. */
export default function ContinueOrder({ locale, order, method, amount, currency }: { locale: string; order: Order; method: PaymentMethod; amount: number; currency: Currency }) {
  const { __ } = useEcommerce();
  const form = useForm<{ paymentMethodId: string }>({ defaultValues: { paymentMethodId: method.id } });
  const paymentRef = useRef<PaymentHandle>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rate = Number(order.exchangeRate) || 1;

  const pay = async () => {
    if (!paymentRef.current) return;
    setBusy(true);
    setError(null);
    try {
      await paymentRef.current.confirm(order.id);
    } catch (e: any) {
      setError(e?.message || __("The payment didn't go through. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl px-4 py-16 mx-auto sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">{__("Continue your order")}</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        {__("Order")} #{order.orderId}. {__("Your items and prices are kept, finish the payment below.")}
      </p>

      <ul className="mt-8 border divide-y rounded-lg border-zinc-200 divide-zinc-200 dark:border-zinc-800 dark:divide-zinc-800">
        {(order.items || []).map((item: any, i: number) => (
          <li key={item.id || i} className="flex items-start justify-between gap-4 p-4">
            <div>
              <div className="font-medium">{item.productName || (typeof item.product === "object" ? item.product?.title : "")}</div>
              {item.variantText ? <div className="text-sm text-zinc-500">{item.variantText}</div> : null}
              <div className="text-sm text-zinc-500">
                {__("Qty")}: {item.quantity}
              </div>
            </div>
            <div className="text-sm whitespace-nowrap">{item.isGift ? __("Free") : formatPrice((item.price || 0) * (item.quantity || 1), currency, rate)}</div>
          </li>
        ))}
        <li className="flex justify-between p-4 font-semibold">
          <span>{__("Total")}</span>
          <span>{formatPrice(amount, currency, 1)}</span>
        </li>
      </ul>

      <div className="mt-10">
        <h2 className="text-xl font-medium">{__("Payment method")}</h2>
        <Form {...form}>
          <Payments
            control={form.control}
            name="paymentMethodId"
            paymentMethods={[method]}
            orderId={order.id}
            amount={amount}
            currencyCode={currency?.code || ""}
            onError={(msg) => setError(msg)}
            onValid={() => setError(null)}
            ref={paymentRef}
            countryCode={typeof order.address?.country === "object" ? (order.address?.country as any)?.iso_2 : undefined}
            locale={locale}
          />
        </Form>
      </div>

      {error ? (
        <div className="flex items-center gap-2 p-3 mt-6 text-sm text-red-700 border border-red-200 rounded-lg bg-red-50">
          <CircleAlert className="w-4 h-4 shrink-0" />
          {error}
        </div>
      ) : null}

      <Button size="lg" className="w-full mt-8" disabled={busy} onClick={pay}>
        {busy ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : null}
        {busy ? __("Processing...") : `${__("Pay")} ${formatPrice(amount, currency, 1)}`}
      </Button>
    </div>
  );
}
