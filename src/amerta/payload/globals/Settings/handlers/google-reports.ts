import crypto from "crypto";
import { APIError, type PayloadRequest } from "payload";
import { checkRole } from "@/amerta/access/checkRole";
import type { User } from "@/payload-types";

// Google Analytics and Search Console on the admin dashboard, read with a Google service account.
// The service account's JSON key is encrypted before it is saved and every read blanks it; only the
// server decrypts it, to sign in to Google. No googleapis package: the sign-in is signed with Node's crypto.

// ------------------------------------------------------------------ the saved key

const PREFIX = "enc:v1:";
const secretKey = () => {
  const secret = process.env.ENCRYPTION_SECRET || process.env.PAYLOAD_SECRET;
  if (!secret) throw new Error("ENCRYPTION_SECRET or PAYLOAD_SECRET must be set to save a Google key");
  return crypto.createHash("sha256").update(`amerta-settings:${secret}`).digest();
};
export const isEncrypted = (value: unknown): value is string => typeof value === "string" && value.startsWith(PREFIX);
const encrypt = (plain: string) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", secretKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64");
};
const decrypt = (stored: string) => {
  const packed = Buffer.from(stored.slice(PREFIX.length), "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", secretKey(), packed.subarray(0, 12));
  decipher.setAuthTag(packed.subarray(12, 28));
  return Buffer.concat([decipher.update(packed.subarray(28)), decipher.final()]).toString("utf8");
};

type ServiceAccount = { client_email: string; private_key: string };
const INVALID = "This is not a Google service account key. Paste the whole JSON file (it has client_email and private_key).";
export function parseKey(json: string): ServiceAccount {
  let parsed: any = null;
  try {
    parsed = JSON.parse(json);
  } catch {}
  if (!parsed?.client_email || !parsed?.private_key) throw new APIError(INVALID, 400, undefined, true);
  return { client_email: parsed.client_email, private_key: parsed.private_key };
}
export const validateKey = (value: unknown) => {
  if (!value || isEncrypted(value)) return true;
  try {
    parseKey(String(value));
    return true;
  } catch {
    return INVALID;
  }
};

/** The settings as stored, without hooks, so the key is still there (encrypted). */
const storedSettings = async (req: PayloadRequest): Promise<any> => (await req.payload.db.findGlobal({ slug: "settings", req, where: {} })) || {};

/** Settings beforeChange: a pasted key is checked and encrypted; an empty box keeps the saved key. */
// Runs on every save, also one that sends only some fields: the rest is filled from the stored settings as read,
// where the key is blank, so the saved key is always put back unless a new one was pasted or removal was ticked.
export async function keepGoogleKey({ data, req }: { data: any; req: PayloadRequest }) {
  if (!data) return data;
  const pasted = typeof data.googleCredentials === "string" ? data.googleCredentials.trim() : "";
  if (data.googleCredentialsRemove) {
    data.googleCredentials = "";
    data.googleCredentialsEmail = "";
  } else if (pasted && !isEncrypted(pasted)) {
    const account = parseKey(pasted);
    data.googleCredentials = encrypt(JSON.stringify(account));
    data.googleCredentialsEmail = account.client_email;
  } else {
    const stored = await storedSettings(req);
    data.googleCredentials = stored.googleCredentials || "";
    data.googleCredentialsEmail = stored.googleCredentials ? stored.googleCredentialsEmail || "" : "";
  }
  data.googleCredentialsRemove = false;
  reports.clear();
  options.clear();
  return data;
}

/** Settings afterRead: the key never leaves the server. */
export const hideGoogleKey = ({ doc }: { doc: any }) => {
  if (doc && "googleCredentials" in doc) doc.googleCredentials = "";
  return doc;
};

// ------------------------------------------------------------------ Google

const SCOPES = ["https://www.googleapis.com/auth/analytics.readonly", "https://www.googleapis.com/auth/webmasters.readonly"];
let signedIn: { email: string; token: string; until: number } | null = null;
const b64url = (value: string | Buffer) => Buffer.from(value).toString("base64url");

