/**
 * IndexNow (https://www.indexnow.org): tells Bing, Yandex, Seznam, Naver and the other engines that share it
 * that a page was added, changed or taken down, so they crawl it within minutes instead of waiting for the
 * sitemap. Google is not part of IndexNow and keeps using the sitemap.
 *
 * Turned on in Settings → SEO (or in the setup wizard). The key is made up by the store the first time it is
 * turned on: nobody issues it. The store shows it at /indexnow.txt, which is how the engines know the
 * addresses it sends are its own.
 */
import { randomBytes } from "node:crypto";
import type { CollectionAfterChangeHook, CollectionAfterDeleteHook, CollectionSlug, GlobalBeforeChangeHook, Payload } from "payload";
import { DEFAULT_LOCALE } from "@/amerta/localization/locales";
import { getLinkUrl, getServerSideURL } from "./getURL";

export const INDEXNOW_PATH = "/indexnow.txt";
const ENDPOINT = "https://api.indexnow.org/indexnow";
/** Changes within this time go out together, so an import of 500 products is one notice, not 500 */
const WAIT_MS = 10_000;
/** The most addresses IndexNow takes in one notice */
const MOST = 10_000;

/** 32 letters and digits: IndexNow takes 8 to 128 of a-z, A-Z, 0-9 and "-". */
export const newIndexNowKey = () => randomBytes(16).toString("hex");

/** Settings: the key is made the first time IndexNow is turned on and kept from then on, also when it is turned off and on again. */
export const keepIndexNowKey: GlobalBeforeChangeHook = ({ data, originalDoc }) => {
  if (!data) return data;
  const key = data.indexNowKey || originalDoc?.indexNowKey;
  const on = data.indexNow ?? originalDoc?.indexNow;
  data.indexNowKey = key || (on ? newIndexNowKey() : undefined);
  return data;
};

/** The store's own settings for IndexNow, or nothing when it is off, has no key, or the whole site asks not to be indexed. */
async function indexNowSettings(payload: Payload): Promise<{ key: string; locales: string[] } | null> {
  const settings: any = await payload.findGlobal({ slug: "settings" as any, depth: 0 });
  if (!settings?.indexNow || !settings?.indexNowKey || settings?.noIndex) return null;
  const locales = Array.isArray(settings.locales) && settings.locales.length ? settings.locales : [DEFAULT_LOCALE];
  return { key: settings.indexNowKey, locales };
}

/** Only a store with a real address on the internet tells the engines anything: not localhost, an IP address or a test name. */
function publicHost(): string | null {
  try {
    const url = new URL(getServerSideURL());
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || !host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":") || /\.(local|localhost|test|internal)$/.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

const waiting = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function send(payload: Payload) {
  timer = null;
  const urls = Array.from(waiting).slice(0, MOST);
  urls.forEach((url) => waiting.delete(url));
  if (waiting.size) timer = setTimeout(() => void send(payload), WAIT_MS);
  const host = publicHost();
  const settings = host ? await indexNowSettings(payload).catch(() => null) : null;
  if (!host || !settings || !urls.length) return;
  const base = getServerSideURL();
  // The check the engines make first: the key at /indexnow.txt, read from outside. A store still behind its
  // visitor password (or not yet on its address) fails it, and then nothing is sent.
  // An address its server keeps away from search engines (a hosted store's development address) is not sent either.
  const shown = await fetch(base + INDEXNOW_PATH, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10_000) })
    .then(async (response) => (response.ok && !/noindex/i.test(response.headers.get("x-robots-tag") || "") ? (await response.text()).trim() : ""))
    .catch(() => "");
  if (shown !== settings.key) {
    payload.logger.info(`IndexNow: not sent, because ${base + INDEXNOW_PATH} does not show the key from outside, or its server asks search engines to stay away (a development address)`);
    return;
  }
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host, key: settings.key, keyLocation: base + INDEXNOW_PATH, urlList: urls }),
      signal: AbortSignal.timeout(15_000),
    });
    // 200 and 202 are both "received"; 403 means the engines could not read the key at /indexnow.txt yet
    if (response.ok) payload.logger.info(`IndexNow: told the search engines about ${urls.length} address${urls.length === 1 ? "" : "es"}`);
    else payload.logger.warn(`IndexNow: the search engines answered ${response.status} for ${urls.length} address${urls.length === 1 ? "" : "es"}`);
  } catch (error: any) {
    payload.logger.warn(`IndexNow: could not reach ${ENDPOINT}: ${error?.message || error}`);
  }
}

/** The addresses of a document in each of the store's languages, as the sitemap lists them. */
async function addressesOf(payload: Payload, collection: CollectionSlug, doc: any): Promise<string[]> {
  const settings = await indexNowSettings(payload);
  if (!settings || !doc?.slug) return [];
  return settings.locales.map((locale) => getLinkUrl({ type: "reference", reference: { relationTo: collection, value: doc }, locale })).filter(Boolean);
}

function queue(payload: Payload, collection: CollectionSlug, doc: any) {
  if (!publicHost()) return;
  addressesOf(payload, collection, doc)
    .then((urls) => {
      if (!urls.length) return;
      urls.forEach((url) => waiting.add(url));
      if (!timer) timer = setTimeout(() => void send(payload), WAIT_MS);
    })
    .catch(() => {
      /* a page is saved whether or not the engines hear about it */
    });
}

/**
 * After a save: a published page, and its old address when publishing moved it. Drafts are never sent (a draft
 * saved over a published page looks the same here as taking it down, so neither is sent; a deleted page is).
 */
export const indexNowAfterChange =
  (collection: CollectionSlug): CollectionAfterChangeHook =>
  ({ doc, previousDoc, req }) => {
    if (doc?._status !== "published") return doc;
    queue(req.payload, collection, doc);
    if (previousDoc?._status === "published" && previousDoc.slug && previousDoc.slug !== doc.slug) queue(req.payload, collection, previousDoc);
    return doc;
  };

/** After a delete of a published page, so the engines drop it. */
export const indexNowAfterDelete =
  (collection: CollectionSlug): CollectionAfterDeleteHook =>
  ({ doc, req }) => {
    if (doc?._status === "published") queue(req.payload, collection, doc);
    return doc;
  };
