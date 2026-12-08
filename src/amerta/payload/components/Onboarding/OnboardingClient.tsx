"use client";

// The "Set up your store" wizard: a window over the admin, opened for an administrator until the setup is finished
// or skipped, and at any time from the setup icon in the header. What it shows and saves goes through
// /api/globals/settings/onboarding (src/amerta/payload/globals/Settings/handlers/onboarding.ts).
import React, { useCallback, useEffect, useState } from "react";
import { Banner, Button, CheckboxInput, SelectInput, TextareaInput, TextInput, useAuth, useConfig } from "@payloadcms/ui";
import { ArrowUpRight, BookOpen, Check, CreditCard, FolderTree, KeyRound, Package, Truck } from "lucide-react";

type Option = { label: string; value: string };
type Values = Record<string, any>;
type Setup = {
  completed: boolean;
  storeURL: string;
  initial: Values;
  lists: { currencies: Option[]; locales: Option[]; phoneCodes: Option[]; keyedSignIns: string[]; defaultLocale: string };
};

const OPEN = "amerta:setup";
const HELP = "https://help.amerta.io";
// Each step of the wizard saves these parts of the settings
const STEPS = [
  { key: "store", title: "Your store", saves: ["store", "region"] },
  { key: "customers", title: "Customers", saves: ["emails", "signin", "whatsapp"] },
  { key: "extras", title: "AI and analytics", saves: ["ai", "analytics"] },
  { key: "done", title: "Next steps", saves: [] },
] as const;

const gap = { marginBottom: "var(--base)" };
const muted: React.CSSProperties = { color: "var(--theme-elevation-500)", margin: 0 };

const Part: React.FC<{ title: string; text?: string; first?: boolean; children: React.ReactNode }> = ({ title, text, first, children }) => (
  <div style={first ? undefined : { borderTop: "1px solid var(--theme-elevation-100)", paddingTop: "calc(var(--base) * 1.2)", marginTop: "calc(var(--base) * 0.4)" }}>
    <p style={{ margin: "0 0 4px", fontWeight: 600 }}>{title}</p>
    {text && <p style={{ ...muted, marginBottom: "calc(var(--base) * 0.8)" }}>{text}</p>}
    {children}
  </div>
);

/** Around the whole admin: opens the wizard for an administrator until the setup is finished or skipped. */
export const OnboardingGate: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const { config } = useConfig();
  const { user } = useAuth();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [open, setOpen] = useState(false);
  const isAdmin = !!user && (user as any).collection === "users" && ((user as any).roles || []).includes("admin");
  const api = `${config.serverURL || ""}${config.routes.api}`;

  const load = useCallback(
    async (always: boolean) => {
      try {
        const response = await fetch(`${api}/globals/settings/onboarding`, { credentials: "include", cache: "no-store" });
        if (!response.ok) return;
        const data: Setup = await response.json();
        setSetup(data);
        if (always || !data.completed) setOpen(true);
      } catch {
        /* the admin works without the wizard */
      }
    },
    [api],
  );

  useEffect(() => {
    if (!isAdmin) return;
    load(false);
    const ask = () => load(true);
    window.addEventListener(OPEN, ask);
    return () => window.removeEventListener(OPEN, ask);
  }, [isAdmin, load]);

  return (
    <>
      {children}
      {open && setup && <Wizard setup={setup} api={api} adminRoute={config.routes.admin.replace(/\/$/, "")} close={() => setOpen(false)} />}
    </>
  );
};