async function accessToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (signedIn && signedIn.email === account.client_email && signedIn.until > now + 60) return signedIn.token;
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: account.client_email, scope: SCOPES.join(" "), aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const signature = crypto.createSign("RSA-SHA256").update(`${header}.${claims}`).sign(account.private_key);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claims}.${b64url(signature)}` }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google did not accept the key: ${json.error_description || json.error || res.status}`);
  signedIn = { email: account.client_email, token: json.access_token, until: now + (json.expires_in || 3600) };
  return json.access_token;
}

async function ask(account: ServiceAccount, url: string, body: unknown): Promise<any> {
  const res = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${await accessToken(account)}`, "content-type": "application/json" }, body: JSON.stringify(body) });
  const json: any = await res.json().catch(() => ({}));
  if (res.status === 403) throw new Error(`No access yet. Add ${account.client_email} as a user there.`);
  if (!res.ok) throw new Error(json?.error?.message || `Google answered ${res.status}`);
  return json;
}

async function get(account: ServiceAccount, url: string): Promise<any> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${await accessToken(account)}` } });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `Google answered ${res.status}`);
  return json;
}

// ------------------------------------------------------------------ what the key can see
// The key itself tells which Analytics properties and Search Console sites it was given access to, so the
// store's own are found from it and nobody has to type an ID. A value typed in Settings wins.

