"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Banner, Button, CheckboxInput, SelectInput, TextareaInput, TextInput, useAuth, useConfig } from "@payloadcms/ui";
import { ArrowUpRight, BookOpen, Check, CreditCard, FolderTree, KeyRound, Package, Truck } from "lucide-react";

type Option = { label: string; value: string };
type Initial = Record<string, any>;
type Props = {
  isAdmin: boolean;
  initial: Initial;
  lists: { currencies: Option[]; locales: Option[]; phoneCodes: Option[]; keyedSignIns: string[]; defaultLocale: string };
  storeURL: string;
  adminRoute: string;
  apiRoute: string;
};

const HELP = "https://help.amerta.io";
const DONE = "amerta:onboarded";

/** Around the whole admin: until the setup is finished or left with "I'm done", every admin page sends an
 * administrator to it. */
export const OnboardingGate: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { config } = useConfig();
  const { user } = useAuth();
  const pathname = usePathname();
  const [needed, setNeeded] = useState(false);
  const adminRoute = config.routes.admin.replace(/\/$/, "");
  const isAdmin = !!user && (user as any).collection === "users" && ((user as any).roles || []).includes("admin");
  const api = `${config.serverURL || ""}${config.routes.api}`;

  useEffect(() => {
    if (!isAdmin) return;
    let stale = false;
    fetch(`${api}/globals/settings?depth=0&select[onboarding]=true`, { credentials: "include" })
      .then((response) => response.json())
      .then((settings) => !stale && setNeeded(!settings?.onboarding?.completedAt))
      .catch(() => {});
    const done = () => setNeeded(false);
    window.addEventListener(DONE, done);
    return () => {
      stale = true;
      window.removeEventListener(DONE, done);
    };
  }, [isAdmin, api]);

  useEffect(() => {
    if (needed && isAdmin && pathname && !pathname.startsWith(`${adminRoute}/onboarding`) && !/\/(login|logout)/.test(pathname)) {
      window.location.replace(`${adminRoute}/onboarding`);
    }
  }, [needed, isAdmin, pathname, adminRoute]);

  return <>{children}</>;
};
const STEPS = [
  { key: "store", title: "Your store", intro: "The name and description customers and search engines see." },
  { key: "region", title: "Currency and languages", intro: "What your prices are in, and the languages the store is shown in." },
  { key: "emails", title: "Emails", intro: "How your store's emails to customers are signed, and where their replies go." },
  { key: "signin", title: "Customer sign-in", intro: "How customers sign in to their account." },
  { key: "whatsapp", title: "WhatsApp chat", intro: "A WhatsApp button on every page, so customers can message you." },
  { key: "ai", title: "AI", intro: "Writing and translating with AI, and letting AI assistants work with your store." },
  { key: "analytics", title: "Analytics", intro: "Measure visits and sales with Google Analytics." },
  { key: "done", title: "Next steps", intro: "Your store is set up. Here is what to add next." },
] as const;

const gap = { marginBottom: "var(--base)" };
const muted: React.CSSProperties = { color: "var(--theme-elevation-500)", margin: 0 };

