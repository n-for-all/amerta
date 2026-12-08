import { Gutter } from "@payloadcms/ui/elements/Gutter";
import { DefaultTemplate } from "@payloadcms/next/templates";
import { AdminViewServerProps } from "payload";
import { LOCALES } from "@/amerta/localization/locales";
import { COUNTRIES } from "@/amerta/constants";
import { AUTH_PROVIDERS } from "@/amerta/auth";
import { checkRole } from "@/amerta/access/checkRole";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import type { User } from "@/payload-types";
import { OnboardingClient } from "./OnboardingClient";

/** The admin's "Set up your store" page: the first things a new store needs, a step at a time. */
export const Onboarding = async ({ initPageResult, params, searchParams }: AdminViewServerProps) => {
  const { req } = initPageResult;
  const { payload } = req;
  const isAdmin = !!req.user && req.user.collection === "users" && checkRole(["admin"], req.user as User);

  const settings: any = await payload.findGlobal({ slug: "settings" as any, depth: 0 });
  const currencies = await payload.find({ collection: "currency", where: { enabled: { equals: "1" } }, limit: 300, depth: 0, sort: "name" });
  const channel: any = (await payload.find({ collection: "sales-channel", where: { isDefault: { equals: true } }, limit: 1, depth: 0 })).docs[0];
  const mainCurrency = (channel?.currencies || []).find((row: any) => row.isDefault)?.currency;

  const initial = {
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
    aiModel: settings?.aiModel || "gemini-2.0-flash-lite",
    hasGeminiKey: !!settings?.geminiTranslateApiKey,
    gtag: !!settings?.gtagEnabled,
    gtagId: settings?.gtagId || "",
  };

  const lists = {
    currencies: currencies.docs.map((currency: any) => ({ label: `${currency.name} (${String(currency.code || "").toUpperCase()})`, value: currency.id })),
    locales: LOCALES.map((locale: any) => ({ label: locale.label, value: locale.code })),
    phoneCodes: Array.from(new Map(COUNTRIES.map((country) => [`${country.code}|${country.name}`, { label: `${country.name} (${country.code})`, value: country.code }])).values()),
    // Sign-in methods that work without keys from another company are turned on here; the rest need keys first
    defaultLocale: (payload.config.localization && payload.config.localization.defaultLocale) || "en",
    keyedSignIns: AUTH_PROVIDERS.filter((provider) => !["email-code", "webauthn"].includes(provider.slug)).map((provider) => (provider.slug === "phone-code" ? "Phone (WhatsApp or SMS, through Twilio)" : provider.label)),
  };

  return (
    <DefaultTemplate i18n={req.i18n} locale={initPageResult.locale} params={params} payload={payload} permissions={initPageResult.permissions} searchParams={searchParams} user={req.user || undefined} visibleEntities={initPageResult.visibleEntities}>
      <Gutter>
        <OnboardingClient isAdmin={isAdmin} initial={initial} lists={lists} storeURL={getServerSideURL()} adminRoute={payload.config.routes.admin} apiRoute={payload.config.routes.api} />
      </Gutter>
    </DefaultTemplate>
  );
};

export default Onboarding;
