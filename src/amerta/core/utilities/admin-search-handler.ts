import type { PayloadHandler, PayloadRequest } from "payload";
import { getAccessResults } from "payload";
import { availableApps } from "../../apps";
import { at } from "@/amerta/i18n/admin";
import { isStaff } from "@/amerta/access/checkRole";

/**
 * The admin's quick search (⌘K): GET /api/admin-search?q=…
 *
 * Nothing is listed by hand. Every collection, and every global with its tabs and fields, comes from the config the admin itself is
 * built from, so whatever is added later (by Amerta, an app or a site's theme) is found without more work.
 * A config entry can steer it with `custom`:
 *   - `search: false` keeps it (and, on a field, what is inside it) out of the results;
 *   - `searchKeywords: string[]` adds words people search with that are not in its label;
 *   - on a collection, `search: { fields: ["sku", "email"] }` also matches its records by those fields.
 * Records are found in every collection with a title field (`admin.useAsTitle`). Docs are searched on the sites
 * in AMERTA_DOCS_SEARCH ("Label|https://site,Label|https://site"); docs.amerta.io when it is not set.
 */

// `group` is the heading shown over the result; `kind` says which kind of place it is (settings, sections, apps, pages), whatever the admin language
type Hit = { group: string; label: string; detail?: string; url: string; tab?: string; field?: string; external?: boolean; collection?: string; kind?: string };
type Entry = Hit & { words: string };

const text = (value: unknown, req: PayloadRequest): string => {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "function") {
    try {
      return text(value({ t: req.t, i18n: req.i18n }), req);
    } catch {
      return "";
    }
  }
  if (typeof value === "object") {
    const byLanguage = value as Record<string, string>;
    return byLanguage[req.i18n?.language || "en"] || byLanguage.en || Object.values(byLanguage)[0] || "";
  }
  return "";
};
const humanise = (name: string) => name.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (first) => first.toUpperCase());
const keywords = (custom: any) => (Array.isArray(custom?.searchKeywords) ? custom.searchKeywords.join(" ") : "");

/** The tabs and fields of a collection or global, each found by its label, description and keywords. */
function fieldEntries(fields: any[], where: { group: string; title: string; url: string }, req: PayloadRequest, tab?: string, path = ""): Entry[] {
  const found: Entry[] = [];
  for (const field of fields || []) {
    if (!field || field.custom?.search === false || field.admin?.hidden || field.hidden) continue;
    if (field.type === "tabs") {
      for (const each of field.tabs || []) {
        if (each.custom?.search === false) continue;
        const tabLabel = text(each.label, req) || (each.name ? humanise(each.name) : "");
        if (tabLabel) found.push({ group: "Settings", label: tabLabel, detail: `${where.group} › ${where.title}`, url: where.url, tab: tabLabel, words: [tabLabel, text(each.description, req), keywords(each.custom)].join(" ") });
        found.push(...fieldEntries(each.fields, where, req, tabLabel || tab, each.name ? `${path}${each.name}.` : path));
      }
      continue;
    }
    const name = field.name as string | undefined;
    const label = text(field.label, req) || (name ? humanise(name) : "");
    if (label && name && !["id", "createdAt", "updatedAt"].includes(name) && field.type !== "ui") {
      found.push({
        group: "Settings",
        label,
        detail: [where.group, where.title, tab].filter(Boolean).join(" › "),
        url: where.url,
        tab,
        field: `${path}${name}`,
        words: [label, text(field.admin?.description, req), keywords(field.custom)].join(" "),
      });
    }
    if (Array.isArray(field.fields) && field.type !== "array" && field.type !== "blocks") {
      found.push(...fieldEntries(field.fields, where, req, tab, field.type === "group" && name ? `${path}${name}.` : path));
    }
  }
  return found;
}

