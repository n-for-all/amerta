import { PayloadRequest } from "payload";
import { checkRole } from "@/amerta/access/checkRole";
import type { User } from "@/payload-types";
import { LOCALES } from "@/amerta/localization/locales";
import { COUNTRIES } from "@/amerta/constants";
import { AUTH_PROVIDERS } from "@/amerta/auth";
import { getServerSideURL } from "@/amerta/utilities/getURL";

// The admin's "Set up your store" wizard: GET /api/globals/settings/onboarding gives what it shows, and
// POST {step, data} saves one part of it.
// Each step writes only its own settings, so a step left untouched changes nothing.

const json = (body: any, status = 200) => Response.json(body, { status });
const text = (value: unknown, max = 500) => String(value ?? "").trim().slice(0, max);
const yes = (value: unknown) => value === true;

/** Whether the admin still opens on the setup: until it is finished, or someone says they are done with it. */
export function needsOnboarding(settings: any) {
  return !settings?.onboarding?.completedAt;
}

/** A WhatsApp number as wa.me wants it: digits only, with the country code. */
export const whatsappLink = (number: string) => {
  const digits = number.replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : "";
};

async function setMainCurrency(req: PayloadRequest, currencyId: string) {
  const { payload } = req;
  const currency = await payload.findByID({ collection: "currency", id: currencyId, depth: 0 }).catch(() => null);
  if (!currency) throw new Error("Choose a currency from the list.");
  if ((currency as any).enabled !== "1") await payload.update({ collection: "currency", id: currencyId, data: { enabled: "1" } as any, depth: 0, req });
  const found = await payload.find({ collection: "sales-channel", where: { isDefault: { equals: true } }, limit: 1, depth: 0 });
  const channel: any = found.docs[0] || (await payload.find({ collection: "sales-channel", limit: 1, depth: 0 })).docs[0];
  if (!channel) throw new Error("The store has no sales channel yet.");
  const list: any[] = (channel.currencies || []).map((row: any) => ({ ...row, currency: typeof row.currency === "object" ? row.currency?.id : row.currency }));
  const untouched = list.length === 1 && !list[0].exchangeRate; // the one currency a new store starts with
  const currencies = untouched
    ? [{ currency: currencyId, isDefault: true }]
    : list.some((row) => row.currency === currencyId)
      ? list.map((row) => ({ ...row, isDefault: row.currency === currencyId }))
      : [...list.map((row) => ({ ...row, isDefault: false })), { currency: currencyId, isDefault: true }];
  await payload.update({ collection: "sales-channel", id: channel.id, data: { currencies } as any, depth: 0, req });
}

export async function saveOnboarding(req: PayloadRequest) {
  if (!req.user || req.user.collection !== "users" || !checkRole(["admin"], req.user as User)) {
    return json({ message: "Only an administrator can set up the store." }, 403);
  }
  const body: any = req.json ? await req.json().catch(() => ({})) : {};
  const data = body?.data || {};
  const patch: Record<string, any> = {};

  try {
    switch (body?.step) {
      case "store": {
        const siteTitle = text(data.siteTitle, 120);
        const siteDescription = text(data.siteDescription, 500);
        if (!siteTitle || !siteDescription) return json({ message: "Give the store a title and a short description." }, 400);
        Object.assign(patch, { siteTitle, siteDescription });
        break;
      }
      case "region": {
        if (data.currency) await setMainCurrency(req, text(data.currency, 64));
        if (Array.isArray(data.locales) && data.locales.length) patch.locales = data.locales.map((code: unknown) => text(code, 10)).filter(Boolean);
        if (data.defaultPhoneCountryCode) patch.defaultPhoneCountryCode = text(data.defaultPhoneCountryCode, 8);
        break;
      }
      case "emails": {
        const fromEmail = text(data.fromEmail, 254);
        if (fromEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) return json({ message: "That email address does not look right." }, 400);
        Object.assign(patch, { fromName: text(data.fromName, 120), fromEmail, emailFooterEmail: fromEmail, emailFooterPhone: text(data.phone, 40) });
        break;
      }
      case "signin": {
        patch.emailCodeSettings = { enabled: yes(data.emailCode), default: true, createAccounts: true };
        patch.webauthnSettings = { enabled: yes(data.passkeys) };
        break;
      }
      case "whatsapp": {
        const link = whatsappLink(text(data.number, 40));
        if (yes(data.enabled) && !link) return json({ message: "Enter the WhatsApp number with its country code, like +971 50 123 4567." }, 400);
        Object.assign(patch, { enableWhatsappChat: yes(data.enabled), whatsappChatLink: yes(data.enabled) ? link : "" });
        break;
      }
      case "ai": {
        patch.agentDiscovery = yes(data.agentDiscovery);
        if (data.aiModel) patch.aiModel = text(data.aiModel, 60);
        if (text(data.geminiKey)) patch.geminiTranslateApiKey = text(data.geminiKey, 200);
        break;
      }
      case "search": {
        // The IndexNow key is made by the settings when this is first turned on (keepIndexNowKey)
        patch.indexNow = yes(data.indexNow);
        break;
      }
      case "analytics": {
        const gtagId = text(data.gtagId, 40).toUpperCase();
        if (yes(data.enabled) && !/^(G|GT|AW|UA|DC)-[A-Z0-9-]+$/.test(gtagId)) return json({ message: "Enter the Google tag ID, like G-ABC123XYZ." }, 400);
        Object.assign(patch, { gtagEnabled: yes(data.enabled), ...(yes(data.enabled) ? { gtagId } : {}) });
        break;
      }
      case "finish":
      case "skip": {
        // Written straight to the database: the settings may still lack the fields a full save requires
        const onboarding = { completedAt: new Date().toISOString(), skipped: body.step === "skip" };
        const updated = await req.payload.db.updateGlobal({ slug: "settings", data: { onboarding } as any, req });
        if (!updated) await req.payload.db.createGlobal({ slug: "settings", data: { onboarding } as any, req });
        return json({ saved: true });
      }
      default:
        return json({ message: "Unknown step." }, 400);
    }
    if (Object.keys(patch).length) await req.payload.updateGlobal({ slug: "settings" as any, data: patch, depth: 0, req });
    return json({ saved: true });
  } catch (error: any) {
    req.payload.logger.error({ err: error }, "Onboarding step could not be saved");
    return json({ message: error?.message || "That could not be saved. Please try again." }, 400);
  }
}

