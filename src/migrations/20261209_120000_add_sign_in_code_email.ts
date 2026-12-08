import type { MigrateDownArgs, MigrateUpArgs } from "@payloadcms/db-mongodb";
import emailTemplates from "@/amerta/core/data/email-templates.json";

// Adds the "Sign-in Code" email (sign in with an email code) to a store that does not have it yet.
// A store that already has one keeps it as it is.
export async function up({ payload, req }: MigrateUpArgs): Promise<void> {
  const existing = await payload.find({ collection: "email-templates", where: { type: { equals: "customer_login_code" } }, limit: 1, depth: 0, req });
  if (existing.totalDocs > 0) return;
  const template = (emailTemplates as any[]).find((item) => item.type === "customer_login_code");
  if (!template) return;
  await payload.create({ collection: "email-templates", data: { type: template.type, subject: template.subject, body: template.body, enabled: true } as any, req });
}

// Nothing to undo: the template may have been changed by the store since, and signing in with a code needs it
export async function down(_: MigrateDownArgs): Promise<void> {}
