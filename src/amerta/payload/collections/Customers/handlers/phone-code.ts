import { Config, PayloadRequest } from "payload";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { parse } from "cookie";
import { getCachedGlobal } from "@/amerta/utilities/getGlobals";
import { clientIp, json, normalEmail, startSession, tidy, tooOften, validEmail } from "./login-code";

// Sign in with a code sent to the customer's phone. WhatsApp goes through PubSub (an authentication template that
// carries a code Amerta makes and checks, like email codes) or through Twilio Verify; SMS goes through Twilio Verify,
// which makes and checks its own code. Amerta adds its own limits, keeps the number (and, for its own codes, a hash
// of the code) in a short-lived signed cookie so a code is only checked in the browser that asked for it, and finds
// or makes the customer.
//
//   POST /api/customers/phone-code/send     {countryCode, number, channel?}  -> code sent
//   POST /api/customers/phone-code/verify   {code}                           -> signed in, or {needEmail} for a new number
//   POST /api/customers/phone-code/complete {email, firstName?, lastName?}   -> account made, signed in

const COOKIE = "amerta-phone-code";
const COOKIE_PATH = "/api/customers/phone-code";
const TTL = 10 * 60;
const MAX_TRIES = 5;
const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
const cookie = (token: string) => `${COOKIE}=${token}; Path=${COOKIE_PATH}; HttpOnly; SameSite=Strict; Max-Age=${TTL}${secure}`;
const clearCookie = () => `${COOKIE}=; Path=${COOKIE_PATH}; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;
const tries = new Map<string, number>();

type Claim = { countryCode: string; national: string; nonce: string; verified?: boolean; hash?: string };

const PUBSUB = "https://pubsub.nextmark.ae";
const channelsOf = (settings: any) => (settings.channel === "sms" ? ["sms"] : settings.channel === "whatsapp" ? ["whatsapp"] : ["whatsapp", "sms"]);
const whatsappBy = (settings: any) => (settings.whatsappProvider === "twilio" ? "twilio" : "pubsub");
const hasTwilio = (settings: any) => !!(settings.accountSid && settings.authToken && settings.verifyServiceSid);
const hasPubsub = (settings: any) => !!(settings.pubsubApiKey && settings.pubsubAppKey && settings.pubsubPhoneNumberId && settings.pubsubTemplate);

/** The phone sign-in settings, when it is on and every service its channels use has its keys. */
async function phoneSettings(): Promise<any | null> {
  const settings: any = await getCachedGlobal("settings" as keyof Config["globals"], 1)();
  const phone = settings?.phoneCodeSettings;
  if (!phone?.enabled) return null;
  const channels = channelsOf(phone);
  const needsTwilio = channels.includes("sms") || (channels.includes("whatsapp") && whatsappBy(phone) === "twilio");
  const needsPubsub = channels.includes("whatsapp") && whatsappBy(phone) === "pubsub";
  return (!needsTwilio || hasTwilio(phone)) && (!needsPubsub || hasPubsub(phone)) ? phone : null;
}

const digest = (secret: string, nonce: string, phone: string, code: string) => crypto.createHmac("sha256", secret).update(`${nonce}:${phone}:${code}`).digest("hex");

/** Sends our own code in the store's WhatsApp authentication template, through PubSub. */
async function pubsub(settings: any, to: string, code: string) {
  const response = await fetch(`${PUBSUB}/api/whatsapp/templates/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-API-Key": settings.pubsubApiKey, "X-APP-Key": settings.pubsubAppKey },
    body: JSON.stringify({ phoneNumberId: String(settings.pubsubPhoneNumberId).trim(), to: to.replace(/\D/g, ""), templateName: String(settings.pubsubTemplate).trim(), language: String(settings.pubsubLanguage || "en").trim(), code }),
    signal: AbortSignal.timeout(15000),
  });
  const data: any = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

/** "+971" and "050 123 4567" -> {countryCode: "+971", national: "501234567", e164: "+971501234567"}, or null. */
function phoneOf(countryCode: unknown, number: unknown) {
  const code = String(countryCode || "").replace(/[^\d]/g, "");
  let national = String(number || "").replace(/[^\d]/g, "");
  if (code && national.startsWith(code) && national.length > 9) national = national.slice(code.length); // typed with the country code
  national = national.replace(/^0+/, "");
  if (!code || code.length > 4 || national.length < 6 || national.length > 14) return null;
  return { countryCode: `+${code}`, national, e164: `+${code}${national}` };
}

