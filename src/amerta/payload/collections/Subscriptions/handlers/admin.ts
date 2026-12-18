/**
 * @module Collections/Subscriptions/Handlers
 * @title Admin subscription endpoints
 * @description The buttons on a subscription in the admin (pause, resume, skip, cancel), and "renew what is due now".
 */

import crypto from "node:crypto";
import type { PayloadRequest } from "payload";
import type { User } from "@/payload-types";
import { checkRole } from "@/amerta/access/checkRole";
import { applySubscriptionAction, runSubscriptions } from "../renewal";

export const adminAction = async (req: PayloadRequest) => {
  const body: any = (await req.json?.().catch(() => ({}))) || {};
  const id = String(req.routeParams?.id || "");
  const action = String(body.action || "");
  if (!["pause", "resume", "skip", "cancel", "date"].includes(action)) return Response.json({ error: "Unknown action" }, { status: 400 });
  const result = await applySubscriptionAction(id, action === "date" ? { action: "date", date: String(body.date || "") } : action === "cancel" ? { action: "cancel", reason: body.reason ? String(body.reason).slice(0, 200) : undefined } : ({ action } as any), "shop");
  if ("error" in result) return Response.json({ error: result.error }, { status: 400 });
  return Response.json({ ok: true, status: result.subscription.status, nextDate: result.subscription.nextDate });
};

/** POST /api/subscriptions/run: an admin, or a scheduler sending the header x-cron-secret: SUBSCRIPTIONS_CRON_SECRET */
export const runNow = async (req: PayloadRequest) => {
  const secret = process.env.SUBSCRIPTIONS_CRON_SECRET || "";
  const given = req.headers.get("x-cron-secret") || "";
  const bySecret = !!secret && given.length === secret.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!bySecret && !(req.user && checkRole(["admin"], req.user as User))) return Response.json({ message: "Unauthorized" }, { status: 401 });
  const result = await runSubscriptions(req.payload);
  return Response.json(result);
};