export function OnboardingClient({ isAdmin, initial, lists, storeURL, adminRoute, apiRoute }: Props) {
  const [at, setAt] = useState(0);
  const [values, setValues] = useState<Initial>({ ...initial, geminiKey: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (name: string, value: any) => setValues((now) => ({ ...now, [name]: value }));
  const step = STEPS[at]!;
  const admin = (path: string) => `${adminRoute.replace(/\/$/, "")}${path}`;

  if (!isAdmin) {
    return (
      <div style={{ marginTop: "calc(var(--base) * 2)", maxWidth: 720 }}>
        <h1>Set up your store</h1>
        <Banner type="info">Only an administrator can set up the store.</Banner>
      </div>
    );
  }

  const dataFor = (key: string) => {
    switch (key) {
      case "store":
        return { siteTitle: values.siteTitle, siteDescription: values.siteDescription };
      case "region":
        return { currency: values.currency, locales: values.locales, defaultPhoneCountryCode: values.defaultPhoneCountryCode };
      case "emails":
        return { fromName: values.fromName, fromEmail: values.fromEmail, phone: values.phone };
      case "signin":
        return { emailCode: values.emailCode, passkeys: values.passkeys };
      case "whatsapp":
        return { enabled: values.whatsapp, number: values.whatsappNumber };
      case "ai":
        return { agentDiscovery: values.agentDiscovery, aiModel: values.aiModel, geminiKey: values.geminiKey };
      case "analytics":
        return { enabled: values.gtag, gtagId: values.gtagId };
      default:
        return {};
    }
  };

  const save = async (key: string, data: Record<string, any> = dataFor(key)) => {
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`${apiRoute}/globals/settings/onboarding`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step: key, data }),
      });
      const answer = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(answer.message || "That could not be saved. Please try again.");
      if (key === "finish" || key === "skip") window.dispatchEvent(new Event(DONE));
      return true;
    } catch (err: any) {
      setError(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const next = async () => {
    if (step.key === "store" && (!values.siteTitle.trim() || !values.siteDescription.trim())) {
      setError("Give the store a title and a short description.");
      return;
    }
    if (!(await save(step.key))) return;
    if (STEPS[at + 1]?.key === "done") await save("finish", {});
    setAt(at + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const skipAll = async () => {
    if (await save("skip", {})) window.location.href = admin("");
  };

  const toggleLocale = (code: string) => {
    const now: string[] = values.locales || [];
    if (code === lists.defaultLocale) return; // the main language always stays
    set("locales", now.includes(code) ? now.filter((each) => each !== code) : [...now, code]);
  };

  return (
    <div style={{ maxWidth: 1040, margin: "0 auto", padding: "calc(var(--base) * 3) calc(var(--base) * 1.5)" }}>
      <h1 style={{ marginBottom: "calc(var(--base) * 0.5)" }}>Set up your store</h1>
      <p style={{ ...muted, marginBottom: "calc(var(--base) * 2)" }}>A few things every store needs. You can change any of them later in Settings, and come back here from the setup icon at the top of the admin.</p>

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: "calc(var(--base) * 1.5)" }}>

      <ol style={{ listStyle: "none", padding: 0, margin: 0, flex: "0 0 220px", display: "flex", flexDirection: "column", gap: "calc(var(--base) * 0.3)" }}>
        {STEPS.map((each, index) => {
          const done = index < at;
          const current = index === at;
          return (
            <li key={each.key}>
              <button
                type="button"
                disabled={index > at || saving}
                onClick={() => index < at && setAt(index)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  width: "100%",
                  textAlign: "left",
                  border: 0,
                  borderRadius: "var(--style-radius-s)",
                  padding: "7px 12px",
                  cursor: index < at ? "pointer" : "default",
                  font: "inherit",
                  fontSize: "0.9em",
                  background: current ? "var(--theme-elevation-800)" : "var(--theme-elevation-100)",
                  color: current ? "var(--theme-elevation-0)" : done ? "var(--theme-elevation-800)" : "var(--theme-elevation-500)",
                }}
              >
                {done ? <Check size={14} aria-hidden /> : <span aria-hidden style={{ width: 14, textAlign: "center" }}>{index + 1}</span>}
                {each.title}
              </button>
            </li>
          );
        })}
      </ol>

      <section style={{ flex: "1 1 460px", minWidth: 0, border: "1px solid var(--theme-elevation-150)", borderRadius: "var(--style-radius-m)", padding: "calc(var(--base) * 1.5)", background: "var(--theme-elevation-0)" }}>
        <h2 style={{ margin: "0 0 calc(var(--base) * 0.3)" }}>{step.title}</h2>
        <p style={{ ...muted, marginBottom: "calc(var(--base) * 1.2)" }}>{step.intro}</p>

        {error && (
          <div style={gap}>
            <Banner type="error">{error}</Banner>
          </div>
        )}

        {step.key === "store" && (
          <>
            <div style={gap}>
              <TextInput path="siteTitle" label="Store name" required value={values.siteTitle} onChange={(e: any) => set("siteTitle", e.target.value)} placeholder="Kopi Luwak Coffee" />
            </div>
            <div style={gap}>
              <TextareaInput path="siteDescription" label="Description" required rows={3} value={values.siteDescription} onChange={(e) => set("siteDescription", e.target.value)} description="One or two sentences about what you sell. Search engines and social media show it under your store's name." />
            </div>
          </>
        )}

        {step.key === "region" && (
          <>
            <div style={gap}>
              <SelectInput path="currency" name="currency" label="Main currency" options={lists.currencies} value={values.currency} onChange={(option: any) => set("currency", option?.value || "")} description="The currency you enter prices in. You can sell in more currencies later, in Settings → Sales channels." />
            </div>
            <div style={gap}>
              <SelectInput path="defaultPhoneCountryCode" name="defaultPhoneCountryCode" label="Country code for phone numbers" options={lists.phoneCodes} value={values.defaultPhoneCountryCode} onChange={(option: any) => set("defaultPhoneCountryCode", option?.value || "")} description="Filled in for customers when they type a phone number at checkout." />
            </div>
            <p style={{ margin: "0 0 calc(var(--base) * 0.5)", fontWeight: 500 }}>Languages</p>
            <p style={{ ...muted, marginBottom: "calc(var(--base) * 0.6)" }}>The store is shown in these languages. Each product and page can then be translated.</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "calc(var(--base) * 0.4)", ...gap }}>
              {lists.locales.map((locale) => (
                <CheckboxInput
                  key={locale.value}
                  id={`locale-${locale.value}`}
                  label={locale.value === lists.defaultLocale ? `${locale.label} (main)` : locale.label}
                  checked={(values.locales || []).includes(locale.value)}
                  readOnly={locale.value === lists.defaultLocale}
                  onToggle={() => toggleLocale(locale.value)}
                />
              ))}
            </div>
          </>
        )}

        {step.key === "emails" && (
          <>
            <div style={gap}>
              <TextInput path="fromName" label="Sender name" value={values.fromName} onChange={(e: any) => set("fromName", e.target.value)} placeholder={values.siteTitle || "Your store"} description="Shown as the sender of order confirmations and other store emails." />
            </div>
            <div style={gap}>
              <TextInput path="fromEmail" label="Contact email" value={values.fromEmail} onChange={(e: any) => set("fromEmail", e.target.value)} placeholder="hello@yourshop.com" description="When customers reply to a store email, the reply comes here. It is also shown at the foot of your emails." />
            </div>
            <div style={gap}>
              <TextInput path="phone" label="Contact phone (optional)" value={values.phone} onChange={(e: any) => set("phone", e.target.value)} placeholder="+971 4 123 4567" />
            </div>
          </>
        )}

        {step.key === "signin" && (
          <>
            <div style={gap}>
              <CheckboxInput id="emailCode" label="Email code (recommended)" checked={values.emailCode} onToggle={() => set("emailCode", !values.emailCode)} />
              <p className="field-description" style={{ ...muted, marginTop: 4 }}>Customers enter their email and get a 6-digit code: no password to remember. Signing in with a password stays one click away.</p>
            </div>
            <div style={gap}>
              <CheckboxInput id="passkeys" label="Passkeys" checked={values.passkeys} onToggle={() => set("passkeys", !values.passkeys)} />
              <p className="field-description" style={{ ...muted, marginTop: 4 }}>Customers sign in with Face ID, a fingerprint or their device's PIN.</p>
            </div>
            {lists.keyedSignIns.length > 0 && (
              <Banner type="info">
                <KeyRound size={14} aria-hidden style={{ verticalAlign: "-2px", marginRight: 6 }} />
                {lists.keyedSignIns.join(", ")} sign-in need keys from those companies. You can turn them on later in{" "}
                <a href={admin("/globals/settings")}>Settings → Authentication</a>.
              </Banner>
            )}
          </>
        )}

        {step.key === "whatsapp" && (
          <>
            <div style={gap}>
              <CheckboxInput id="whatsapp" label="Show a WhatsApp chat button" checked={values.whatsapp} onToggle={() => set("whatsapp", !values.whatsapp)} />
            </div>
            {values.whatsapp && (
              <div style={gap}>
                <TextInput path="whatsappNumber" label="WhatsApp number" required value={values.whatsappNumber} onChange={(e: any) => set("whatsappNumber", e.target.value)} placeholder="+971 50 123 4567" description="With the country code. Customers who tap the button start a chat with this number." />
              </div>
            )}
          </>
        )}

        {step.key === "ai" && (
          <>
            <div style={gap}>
              <CheckboxInput id="agentDiscovery" label="Let AI assistants find and browse the store" checked={values.agentDiscovery} onToggle={() => set("agentDiscovery", !values.agentDiscovery)} />
              <p className="field-description" style={{ ...muted, marginTop: 4 }}>Assistants like ChatGPT and Claude can read your products and prices when shoppers ask them. They never see customers, orders or settings.</p>
            </div>
            <div style={gap}>
              <TextInput path="geminiKey" label="Gemini API key (optional)" value={values.geminiKey} onChange={(e: any) => set("geminiKey", e.target.value)} placeholder={values.hasGeminiKey ? "Saved. Enter a new one to replace it" : "Paste the key from Google AI Studio"} description="Turns on writing and translating products and pages with AI in the admin." htmlAttributes={{ autoComplete: "off" }} />
            </div>
            <div style={{ ...gap, padding: "var(--base)", borderRadius: "var(--style-radius-s)", background: "var(--theme-elevation-50)" }}>
              <p style={{ margin: "0 0 6px", fontWeight: 500 }}>Manage the store from your AI assistant</p>
              <p style={{ ...muted, marginBottom: 10 }}>
                Connect Claude or another assistant that supports MCP, and ask it to add products, write pages or check orders. Use this address with a key of your own:
              </p>
              <code style={{ display: "block", padding: "6px 10px", borderRadius: "var(--style-radius-s)", background: "var(--theme-elevation-100)", marginBottom: 10, overflowWrap: "anywhere" }}>{`${storeURL}${apiRoute}/mcp`}</code>
              <Button el="anchor" url={admin("/collections/payload-mcp-api-keys/create")} buttonStyle="secondary" size="small" margin={false} newTab>
                Create an MCP key
              </Button>
            </div>
          </>
        )}

        {step.key === "analytics" && (
          <>
            <div style={gap}>
              <CheckboxInput id="gtag" label="Use Google Analytics" checked={values.gtag} onToggle={() => set("gtag", !values.gtag)} />
            </div>
            {values.gtag && (
              <div style={gap}>
                <TextInput path="gtagId" label="Google tag ID" required value={values.gtagId} onChange={(e: any) => set("gtagId", e.target.value)} placeholder="G-ABC123XYZ" description="In Google Analytics: Admin → Data streams → your website → Measurement ID." />
              </div>
            )}
          </>
        )}

        {step.key === "done" && (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "var(--base)", ...gap }}>
              {[
                { icon: Package, title: "Add your products", text: "Pictures, prices, variants and stock.", href: admin("/collections/products/create"), help: `${HELP}/products/products-and-variants/` },
                { icon: FolderTree, title: "Group them in collections", text: "The categories customers browse.", href: admin("/collections/collections"), help: `${HELP}/products/collections-brands-and-tags/` },
                { icon: Truck, title: "Set up shipping", text: "Where you deliver, what it costs and how long it takes.", href: admin("/collections/shipping"), help: `${HELP}/selling/shipping/` },
                { icon: CreditCard, title: "Take payments", text: "Connect a payment provider, or cash on delivery.", href: admin("/collections/payments"), help: `${HELP}/selling/payments/` },
              ].map(({ icon: Icon, title, text, href, help }) => (
                <div key={title} style={{ border: "1px solid var(--theme-elevation-150)", borderRadius: "var(--style-radius-m)", padding: "var(--base)", display: "flex", flexDirection: "column", gap: 8 }}>
                  <Icon size={20} aria-hidden style={{ color: "var(--theme-elevation-500)" }} />
                  <strong>{title}</strong>
                  <span style={muted}>{text}</span>
                  <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: "auto", paddingTop: 6 }}>
                    <Button el="anchor" url={href} buttonStyle="secondary" size="small" margin={false}>
                      Open
                    </Button>
                    <a href={help} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "var(--theme-elevation-500)" }}>
                      How to <ArrowUpRight size={12} aria-hidden />
                    </a>
                  </div>
                </div>
              ))}
            </div>
            <Banner type="info">
              <BookOpen size={14} aria-hidden style={{ verticalAlign: "-2px", marginRight: 6 }} />
              Before you open, go through the <a href={`${HELP}/getting-started/launch-checklist/`} target="_blank" rel="noopener noreferrer">launch checklist</a>. Everything else is in the <a href={HELP} target="_blank" rel="noopener noreferrer">help centre</a>.
            </Banner>
          </>
        )}

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "calc(var(--base) * 0.6)", marginTop: "calc(var(--base) * 1.5)" }}>
          {step.key === "done" ? (
            <>
              <Button el="anchor" url={admin("")} buttonStyle="primary" margin={false}>
                Go to the dashboard
              </Button>
              <Button el="anchor" url={storeURL} buttonStyle="secondary" margin={false} newTab>
                Visit store
              </Button>
            </>
          ) : (
            <>
              <Button onClick={next} buttonStyle="primary" disabled={saving} margin={false}>
                {saving ? "Saving…" : at === STEPS.length - 2 ? "Finish" : "Continue"}
              </Button>
              {at > 0 && (
                <Button onClick={() => setAt(at - 1)} buttonStyle="secondary" disabled={saving} margin={false}>
                  Back
                </Button>
              )}
              <span style={{ marginLeft: "auto" }}>
                <Button onClick={skipAll} buttonStyle="subtle" disabled={saving} margin={false} tooltip="The admin stops opening on this page. You can come back to it from the setup icon at the top.">
                  I'm done
                </Button>
              </span>
            </>
          )}
        </div>
      </section>
      </div>
    </div>
  );
}
