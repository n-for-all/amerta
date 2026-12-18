"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, CreditCard, Loader2, Pause, Play, Repeat, SkipForward, Trash2, XCircle } from "lucide-react";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";
import { cleanFrequency, describeFrequency, frequencyKey, getSubscriptionOffer, type Frequency } from "@/amerta/core/utilities/subscriptions";
import { ImageOrPlaceholder } from "@/amerta/theme/components/Thumbnail";
import { Button } from "@/amerta/theme/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/amerta/theme/ui/select";
import { getURL } from "@/amerta/utilities/getURL";
import { cn } from "@/amerta/utilities/ui";
import { CardUpdate } from "./CardUpdate";

type Sub = any;

const STATUS_STYLE: Record<string, string> = {
  active: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300",
  paused: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  cancelled: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  waiting_payment: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
  waiting_authentication: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300",
};

/** The variant's options as the subscription keeps them: [{ option: <option id>, value }] */
const optionsOf = (variant: any) => Object.entries(variant?.variant || {}).map(([option, value]: [string, any]) => ({ option, value: String(value?.value ?? value) }));
const variantLabel = (variant: any) => Object.values(variant?.variant || {}).map((value: any) => value?.value ?? value).join(" / ");
const sameOptions = (a: any[] = [], b: any[] = []) => a.length === b.length && a.every((o) => b.some((p) => String(typeof p.option === "object" ? p.option?.id : p.option) === String(typeof o.option === "object" ? o.option?.id : o.option) && p.value === o.value));

