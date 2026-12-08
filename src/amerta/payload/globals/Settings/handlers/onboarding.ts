import { PayloadRequest } from "payload";
import { checkRole } from "@/amerta/access/checkRole";
import type { User } from "@/payload-types";

// Saves one step of the admin's "Set up your store" page (POST /api/globals/settings/onboarding {step, data}).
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