async function twilio(settings: any, path: "Verifications" | "VerificationCheck", fields: Record<string, string>) {
  const response = await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(settings.verifyServiceSid)}/${path}`, {
    method: "POST",
    headers: {
      Authorization: "Basic " + Buffer.from(`${settings.accountSid}:${settings.authToken}`).toString("base64"),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams(fields),
    signal: AbortSignal.timeout(15000),
  });
  const data: any = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

/** What a Twilio refusal means for the customer (its error codes: twilio.com/docs/api/errors). */
function twilioProblem(data: any) {
  switch (data?.code) {
    case 60200:
    case 21211:
    case 21614:
      return "Please check the phone number and country code.";
    case 60203:
    case 60202:
      return "Too many codes were sent to this number. Please try again later.";
    case 60410:
    case 60605:
      return "Codes cannot be sent to this country.";
    default:
      return "The code could not be sent. Please try again in a moment.";
  }
}

const readClaim = (req: PayloadRequest): Claim | null => {
  try {
    return jwt.verify(parse(req.headers.get("cookie") || "")[COOKIE] || "", req.payload.secret) as Claim;
  } catch {
    return null;
  }
};

async function customerWithPhone(req: PayloadRequest, claim: Pick<Claim, "countryCode" | "national">) {
  const found = await req.payload.find({
    collection: "customers",
    where: { and: [{ phone: { equals: Number(claim.national) } }, { phoneCountryCode: { equals: claim.countryCode } }, { hasAccount: { not_equals: "0" } }] },
    limit: 2,
    depth: 0,
  });
  return found.docs.length === 1 ? (found.docs[0] as any) : null; // a number saved on two accounts signs in to neither
}

export async function sendPhoneCode(req: PayloadRequest) {
  const settings = await phoneSettings();
  if (!settings) return json({ message: "Phone sign-in is not set up" }, 404);
  tidy();
  const body: any = req.json ? await req.json().catch(() => ({})) : {};
  const phone = phoneOf(body?.countryCode, body?.number);
  if (!phone) return json({ message: "Please enter your phone number with its country code." }, 400);
  if (tooOften(`ip:${clientIp(req)}`, 3, 15) || tooOften(`phone:${phone.e164}`, 1, 5)) {
    return json({ message: "Please wait a minute before requesting another code." }, 429);
  }

  // WhatsApp first where the store allows it; SMS when asked for, or when WhatsApp cannot reach the number
  const allowed = channelsOf(settings);
  const wanted = allowed.includes(body?.channel) ? [body.channel, ...allowed.filter((each) => each !== body.channel)] : allowed;
  const nonce = crypto.randomUUID();
  let sent: string | null = null;
  let hash: string | undefined;
  let problem = "The code could not be sent. Please try again in a moment.";
  for (const channel of wanted) {
    if (channel === "whatsapp" && whatsappBy(settings) === "pubsub") {
      const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
      const result = await pubsub(settings, phone.e164, code).catch((error) => ({ ok: false, status: 0, data: { error: String(error) } }));
      if (result.ok) {
        sent = channel;
        hash = digest(req.payload.secret, nonce, phone.e164, code);
        break;
      }
      console.error("WhatsApp code could not be sent through PubSub:", result.status, result.data?.error);
      if (result.status === 429) problem = "Too many codes were sent to this number. Please try again later.";
      if (/international format/.test(result.data?.error || "")) {
        problem = "Please check the phone number and country code.";
        break; // the number itself: SMS would not help
      }
      continue;
    }
    const result = await twilio(settings, "Verifications", { To: phone.e164, Channel: channel }).catch((error) => ({ ok: false, status: 0, data: { message: String(error) } }));
    if (result.ok) {
      sent = channel;
      hash = undefined; // Twilio made this code and checks it
      break;
    }
    console.error("Phone code could not be sent through Twilio:", result.data?.code, result.data?.message);
    problem = twilioProblem(result.data);
    if ([60200, 21211, 21614, 60203, 60202].includes(result.data?.code)) break; // the number itself, or too many: another channel would not help
  }
  if (!sent) return json({ message: problem }, 502);
  const token = jwt.sign({ countryCode: phone.countryCode, national: phone.national, nonce, ...(hash ? { hash } : {}) } satisfies Claim, req.payload.secret, { expiresIn: TTL });
  return json({ sent: true, channel: sent, canUseSms: allowed.includes("sms") && sent !== "sms" }, 200, { "Set-Cookie": cookie(token) });
}

export async function verifyPhoneCode(req: PayloadRequest) {
  const settings = await phoneSettings();
  if (!settings) return json({ message: "Phone sign-in is not set up" }, 404);
  const body: any = req.json ? await req.json().catch(() => ({})) : {};
  const code = String(body?.code || "").replace(/\D/g, "");
  const claim = readClaim(req);
  if (!claim || claim.verified) return json({ message: "This code has expired. Please request a new one." }, 400, { "Set-Cookie": clearCookie() });

  const count = (tries.get(claim.nonce) || 0) + 1;
  tries.set(claim.nonce, count);
  if (count > MAX_TRIES) return json({ message: "Too many attempts. Please request a new code." }, 400, { "Set-Cookie": clearCookie() });
  if (code.length < 4 || code.length > 10) return json({ message: "Incorrect code. Please try again." }, 400);

  if (claim.hash) {
    // Our own code, sent through PubSub
    const expected = Buffer.from(claim.hash, "hex");
    const given = Buffer.from(digest(req.payload.secret, claim.nonce, `${claim.countryCode}${claim.national}`, code), "hex");
    if (code.length !== 6 || expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return json({ message: "Incorrect code. Please try again." }, 400);
  } else {
    const result = await twilio(settings, "VerificationCheck", { To: `${claim.countryCode}${claim.national}`, Code: code }).catch(() => ({ ok: false, status: 0, data: {} }));
    if (result.status === 404) return json({ message: "This code has expired. Please request a new one." }, 400, { "Set-Cookie": clearCookie() });
    if (!result.ok || result.data?.status !== "approved") return json({ message: "Incorrect code. Please try again." }, 400);
  }
  tries.set(claim.nonce, MAX_TRIES + 1);

  const customer = await customerWithPhone(req, claim);
  if (customer) return startSession(req.payload.secret, customer, {}, [clearCookie()]);
  if (settings.createAccounts === false) return json({ message: "There is no account with this number. Sign in with your email, then add the number to your account." }, 400, { "Set-Cookie": clearCookie() });

  // A new number: it is proven now; the customer adds an email to make the account
  const proven = jwt.sign({ countryCode: claim.countryCode, national: claim.national, nonce: claim.nonce, verified: true } satisfies Claim, req.payload.secret, { expiresIn: TTL });
  return json({ needEmail: true }, 200, { "Set-Cookie": cookie(proven) });
}

export async function completePhoneAccount(req: PayloadRequest) {
  const settings = await phoneSettings();
  if (!settings) return json({ message: "Phone sign-in is not set up" }, 404);
  const claim = readClaim(req);
  if (!claim?.verified) return json({ message: "Please confirm your phone number again." }, 400, { "Set-Cookie": clearCookie() });
  const body: any = req.json ? await req.json().catch(() => ({})) : {};
  const email = normalEmail(body?.email);
  if (!validEmail(email)) return json({ message: "Please enter a valid email address" }, 400);

  const { payload } = req;
  const taken = await payload.find({ collection: "customers", where: { email: { equals: email } }, limit: 1, depth: 0 });
  if (taken.docs.length) return json({ message: "An account already uses this email. Sign in with it, then add your phone number to that account." }, 400);
  if (await customerWithPhone(req, claim)) return json({ message: "This number was just linked to an account. Please sign in again." }, 400, { "Set-Cookie": clearCookie() });

  const name = (value: unknown) => String(value || "").trim().slice(0, 80);
  const customer = await payload.create({
    collection: "customers",
    disableVerificationEmail: true,
    data: {
      email,
      firstName: name(body?.firstName),
      lastName: name(body?.lastName),
      phoneCountryCode: claim.countryCode,
      phone: Number(claim.national),
      password: crypto.randomBytes(24).toString("base64url"),
      hasAccount: "1",
      _verified: false, // the phone is proven, the email not yet
    } as any,
    depth: 0,
  });
  return startSession(payload.secret, customer, { created: true }, [clearCookie()]);
}