function Wizard({ setup, api, adminRoute, close }: { setup: Setup; api: string; adminRoute: string; close: () => void }) {
  const { lists, storeURL } = setup;
  const [at, setAt] = useState(0);
  const [values, setValues] = useState<Values>({ ...setup.initial, geminiKey: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (name: string, value: any) => setValues((now) => ({ ...now, [name]: value }));
  const step = STEPS[at]!;
  const admin = (path: string) => `${adminRoute}${path}`;

  // The page behind stays where it is while the wizard is open
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  const dataFor = (key: string): Values => {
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
        return { agentDiscovery: values.agentDiscovery, geminiKey: values.geminiKey };
      case "analytics":
        return { enabled: values.gtag, gtagId: values.gtagId };
      default:
        return {};
    }
  };

  const save = async (key: string) => {
    const response = await fetch(`${api}/globals/settings/onboarding`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ step: key, data: dataFor(key) }),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(answer.message || "That could not be saved. Please try again.");
  };

  const run = async (work: () => Promise<void>) => {
    setSaving(true);
    setError(null);
    try {
      await work();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const next = () =>
    run(async () => {
      if (step.key === "store" && (!String(values.siteTitle).trim() || !String(values.siteDescription).trim())) {
        throw new Error("Give the store a name and a short description.");
      }
      for (const key of step.saves) await save(key);
      if (STEPS[at + 1]?.key === "done") await save("finish");
      setAt(at + 1);
    });

  const skip = () =>
    run(async () => {
      await save("skip");
      close();
    });

  const toggleLocale = (code: string) => {
    if (code === lists.defaultLocale) return; // the main language always stays
    const now: string[] = values.locales || [];
    set("locales", now.includes(code) ? now.filter((each) => each !== code) : [...now, code]);
  };

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,0.35)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}>
      <div role="dialog" aria-modal="true" aria-label="Set up your store" style={{ width: "100%", maxWidth: 680, maxHeight: "min(92vh, 860px)", display: "flex", flexDirection: "column", background: "var(--theme-elevation-0)", color: "var(--theme-text)", border: "1px solid var(--theme-elevation-150)", borderRadius: "var(--style-radius-m)", boxShadow: "0 24px 60px rgba(0,0,0,0.3)", overflow: "hidden" }}>
        <header style={{ padding: "calc(var(--base) * 1.2) calc(var(--base) * 1.5) var(--base)", borderBottom: "1px solid var(--theme-elevation-100)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: "calc(var(--base) * 0.8)", fontWeight: 600 }}>
            <svg height="22" width="22" viewBox="0 0 88 88" fill="currentColor" role="img" aria-label="Amerta">
              <g transform="translate(0 11.5)">
                <path d="M30.89 47.01 47.39.02H64.8L87.78 65.5H72.79L62.5 33.63c-1.27-4.17-2.57-8.48-3.89-12.93-1.33-4.45-2.77-9.49-4.32-15.13H58c-1.59 5.64-3.05 10.68-4.4 15.13-1.34 4.45-2.67 8.76-3.98 12.93L39 65.5 30.89 47.01Zm8.11 4.23V40.41h34.21v10.83H39Z" />
                <polygon fill="#0891B2" points="39 0 24.5 0 6.45 47.53 13.5 65.5 28.5 65.5 21 47.5" />
                <circle cx="10" cy="46.5" r="10" />
              </g>
            </svg>
            <span>Amerta</span>
          </div>
          <h2 style={{ margin: "0 0 4px" }}>Set up your store</h2>
          <p style={{ ...muted, marginBottom: "var(--base)" }}>A few things every store needs. You can change any of them later in Settings.</p>
          <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", gap: 8 }}>
            {STEPS.map((each, index) => (
              <li key={each.key} style={{ flex: 1, minWidth: 0 }}>
                <div style={{ height: 3, borderRadius: 2, marginBottom: 6, background: index <= at ? "var(--theme-elevation-800)" : "var(--theme-elevation-150)" }} />
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.85em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: index === at ? 600 : 400, color: index <= at ? "var(--theme-elevation-800)" : "var(--theme-elevation-500)" }}>
                  {index < at ? <Check size={13} aria-hidden /> : <span aria-hidden>{index + 1}</span>}
                  {each.title}
                </span>
              </li>
            ))}
          </ol>
        </header>

        <div style={{ flex: 1, overflowY: "auto", padding: "calc(var(--base) * 1.2) calc(var(--base) * 1.5)" }}>
          {error && (
            <div style={gap}>
              <Banner type="error">{error}</Banner>
            </div>
          )}

          {step.key === "store" && (
            <>
              <div style={gap}>
                <TextInput path="siteTitle" label="Store name" required value={values.siteTitle} onChange={(e: any) => set("siteTitle", e.target.value)} placeholder="Kopi Luwak Coffee" description="Shown in the browser tab, in search results, and as the sender of your emails." />
              </div>
              <div style={gap}>
                <TextareaInput path="siteDescription" label="Description" required rows={2} value={values.siteDescription} onChange={(e) => set("siteDescription", e.target.value)} description="One or two sentences about what you sell. Search engines and social media show it under your store's name." />
              </div>
              <div style={gap}>
                <SelectInput path="currency" name="currency" label="Main currency" options={lists.currencies} value={values.currency} onChange={(option: any) => set("currency", option?.value || "")} description="The currency you enter product prices in, and the one customers pay in. You can add more currencies later in Settings → Sales channels." />
              </div>
              <div style={gap}>
                <SelectInput path="defaultPhoneCountryCode" name="defaultPhoneCountryCode" label="Country code for phone numbers" options={lists.phoneCodes} value={values.defaultPhoneCountryCode} onChange={(option: any) => set("defaultPhoneCountryCode", option?.value || "")} description="When a customer types their phone number at checkout or sign-up, this country code is already chosen for them. Pick the country most of your customers are in." />
              </div>
              <Part title="Languages" text="The store is shown in these languages. Each product and page can then be translated.">
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: "calc(var(--base) * 0.4)" }}>
                  {lists.locales.map((locale) => (
                    <CheckboxInput
                      key={locale.value}
                      id={`setup-locale-${locale.value}`}
                      label={locale.value === lists.defaultLocale ? `${locale.label} (main)` : locale.label}
                      checked={(values.locales || []).includes(locale.value)}
                      readOnly={locale.value === lists.defaultLocale}
                      onToggle={() => toggleLocale(locale.value)}
                    />
                  ))}
                </div>
              </Part>
            </>
          )}

          {step.key === "customers" && (
            <>
              <Part first title="Emails" text="How your store's emails to customers are signed, and where their replies go.">
                <div style={gap}>
                  <TextInput path="fromName" label="Sender name" value={values.fromName} onChange={(e: any) => set("fromName", e.target.value)} placeholder={values.siteTitle || "Your store"} description="The name customers see as the sender of order confirmations and other store emails." />
                </div>
                <div style={gap}>
                  <TextInput path="fromEmail" label="Contact email" value={values.fromEmail} onChange={(e: any) => set("fromEmail", e.target.value)} placeholder="hello@yourshop.com" description="Replies to store emails come here. It is also shown at the foot of your emails." />
                </div>
                <div style={gap}>
                  <TextInput path="phone" label="Contact phone (optional)" value={values.phone} onChange={(e: any) => set("phone", e.target.value)} placeholder="+971 4 123 4567" description="Shown at the foot of your emails, so customers can call you about an order." />
                </div>
              </Part>
              <Part title="Sign-in" text="How customers sign in to their account.">
                <div style={gap}>
                  <CheckboxInput id="setup-emailCode" label="Email code (recommended)" checked={values.emailCode} onToggle={() => set("emailCode", !values.emailCode)} />
                  <p style={{ ...muted, marginTop: 4 }}>Customers enter their email and get a 6-digit code: no password to remember. Signing in with a password stays one click away.</p>
                </div>
                <div style={gap}>
                  <CheckboxInput id="setup-passkeys" label="Passkeys" checked={values.passkeys} onToggle={() => set("passkeys", !values.passkeys)} />
                  <p style={{ ...muted, marginTop: 4 }}>Customers sign in with Face ID, a fingerprint or their device's PIN.</p>
                </div>
                {lists.keyedSignIns.length > 0 && (
                  <div style={gap}>
                    <Banner type="info">
                      <KeyRound size={14} aria-hidden style={{ verticalAlign: "-2px", marginRight: 6 }} />
                      {lists.keyedSignIns.join(", ")} sign-in need keys from those companies. You can turn them on later in <a href={admin("/globals/settings")}>Settings → Authentication</a>.
                    </Banner>
                  </div>
                )}
              </Part>
              <Part title="WhatsApp chat" text="A WhatsApp button on every page, so customers can message you.">
                <div style={gap}>
                  <CheckboxInput id="setup-whatsapp" label="Show a WhatsApp chat button" checked={values.whatsapp} onToggle={() => set("whatsapp", !values.whatsapp)} />
                  <p style={{ ...muted, marginTop: 4 }}>A round WhatsApp button sits in the corner of every page of the store. Tapping it opens a chat with you.</p>
                </div>
                {values.whatsapp && (
                  <div style={gap}>
                    <TextInput path="whatsappNumber" label="WhatsApp number" required value={values.whatsappNumber} onChange={(e: any) => set("whatsappNumber", e.target.value)} placeholder="+971 50 123 4567" description="With the country code. Chats from the button arrive on this number." />
                  </div>
                )}
              </Part>
            </>
          )}

          {step.key === "extras" && (
            <>
              <Part first title="AI">
                <div style={{ ...gap, marginTop: "calc(var(--base) * 0.6)" }}>
                  <CheckboxInput id="setup-agentDiscovery" label="Let AI assistants find and browse the store" checked={values.agentDiscovery} onToggle={() => set("agentDiscovery", !values.agentDiscovery)} />
                  <p style={{ ...muted, marginTop: 4 }}>Assistants like ChatGPT and Claude can read your products and prices when shoppers ask them. They never see customers, orders or settings.</p>
                </div>
                <div style={gap}>
                  <TextInput path="geminiKey" label="Gemini API key (optional)" value={values.geminiKey} onChange={(e: any) => set("geminiKey", e.target.value)} placeholder={values.hasGeminiKey ? "Saved. Enter a new one to replace it" : "Paste the key from Google AI Studio"} description="Turns on the admin's AI buttons, which write and translate product and page texts for you. The key is free to create in Google AI Studio." htmlAttributes={{ autoComplete: "off" }} />
                </div>
                <div style={{ ...gap, padding: "var(--base)", borderRadius: "var(--style-radius-s)", background: "var(--theme-elevation-50)" }}>
                  <p style={{ margin: "0 0 6px", fontWeight: 500 }}>Manage the store from your AI assistant</p>
                  <p style={{ ...muted, marginBottom: 10 }}>Connect Claude or another assistant that supports MCP, and ask it to add products, write pages or check orders. Use this address with a key of your own:</p>
                  <code style={{ display: "block", padding: "6px 10px", borderRadius: "var(--style-radius-s)", background: "var(--theme-elevation-100)", marginBottom: 10, overflowWrap: "anywhere" }}>{`${storeURL}/api/mcp`}</code>
                  <Button el="anchor" url={admin("/collections/payload-mcp-api-keys/create")} buttonStyle="secondary" size="small" margin={false} newTab>
                    Create an MCP key
                  </Button>
                </div>
              </Part>
              <Part title="Analytics" text="Measure visits and sales with Google Analytics.">
                <div style={gap}>
                  <CheckboxInput id="setup-gtag" label="Use Google Analytics" checked={values.gtag} onToggle={() => set("gtag", !values.gtag)} />
                  <p style={{ ...muted, marginTop: 4 }}>Shows you how many people visit, where they come from and what they buy. You need a free Google Analytics account.</p>
                </div>
                {values.gtag && (
                  <div style={gap}>
                    <TextInput path="gtagId" label="Google tag ID" required value={values.gtagId} onChange={(e: any) => set("gtagId", e.target.value)} placeholder="G-ABC123XYZ" description="In Google Analytics: Admin → Data streams → your website → Measurement ID." />
                  </div>
                )}
              </Part>
            </>
          )}

          {step.key === "done" && (
            <>
              <p style={{ ...muted, ...gap }}>Your store is set up. Here is what to add next.</p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "calc(var(--base) * 0.8)", ...gap }}>
                {[
                  { icon: Package, title: "Add your products", text: "Pictures, prices, variants and stock.", href: admin("/collections/products/create"), help: `${HELP}/products/products-and-variants/` },
                  { icon: FolderTree, title: "Group them in collections", text: "The categories customers browse.", href: admin("/collections/collections"), help: `${HELP}/products/collections-brands-and-tags/` },
                  { icon: Truck, title: "Set up shipping", text: "Where you deliver, what it costs and how long it takes.", href: admin("/collections/shipping"), help: `${HELP}/selling/shipping/` },
                  { icon: CreditCard, title: "Take payments", text: "Connect a payment provider, or cash on delivery.", href: admin("/collections/payments"), help: `${HELP}/selling/payments/` },
                ].map(({ icon: Icon, title, text, href, help }) => (
                  <div key={title} style={{ border: "1px solid var(--theme-elevation-150)", borderRadius: "var(--style-radius-m)", padding: "var(--base)", display: "flex", flexDirection: "column", gap: 6 }}>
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
                Before you open, go through the{" "}
                <a href={`${HELP}/getting-started/launch-checklist/`} target="_blank" rel="noopener noreferrer">
                  launch checklist
                </a>
                . Everything else is in the{" "}
                <a href={HELP} target="_blank" rel="noopener noreferrer">
                  help centre
                </a>
                .
              </Banner>
            </>
          )}
        </div>

        <footer style={{ display: "flex", alignItems: "center", gap: "calc(var(--base) * 0.6)", padding: "var(--base) calc(var(--base) * 1.5)", borderTop: "1px solid var(--theme-elevation-100)" }}>
          {step.key === "done" ? (
            <>
              <Button el="anchor" url={storeURL} buttonStyle="secondary" margin={false} newTab>
                Visit store
              </Button>
              <span style={{ marginLeft: "auto" }}>
                <Button onClick={close} buttonStyle="primary" margin={false}>
                  Done
                </Button>
              </span>
            </>
          ) : (
            <>
              <Button onClick={skip} buttonStyle="subtle" disabled={saving} margin={false}>
                Skip for now
              </Button>
              <span style={{ marginLeft: "auto", display: "flex", gap: "calc(var(--base) * 0.6)" }}>
                {at > 0 && (
                  <Button onClick={() => { setError(null); setAt(at - 1); }} buttonStyle="secondary" disabled={saving} margin={false}>
                    Back
                  </Button>
                )}
                <Button onClick={next} buttonStyle="primary" disabled={saving} margin={false}>
                  {saving ? "Saving…" : at === STEPS.length - 2 ? "Finish" : "Continue"}
                </Button>
              </span>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
