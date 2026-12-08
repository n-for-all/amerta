"use client";

import React from "react";
import { MessageCircle } from "lucide-react";
import { printf } from "fast-printf";
import { Button } from "@/amerta/theme/ui/button";
import { Input } from "@/amerta/theme/ui/input";
import { COUNTRIES } from "@/amerta/constants";

type Props = {
  provider: { channel?: string; countryCode?: string; [key: string]: any };
  __: (text: string) => string;
  onSignedIn: () => Promise<void> | void;
  onError: (message: string | null) => void;
};

async function post(path: string, body: Record<string, string>) {
  const response = await fetch(`/api/customers/phone-code/${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Something went wrong, please try again.");
  return data;
}

const codes = Array.from(new Set(COUNTRIES.map((country) => country.code)));

/** Sign in with a code sent by WhatsApp or SMS: the number, then the code, then (for a new number) an email. */
export function PhoneSignIn({ provider, __, onSignedIn, onError }: Props) {
  const [step, setStep] = React.useState<"number" | "code" | "email">("number");
  const [countryCode, setCountryCode] = React.useState(provider.countryCode || "+971");
  const [number, setNumber] = React.useState("");
  const [code, setCode] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [firstName, setFirstName] = React.useState("");
  const [sentBy, setSentBy] = React.useState<string>("");
  const [canUseSms, setCanUseSms] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const usesWhatsApp = provider.channel !== "sms";

  const run = async (work: () => Promise<void>) => {
    onError(null);
    setBusy(true);
    try {
      await work();
    } catch (err: any) {
      onError(__(err.message));
    } finally {
      setBusy(false);
    }
  };

  const send = (channel?: string) =>
    run(async () => {
      if (number.replace(/\D/g, "").length < 6) throw new Error("Please enter your phone number with its country code.");
      const data = await post("send", { countryCode, number, ...(channel ? { channel } : {}) });
      setSentBy(data.channel);
      setCanUseSms(!!data.canUseSms);
      setCode("");
      setStep("code");
    });

  const verify = (typed?: string) =>
    run(async () => {
      const entered = (typed ?? code).replace(/\D/g, "");
      if (entered.length < 4) throw new Error("Please enter the code we sent you.");
      const data = await post("verify", { code: entered });
      if (data.needEmail) {
        setStep("email");
        return;
      }
      await onSignedIn();
    });

  const complete = () =>
    run(async () => {
      await post("complete", { email, firstName });
      await onSignedIn();
    });

  const onEnter = (action: () => void) => (event: React.KeyboardEvent) => {
    if (event.key === "Enter") {
      event.preventDefault();
      action();
    }
  };

  return (
    <div className="flex flex-col w-full gap-4">
      {step === "number" && (
        <div className="flex flex-col gap-2">
          <label htmlFor="login-phone" className="text-sm font-medium">{__("Phone number")}</label>
          <div className="flex gap-2" dir="ltr">
            <select
              aria-label={__("Country code")}
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm shadow-xs"
            >
              {codes.map((each) => (
                <option key={each} value={each}>{each}</option>
              ))}
            </select>
            <Input id="login-phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="50 123 4567" value={number} onChange={(e) => setNumber(e.target.value)} onKeyDown={onEnter(() => send())} />
          </div>
        </div>
      )}

      {step === "code" && (
        <>
          <p className="text-sm text-muted-foreground">
            {printf(__(sentBy === "whatsapp" ? "Enter the code we sent to %s on WhatsApp." : "Enter the code we sent to %s by SMS."), `${countryCode} ${number}`)}
          </p>
          <div className="flex flex-col gap-2">
            <label htmlFor="login-phone-code" className="text-sm font-medium">{__("Code")}</label>
            <Input
              id="login-phone-code"
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={10}
              className="text-lg tracking-[0.4em] text-center"
              value={code}
              onChange={(e) => {
                const typed = e.target.value.replace(/\D/g, "").slice(0, 10);
                setCode(typed);
                if (typed.length === 6 && !busy) verify(typed); // pasted or filled in: sign in at once
              }}
              onKeyDown={onEnter(() => verify())}
            />
          </div>
        </>
      )}

      {step === "email" && (
        <>
          <p className="text-sm text-muted-foreground">{__("Number verified. Enter your email to finish creating your account. We'll send your order confirmations there.")}</p>
          <div className="flex flex-col gap-2">
            <label htmlFor="login-phone-name" className="text-sm font-medium">{__("First name")}</label>
            <Input id="login-phone-name" autoComplete="given-name" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="login-phone-email" className="text-sm font-medium">{__("Email")}</label>
            <Input id="login-phone-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={onEnter(complete)} />
          </div>
        </>
      )}

      <Button type="button" variant="default" disabled={busy} className="w-full" onClick={() => (step === "number" ? send() : step === "code" ? verify() : complete())}>
        <MessageCircle className="w-5 h-5 mr-2 rtl:ml-2 rtl:mr-0" />
        {step === "number"
          ? busy
            ? __("Sending...")
            : usesWhatsApp
              ? __("Send code via WhatsApp")
              : __("Send code via SMS")
          : step === "code"
            ? busy
              ? __("Signing in...")
              : __("Sign in")
            : busy
              ? __("Creating account...")
              : __("Create account")}
      </Button>

      {step === "code" && (
        <div className="flex justify-between gap-2 text-xs">
          <button type="button" className="text-blue-600 dark:text-blue-400 hover:underline" onClick={() => { setStep("number"); onError(null); }}>
            {__("Change number")}
          </button>
          {canUseSms ? (
            <button type="button" className="text-blue-600 dark:text-blue-400 hover:underline" disabled={busy} onClick={() => send("sms")}>
              {__("Send via SMS instead")}
            </button>
          ) : (
            <button type="button" className="text-blue-600 dark:text-blue-400 hover:underline" disabled={busy} onClick={() => send(sentBy || undefined)}>
              {__("Resend code")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