/** What the wizard shows: whether the setup is done, the values so far, and the lists to choose from. */
export async function loadOnboarding(req: PayloadRequest) {
  if (!req.user || req.user.collection !== "users" || !checkRole(["admin"], req.user as User)) {
    return json({ message: "Only an administrator can set up the store." }, 403);
  }
  const { payload } = req;
  const settings: any = await payload.findGlobal({ slug: "settings" as any, depth: 0, req });
  // Every currency, not only those switched on, so the store's own always shows by its name; choosing one switches it on
  const currencies = await payload.find({ collection: "currency", limit: 500, depth: 0, sort: "name", pagination: false });
  const channel: any = (await payload.find({ collection: "sales-channel", where: { isDefault: { equals: true } }, limit: 1, depth: 0 })).docs[0];
  const mainCurrency = (channel?.currencies || []).find((row: any) => row.isDefault)?.currency;
  return json({
    completed: !needsOnboarding(settings),
    storeURL: getServerSideURL(),
    initial: {
      siteTitle: settings?.siteTitle || "",
      siteDescription: settings?.siteDescription || "",
      currency: typeof mainCurrency === "object" ? mainCurrency?.id : mainCurrency || "",
      locales: Array.isArray(settings?.locales) && settings.locales.length ? settings.locales : LOCALES.map((locale: any) => locale.code),
      defaultPhoneCountryCode: settings?.defaultPhoneCountryCode || "",
      fromName: settings?.fromName || "",
      fromEmail: settings?.fromEmail || (req.user as any)?.email || "",
      phone: settings?.emailFooterPhone || "",
      emailCode: settings?.emailCodeSettings ? !!settings.emailCodeSettings.enabled : true,
      passkeys: !!settings?.webauthnSettings?.enabled,
      whatsapp: !!settings?.enableWhatsappChat,
      whatsappNumber: String(settings?.whatsappChatLink || "").replace(/^https:\/\/wa\.me\//, ""),
      agentDiscovery: settings?.agentDiscovery !== false,
      hasGeminiKey: !!settings?.geminiTranslateApiKey,
      // Ticked on a store's first setup; after that, as saved
      indexNow: needsOnboarding(settings) ? true : !!settings?.indexNow,
      gtag: !!settings?.gtagEnabled,
      gtagId: settings?.gtagId || "",
    },
    lists: {
      currencies: currencies.docs.map((currency: any) => ({ label: `${currency.name} (${String(currency.code || "").toUpperCase()})`, value: currency.id })),
      locales: LOCALES.map((locale: any) => ({ label: locale.label, value: locale.code })),
      phoneCodes: Array.from(new Map(COUNTRIES.map((country) => [`${country.code}|${country.name}`, { label: `${country.name} (${country.code})`, value: country.code }])).values()),
      defaultLocale: (payload.config.localization && payload.config.localization.defaultLocale) || "en",
      // Sign-in methods that need keys from another company are only named here; they are turned on in Settings
      keyedSignIns: AUTH_PROVIDERS.filter((provider) => !["email-code", "webauthn"].includes(provider.slug)).map((provider) => (provider.slug === "phone-code" ? "Phone (WhatsApp through PubSub, SMS through Twilio)" : provider.label)),
    },
  });
}
