// Not a server action: the shop's own code sends these emails. A server action can be called by anyone who has its
// id, and so could read the shop's settings through it.
import { getPayload } from "payload";
import configPromise from "@payload-config";
import { Config } from "payload";
import { getGlobal } from "@/amerta/utilities/getGlobals";
import { Settings } from "@/payload-types";
import { convertLexicalToHTML } from "@payloadcms/richtext-lexical/html";
import { getURL } from "@/amerta/utilities/getURL";
import { getAdminURL } from "../getAdminURL";
import nunjucks from "nunjucks";
import { lockDownNunjucks } from "./safeTemplates";
import { withPrintableCountries } from "@/amerta/core/utilities/address-rules";
import { format } from "date-fns";
import { ADMIN_EMAILS, CUSTOMER_EMAILS } from "@/amerta/collections/EmailTemplates";
import { addActivity } from "@/amerta/fields/activity";
import { Customer, User } from "@/payload-types";

// Templates may only read their data and use filters: never run code (see safeTemplates)
lockDownNunjucks(nunjucks);

/** The staff an admin alert goes to: the chosen recipients that still exist (a store made from another shop's
 *  content can point at people who are not in it), or else every administrator, so an alert never goes to nobody. */
async function staffAddresses(payload: any, templateDoc: any): Promise<string> {
  const chosen = ((templateDoc.staffRecipients || []) as any[]).map((user) => (user && typeof user === "object" ? user.email : null)).filter(Boolean);
  if (chosen.length) return chosen.join(", ");
  const admins = await payload.find({ collection: "users", where: { roles: { contains: "admin" } }, limit: 20, depth: 0, overrideAccess: true });
  return (admins.docs as User[]).map((user) => user.email).filter(Boolean).join(", ");
}


/** Settings that are keys and passwords: never part of what a template can print. The mail transport and the
 *  AI and sign-in code read them from the settings themselves. */
const SECRET_SETTING = /password|secret|apikey|api_key|token|smtpusername|smtphost/i;
const withoutSecrets = (value: any): any => {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => !SECRET_SETTING.test(key)).map(([key, inner]) => [key, withoutSecrets(inner)]));
};

/** What every email template can use: the shop's addresses, logo, colours, sender and footer, and its settings
 *  (without keys and passwords). For the admin's email editor, getDefaultEmailTemplateSettings gives it to staff. */
export async function emailTemplateDefaults() {
  const settings: Settings = await getGlobal("settings" as keyof Config["globals"], 1);
  let content = "";
  try {
    content = convertLexicalToHTML({ data: settings.emailFooterHtml || { root: { children: [], direction: "ltr", format: "", indent: 0, type: "root", version: 1 } } });
  } catch {}

  const defaultDateFormat = settings.dateFormat || "MMM dd, yyyy";

  return {
    url: getURL("/"),
    verify_url: getURL(`/verify-email`),
    reset_password_url: getURL(`/reset-password`),
    admin_user_url: getAdminURL(`/collections/users`),
    logo: settings.emailLogo || null,
    color: settings.emailThemeColor || null,
    fromName: settings.fromName || null,
    fromEmail: settings.fromEmail || null,
    siteName: settings.siteTitle || new URL(getURL("/")).hostname || null, // a store without a title is still named in its emails
    siteDescription: settings.siteDescription || null,
    footerAddress: settings.emailFooterAddress || null,
    footerEmail: settings.emailFooterEmail || null,
    footerPhone: settings.emailFooterPhone || null,
    footerHtml: content,
    defaultDateFormat: defaultDateFormat,
    settings: withoutSecrets(settings) as Settings,
  };
}

/** Subjects are plain text: undo the HTML escaping nunjucks applies (autoescape is for the HTML body). */
const decodeSubject = (s: string) =>
  s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

type CustomerEmail = typeof CUSTOMER_EMAILS[number];
export async function generateEmailTemplate(name: CustomerEmail) {
  const payload = await getPayload({ config: configPromise });
  const defaultTemplateSettings = await emailTemplateDefaults();
  const emailTemplateQuery = await payload.find({
    collection: "email-templates",
    where: {
      type: {
        equals: name,
      },
      enabled: { equals: true },
    },
    limit: 1,
  });

  if (emailTemplateQuery.totalDocs === 0) {
    throw new Error(`Email template with name "${name}" not found or not enabled.`);
  }

  if (nunjucks && nunjucks.configure) {
    const env = nunjucks.configure({ autoescape: true });

    // Add the 'date' filter
    env.addFilter("date", function (str, formatStr) {
      if (!str) return "";
      try {
        const date = new Date(str);
        return format(date, formatStr || defaultTemplateSettings.defaultDateFormat || "MMM dd, yyyy");
      } catch {
        return str;
      }
    });
  }

  const templateDoc = emailTemplateQuery.docs[0]!;

  const getTemplate = async ({ props }: { props?: Record<string, any> }) => {
    const mergedContext = {
      ...defaultTemplateSettings,
      ...props,
      ...(props?.order ? { order: withPrintableCountries(props.order) } : {}),
    };

    const subject = decodeSubject(nunjucks.renderString(templateDoc.subject, mergedContext));
    const html = nunjucks.renderString(templateDoc.body, mergedContext);

    return { subject, html };
  };

  const sendTemplate = async ({ customer, props }: { customer: Customer; props?: Record<string, any> }) => {
    const mergedContext = {
      ...defaultTemplateSettings,
      ...props,
      ...(props?.order ? { order: withPrintableCountries(props.order) } : {}),
    };

    const subject = decodeSubject(nunjucks.renderString(templateDoc.subject, mergedContext));
    const html = nunjucks.renderString(templateDoc.body, mergedContext);
    const to = ADMIN_EMAILS.includes(name as typeof ADMIN_EMAILS[number]) ? await staffAddresses(payload, templateDoc) : customer.hasAccount === "1" ? customer.email : customer.contact_email || "";

    // Every email about an order or a cart goes on its Activity timeline, sent or failed
    const template = `@emailType_${name}`;
    const logTo = async (entry: Parameters<typeof addActivity>[3]) => {
      if (props?.order?.id) await addActivity(payload, "orders", props.order.id, entry);
      if (props?.cart?.id) await addActivity(payload, "cart", props.cart.id, entry);
    };

    try {
      const emailResult = await payload.sendEmail({
        to,
        from: defaultTemplateSettings.fromEmail || undefined,
        replyTo: defaultTemplateSettings.fromEmail || undefined,
        bcc: templateDoc.bccAddress || undefined,
        subject,
        html,
      });

      await logTo({ kind: "email", key: "activity_emailSent", values: { template }, noteKey: to ? "activity_emailTo" : undefined, noteValues: to ? { email: to } : undefined });
      return emailResult;
    } catch (error: any) {
      console.error(`Failed to send email "${name}":`, error);
      await logTo({ kind: "error", key: "activity_emailFailed", values: { template }, noteKey: to ? "activity_emailTo" : undefined, noteValues: to ? { email: to } : undefined, note: error?.message || String(error) });
      throw error;
    }
  };

  return { sendTemplate, getTemplate };
}
