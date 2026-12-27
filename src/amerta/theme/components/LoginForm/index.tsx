"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/amerta/theme/ui/button";
import { Input } from "@/amerta/theme/ui/input";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/amerta/theme/ui/form";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";
import { useAuth } from "@/amerta/providers/Auth";
import { RenderParams } from "@/amerta/components/RenderParams";
import { Message } from "@/amerta/components/Message";
import { getURL } from "@/amerta/utilities/getURL";
import { loginWith } from "@/amerta/core/utilities/login-with";
import { printf } from "fast-printf";
import { KeyRound, Mail } from "lucide-react";
import { PasskeyCancelled, passkeyAutofillSupported, passkeysSupported, signInWithPasskey, signInWithPasskeyAutofill } from "@/amerta/core/utilities/passkeys";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import { PhoneSignIn } from "./PhoneSignIn";

const loginSchema = z.object({
  email: z.email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormType = z.infer<typeof loginSchema>;

const LoginForm: React.FC<{
  logo: React.ReactNode;
  redirectTo?: string;
  innerClassName?: string;
  onLoginSuccess?: () => void;
}> = ({
  logo,
  redirectTo,
  innerClassName = "flex flex-col items-center w-full max-w-sm px-6 py-12 border rounded-lg min-w-sm gap-y-4 bg-background border-zinc-200 dark:border-zinc-800",
  onLoginSuccess,
}) => {
  const searchParams = useSearchParams();
  const params = new URLSearchParams(searchParams.toString());
  params.delete("error");
  params.delete("code");
  const allParams = params.toString() ? `${params.toString()}` : "";
  // Only a page of this shop: a link to the login page must not send the customer on to another site once signed in
  const asked = searchParams.get("redirect");
  const redirect = useRef(asked && /^\/(?![\/\\])/.test(asked) ? asked : null);
  const { login, setUser } = useAuth();
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const { locale, __ } = useEcommerce();
  const [verification, setVerification] = React.useState<boolean>(false);
  const [providers, setProviders] = React.useState<
    {
      type: string;
      [key: string]: any;
    }[]
  >([]);

  const [passkeyLoading, setPasskeyLoading] = React.useState(false);
  const [canUsePasskeys, setCanUsePasskeys] = React.useState(false);
  useEffect(() => setCanUsePasskeys(passkeysSupported()), []);
  const passkeyEnabled = canUsePasskeys && providers.some((p) => p.type === "webauthn");
  // Where the browser can, saved passkeys are offered in the email field's autofill list (only to someone who has
  // one for this shop), so no passkey button is shown; elsewhere the button stays
  const [passkeyAutofill, setPasskeyAutofill] = React.useState(false);
  useEffect(() => {
    if (passkeyEnabled) passkeyAutofillSupported().then(setPasskeyAutofill);
  }, [passkeyEnabled]);
  const showPasskeyButton = passkeyEnabled && !passkeyAutofill;
  const oauthProviders = providers.filter((p) => !["webauthn", "email-code", "phone-code"].includes(p.type));
  const phoneProvider = providers.find((p) => p.type === "phone-code");
  const codeProvider = providers.find((p) => p.type === "email-code");
  // Sign in with a code sent by email: "email" asks for the address, "code" for the 6 digits
  const [mode, setMode] = React.useState<"password" | "code" | "phone">("password");
  const [codeStep, setCodeStep] = React.useState<"email" | "code">("email");
  const [codeEmail, setCodeEmail] = React.useState("");
  const [code, setCode] = React.useState("");
  const [codeNotice, setCodeNotice] = React.useState<string | null>(null);

  useEffect(() => {
    const fetchProviders = async () => {
      try {
        const response = await fetch(`/api/auth/providers`);
        const data = await response.json();
        setProviders(data.providers || []);
        const emailCode = (data.providers || []).find((p: any) => p.type === "email-code");
        if (emailCode?.default) setMode("code");
      } catch (e) {
        console.error("Failed to fetch auth providers", e);
      }
    };
    fetchProviders();
  }, []);

  const form = useForm<LoginFormType>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const afterLogin = useCallback(() => {
    if (onLoginSuccess) {
      return onLoginSuccess();
    }
    const routerRedirect = redirectTo || redirect?.current || getURL(`/account`, locale);
    setTimeout(() => {
      router.refresh();
      router.push(routerRedirect);
    }, 200);
  }, [onLoginSuccess, redirectTo, locale, router]);

  const onPasskeyLogin = useCallback(
    async (e: React.MouseEvent) => {
      e.preventDefault();
      setError(null);
      setVerification(false);
      setPasskeyLoading(true);
      try {
        await signInWithPasskey();
        const me = await fetch(`${getServerSideURL()}/api/customers/me`, { credentials: "include", cache: "no-store" });
        const data = me.ok ? await me.json() : null;
        if (!data?.customer) throw new Error(__("Login failed. Please try again."));
        setUser(data.customer);
        afterLogin();
      } catch (err: any) {
        if (!(err instanceof PasskeyCancelled)) setError(__(err.message) || __("Login failed. Please try again."));
      } finally {
        setPasskeyLoading(false);
      }
    },
    [afterLogin, setUser, __],
  );

  const postCode = useCallback(async (path: "send" | "verify", body: Record<string, string>) => {
    const response = await fetch(`/api/customers/login-code/${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Something went wrong, please try again.");
    return data;
  }, []);

  const sendCode = useCallback(
    async (e?: React.FormEvent | React.MouseEvent) => {
      e?.preventDefault();
      setError(null);
      setCodeNotice(null);
      const email = codeEmail.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setError(__("Please enter a valid email address"));
        return;
      }
      setIsLoading(true);
      try {
        await postCode("send", { email });
        setCode("");
        setCodeStep("code");
        setCodeNotice(printf(__("Enter the 6-digit code we sent to %s. It expires in 10 minutes."), email));
      } catch (err: any) {
        setError(__(err.message));
      } finally {
        setIsLoading(false);
      }
    },
    [codeEmail, postCode, __],
  );

  const verifyCode = useCallback(
    async (e?: React.FormEvent, typed?: string) => {
      e?.preventDefault();
      setError(null);
      const code6 = (typed ?? code).replace(/\D/g, "");
      if (code6.length !== 6) {
        setError(__("Please enter the 6-digit code from the email."));
        return;
      }
      setIsLoading(true);
      try {
        await postCode("verify", { email: codeEmail.trim(), code: code6 });
        const me = await fetch(`${getServerSideURL()}/api/customers/me`, { credentials: "include", cache: "no-store" });
        const data = me.ok ? await me.json() : null;
        if (!data?.customer) throw new Error(__("Login failed. Please try again."));
        setUser(data.customer);
        afterLogin();
      } catch (err: any) {
        setError(__(err.message));
        setIsLoading(false);
      }
    },
    [code, codeEmail, postCode, setUser, afterLogin, __],
  );

  /** After a code signed the customer in: load them and go on. */
  const finishSignIn = useCallback(async () => {
    const me = await fetch(`${getServerSideURL()}/api/customers/me`, { credentials: "include", cache: "no-store" });
    const data = me.ok ? await me.json() : null;
    if (!data?.customer) throw new Error(__("Login failed. Please try again."));
    setUser(data.customer);
    afterLogin();
  }, [setUser, afterLogin, __]);

  // While an email field is on screen, wait for the shopper to pick a saved passkey from its autofill list
  const emailFieldShown = mode === "password" || (mode === "code" && codeStep === "email");
  useEffect(() => {
    if (!passkeyAutofill || !emailFieldShown) return;
    let live = true;
    signInWithPasskeyAutofill()
      .then(() => (live ? finishSignIn() : undefined))
      .catch((err: any) => {
        if (live && !(err instanceof PasskeyCancelled)) setError(__(err.message) || __("Login failed. Please try again."));
      });
    return () => {
      live = false;
    };
  }, [passkeyAutofill, emailFieldShown, mode, finishSignIn, __]);

  const switchMode = useCallback(
    (next: "password" | "code" | "phone") => {
      setError(null);
      setCodeNotice(null);
      setVerification(false);
      if (next === "password" && codeEmail) form.setValue("email", codeEmail.trim());
      if (next === "code" && form.getValues("email")) setCodeEmail(form.getValues("email"));
      setCodeStep("email");
      setMode(next);
    },
    [codeEmail, form],
  );

  const onSubmit = useCallback(
    async (data: LoginFormType) => {
      setIsLoading(true);
      setError(null);
      setVerification(false);
      try {
        const { error, user, code } = await login(data);
        setIsLoading(false);
        if (error) {
          if (code === "UnverifiedEmail") {
            setVerification(true);
            setError(
              __(
                "Your account is not verified yet, Please check your email for the verification link.",
              ),
            );
            return;
          }
          setError(error);
          return;
        }
        if (!user) {
          setError(__("Login failed. Please try again."));
          return;
        }
        afterLogin();
      } catch (e: any) {
        setVerification(false);
        setError(
          e.message ||
            __(
              "There was an error with the credentials provided. Please try again.",
            ),
        );
        setIsLoading(false);
      }
    },
    [login, afterLogin, __],
  );

  let errorMessage: React.ReactNode = error;

  if (verification) {
    errorMessage = (
      <div>
        <div className="mb-2">{error}</div>{" "}
        <Button variant="outline" size="sm" asChild>
          <Link
            href={getURL(
              `/resend-verification-email${allParams.trim() ? `?` : ""}${allParams}`,
              locale,
            )}
          >
            Resend Verification Email
          </Link>
        </Button>
      </div>
    );
  }

  const useCode = mode === "code" && !!codeProvider;

  return (
    <Form {...form}>
      <form onSubmit={mode === "phone" ? (e) => e.preventDefault() : useCode ? (codeStep === "email" ? sendCode : verifyCode) : form.handleSubmit(onSubmit)}>
        <div className="flex items-center justify-center h-full">
          <div className="flex flex-col items-center gap-6 lg:justify-start">
            {logo}

            <div className={innerClassName}>
              <RenderParams
                actions={{
                  error: (message, type) => {
                    if (type !== "unverified") {
                      return <div>{message}</div>;
                    }
                    return (
                      <div>
                        <div className="mb-2">{message}</div>{" "}
                        <Button variant="outline" size="sm" asChild>
                          <Link
                            href={getURL(
                              `/resend-verification-email${allParams.trim() ? `?` : ""}${allParams}`,
                              locale,
                            )}
                          >
                            Resend Verification Email
                          </Link>
                        </Button>
                      </div>
                    );
                  },
                }}
              />
              {errorMessage && <Message error={errorMessage} />}
              {showPasskeyButton || oauthProviders.length > 0 ? (
                <>
                  {showPasskeyButton && (
                    <Button type="button" variant="outline" onClick={onPasskeyLogin} disabled={passkeyLoading} className="w-full">
                      <KeyRound className="w-5 h-5 mr-2 rtl:ml-2 rtl:mr-0" />
                      {passkeyLoading ? __("Waiting for your passkey...") : __("Sign in with a passkey")}
                    </Button>
                  )}
                  {oauthProviders.map((provider) => {
                    const handleProviderLogin = async (e) => {
                      e.preventDefault();
                      try {
                        await loginWith(provider.type, locale);
                      } catch (error: any) {
                        setError(error.message);
                      }
                    };

                    if (provider.type === "google") {
                      return (
                        <Button
                          key={provider.type}
                          onClick={handleProviderLogin}
                          className="w-full"
                        >
                          <svg
                            className={"w-6 h-5 mr-2 rtl:ml-2 rtl:mr-0"}
                            xmlns="http://www.w3.org/2000/svg"
                            height={24}
                            viewBox="0 0 24 24"
                            width={24}
                          >
                            <path
                              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                              fill="#4285F4"
                            />
                            <path
                              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                              fill="#34A853"
                            />
                            <path
                              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                              fill="#FBBC05"
                            />
                            <path
                              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                              fill="#EA4335"
                            />
                            <path d="M1 1h22v22H1z" fill="none" />
                          </svg>
                          {__("Login with Google")}
                        </Button>
                      );
                    }
                    // Add other providers here
                    return (
                      <Button
                        key={provider.type}
                        onClick={handleProviderLogin}
                        className="w-full"
                      >
                        {printf(__("Login with %s"), provider.type)}
                      </Button>
                    );
                  })}
                  <div className="relative flex items-center justify-center w-full py-2">
                    <div className="border-border absolute h-[1px] w-full border-t border-zinc-300 dark:border-zinc-700" />
                    <span className="relative px-2 text-xs bg-background text-muted-foreground">
                      {__("OR")}
                    </span>
                  </div>
                </>
              ) : null}
              {mode === "phone" && phoneProvider ? (
                <div className="flex flex-col w-full gap-4">
                  <PhoneSignIn provider={phoneProvider} __={__} onError={setError} onSignedIn={finishSignIn} />
                  <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => switchMode(codeProvider?.default ? "code" : "password")}>
                    {__("Sign in with your email")}
                  </button>
                </div>
              ) : useCode ? (
                <div className="flex flex-col w-full gap-4">
                  {codeStep === "email" ? (
                    <div className="flex flex-col gap-2">
                      <label htmlFor="login-code-email" className="text-sm font-medium">{__("Email")}</label>
                      <Input id="login-code-email" type="email" autoComplete="username webauthn" placeholder="you@example.com" value={codeEmail} onChange={(e) => setCodeEmail(e.target.value)} />
                      {codeProvider?.createAccounts !== false && <p className="text-xs text-muted-foreground">{__("We'll email you a code to sign in. New here? Your account is created when you enter the code.")}</p>}
                    </div>
                  ) : (
                    <>
                      {codeNotice && <p className="text-sm text-muted-foreground">{codeNotice}</p>}
                      <div className="flex flex-col gap-2">
                        <label htmlFor="login-code" className="text-sm font-medium">{__("Code")}</label>
                        <Input
                          id="login-code"
                          autoFocus
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={6}
                          className="text-lg tracking-[0.4em] text-center"
                          value={code}
                          onChange={(e) => {
                            const typed = e.target.value.replace(/\D/g, "").slice(0, 6);
                            setCode(typed);
                            if (typed.length === 6 && !isLoading) verifyCode(undefined, typed); // pasted or filled in: sign in at once
                          }}
                        />
                      </div>
                    </>
                  )}
                  <Button type="submit" variant="default" disabled={isLoading} className="w-full">
                    {codeStep === "email" && <Mail className="w-5 h-5 mr-2 rtl:ml-2 rtl:mr-0" />}
                    {codeStep === "email" ? (isLoading ? __("Sending...") : __("Send code")) : isLoading ? __("Signing in...") : __("Sign in")}
                  </Button>
                  {codeStep === "code" && (
                    <div className="flex justify-between text-xs">
                      <button type="button" className="text-blue-600 dark:text-blue-400 hover:underline" onClick={() => { setCodeStep("email"); setError(null); setCodeNotice(null); }}>
                        {__("Change email")}
                      </button>
                      <button type="button" className="text-blue-600 dark:text-blue-400 hover:underline" disabled={isLoading} onClick={sendCode}>
                        {__("Resend code")}
                      </button>
                    </div>
                  )}
                  <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => switchMode("password")}>
                    {__("Sign in with a password")}
                  </button>
                  {phoneProvider && (
                    <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => switchMode("phone")}>
                      {__("Sign in with your phone number")}
                    </button>
                  )}
                </div>
              ) : (
              <>
              <div className="flex flex-col w-full gap-4">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{__("Email")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="email"
                          autoComplete="username webauthn"
                          placeholder="you@example.com"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{__("Password")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          type="password"
                          autoComplete="current-password"
                          placeholder="••••••••"
                        />
                      </FormControl>
                      <FormMessage />
                      <Link
                        className="block text-xs text-blue-600 dark:text-blue-400 hover:underline"
                        href={getURL(
                          `/recover-password${allParams.trim() ? `?` : ""}${allParams}`,
                          locale,
                        )}
                      >
                        {__("Forget password?")}
                      </Link>
                    </FormItem>
                  )}
                />
              </div>
              <Button
                type="submit"
                variant="default"
                disabled={isLoading}
                className="w-full"
              >
                {isLoading ? __("Logging in...") : __("Login")}
              </Button>
              {codeProvider && (
                <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => switchMode("code")}>
                  {__("Sign in with a code instead")}
                </button>
              )}
              {phoneProvider && (
                <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => switchMode("phone")}>
                  {__("Sign in with your phone number")}
                </button>
              )}
              </>
              )}
            </div>
            <div className="flex justify-center gap-1 text-sm text-muted-foreground">
              <p>{__("Need an account?")}</p>
              <Link
                href={getURL(
                  `/create-account${allParams.trim() ? `?` : ""}${allParams}`,
                  locale,
                )}
                className="font-medium text-primary hover:underline"
              >
                {__("Sign up")}
              </Link>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
};

export default LoginForm;
