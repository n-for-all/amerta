import type { GlobalAfterChangeHook } from "payload";

/** Subscriptions turned off with "Pause them all" (or that choice made while off): every running subscription is paused */
export const pauseSubscriptionsWhenOff: GlobalAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const now = doc?.subscriptions || {};
  const before = previousDoc?.subscriptions || {};
  const wantsPause = !now.enabled && now.whenOff === "pause";
  const wantedBefore = !before.enabled && before.whenOff === "pause";
  if (!wantsPause || wantedBefore) return doc;
  try {
    const { pauseAllSubscriptions } = await import("../renewal");
    const paused = await pauseAllSubscriptions(req.payload);
    if (paused) req.payload.logger.info(`Subscriptions turned off: ${paused} paused`);
  } catch (error) {
    req.payload.logger.error({ err: error, msg: "Could not pause the subscriptions" });
  }
  return doc;
};