/** Everything in the admin this person may open: collections, globals, their tabs and fields, apps and other pages. */
async function adminEntries(req: PayloadRequest): Promise<Entry[]> {
  const config = req.payload.config;
  const admin = config.routes.admin === "/" ? "" : config.routes.admin;
  const access = await getAccessResults({ req });
  const entries: Entry[] = [];

  for (const collection of config.collections) {
    const hidden = typeof collection.admin?.hidden === "function" ? collection.admin.hidden({ user: req.user as any }) : collection.admin?.hidden;
    if (hidden || collection.custom?.search === false || !access.collections?.[collection.slug]?.read) continue;
    const title = text(collection.labels?.plural, req) || humanise(collection.slug);
    const group = text(collection.admin?.group, req) || at("search_groupCollections", null, req);
    const url = `${admin}/collections/${collection.slug}`;
    // A collection's own fields are not listed: they are the same on every record, and its records are found below
    entries.push({ group: "Sections", label: title, detail: group, url, words: [title, group, text(collection.admin?.description, req), keywords(collection.custom)].join(" ") });
  }
  for (const global of config.globals) {
    const hidden = typeof global.admin?.hidden === "function" ? global.admin.hidden({ user: req.user as any }) : global.admin?.hidden;
    if (hidden || global.custom?.search === false || !access.globals?.[global.slug]?.read) continue;
    const title = text(global.label, req) || humanise(global.slug);
    const group = text(global.admin?.group, req) || at("search_groupSettings", null, req);
    const url = `${admin}/globals/${global.slug}`;
    entries.push({ group: "Sections", label: `${group} › ${title}`, detail: text(global.admin?.description, req), url, words: [title, group, text(global.admin?.description, req), keywords(global.custom)].join(" ") });
    entries.push(...fieldEntries(global.fields as any[], { group, title, url }, req));
  }
  for (const app of availableApps as any[]) {
    if (!app.adminNavigation?.path) continue;
    const url = String(app.adminNavigation.path).replace(/^\/admin(?=\/|$)/, admin);
    entries.push({ group: "Apps", label: text(app.adminNavigation.label, req) || app.name, detail: app.description, url, words: [app.name, text(app.adminNavigation.label, req), app.description, keywords(app)].join(" ") });
  }
  for (const view of Object.values((config.admin?.components as any)?.views || {}) as any[]) {
    const title = text(view?.meta?.title, req);
    if (!title || !view.path || view.custom?.search === false) continue;
    entries.push({ group: "Pages", label: title, detail: text(view.meta?.description, req), url: `${admin}${view.path}`, words: [title, text(view.meta?.description, req), keywords(view.custom)].join(" ") });
  }
  return entries;
}

/** Every word must appear; a label that starts with the words ranks first. */
const rank = (entry: Entry, words: string[]) => {
  const label = entry.label.toLowerCase();
  const all = (entry.label + " " + (entry.detail || "") + " " + entry.words).toLowerCase();
  if (!words.every((word) => all.includes(word))) return 0;
  return (label.startsWith(words.join(" ")) ? 6 : 0) + words.filter((word) => label.includes(word)).length * 2 + (entry.group === "Sections" ? 1 : 0);
};

/**
 * The records of each collection with a title field whose title (or chosen fields) contains the words.
 * A collection's `custom.search` may add `fields` to match, `detail` fields to show under the title,
 * `through: { field, collection }` to also match through a related record (an order by its customer's name),
 * and `order` to come first (lower first; the rest follow in the config's order).
 */
async function recordHits(req: PayloadRequest, query: string): Promise<Hit[]> {
  const config = req.payload.config;
  const admin = config.routes.admin === "/" ? "" : config.routes.admin;
  const access = await getAccessResults({ req });
  const searched = config.collections
    .filter((collection) => {
      const hidden = typeof collection.admin?.hidden === "function" ? true : collection.admin?.hidden;
      return collection.admin?.useAsTitle && collection.admin.useAsTitle !== "id" && !hidden && collection.custom?.search !== false && access.collections?.[collection.slug]?.read && !collection.slug.startsWith("payload-");
    })
    .map((collection, index) => ({ collection, rank: typeof collection.custom?.search?.order === "number" ? collection.custom.search.order : 100 + index }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ collection }) => collection);

  const matching = async (slug: string, fields: string[], limit: number) =>
    (
      await req.payload.find({
        collection: slug as any,
        where: { or: fields.map((field) => ({ [field]: { like: query } })) },
        limit,
        depth: 0,
        pagination: false,
        overrideAccess: false,
        user: req.user,
        req,
      })
    ).docs as any[];

  const lists = await Promise.all(
    searched.map(async (collection) => {
      const options = collection.custom?.search || {};
      const title = collection.admin!.useAsTitle!;
      const fields: string[] = [title, ...(Array.isArray(options.fields) ? options.fields : [])];
      try {
        const docs = await matching(collection.slug, fields, 5);
        // Records found through a related one: orders of the customers whose name or email matches
        if (options.through?.field && options.through?.collection && docs.length < 5) {
          const related = config.collections.find((each) => each.slug === options.through.collection);
          if (related && access.collections?.[related.slug]?.read) {
            const relatedFields: string[] = [related.admin?.useAsTitle || "id", ...(Array.isArray(related.custom?.search?.fields) ? related.custom.search.fields : [])];
            const owners = await matching(related.slug, relatedFields, 20);
            if (owners.length) {
              const { docs: more } = await req.payload.find({
                collection: collection.slug as any,
                where: { [options.through.field]: { in: owners.map((owner) => owner.id) } },
                limit: 5 - docs.length,
                depth: 1,
                sort: "-createdAt",
                pagination: false,
                overrideAccess: false,
                user: req.user,
                req,
              });
              for (const doc of more as any[]) if (!docs.some((known) => known.id === doc.id)) docs.push(doc);
            }
          }
        }
        const plural = text(collection.labels?.plural, req) || humanise(collection.slug);
        const shown = (doc: any) => {
          const detail = (Array.isArray(options.detail) ? options.detail : []).map((field: string) => doc[field]).filter(Boolean).join(" ");
          const owner = options.through?.field ? doc[options.through.field] : null;
          const ownerText = owner && typeof owner === "object" ? [owner.firstName, owner.lastName].filter(Boolean).join(" ") || owner.email : "";
          return detail || ownerText || undefined;
        };
        return docs.map((doc) => ({ group: plural, label: String(doc[title] || doc.id), detail: shown(doc), url: `${admin}/collections/${collection.slug}/${doc.id}`, collection: collection.slug }));
      } catch {
        return [];
      }
    }),
  );
  return lists.flat();
}

