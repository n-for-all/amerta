import { Config, PayloadRequest } from "payload";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { parse } from "cookie";
import nunjucks from "nunjucks";
import { lockDownNunjucks } from "@/amerta/utilities/emails/safeTemplates";
import { CUSTOMER_AUTH_TOKEN } from "@/amerta/constants";
import { getCachedGlobal } from "@/amerta/utilities/getGlobals";
import { emailTemplateDefaults, generateEmailTemplate } from "@/amerta/utilities/emails/generateEmailTemplate";
import emailTemplates from "@/amerta/core/data/email-templates.json";
import { addActivity } from "@/amerta/fields/activity";

// Templates may only read their data and use filters: never run code (see safeTemplates)
lockDownNunjucks(nunjucks);

// Sign in with a 6-digit code sent by email. The code is never stored: a short-lived signed cookie holds a hash of it,
// tied to the email, so a code works only in the browser that asked for it, only for that email, for 10 minutes,
// for 5 tries, and once.

const COOKIE = "amerta-login-code";
const COOKIE_PATH = "/api/customers/login-code";
const TTL = 10 * 60; // seconds a code works
const MAX_TRIES = 5;

export const json = (body: any, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
const codeCookie = (token: string) => `${COOKIE}=${token}; Path=${COOKIE_PATH}; HttpOnly; SameSite=Strict; Max-Age=${TTL}${secure}`;
const clearCodeCookie = () => `${COOKIE}=; Path=${COOKIE_PATH}; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;

async function codeSettings(): Promise<any | null> {
  const settings: any = await getCachedGlobal("settings" as keyof Config["globals"], 1)();
  return settings?.emailCodeSettings?.enabled ? settings.emailCodeSettings : null;
}

export const normalEmail = (value: unknown) => String(value || "").trim().toLowerCase();
export const validEmail = (email: string) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const digest = (secret: string, nonce: string, email: string, code: string) => crypto.createHmac("sha256", secret).update(`${nonce}:${email}:${code}`).digest("hex");
// The visitor's address as the server in front of the store saw it (nginx sets X-Real-IP and adds it last to
// X-Forwarded-For). The first X-Forwarded-For entry is whatever the visitor sent, so trusting it let anyone skip
// the limits below by sending a new made-up address with each request.
export const clientIp = (req: PayloadRequest) => req.headers.get("x-real-ip")?.trim() || (req.headers.get("x-forwarded-for") || "").split(",").pop()!.trim() || "unknown";

// Limits, kept in this process: how often a code may be asked for, and how many tries each code has had
const asked = new Map<string, number[]>();
const tries = new Map<string, { count: number; until: number }>();
export function tooOften(key: string, perMinute: number, perHour: number) {
  const now = Date.now();
  const times = (asked.get(key) || []).filter((at) => now - at < 3600_000);
  if (times.filter((at) => now - at < 60_000).length >= perMinute || times.length >= perHour) {
    asked.set(key, times);
    return true;
  }
  asked.set(key, [...times, now]);
  return false;
}
export function tidy() {
  const now = Date.now();
  if (asked.size > 5000) for (const [key, times] of asked) if (!times.some((at) => now - at < 3600_000)) asked.delete(key);
  if (tries.size > 5000) for (const [key, entry] of tries) if (entry.until < now) tries.delete(key);
}

/** The code email: the store's own "Sign-in Code" template. A store made before there was one gets it added to
 * its Email Templates the first time, so it can be changed there; one the store turned off is still sent, built in,
 * because signing in needs it. */
async function codeEmail(payload: PayloadRequest["payload"], props: Record<string, any>) {
  try {
    const kept = await payload.find({ collection: "email-templates", where: { type: { equals: "customer_login_code" } }, limit: 1, depth: 0 });
    if (!kept.totalDocs) {
      const fallback = (emailTemplates as any[]).find((template) => template.type === "customer_login_code");
      await payload.create({ collection: "email-templates", data: { ...fallback, enabled: true } as any });
    }
  } catch (error) {
    console.error("Could not add the Sign-in Code email template:", error);
  }
  try {
    const { getTemplate } = await generateEmailTemplate("customer_login_code");
    return await getTemplate({ props });
  } catch {
    const fallback = (emailTemplates as any[]).find((template) => template.type === "customer_login_code");
    const context = { ...(await emailTemplateDefaults()), ...props };
    return {
      subject: new nunjucks.Environment(null, { autoescape: false }).renderString(fallback.subject, context),
      html: new nunjucks.Environment(null, { autoescape: true }).renderString(fallback.body, context),
    };
  }
}

/** POST /api/customers/login-code/send {email}: emails a code. Answers the same whether or not the email has an account. */
export async function sendLoginCode(req: PayloadRequest) {
  const settings = await codeSettings();
  if (!settings) return json({ message: "Code sign-in is not enabled" }, 404);
  tidy();

  const body = req.json ? await req.json().catch(() => ({})) : {};
  const email = normalEmail(body?.email);
  if (!validEmail(email)) return json({ message: "Please enter a valid email address" }, 400);
  if (tooOften(`ip:${clientIp(req)}`, 5, 30) || tooOften(`email:${email}`, 1, 5)) {
    return json({ message: "Please wait a minute before requesting another code." }, 429);
  }

  const { payload } = req;
  const found = await payload.find({ collection: "customers", where: { email: { equals: email } }, limit: 1, depth: 0 });
  const customer: any = found.docs[0];
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const nonce = crypto.randomUUID();
  const token = jwt.sign({ email, nonce, hash: digest(payload.secret, nonce, email, code) }, payload.secret, { expiresIn: TTL });

  // Without an account, and with new accounts turned off, nothing is sent; the answer does not tell
  if (customer || settings.createAccounts !== false) {
    try {
      const defaults = await emailTemplateDefaults();
      const { subject, html } = await codeEmail(payload, { user: customer || { email }, code, minutes: TTL / 60 });
      await payload.sendEmail({ to: email, from: defaults.fromEmail || undefined, subject, html });
    } catch (error) {
      console.error("Failed to send the sign-in code:", error);
      return json({ message: "The code could not be sent. Please try again in a moment." }, 502);
    }
  }
  return json({ sent: true, minutes: TTL / 60 }, 200, { "Set-Cookie": codeCookie(token) });
}

/** POST /api/customers/login-code/verify {email, code}: signs in (making the account if allowed) and starts the session. */
export async function verifyLoginCode(req: PayloadRequest) {
  const settings = await codeSettings();
  if (!settings) return json({ message: "Code sign-in is not enabled" }, 404);

  const { payload } = req;
  const body = req.json ? await req.json().catch(() => ({})) : {};
  const email = normalEmail(body?.email);
  const code = String(body?.code || "").replace(/\D/g, "");

  let claim: { email: string; nonce: string; hash: string } | null = null;
  try {
    claim = jwt.verify(parse(req.headers.get("cookie") || "")[COOKIE] || "", payload.secret) as any;
  } catch {
    claim = null;
  }
  if (!claim || claim.email !== email) return json({ message: "This code has expired. Please request a new one." }, 400, { "Set-Cookie": clearCodeCookie() });

  const used = tries.get(claim.nonce) || { count: 0, until: Date.now() + TTL * 1000 };
  if (used.count >= MAX_TRIES) return json({ message: "Too many attempts. Please request a new code." }, 400, { "Set-Cookie": clearCodeCookie() });
  tries.set(claim.nonce, { ...used, count: used.count + 1 });

  const expected = Buffer.from(claim.hash, "hex");
  const given = Buffer.from(digest(payload.secret, claim.nonce, email, code), "hex");
  if (code.length !== 6 || expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    const left = MAX_TRIES - used.count - 1;
    return json({ message: left > 0 ? "Incorrect code. Please try again." : "Too many attempts. Please request a new code." }, 400);
  }
  tries.set(claim.nonce, { ...used, count: MAX_TRIES }); // a code signs in once

  const found = await payload.find({ collection: "customers", where: { email: { equals: email } }, limit: 1, depth: 0 });
  let customer: any = found.docs[0];
  if (!customer) {
    if (settings.createAccounts === false) return json({ message: "There is no account with this email." }, 400, { "Set-Cookie": clearCodeCookie() });
    customer = await payload.create({
      collection: "customers",
      disableVerificationEmail: true,
      data: { email, password: crypto.randomBytes(24).toString("base64url"), hasAccount: "1", _verified: true } as any,
      depth: 0,
    });
  } else if (!customer._verified || customer.hasAccount === "0") {
    // The code proves the email is theirs
    customer = await payload.update({ collection: "customers", id: customer.id, data: { _verified: true, hasAccount: "1" } as any, depth: 0 });
  }

  await afterCustomerSignIn(payload, customer);
  return startSession(payload.secret, customer, { created: !found.docs[0] }, [clearCodeCookie()]);
}

/**
 * After any sign-in (password, email code, phone code, passkey): records when, and once the email is verified,
 * claims the guest checkouts made with the same email. Nothing moves: each guest checkout keeps its own guest
 * customer (hasAccount "0", contact_email = the address typed at checkout) and its orders, with their dates.
 * The guest record gets parentAccount = this account and its orders get claimedBy = this account, so they show
 * under the account in the admin and in the customer's own order history. Unverified accounts claim nothing,
 * so registering with someone else's email never shows their orders.
 * Writes go straight to the database: linking must not re-run order hooks (n8n, loyalty, stock).
 */
export async function afterCustomerSignIn(payload: any, customer: any) {
  try {
    if (!customer?.id) return;
    await payload.db.updateOne({ collection: "customers", id: customer.id, data: { lastLoginAt: new Date().toISOString() } });
    const email = String(customer.email || "").trim().toLowerCase();
    if (!customer._verified || customer.hasAccount === "0" || !email) return;

    // `like` is case-insensitive but matches parts too, so keep only exact matches
    const guests = await payload.find({
      collection: "customers",
      where: { and: [{ hasAccount: { equals: "0" } }, { contact_email: { like: email } }] },
      limit: 100,
      depth: 0,
      pagination: false,
      select: { contact_email: true, parentAccount: true },
    });
    const mine = guests.docs.filter((g: any) => String(g.contact_email || "").trim().toLowerCase() === email);
    if (!mine.length) return;

    for (const guest of mine) {
      const parent = typeof guest.parentAccount === "object" ? guest.parentAccount?.id : guest.parentAccount;
      if (parent !== customer.id) await payload.db.updateOne({ collection: "customers", id: guest.id, data: { parentAccount: customer.id } });
    }

    const orders = await payload.find({
      collection: "orders",
      where: { and: [{ orderedBy: { in: mine.map((g: any) => g.id) } }, { claimedBy: { not_equals: customer.id } }] },
      limit: 1000,
      depth: 0,
      pagination: false,
      select: { id: true },
    });
    for (const order of orders.docs) {
      await payload.db.updateOne({ collection: "orders", id: order.id, data: { claimedBy: customer.id } });
      await addActivity(payload, "orders", order.id, { kind: "claimed", key: "activity_claimed", values: { email: customer.email }, noteKey: "activity_claimedNote", by: "@common_customer" });
    }
  } catch (e) {
    console.error("After sign-in (last login, guest checkouts) failed", e);
  }
}

/** Signs the customer in: the session cookie, and any cookies to clear, with the answer. */
export function startSession(secret: string, customer: any, extra: Record<string, any> = {}, cookies: string[] = []) {
  const token = jwt.sign({ email: customer.email, id: customer.id, collection: "customers" }, secret, { expiresIn: "7d" });
  const session = [`${CUSTOMER_AUTH_TOKEN}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=604800"];
  if (process.env.NODE_ENV === "production") session.push("Secure");
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.append("Set-Cookie", session.join("; "));
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify({ user: { id: customer.id, email: customer.email }, ...extra }), { status: 200, headers });
}