/** The customer's subscriptions, in their account: skip, pause, resume, cancel, how often, the items and the card */
export default function AccountSubscriptions() {
  const { __, locale } = useEcommerce();
  const [subs, setSubs] = useState<Sub[] | null>(null);
  const [canCancel, setCanCancel] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [confirmCancel, setConfirmCancel] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/subscriptions/mine?locale=${encodeURIComponent(locale)}`, { credentials: "include", cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    setSubs(res.ok ? data.docs || [] : []);
    setCanCancel(data.canCancel !== false);
  }, [locale]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (sub: Sub, body: Record<string, any>, done: string) => {
    setBusy(`${sub.id}:${body.action}`);
    setMessage(null);
    try {
      const res = await fetch(`/api/subscriptions/${sub.id}/action`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, locale }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || __("Something went wrong. Please try again."));
      setMessage({ type: "success", text: done });
      await load();
      return data;
    } catch (error: any) {
      setMessage({ type: "error", text: error.message });
      return null;
    } finally {
      setBusy(null);
    }
  };

  if (!subs) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin" aria-label={__("Loading...")} />
      </div>
    );
  }

  if (!subs.length) {
    return (
      <div className="rounded-lg border border-zinc-200 p-8 text-center dark:border-zinc-800">
        <Repeat className="mx-auto h-8 w-8 text-zinc-400" aria-hidden />
        <p className="mt-4 text-zinc-600 dark:text-zinc-400">{__("You don't have any subscriptions yet.")}</p>
        <Link href={getURL("/collections", locale)} className="mt-4 inline-block text-sm font-medium underline">
          {__("Continue Shopping →")}
        </Link>
      </div>
    );
  }

  const date = (value?: string | null) => (value ? new Date(value).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" }) : "");
  const statusText: Record<string, string> = {
    active: __("Active"),
    paused: __("Paused"),
    cancelled: __("Cancelled"),
    waiting_payment: __("Waiting for payment"),
    waiting_authentication: __("Waiting for your approval"),
  };

  return (
    <div className="space-y-6">
      {message && (
        <p role="status" className={cn("rounded-lg border p-4 text-sm", message.type === "error" ? "border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300" : "border-green-200 bg-green-50 text-green-800 dark:border-green-800 dark:bg-green-900/20 dark:text-green-300")}>
          {message.text}
        </p>
      )}

      {subs.map((sub) => {
        const frequency = cleanFrequency(sub.frequency);
        const live = sub.status !== "cancelled";
        const loading = (action: string) => busy === `${sub.id}:${action}`;
        const frequencies: Frequency[] = sub.allowedFrequencies || [];
        return (
          <section key={sub.id} className="rounded-lg border border-zinc-200 dark:border-zinc-800">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800">
              <div>
                <h2 className="font-medium">
                  {__("Subscription")} {sub.reference}
                </h2>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                  <Repeat className="h-4 w-4" aria-hidden />
                  <span className="first-letter:uppercase">{frequency ? describeFrequency(frequency, __) : ""}</span>
                  {live && sub.status === "active" && sub.nextDate ? (
                    <>
                      <span aria-hidden>·</span>
                      <CalendarClock className="h-4 w-4" aria-hidden />
                      {__("Next renewal")}: {date(sub.nextDate)}
                    </>
                  ) : null}
                </p>
              </div>
              <span className={cn("rounded-full px-3 py-1 text-xs font-medium", STATUS_STYLE[sub.status] || STATUS_STYLE.paused)}>{statusText[sub.status] || sub.status}</span>
            </header>

            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {(sub.items || []).map((item: any, index: number) => {
                const product = typeof item.product === "object" ? item.product : null;
                const variants = product?.type === "variant" ? (product.variants || []).filter((v: any) => getSubscriptionOffer(product, v).enabled) : [];
                const current = variants.find((v: any) => sameOptions(optionsOf(v), item.variantOptions || []));
                return (
                  <li key={item.id || index} className="flex flex-wrap items-center gap-4 p-4">
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md">
                      <ImageOrPlaceholder image={product?.images?.[0]} alt={product?.title || ""} className="object-contain size-full" />
                    </div>
                    <div className="min-w-40 flex-1">
                      <p className="text-sm font-medium uppercase">{product?.title}</p>
                      {item.variantText && <p className="text-xs text-zinc-500">{item.variantText}</p>}
                    </div>
                    {live && variants.length > 1 && (
                      <Select
                        value={current?.id || ""}
                        disabled={!!busy}
                        onValueChange={(id) => {
                          const chosen = variants.find((v: any) => v.id === id);
                          if (chosen) act(sub, { action: "items", items: [{ index, variantOptions: optionsOf(chosen) }] }, __("Your subscription was updated."));
                        }}
                      >
                        <SelectTrigger className="h-9 w-44 text-xs" aria-label={__("Change option")}>
                          <SelectValue placeholder={__("Change option")} />
                        </SelectTrigger>
                        <SelectContent>
                          {variants.map((v: any) => (
                            <SelectItem key={v.id} value={v.id}>
                              {variantLabel(v)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {live ? (
                      <Select value={String(item.quantity)} disabled={!!busy} onValueChange={(q) => act(sub, { action: "items", items: [{ index, quantity: Number(q) }] }, __("Your subscription was updated."))}>
                        <SelectTrigger className="h-9 w-20 text-xs" aria-label={__("Qty")}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: Math.max(10, item.quantity) }, (_, i) => i + 1).map((q) => (
                            <SelectItem key={q} value={String(q)}>
                              {q}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="text-sm">
                        {__("Qty:")} {item.quantity}
                      </span>
                    )}
                    {live && (sub.items || []).length > 1 && (
                      <Button variant="ghost" type="button" tooltip={__("Remove item")} disabled={!!busy} onClick={() => act(sub, { action: "items", items: [{ index, remove: true }] }, __("Your subscription was updated."))}>
                        <span className="sr-only">{__("Remove item")}</span>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>

            {live && (
              <div className="space-y-4 border-t border-zinc-200 p-4 dark:border-zinc-800">
                {sub.status === "waiting_payment" || sub.status === "waiting_authentication" ? (
                  <p className="text-sm text-amber-700 dark:text-amber-300">{__("Your last renewal is not paid yet. Please use the link in the email we sent you to pay it.")}</p>
                ) : null}

                {frequencies.length > 1 && (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm">{__("Deliver")}</span>
                    <Select value={frequency ? frequencyKey(frequency) : ""} disabled={!!busy} onValueChange={(key) => act(sub, { action: "frequency", frequency: frequencies.find((f) => frequencyKey(f) === key) }, __("Your subscription was updated."))}>
                      <SelectTrigger className="h-9 w-56 text-sm" aria-label={__("Deliver")}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {frequencies.map((f) => (
                          <SelectItem key={frequencyKey(f)} value={frequencyKey(f)}>
                            {describeFrequency(f, __)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <CreditCard className="h-4 w-4 text-zinc-500" aria-hidden />
                  <span>{sub.payment?.label || sub.paymentMethod?.label || __("Card")}</span>
                  {sub.cardUpdate && <CardUpdate sub={sub} onDone={async (text) => { setMessage({ type: "success", text }); await load(); }} onError={(text) => setMessage({ type: "error", text })} />}
                </div>

                <div className="flex flex-wrap gap-2">
                  {sub.status === "active" && (
                    <Button variant="outline" type="button" disabled={!!busy} onClick={() => act(sub, { action: "skip" }, __("The next delivery is skipped."))}>
                      {loading("skip") ? <Loader2 className="h-4 w-4 animate-spin" /> : <SkipForward className="h-4 w-4" />}
                      {__("Skip next delivery")}
                    </Button>
                  )}
                  {sub.status === "paused" ? (
                    <Button variant="outline" type="button" disabled={!!busy} onClick={() => act(sub, { action: "resume" }, __("Your subscription is active again."))}>
                      {loading("resume") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                      {__("Resume")}
                    </Button>
                  ) : (
                    <Button variant="outline" type="button" disabled={!!busy} onClick={() => act(sub, { action: "pause" }, __("Your subscription is paused."))}>
                      {loading("pause") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pause className="h-4 w-4" />}
                      {__("Pause")}
                    </Button>
                  )}
                  {canCancel &&
                    (confirmCancel === sub.id ? (
                      <>
                        <Button variant="destructive" type="button" disabled={!!busy} onClick={async () => { await act(sub, { action: "cancel" }, __("Your subscription is cancelled.")); setConfirmCancel(null); }}>
                          {loading("cancel") ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                          {__("Yes, cancel it")}
                        </Button>
                        <Button variant="ghost" type="button" onClick={() => setConfirmCancel(null)}>
                          {__("Keep it")}
                        </Button>
                      </>
                    ) : (
                      <Button variant="ghost" type="button" className="text-red-600 hover:text-red-700 dark:text-red-400" disabled={!!busy} onClick={() => setConfirmCancel(sub.id)}>
                        <XCircle className="h-4 w-4" />
                        {__("Cancel subscription")}
                      </Button>
                    ))}
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