/** Pages of the documentation sites that match, with the part of the page they matched. */
const docsCache = new Map<string, { at: number; hits: Hit[] }>();
async function docsHits(query: string): Promise<Hit[]> {
  const sites = (process.env.AMERTA_DOCS_SEARCH || "Docs|https://docs.amerta.io")
    .split(",")
    .map((entry) => entry.trim().split("|"))
    .filter((parts) => parts.length === 2 && /^https:\/\//.test(parts[1]!))
    .map(([label, base]) => ({ label: label!.trim(), base: base!.trim().replace(/\/+$/, "") }));
  const key = query.toLowerCase();
  const kept = docsCache.get(key);
  if (kept && Date.now() - kept.at < 10 * 60_000) return kept.hits;
  const lists = await Promise.all(
    sites.map(async (site) => {
      try {
        const response = await fetch(`${site.base}/api/search/?query=${encodeURIComponent(query)}`, { signal: AbortSignal.timeout(2500), cache: "no-store" });
        if (!response.ok) return [];
        const results = (await response.json()) as { type: string; url: string; content: string }[];
        const pages = new Map<string, Hit>();
        for (const result of results) {
          const page = result.url.split("#")[0]!;
          if (pages.size >= 5 && !pages.has(page)) continue;
          const known = pages.get(page);
          if (result.type === "page") pages.set(page, { group: site.label, label: result.content, detail: known?.detail, url: site.base + result.url, external: true });
          else if (!known?.detail) pages.set(page, { group: site.label, label: known?.label || humanise(page.split("/").filter(Boolean).pop() || "").replace(/\.md$/, ""), detail: result.content.slice(0, 140), url: site.base + result.url, external: true });
        }
        return Array.from(pages.values());
      } catch {
        return [];
      }
    }),
  );
  const hits = lists.flat();
  docsCache.set(key, { at: Date.now(), hits });
  if (docsCache.size > 500) docsCache.delete(docsCache.keys().next().value!);
  return hits;
}

/** The fixed groups get their heading in the admin language of whoever searched; records and docs keep their own */
const GROUPS = { Settings: "search_groupSettings", Sections: "search_groupSections", Apps: "search_groupApps", Pages: "search_groupPages" } as const;

export const adminSearchHandler: PayloadHandler = async (req) => {
  const withHeading = (hit: Hit): Hit => (hit.group in GROUPS && !hit.collection && !hit.external ? { ...hit, kind: hit.group.toLowerCase(), group: at(GROUPS[hit.group as keyof typeof GROUPS], null, req) } : hit);
  if (!isStaff(req.user)) return Response.json({ error: at("search_signInFirst", null, req) }, { status: 401 });
  const query = String(req.searchParams?.get("q") || "").trim().slice(0, 100);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const entries = await adminEntries(req);

  const seen = new Set<string>();
  const admin = entries
    .map((entry) => ({ entry, score: words.length ? rank(entry, words) : entry.group === "Sections" ? 1 : 0 }))
    .filter((hit) => hit.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ entry: { words: _words, ...hit } }) => hit)
    .filter((hit) => {
      const key = `${hit.group}|${hit.label}|${hit.url}|${hit.tab || ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  const [records, docs] = query.length >= 2 ? await Promise.all([recordHits(req, query), docsHits(query)]) : [[], []];
  const places = admin.filter((hit) => hit.group === "Sections" || hit.group === "Apps" || hit.group === "Pages").slice(0, words.length ? 8 : 60);
  const settings = admin.filter((hit) => hit.group === "Settings").slice(0, 10);
  // A place whose name starts with what was typed comes first ("ship" -> Shipping); otherwise records lead
  const named = places.some((hit) => hit.label.toLowerCase().startsWith(query.toLowerCase()));
  const results = (named ? [...places, ...settings, ...records, ...docs.slice(0, 8)] : [...records, ...places, ...settings, ...docs.slice(0, 8)]).map(withHeading);
  return Response.json({ results }, { headers: { "Cache-Control": "no-store" } });
};
