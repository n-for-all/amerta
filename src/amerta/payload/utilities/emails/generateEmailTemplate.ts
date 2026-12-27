"use server";

import { getPayload } from "payload";
import configPromise from "@payload-config";
import { getDefaultEmailTemplateSettings } from "./getDefaultEmailTemplateSettings";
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


/** Subjects are plain text: undo the HTML escaping nunjucks applies (autoescape is for the HTML body). */
const decodeSubject = (s: string) =>
  s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

type CustomerEmail = typeof CUSTOMER_EMAILS[number];
export async function generateEmailTemplate(name: CustomerEmail) {
  const payload = await getPayload({ config: configPromise });
  const defaultTemplateSettings = await getDefaultEmailTemplateSettings();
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
