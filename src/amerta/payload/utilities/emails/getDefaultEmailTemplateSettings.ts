"use server";

import { headers } from "next/headers";
import { getPayload } from "payload";
import configPromise from "@payload-config";
import { at } from "@/amerta/i18n/admin";
import { emailTemplateDefaults } from "./generateEmailTemplate";
import { isStaff } from "@/amerta/access/checkRole";

/**
 * For the email editor in the admin (its preview). A server action can be called by anyone who has its id, so only
 * staff get an answer; the shop's own code uses emailTemplateDefaults from generateEmailTemplate.
 */
export async function getDefaultEmailTemplateSettings() {
  const payload = await getPayload({ config: configPromise });
  const { user } = await payload.auth({ headers: await headers() });
  if (!isStaff(user)) throw new Error(at("common_unauthorized"));
  return emailTemplateDefaults();
}
