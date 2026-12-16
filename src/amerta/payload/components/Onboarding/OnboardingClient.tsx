"use client";

// The "Set up your store" wizard: a window over the admin, opened for an administrator until the setup is finished
// or skipped, and at any time from the setup icon in the header. What it shows and saves goes through
// /api/globals/settings/onboarding (src/amerta/payload/globals/Settings/handlers/onboarding.ts).
import React, { useCallback, useEffect, useState } from "react";
import { Banner, Button, CheckboxInput, SelectInput, TextareaInput, TextInput, useAuth, useConfig } from "@payloadcms/ui";
import { ArrowUpRight, BookOpen, Check, CreditCard, Download, FolderTree, KeyRound, Package, Truck } from "lucide-react";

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
  { key: "extras", title: "AI, search and analytics", saves: ["ai", "search", "analytics"] },
  { key: "done", title: "Next steps", saves: [] },
] as const;

/** Amerta's full logo, as on amerta.io; its letters follow the admin's text colour. */
const AmertaLogo = () => (
  <svg height="22" viewBox="0 0 322 69" role="img" aria-label="Amerta" style={{ display: "block" }}>
    <g stroke="none" strokeWidth="1" fill="none" fillRule="evenodd"><g transform="translate(30.894938, 0.521484)" fill="currentColor" fillRule="nonzero"><path d="M0,46.9874054 L16.4928947,0 L33.9055381,0 L56.8861899,65.4785156 L41.8994651,65.4785156 L31.6087089,33.6092377 C30.3370414,29.4353485 29.0383658,25.1253891 27.7126823,20.6793594 C26.3869987,16.2333298 24.9468741,11.1909485 23.3923087,5.55221558 L27.1008811,5.55221558 C25.51473,11.1909485 24.0509162,16.2333298 22.7094398,20.6793594 C21.3679633,25.1253891 20.0387321,29.4353485 18.721746,33.6092377 L8.10689307,65.4785156 L0,46.9874054 Z M8.10208655,51.2148285 L8.10208655,40.3864288 L42.3176322,40.3864288 L42.3176322,51.2148285 L8.10208655,51.2148285 Z"></path><path d="M59.6286526,65.4785156 L59.6286526,19.0722656 L72.0960751,19.0722656 L72.0960751,29.5133972 L71.3160458,29.5133972 C72.1290341,26.9412231 73.2792798,24.8110199 74.7667828,23.1227875 C76.2542859,21.4345551 77.9817715,20.1751328 79.9492398,19.3445206 C81.9167081,18.5139084 83.9869443,18.0986023 86.1599484,18.0986023 C89.6975461,18.0986023 92.7730313,19.1194153 95.3864041,21.1610413 C97.9997769,23.2026672 99.5824948,25.9867859 100.134558,29.5133972 L98.7626401,29.5133972 C99.3412533,27.1504211 100.380034,25.1180649 101.878981,23.4163284 C103.377928,21.714592 105.20635,20.4028702 107.364248,19.481163 C109.522146,18.5594559 111.862234,18.0986023 114.384512,18.0986023 C117.362265,18.0986023 120.02828,18.7454224 122.382559,20.0390625 C124.736837,21.3327026 126.592382,23.2167435 127.949194,25.691185 C129.306006,28.1656265 129.984411,31.1805725 129.984411,34.7360229 L129.984411,65.4785156 L117.05625,65.4785156 L117.05625,37.1090698 C117.05625,34.3235779 116.300024,32.242012 114.787573,30.8643723 C113.275122,29.4867325 111.412481,28.7979126 109.199652,28.7979126 C107.533392,28.7979126 106.09178,29.1641235 104.874815,29.8965454 C103.65785,30.6289673 102.713369,31.6479492 102.041372,32.9534912 C101.369375,34.2590332 101.033377,35.7790375 101.033377,37.513504 L101.033377,65.4785156 L88.5796872,65.4785156 L88.5796872,36.7451477 C88.5796872,34.3258667 87.8630582,32.3965073 86.4298001,30.9570694 C84.996542,29.5176315 83.137106,28.7979126 80.851492,28.7979126 C79.3308011,28.7979126 77.9412594,29.1571426 76.6828671,29.8756027 C75.4244748,30.5940628 74.4222012,31.6436005 73.6760464,33.0242157 C72.9298916,34.4048309 72.5568143,36.089859 72.5568143,38.0792999 L72.5568143,65.4785156 L59.6286526,65.4785156 Z"></path><path d="M158.087549,66.5332031 C153.404169,66.5332031 149.320116,65.4971695 145.83539,63.4251022 C142.350664,61.353035 139.651804,58.4892654 137.73881,54.8337936 C135.825815,51.1783218 134.869318,47.0056915 134.869318,42.3159027 C134.869318,37.5830841 135.842066,33.3896255 137.787561,29.735527 C139.733057,26.0814285 142.418299,23.2149124 145.843286,21.1359787 C149.268274,19.057045 153.2055,18.0175781 157.654962,18.0175781 C161.067591,18.0175781 164.169168,18.5995102 166.959696,19.7633743 C169.750223,20.9272385 172.155313,22.5813675 174.174967,24.7257614 C176.19462,26.8701553 177.750559,29.4093704 178.842783,32.3434067 C179.935007,35.2774429 180.481119,38.5146332 180.481119,42.0549774 L180.481119,45.5438232 L139.489069,45.5438232 L139.489069,37.277298 L174.242258,37.277298 L168.400278,39.233551 C168.400278,36.8920898 167.974672,34.8732376 167.123461,33.1769943 C166.272249,31.480751 165.0665,30.173378 163.506212,29.2548752 C161.945925,28.3363724 160.082712,27.877121 157.916574,27.877121 C155.779276,27.877121 153.929911,28.3363724 152.368479,29.2548752 C150.807047,30.173378 149.600725,31.480751 148.749514,33.1769943 C147.898302,34.8732376 147.472696,36.8920898 147.472696,39.233551 L147.472696,44.8894501 C147.472696,47.2757721 147.903452,49.3671799 148.764963,51.1636734 C149.626474,52.9601669 150.878572,54.3525696 152.521257,55.3408813 C154.163942,56.3291931 156.145945,56.823349 158.467264,56.823349 C160.158243,56.823349 161.660738,56.5779877 162.974749,56.087265 C164.288759,55.5965424 165.388308,54.9060059 166.273394,54.0156555 C167.15848,53.1253052 167.795801,52.0880127 168.185358,50.9037781 L180.02244,50.9037781 C179.452524,53.9735413 178.141832,56.6804123 176.090364,59.0243912 C174.038897,61.3683701 171.462831,63.2058334 168.362169,64.5367813 C165.261507,65.8677292 161.836634,66.5332031 158.087549,66.5332031 Z"></path><path d="M185.1907,65.4785156 L185.1907,19.0722656 L197.672543,19.0722656 L197.672543,26.9844818 L197.800945,26.9844818 C198.650555,24.1866302 199.982418,22.114563 201.796535,20.76828 C203.610653,19.4219971 206.046871,18.7488556 209.10519,18.7488556 C209.873775,18.7488556 210.575413,18.7623596 211.210102,18.7893677 C211.844791,18.8163757 212.419399,18.8433838 212.933926,18.8703918 L212.933926,29.8999786 C212.467007,29.8596954 211.697391,29.809227 210.62508,29.7485733 C209.552769,29.6879196 208.46661,29.6575928 207.366604,29.6575928 C205.604214,29.6575928 204.022297,30.060997 202.620853,30.8678055 C201.21941,31.674614 200.118717,32.8694916 199.318775,34.4524384 C198.518833,36.0353851 198.118862,37.9948425 198.118862,40.3308105 L198.118862,65.4785156 L185.1907,65.4785156 Z"></path><path d="M244.928439,19.0722656 L244.928439,29.2373657 L214.476397,29.2373657 L214.476397,19.0722656 L235.605062,19.0722656 L244.928439,19.0722656 Z M222.500537,6.41601562 L235.429385,19.4160156 L235.429385,51.1434174 C235.429385,52.7094269 235.747531,53.795929 236.383822,54.4029236 C237.020114,55.0099182 238.211215,55.3134155 239.957126,55.3134155 C240.694583,55.3134155 241.570056,55.3134155 242.583545,55.3134155 C243.597033,55.3134155 244.378665,55.3134155 244.928439,55.3134155 L244.928439,65.4785156 C244.150699,65.4785156 243.058589,65.4785156 241.65211,65.4785156 C240.245631,65.4785156 238.829425,65.4785156 237.403491,65.4785156 C232.279742,65.4785156 228.514979,64.4803619 226.109202,62.4840546 C223.703425,60.4877472 222.500537,57.3825073 222.500537,53.168335 L222.500537,6.41601562 Z"></path><path d="M264.268057,66.2530518 C261.175864,66.2530518 258.429739,65.7415009 256.029684,64.718399 C253.629629,63.6952972 251.738951,62.1561813 250.357649,60.1010513 C248.976347,58.0459213 248.285696,55.4802704 248.285696,52.4040985 C248.285696,49.7696686 248.770125,47.5819016 249.738981,45.8407974 C250.707838,44.0996933 252.032263,42.6976776 253.712256,41.6347504 C255.392248,40.5718231 257.3263,39.7636414 259.51441,39.2102051 C261.702521,38.6567688 264.001181,38.265152 266.410391,38.0353546 C269.243033,37.7519989 271.497061,37.4800873 273.172476,37.2196198 C274.847891,36.9591522 276.048491,36.5787506 276.774275,36.0784149 C277.500059,35.5780792 277.862952,34.828949 277.862952,33.8310242 L277.862952,33.5337067 C277.862952,32.388382 277.558996,31.3813019 276.951086,30.5124664 C276.343176,29.643631 275.475828,28.9622498 274.349043,28.4683228 C273.222258,27.9743958 271.867621,27.7274323 270.285132,27.7274323 C268.684332,27.7274323 267.277739,27.9795456 266.065352,28.4837723 C264.852965,28.987999 263.894408,29.6931839 263.18968,30.5993271 C262.484953,31.5054703 262.073996,32.5609589 261.956808,33.7657928 L249.77503,33.7657928 C249.984686,30.5600739 250.93466,27.7879715 252.624953,25.4494858 C254.315245,23.1110001 256.68257,21.3012314 259.726927,20.0201797 C262.771284,18.7391281 266.417029,18.0986023 270.66416,18.0986023 C273.834173,18.0986023 276.66075,18.4608078 279.143889,19.1852188 C281.627028,19.9096298 283.72473,20.9614563 285.436995,22.3406982 C287.14926,23.7199402 288.447134,25.3906631 289.330618,27.3528671 C290.214102,29.3150711 290.655844,31.5335083 290.655844,34.0081787 L290.655844,65.4785156 L278.005087,65.4785156 L278.005087,58.9340973 L277.829306,58.9340973 C277.019522,60.4428864 276.009352,61.7454529 274.798796,62.8417969 C273.58824,63.9381409 272.122824,64.7807693 270.402548,65.3696823 C268.682272,65.9585953 266.637442,66.2530518 264.268057,66.2530518 Z M267.837927,57.2710419 C269.919836,57.2710419 271.719191,56.8878937 273.235991,56.1215973 C274.752791,55.3553009 275.918944,54.3146896 276.73445,52.9997635 C277.549956,51.6848373 277.957709,50.1908112 277.957709,48.5176849 L277.957709,43.8553619 C277.585547,44.0558624 277.090361,44.2496109 276.472151,44.4366074 C275.853941,44.6236038 275.135138,44.8031616 274.315741,44.9752808 C273.496344,45.1473999 272.604849,45.3163147 271.641257,45.4820251 C270.677664,45.6477356 269.671271,45.8104706 268.622076,45.9702301 C267.151282,46.1885834 265.815298,46.539917 264.614126,47.024231 C263.412955,47.5085449 262.456686,48.1560516 261.745322,48.9667511 C261.033957,49.7774506 260.678274,50.8007812 260.678274,52.0367432 C260.678274,53.1239319 260.975477,54.0610886 261.569884,54.8482132 C262.16429,55.6353378 262.997305,56.2359238 264.06893,56.649971 C265.140555,57.0640182 266.396887,57.2710419 267.837927,57.2710419 Z"></path></g><polygon fill="#0891B2" points="39 0.5 24.5 0.5 6.44817189 48.0274358 13.5 66 28.5 66 21 48"></polygon><circle fill="currentColor" cx="10" cy="47" r="10"></circle></g>
  </svg>
);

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
      case "search":
        return { indexNow: values.indexNow };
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
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: "var(--base)" }}>
            <AmertaLogo />
            <a href={HELP} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--theme-elevation-500)", textDecoration: "none", fontSize: "0.9em" }}>
              <BookOpen size={14} aria-hidden />
              Documentation
              <ArrowUpRight size={12} aria-hidden />
            </a>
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
              <Part title="Search engines" text="Help search engines find new and changed pages sooner.">
                <div style={gap}>
                  <CheckboxInput id="setup-indexNow" label="Tell search engines about changes right away (IndexNow)" checked={values.indexNow} onToggle={() => set("indexNow", !values.indexNow)} />
                  <p style={{ ...muted, marginTop: 4 }}>When you publish, change or delete a product or page, Bing and the other engines that use IndexNow hear about it within seconds. Nothing to sign up for: the store makes its own key. Google reads your sitemap instead.</p>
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
                  { icon: Download, title: "Import your data", text: "Sample data to try the store, or your products from WooCommerce or Shopify.", href: admin("/globals/ecommerce-settings"), help: `${HELP}/products/importing-products/` },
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
