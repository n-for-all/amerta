/**
 * @module Fields/Activity
 * @title Activity timeline
 * @description What happened to an order or a cart, newest last in the database and newest first on screen: placed,
 * status changes, payments, every email sent (manual or automatic), reminders, guest checkouts claimed.
 * Entries are pushed straight into the database, so writing one never re-runs the document's hooks and never
 * touches its "Last Modified" date.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { Field, FieldHook, Payload } from "payload";
import { admins } from "@/amerta/access/admins";
import { L, type AdminKey } from "@/amerta/i18n/admin";

export type ActivityEntry = {
  at: string;
  /** What happened, as a key of the admin dictionary (src/amerta/payload/i18n/admin.ts), shown in the reader's language */
  key?: AdminKey;
  /** Values for the key's {{placeholders}}. A value starting with "@" is itself a dictionary key (a status name). */
  values?: Record<string, string | number>;
  /** Older entries: the sentence as it was written */
  event?: string;
  /** Who did it: a staff member's name, or "@common_customer" / "@common_automatic" … */
  by?: string;
  /** Kind of entry, for the icon: placed, status, payment, email, reminder, claimed, cart, note, error */
  kind?: string;
  /** Extra detail under the event: a key, or plain text such as an email address or an error */
  noteKey?: AdminKey;
  noteValues?: Record<string, string | number>;
  note?: string;
};

const KEEP = 300; // newest entries kept per document

// Who is acting while some code runs (a staff member pressing an order action, the cron runner), so an email sent
// deep inside a helper is logged with the right name without passing it through every function
const actor = new AsyncLocalStorage<{ by: string }>();
export const withActivityActor = <T>(by: string, fn: () => Promise<T>): Promise<T> => actor.run({ by }, fn);
export const currentActor = (): string | undefined => actor.getStore()?.by;

/** Who acted, for the timeline: a staff member's name, or a dictionary key ("@common_customer") shown translated */
export const staffName = (user: any): string => {
  if (!user) return "@common_automatic";
  if (user.collection === "customers") return "@common_customer";
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.name || user.email;
  return name ? String(name) : "@common_staff";
};

/** Fields written in the background (timeline, reminder dates) keep what the database has when the admin form is
 *  saved, so a form opened earlier can't wipe what happened since. On create they start empty. */
export const keepStoredValue: FieldHook = ({ originalDoc, field }) => {
  const name = "name" in field ? (field as { name?: string }).name : undefined;
  return name && originalDoc ? (originalDoc as any)[name] : undefined;
};

export const activityField = (description?: AdminKey): Field => ({
  name: "activity",
  label: L("activity_label"),
  type: "json",
  access: { read: admins, create: () => false, update: () => false },
  hooks: { beforeChange: [keepStoredValue] },
  admin: {
    readOnly: true,
    description: description ? L(description) : undefined,
    components: { Field: "@/amerta/fields/activity/ActivityField#ActivityField" },
  },
});

/** Adds an entry to an order's or a cart's timeline. Never throws: a timeline must not break what it records. */
export async function addActivity(payload: Payload, collection: "orders" | "cart", id: string | number | undefined | null, entry: Omit<ActivityEntry, "at"> & { at?: string }) {
  if (!id) return;
  try {
    const model = (payload.db as any)?.collections?.[collection];
    if (!model) return;
    const full: ActivityEntry = { ...entry, at: entry.at || new Date().toISOString(), by: entry.by || currentActor() || "@common_automatic" };
    for (const field of ["values", "noteValues", "note", "noteKey"] as const) if (full[field] === undefined || full[field] === null) delete full[field];
    // timestamps: false keeps "Last Modified" (and a cart's idle time) as it was
    await model.updateOne({ _id: id }, { $push: { activity: { $each: [full], $slice: -KEEP } } }, { timestamps: false });
  } catch (e) {
    console.error(`Could not add to the ${collection} activity`, e);
  }
}
