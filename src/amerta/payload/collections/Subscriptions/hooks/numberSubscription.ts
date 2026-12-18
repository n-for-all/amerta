import type { CollectionBeforeChangeHook } from "payload";

/** A new subscription gets the next number, shown as SUB-1001, SUB-1002, ... */
export const numberSubscription: CollectionBeforeChangeHook = async ({ data, operation, req }) => {
  if (operation !== "create" || data.reference) return data;
  const last = await req.payload.find({ collection: "subscriptions", sort: "-counter", limit: 1, depth: 0, req, overrideAccess: true });
  const counter = Math.max(1000, Number((last.docs[0] as any)?.counter) || 1000) + 1;
  return { ...data, counter, reference: `SUB-${counter}` };
};
