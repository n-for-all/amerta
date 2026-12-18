"use client";

import { useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { Loader2 } from "lucide-react";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";
import { Button } from "@/amerta/theme/ui/button";

const post = async (id: string, body: Record<string, any>) => {
  const res = await fetch(`/api/subscriptions/${id}/action`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
};

/** The card form of a provider that saves a new card on the spot (Stripe), confirmed without leaving the page */
function SetupForm({ subId, onDone, onError, onClose }: { subId: string; onDone: (text: string) => void; onError: (text: string) => void; onClose: () => void }) {
  const stripe = useStripe();
  const elements = useElements();
  const { __, locale } = useEcommerce();
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!stripe || !elements) return;
    setSaving(true);
    try {
      const { error, setupIntent } = await stripe.confirmSetup({ elements, redirect: "if_required", confirmParams: { return_url: window.location.href } });
      if (error || !setupIntent) throw new Error(error?.message || __("The card could not be saved. Please try again."));
      await post(subId, { action: "card-finish", reference: setupIntent.id, locale });
      onDone(__("Your new card will be used for the next renewals."));
      onClose();
    } catch (err: any) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 w-full space-y-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <PaymentElement options={{ layout: "tabs" }} />
      <div className="flex gap-2">
        <Button type="button" onClick={save} disabled={saving || !stripe}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          {__("Save card")}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {__("Cancel")}
        </Button>
      </div>
    </div>
  );
}

/** "Change card": on the spot where the provider can (Stripe), or else the next renewal is paid by link with the new card */
export function CardUpdate({ sub, onDone, onError }: { sub: any; onDone: (text: string) => void; onError: (text: string) => void }) {
  const { __, locale } = useEcommerce();
  const [setup, setSetup] = useState<{ clientSecret: string; stripe: ReturnType<typeof loadStripe> } | null>(null);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      if (sub.cardUpdate === "now") {
        const data = await post(sub.id, { action: "card-start", locale });
        if (sub.paymentMethod?.type !== "stripe" || !data.publishableKey) throw new Error(__("The card can't be changed here."));
        setSetup({ clientSecret: data.clientSecret, stripe: loadStripe(data.publishableKey) });
      } else {
        await post(sub.id, { action: "card-next", locale });
        onDone(__("We will email you a link to pay your next renewal, and the card you use then will be saved."));
      }
    } catch (err: any) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (setup) {
    return (
      <Elements stripe={setup.stripe} options={{ clientSecret: setup.clientSecret }}>
        <SetupForm subId={sub.id} onDone={onDone} onError={onError} onClose={() => setSetup(null)} />
      </Elements>
    );
  }
  return (
    <Button type="button" variant="link" className="h-auto p-0 text-sm underline" disabled={busy || sub.cardUpdateRequested} onClick={start}>
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {sub.cardUpdateRequested ? __("A new card will be asked at the next renewal") : __("Change card")}
    </Button>
  );
}
