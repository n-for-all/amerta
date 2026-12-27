/**
 * @module I18n/Admin
 * @title The admin's text
 * @description Every piece of text the Amerta admin shows, in one place, so the admin can be translated (Arabic first).
 * The text is in en.json (English, complete: every key) and ar.json (Arabic: any key it lacks shows in English).
 * To translate, add the key to ar.json with its Arabic. To add text, add a key to en.json and use it as below.
 *
 * Use:
 * - labels and descriptions in collection and global configs: `L("cron_runNow")`. Payload shows it in each staff
 *   member's own admin language (they can switch between English and Arabic under Account);
 * - admin components: `const { t } = useTranslation(); t(adminKey("cron_runNow"))`, or with values
 *   `t(adminKey("cron_started"), { name })`;
 * - server code answering the admin (endpoint messages, toasts): `at("cron_started", { name }, req)`, in the language
 *   of whoever made the request; without `req` it uses the store's default (ADMIN_LANGUAGE).
 * Values go in as {{name}}. Keys use underscores, never dots or colons.
 */

import enText from "./en.json";
import arText from "./ar.json";

/** English, complete: the list of keys (en.json) */
export const en = enText;

export type AdminKey = keyof typeof en;

/** Arabic (ar.json): only the keys translated so far; the rest show in English */
export const ar: Partial<Record<AdminKey, string>> = arText;

/** For Payload's i18n (config.i18n.translations): the admin's components read these with t(adminKey(...)) */
export const adminTranslations = {
  en: { amerta: en },
  // Payload's own Arabic shows "false" as كاذب ("liar"); خطأ pairs with its صحيح for "true"
  ar: { amerta: { ...en, ...ar }, general: { false: "خطأ" } },
};

/** The key as Payload's t() wants it, for admin components */
export const adminKey = (key: AdminKey) => `amerta:${key}` as any;

const pick = (language?: string | null): "en" | "ar" => (language === "ar" ? "ar" : language === "en" ? "en" : process.env.ADMIN_LANGUAGE === "ar" ? "ar" : "en");
const fill = (text: string, values?: Record<string, unknown>) => (values ? text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name) => String(values[name] ?? "")) : text);

/**
 * The text for a key, with {{values}} filled in, for server code. Pass the request to answer in the language of the
 * staff member who made it; without it, the store's default admin language.
 */
export const at = (key: AdminKey, values?: Record<string, unknown> | null, req?: { i18n?: { language?: string } } | null): string => {
  const language = pick(req?.i18n?.language);
  return fill((language === "ar" && ar[key]) || en[key] || key, values || undefined);
};

/** A label or description for a Payload config, shown in each staff member's own admin language */
export const L = (key: AdminKey): any => ({ t }: { t: (key: any) => string }) => t(`amerta:${key}`);

/** For the few settings Payload only takes as fixed text (placeholders, menu groups): every language at once */
export const S = (key: AdminKey): Record<string, string> => ({ en: en[key], ar: ar[key] || en[key] });

/** Money in the staff member's language, for admin screens: "AED 130.00" in English, "130.00 د.إ.‏" in Arabic
 *  (digits stay Latin). The shop's own pages use the store's currency format instead (core/utilities/format-price). */
export const formatAdminMoney = (price: number, currency: { code?: string | null; symbol?: string | null } | null | undefined): string => {
  const amount = price || 0;
  const language = typeof document !== "undefined" ? document.documentElement.lang || "en" : "en";
  if (currency?.code) {
    try {
      return new Intl.NumberFormat(language, { style: "currency", currency: currency.code, numberingSystem: "latn" }).format(amount);
    } catch {
      /* a code the browser does not know: the stored symbol below */
    }
  }
  return (currency?.symbol || "$") + " " + amount.toFixed(2);
};
