/**
 * Signed links for the subscription emails. A link lets whoever holds it do one thing to one subscription
 * (skip the next renewal, cancel, confirm, or pay a renewal) without signing in. It is signed with the shop's
 * secret, so it can't be changed or made up, and it stops working after a while.
 */
import crypto from "node:crypto";
import { getURL } from "@/amerta/utilities/getURL";

export type LinkAction = "skip" | "cancel" | "confirm" | "pay" | "manage";
export type LinkData = { s: string; a: LinkAction; o?: string; e: number };

const ACTIONS: LinkAction[] = ["skip", "cancel", "confirm", "pay", "manage"];
const DAY = 24 * 60 * 60 * 1000;

const secret = () => {
  const key = process.env.PAYLOAD_SECRET || "";
  if (!key) throw new Error("PAYLOAD_SECRET is needed to sign subscription links");
  // Its own key, so a subscription link can never pass for anything else signed with the shop's secret
  return crypto.createHmac("sha256", key).update("amerta-subscription-links").digest();
};

const sign = (body: string) => crypto.createHmac("sha256", secret()).update(body).digest("base64url");

export function createLinkToken(subscriptionId: string, action: LinkAction, options: { orderId?: string; days?: number } = {}): string {
  const data: LinkData = { s: String(subscriptionId), a: action, ...(options.orderId && { o: String(options.orderId) }), e: Date.now() + (options.days ?? 45) * DAY };
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** The link's content, or null when it was changed, made up or has run out */
export function readLinkToken(token: string | null | undefined): LinkData | null {
  if (!token || typeof token !== "string" || token.length > 1000) return null;
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = sign(body);
  if (expected.length !== signature.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as LinkData;
    if (!data?.s || !ACTIONS.includes(data.a) || typeof data.e !== "number" || data.e < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

/** The storefront page that opens a link: it shows what will happen and asks for one click to do it */
export const subscriptionLink = (subscriptionId: string, action: LinkAction, locale?: string | null, options: { orderId?: string; days?: number } = {}) =>
  `${getURL("/subscription", locale || undefined)}?token=${encodeURIComponent(createLinkToken(subscriptionId, action, options))}`;