const hostOf = (address: unknown) => {
  try {
    return new URL(String(address)).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
};
const storeHost = () => hostOf(process.env.NEXT_PUBLIC_SERVER_URL || "");

type Property = { id: string; name: string; account: string };

/** Every Analytics property the key was given access to. */
async function listProperties(account: ServiceAccount): Promise<Property[]> {
  const properties: Property[] = [];
  let pageToken = "";
  do {
    const json = await get(account, `https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`);
    for (const summary of json.accountSummaries || [])
      for (const property of summary.propertySummaries || []) properties.push({ id: String(property.property).replace(/^properties\//, ""), name: property.displayName || "", account: summary.displayName || "" });
    pageToken = json.nextPageToken || "";
  } while (pageToken && properties.length < 400);
  return properties;
}

/** Every Search Console site the key was given access to. */
async function listSites(account: ServiceAccount): Promise<string[]> {
  const json = await get(account, "https://www.googleapis.com/webmasters/v3/sites");
  return (json.siteEntry || []).filter((entry: any) => entry.permissionLevel !== "siteUnverifiedUser").map((entry: any) => String(entry.siteUrl));
}

/** The Analytics property of this store: the only one the key can see, or the one whose website is the store's. */
async function findProperty(account: ServiceAccount, properties?: Property[]): Promise<string | null> {
  const list = properties || (await listProperties(account));
  if (list.length <= 1) return list[0]?.id || null;
  const host = storeHost();
  if (!host) return null;
  // Asked of all of them at once: one at a time kept the lists in Settings waiting for seconds
  const matches = await Promise.all(
    list.slice(0, 40).map(async (property) => {
      const streams = await get(account, `https://analyticsadmin.googleapis.com/v1beta/properties/${property.id}/dataStreams`).catch(() => null);
      return (streams?.dataStreams || []).some((stream: any) => hostOf(stream.webStreamData?.defaultUri) === host);
    }),
  );
  const found = matches.indexOf(true);
  return found === -1 ? null : list[found]!.id;
}

/** The Search Console site of this store: the one for the store's domain, or the only one the key can see. */
async function findSite(account: ServiceAccount, sites?: string[]): Promise<string | null> {
  const list = sites || (await listSites(account));
  const host = storeHost();
  const domain = list.find((site) => site.startsWith("sc-domain:") && host && (host === site.slice(10) || host.endsWith("." + site.slice(10))));
  const prefix = list.find((site) => !site.startsWith("sc-domain:") && host && hostOf(site) === host);
  return domain || prefix || (list.length === 1 ? list[0]! : null);
}

/** The saved key, decrypted; null when none is saved or it cannot be read. */
async function savedAccount(req: PayloadRequest): Promise<ServiceAccount | null> {
  const settings = await storedSettings(req);
  if (!isEncrypted(settings.googleCredentials)) return null;
  try {
    return parseKey(decrypt(settings.googleCredentials));
  } catch {
    return null;
  }
}

const options = new Map<string, { at: number; data: unknown }>();

/**
 * GET /api/globals/settings/google-options: what the saved key can see, for the two lists in Settings → Google.
 * { saved, properties, sites, autoProperty, autoSite, propertiesError, sitesError }
 */
export async function googleOptions(req: PayloadRequest) {
  if (!req.user || !checkRole(["admin"], req.user as User)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const account = await savedAccount(req);
  if (!account) return Response.json({ saved: false });
  const kept = options.get(account.client_email);
  if (kept && Date.now() - kept.at < 60 * 1000) return Response.json(kept.data);
  const reason = (error: any) => String(error?.message || error);
  const data: any = { saved: true, email: account.client_email, properties: [], sites: [], autoProperty: null, autoSite: null };
  await Promise.all([
    (async () => {
      try {
        data.properties = await listProperties(account);
        data.autoProperty = await findProperty(account, data.properties);
      } catch (error) {
        data.propertiesError = reason(error);
      }
    })(),
    (async () => {
      try {
        data.sites = await listSites(account);
        data.autoSite = await findSite(account, data.sites);
      } catch (error) {
        data.sitesError = reason(error);
      }
    })(),
  ]);
  options.set(account.client_email, { at: Date.now(), data });
  return Response.json(data);
}

const iso = (date: Date) => date.toISOString().slice(0, 10);
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000);
const change = (now: number, before: number) => (before ? (now - before) / before : null);

/** A 2N-day daily series split into the N days asked for and the N days before them, side by side. */
function series(byDate: Map<string, Record<string, number>>, start: Date, days: number, keys: string[]) {
  const rows = [];
  for (let i = 0; i < days; i++) {
    const day = iso(new Date(start.getTime() + (days + i) * 86400000));
    const before = iso(new Date(start.getTime() + i * 86400000));
    const row: Record<string, number | string> = { date: day };
    for (const key of keys) {
      row[key] = byDate.get(day)?.[key] ?? 0;
      row[`prev_${key}`] = byDate.get(before)?.[key] ?? 0;
    }
    rows.push(row);
  }
  return rows;
}

async function analyticsReport(account: ServiceAccount, propertyId: string, days: number) {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId.replace(/^properties\//, ""))}:runReport`;
  const end = daysAgo(1), start = daysAgo(days), prevStart = daysAgo(days * 2), prevEnd = daysAgo(days + 1);
  const metrics = ["sessions", "totalUsers", "screenPageViews", "engagementRate"];
  const [daily, totals, pages, channels] = await Promise.all([
    ask(account, url, { dateRanges: [{ startDate: iso(prevStart), endDate: iso(end) }], dimensions: [{ name: "date" }], metrics: metrics.slice(0, 3).map((name) => ({ name })), limit: 1000 }),
    ask(account, url, { dateRanges: [{ startDate: iso(start), endDate: iso(end), name: "now" }, { startDate: iso(prevStart), endDate: iso(prevEnd), name: "before" }], metrics: metrics.map((name) => ({ name })) }),
    ask(account, url, { dateRanges: [{ startDate: iso(start), endDate: iso(end) }], dimensions: [{ name: "pagePath" }], metrics: [{ name: "screenPageViews" }, { name: "sessions" }], orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }], limit: 8 }),
    ask(account, url, { dateRanges: [{ startDate: iso(start), endDate: iso(end) }], dimensions: [{ name: "sessionDefaultChannelGroup" }], metrics: [{ name: "sessions" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }], limit: 8 }),
  ]);
  const byDate = new Map<string, Record<string, number>>();
  for (const row of daily.rows || []) {
    const d = row.dimensionValues[0].value;
    byDate.set(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, { sessions: +row.metricValues[0].value, users: +row.metricValues[1].value, views: +row.metricValues[2].value });
  }
  const total = (name: string) => {
    const row = (totals.rows || []).find((r: any) => r.dimensionValues?.[0]?.value === name);
    return metrics.map((_, i) => +(row?.metricValues?.[i]?.value || 0));
  };
  const [now, before] = [total("now"), total("before")];
  const card = (i: number) => ({ value: now[i], previous: before[i], change: change(now[i]!, before[i]!) });
  return {
    totals: { sessions: card(0), users: card(1), views: card(2), engagementRate: card(3) },
    daily: series(byDate, prevStart, days, ["sessions", "users", "views"]),
    topPages: (pages.rows || []).map((r: any) => ({ page: r.dimensionValues[0].value, views: +r.metricValues[0].value, sessions: +r.metricValues[1].value })),
    channels: (channels.rows || []).map((r: any) => ({ channel: r.dimensionValues[0].value, sessions: +r.metricValues[0].value })),
  };
}

async function searchConsoleReport(account: ServiceAccount, site: string, days: number) {
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`;
  const end = daysAgo(3), start = daysAgo(days + 2), prevStart = daysAgo(days * 2 + 2); // Search Console is 2-3 days behind
  const [daily, queries, pages] = await Promise.all([
    ask(account, url, { startDate: iso(prevStart), endDate: iso(end), dimensions: ["date"], rowLimit: 1000 }),
    ask(account, url, { startDate: iso(start), endDate: iso(end), dimensions: ["query"], rowLimit: 8 }),
    ask(account, url, { startDate: iso(start), endDate: iso(end), dimensions: ["page"], rowLimit: 8 }),
  ]);
  const byDate = new Map<string, Record<string, number>>();
  for (const row of daily.rows || []) byDate.set(row.keys[0], { clicks: row.clicks, impressions: row.impressions, position: row.position });
  const sum = (from: Date) => {
    let clicks = 0, impressions = 0, weighted = 0;
    for (let i = 0; i < days; i++) {
      const v = byDate.get(iso(new Date(from.getTime() + i * 86400000)));
      if (!v) continue;
      clicks += v.clicks; impressions += v.impressions; weighted += v.position * v.impressions;
    }
    return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? weighted / impressions : 0 };
  };
  const now = sum(start), before = sum(prevStart);
  const card = (k: keyof typeof now) => ({ value: now[k], previous: before[k], change: change(now[k], before[k]) });
  const row = (r: any) => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions, position: r.position });
  return {
    totals: { clicks: card("clicks"), impressions: card("impressions"), ctr: card("ctr"), position: card("position") },
    daily: series(byDate, prevStart, days, ["clicks", "impressions"]),
    topQueries: (queries.rows || []).map(row),
    topPages: (pages.rows || []).map(row),
  };
}

// ------------------------------------------------------------------ the dashboard's endpoint

const reports = new Map<string, { at: number; data: unknown }>();
const KEEP_MS = 30 * 60 * 1000;

/** GET /api/globals/settings/google-report?days=7|30|90. { configured: false } until a key is saved. */
export async function googleReport(req: PayloadRequest) {
  if (!req.user || !checkRole(["admin"], req.user as User)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const asked = Number(new URL(req.url || "http://x").searchParams.get("days"));
  const days = [7, 30, 90].includes(asked) ? asked : 30;
  const kept = reports.get(String(days));
  if (kept && Date.now() - kept.at < KEEP_MS) return Response.json(kept.data);
  const settings = await storedSettings(req);
  if (!isEncrypted(settings.googleCredentials)) return Response.json({ configured: false });
  let account: ServiceAccount;
  try {
    account = parseKey(decrypt(settings.googleCredentials));
  } catch {
    return Response.json({ configured: false });
  }
  // The ID typed in Settings, or else the store's own as found from the key; a part with neither is left out
  const run = async (typed: unknown, find: () => Promise<string | null>, report: (id: string) => Promise<unknown>) => {
    try {
      const id = (typed && String(typed).trim()) || (await find().catch(() => null));
      return id ? await report(id) : null;
    } catch (error: any) {
      return { error: String(error?.message || error) };
    }
  };
  const [analytics, search] = await Promise.all([
    run(settings.googlePropertyId, () => findProperty(account), (id) => analyticsReport(account, id, days)),
    run(settings.googleSearchSite, () => findSite(account), (site) => searchConsoleReport(account, site, days)),
  ]);
  const hint = !analytics && !search ? `The saved key cannot see this store in Google yet. Add ${account.client_email} as a Viewer in Google Analytics and as a user in Search Console.` : undefined;
  const data = { configured: true, days, email: account.client_email, analytics, search, hint };
  reports.set(String(days), { at: Date.now(), data });
  return Response.json(data);
}
