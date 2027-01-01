import { mongooseAdapter } from "@payloadcms/db-mongodb";
import { migrations } from "./migrations";
import { mcpPlugin } from "@payloadcms/plugin-mcp";
import { en as adminEn, L, S, type AdminKey } from "@/amerta/i18n/admin";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import crypto from "crypto";
import path from "path";
import { buildConfig, type CollectionConfig, type Config, type Endpoint, type Field, type PayloadRequest } from "payload";
import { fileURLToPath } from "url";
import sharp from "sharp";
import { z } from "zod/v3"; // the MCP plugin expects zod v3 schemas
import { withAmerta } from "./amerta/config";
import { availableApps } from "./amerta/apps";

const filename = fileURLToPath(import.meta.url);
const dirname = path.dirname(filename);

type MCPTool = NonNullable<NonNullable<Parameters<typeof mcpPlugin>[0]["mcp"]>["tools"]>[number];

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
const ALLOWED_MIME = /^(image\/|video\/|application\/pdf$)/;

/** Content type from a file's first bytes, for the common formats (undefined = unknown, e.g. SVG or video). */
const sniffMime = (data: Buffer): string | undefined => {
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return "image/jpeg";
  if (data.subarray(0, 6).toString("latin1").startsWith("GIF8")) return "image/gif";
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (data.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (data.subarray(4, 12).toString("latin1") === "ftypavif") return "image/avif";
  return undefined;
};

type UploadTarget = { collection: "media" | "product-media"; replaceId?: string; alt?: string; title?: string };

/** Saves an uploaded file as a new document of the collection, or as the new file of `replaceId`. */
const saveUpload = async (req: PayloadRequest, { collection, replaceId, alt, title }: UploadTarget, data: Buffer, mimetype: string, filename: string) => {
  if (!ALLOWED_MIME.test(mimetype)) throw new Error(`unsupported content type "${mimetype}"`);
  if (data.length > MAX_UPLOAD_BYTES) throw new Error("file is larger than 25 MB");
  const file = { data, mimetype, name: filename.replace(/[/\\]+/g, "-").slice(0, 120), size: data.length };
  const fields = { ...(alt && { alt }), ...(title && { title }) };
  // Custom MCP tools don't receive the API key's user (built-in tools do), so collection access
  // can't be evaluated here. Authorization is the API key's "uploadMedia" permission, which the
  // plugin checks before the tool's handler can run (an upload link is only ever made by that handler).
  const doc = replaceId
    ? await req.payload.update({ collection, id: replaceId, data: fields, file, req, overrideAccess: true, overwriteExistingFiles: true })
    : await req.payload.create({ collection, data: fields, file, req, overrideAccess: true });
  return { id: doc.id, collection, replaced: !!replaceId, filename: (doc as any).filename, url: (doc as any).url, alt: (doc as any).alt ?? null };
};

// Upload links: for a file on the caller's machine that is too large to write out as base64 in a tool call.
// uploadMedia answers with an address the file can be sent to once, within ten minutes. What the upload is for
// (collection, file name, alt text, the document to replace) is written into the address and signed with the
// shop's secret, so the address alone is the permission: it is made only for a key that may use uploadMedia.
const UPLOAD_LINK_MINUTES = 10;
const UPLOAD_LINK_PATH = "/mcp-upload";
// The links already used by this process, until they would have run out anyway
const usedUploadLinks = new Map<string, number>();
const uploadLinkSignature = (secret: string, body: string) => crypto.createHmac("sha256", crypto.createHash("sha256").update(`upload-link:${secret}`).digest()).update(body).digest("base64url");

const makeUploadLink = (req: PayloadRequest, target: UploadTarget & { filename: string; mimeType?: string }) => {
  const body = Buffer.from(JSON.stringify({ ...target, until: Date.now() + UPLOAD_LINK_MINUTES * 60 * 1000, once: crypto.randomBytes(9).toString("base64url") })).toString("base64url");
  const origin = (process.env.NEXT_PUBLIC_SERVER_URL || new URL(req.url || "http://localhost").origin).replace(/\/+$/, "");
  return `${origin}${req.payload.config.routes.api}${UPLOAD_LINK_PATH}/${body}.${uploadLinkSignature(req.payload.secret, body)}`;
};

/** Where an upload link leads: PUT (or POST) the file itself as the request's body. */
const uploadLinkEndpoint = (method: "put" | "post"): Endpoint => ({
  path: `${UPLOAD_LINK_PATH}/:link`,
  method,
  handler: async (req) => {
    const refuse = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
    try {
      const [body = "", signature = ""] = String(req.routeParams?.link || "").split(".");
      const expected = uploadLinkSignature(req.payload.secret, body);
      if (!body || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return refuse(403, "this upload link is not valid");
      const { until, once, filename, mimeType, ...target } = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as UploadTarget & { until: number; once: string; filename: string; mimeType?: string };
      const now = Date.now();
      for (const [used, end] of usedUploadLinks) if (end < now) usedUploadLinks.delete(used);
      if (!(until > now)) return refuse(410, "this upload link has expired; ask uploadMedia for a new one");
      if (usedUploadLinks.has(once)) return refuse(410, "this upload link was already used; ask uploadMedia for a new one");
      if (Number(req.headers.get("content-length") || 0) > MAX_UPLOAD_BYTES) return refuse(413, "file is larger than 25 MB");
      if (/^multipart\//i.test(req.headers.get("content-type") || "")) return refuse(400, "send the file itself as the request's body (curl -T file), not as a form");

      // Read in pieces, so a file over the limit is given up on before it is all in memory
      const pieces: Buffer[] = [];
      let size = 0;
      const reader = (req as unknown as Request).body?.getReader();
      if (!reader) return refuse(400, "the request has no file in it");
      for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
        size += piece.value.length;
        if (size > MAX_UPLOAD_BYTES) {
          await reader.cancel().catch(() => {});
          return refuse(413, "file is larger than 25 MB");
        }
        pieces.push(Buffer.from(piece.value));
      }
      const data = Buffer.concat(pieces);
      if (!data.length) return refuse(400, "the request has no file in it");

      const sniffed = sniffMime(data);
      const declared = (mimeType || "").trim().toLowerCase();
      if (sniffed && declared && declared !== sniffed && !(declared === "image/jpg" && sniffed === "image/jpeg")) return refuse(400, `the file is ${sniffed}, not ${declared}`);
      const sent = (req.headers.get("content-type") || "").split(";")[0]!.trim().toLowerCase();
      const mimetype = sniffed || declared || (ALLOWED_MIME.test(sent) ? sent : "");
      if (!mimetype) return refuse(400, "could not detect the file type; ask for the link again with mimeType");

      usedUploadLinks.set(once, until);
      try {
        return Response.json(await saveUpload(req, target, data, mimetype, filename), { headers: { "Cache-Control": "no-store" } });
      } catch (err: any) {
        usedUploadLinks.delete(once); // nothing was saved: the same link may be tried again
        return refuse(400, err?.message || String(err));
      }
    } catch {
      return refuse(403, "this upload link is not valid");
    }
  },
});

/**
 * MCP tool: upload a file into `media` or `product-media` (the plugin's own create tool can't take files).
 * The file comes from a public https `url`, directly as `base64` (for small files that only exist on the
 * caller's machine), or through an upload link (`uploadLink: true`, for larger ones). With `replaceId` it replaces the file of an existing document instead, keeping its id,
 * so everything that uses that image (products, pages, posts) shows the new file.
 */
const uploadMediaTool: MCPTool = {
  name: "uploadMedia",
  description:
    "Upload an image/video/PDF into `media` (site/blog) or `product-media` (product images), from a public https `url`, as `base64` file contents, or, for a file on your machine that is too large to write out as base64, with `uploadLink: true`: the answer is then a one-time `uploadUrl` (valid 10 minutes) to send the file to yourself, e.g. `curl -T photo.jpg \"<uploadUrl>\"`, and that request answers with the document id. Pictures can be at most 1.5 MB and are shown as uploaded (not resized), so send them at the size they will be displayed; videos at most 100 MB. Returns the document id to use in products.images, posts, pages, etc. Pass `replaceId` to replace the file of an existing document instead (same id, so everything using it updates).",
  // Cast: zod v3 types from zod@4 vs the plugin's bundled zod@3.25 are runtime-compatible but too deep for tsc to compare
  parameters: {
    url: z.string().url().optional().describe("Public https URL of the file (or use base64 or uploadLink)"),
    base64: z.string().optional().describe("File contents, base64-encoded (a data: URL prefix is allowed). For small local files; for larger ones use uploadLink."),
    uploadLink: z.boolean().optional().describe("true = do not upload now: answer with a one-time uploadUrl to PUT the local file to (needs filename; alt, title, collection and replaceId are remembered by the link)"),
    mimeType: z.string().optional().describe("Content type for base64 and uploadLink uploads, e.g. image/png (detected from the file for PNG/JPEG/GIF/WebP/AVIF/PDF)"),
    collection: z.enum(["media", "product-media"]).describe("media = site/blog media, product-media = product images"),
    replaceId: z.string().optional().describe("Id of an existing document in `collection` whose file should be replaced"),
    alt: z.string().optional().describe("Alt text (recommended for SEO/accessibility)"),
    title: z.string().optional(),
    filename: z.string().optional().describe("File name, e.g. kopi-luwak-50g.jpg (required for base64 and uploadLink uploads)"),
  } as unknown as MCPTool["parameters"],
  handler: async (args, req) => {
    const { url, base64, uploadLink, mimeType, collection, replaceId, alt, title, filename } = args as {
      url?: string;
      base64?: string;
      uploadLink?: boolean;
      mimeType?: string;
      collection: "media" | "product-media";
      replaceId?: string;
      alt?: string;
      title?: string;
      filename?: string;
    };
    const fail = (msg: string) => ({ content: [{ type: "text" as const, text: `uploadMedia failed: ${msg}` }] });
    try {
      if ([url, base64, uploadLink].filter(Boolean).length !== 1) return fail("pass exactly one of url, base64 or uploadLink");
      if (uploadLink) {
        if (!filename) return fail("filename is required for an upload link");
        const uploadUrl = makeUploadLink(req, { collection, filename, ...(replaceId && { replaceId }), ...(alt && { alt }), ...(title && { title }), ...(mimeType && { mimeType }) });
        const text = JSON.stringify({ uploadUrl, method: "PUT", body: "the file itself, not a form", example: `curl -T "${filename}" "${uploadUrl}"`, expiresInMinutes: UPLOAD_LINK_MINUTES, uses: 1, answer: "JSON with the document id, like uploadMedia's own answer" });
        return { content: [{ type: "text" as const, text }] };
      }
      let data: Buffer;
      let mimetype: string;
      let name: string;

      if (base64) {
        if (!filename) return fail("filename is required for base64 uploads");
        const match = /^data:([^;,]+)?(?:;[^,]*)?,(.*)$/s.exec(base64);
        const encoded = (match ? match[2]! : base64).replace(/\s+/g, "");
        if (encoded.length > Math.ceil((MAX_UPLOAD_BYTES * 4) / 3) + 4) return fail("file is larger than 25 MB");
        data = Buffer.from(encoded, "base64");
        if (!data.length) return fail("base64 is empty or invalid");
        const sniffed = sniffMime(data);
        const declared = (mimeType || match?.[1] || "").trim().toLowerCase();
        if (sniffed && declared && declared !== sniffed && !(declared === "image/jpg" && sniffed === "image/jpeg")) return fail(`the file is ${sniffed}, not ${declared}`);
        mimetype = sniffed || declared;
        if (!mimetype) return fail("could not detect the file type; pass mimeType");
        name = filename;
      } else {
        const target = new URL(url!);
        // Only fetch public https URLs (no internal hosts) to avoid server-side request forgery
        if (target.protocol !== "https:") return fail("only https URLs are allowed");
        if (/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?$)/i.test(target.hostname)) return fail("private/internal hosts are not allowed");

        const res = await fetch(target, { redirect: "follow", signal: AbortSignal.timeout(30000) });
        if (!res.ok) return fail(`download returned HTTP ${res.status}`);
        mimetype = (res.headers.get("content-type") || "").split(";")[0]!.trim();
        data = Buffer.from(await res.arrayBuffer());
        const ext = mimetype.split("/")[1]?.replace("jpeg", "jpg").replace("svg+xml", "svg") || "bin";
        const fromUrl = decodeURIComponent(target.pathname.split("/").pop() || "").replace(/[^\w.-]+/g, "-");
        name = filename || (fromUrl.includes(".") ? fromUrl : `${fromUrl || "upload"}.${ext}`);
      }

      return { content: [{ type: "text" as const, text: JSON.stringify(await saveUpload(req, { collection, replaceId, alt, title }, data, mimetype, name)) }] };
    } catch (err: any) {
      return fail(err?.message || String(err));
    }
  },
};

/**
 * MCP tool: replace the blocks `layout` of a page, post or product.
 * The plugin's built-in update tools can't accept block fields: they turn every block type into "any object",
 * so the "exactly one block type must match" check always fails. Payload still validates every block on save.
 */
const updateLayoutTool = (themeCollections: string[]): MCPTool => ({
  name: "updateLayout",
  description:
    "Replace the blocks `layout` of a page, post, product or a collection the theme added. Pass the full array of blocks (each with its `blockType`); relationship/upload fields take ids. Use the normal update tools for every other field.",
  parameters: {
    collection: z.enum(["pages", "posts", "products", ...themeCollections] as [string, ...string[]]),
    id: z.string().describe("Document id"),
    layout: z.array(z.record(z.string(), z.any())).describe("Full list of blocks, e.g. [{ blockType: 'klStory', title: '...' }]"),
    locale: z.string().optional().describe("Locale for localized fields inside the blocks, e.g. en or ar (default: the default locale)"),
    publish: z.boolean().optional().describe("true = save and publish; false/omitted = save as a draft"),
  } as unknown as MCPTool["parameters"],
  handler: async (args, req) => {
    const { collection, id, layout, locale, publish } = args as { collection: any; id: string; layout: Record<string, unknown>[]; locale?: string; publish?: boolean };
    try {
      const doc = await req.payload.update({
        collection,
        id,
        data: { layout, ...(publish && { _status: "published" }) } as any,
        draft: !publish,
        ...(locale && { locale: locale as any }),
        req,
        // Same as uploadMedia: custom tools don't receive the API key's user; the key's
        // "updateLayout" permission (checked by the plugin) is the authorization.
        overrideAccess: true,
      });
      return { content: [{ type: "text" as const, text: JSON.stringify({ id: doc.id, collection, blocks: ((doc as any).layout || []).map((b: any) => b.blockType), _status: (doc as any)._status }) }] };
    } catch (err: any) {
      return { content: [{ type: "text" as const, text: `updateLayout failed: ${err?.data?.errors ? JSON.stringify(err.data.errors) : err?.message || String(err)}` }] };
    }
  },
});

/**
 * MCP tool: find & replace text inside a page, post or product without resending the whole document.
 * Works on rich text (every text node, at any depth), the excerpt and the SEO title/description.
 * Exact, case-sensitive matches only; nothing is saved when no replacement matches.
 */
export const replaceTextTool: MCPTool = {
  name: "replaceText",
  description:
    "Find & replace exact text in a page, post or product (one locale): rich text content, excerpt and SEO title/description. Returns how many times each replacement matched. Set dryRun to preview without saving.",
  parameters: {
    collection: z.enum(["pages", "posts", "products"]),
    id: z.string().describe("Document id"),
    locale: z.string().describe("Locale to edit, e.g. en or ar"),
    replacements: z.array(z.object({ find: z.string().min(1), replace: z.string() })).min(1).describe("Applied in order, every occurrence"),
    dryRun: z.boolean().optional().describe("true = only count matches, don't save"),
  } as unknown as MCPTool["parameters"],
  handler: async (args, req) => {
    const { collection, id, locale, replacements, dryRun } = args as { collection: "pages" | "posts" | "products"; id: string; locale: string; replacements: { find: string; replace: string }[]; dryRun?: boolean };
    try {
      const doc: any = await req.payload.findByID({ collection, id, locale: locale as any, fallbackLocale: false as any, depth: 0, req, overrideAccess: true });
      const counts = replacements.map(() => 0);
      const swap = (text: string) =>
        replacements.reduce((t, r, i) => {
          const parts = t.split(r.find);
          counts[i] = (counts[i] ?? 0) + parts.length - 1;
          return parts.join(r.replace);
        }, text);
      // Rich text: rewrite every lexical text node
      const walk = (node: any): any => {
        if (Array.isArray(node)) return node.map(walk);
        if (!node || typeof node !== "object") return node;
        const out: any = {};
        for (const [k, v] of Object.entries(node)) out[k] = k === "text" && typeof v === "string" ? swap(v) : walk(v);
        return out;
      };
      const data: Record<string, any> = {};
      for (const field of ["content", "description"]) {
        if (doc[field] && typeof doc[field] === "object" && doc[field].root) data[field] = walk(doc[field]);
      }
      if (typeof doc.excerpt === "string") data.excerpt = swap(doc.excerpt);
      if (doc.meta && typeof doc.meta === "object") {
        data.meta = { ...doc.meta };
        if (typeof doc.meta.title === "string") data.meta.title = swap(doc.meta.title);
        if (typeof doc.meta.description === "string") data.meta.description = swap(doc.meta.description);
      }
      const total = counts.reduce((a, b) => a + b, 0);
      if (!dryRun && total > 0) {
        // Keep the slug as it is (some collections regenerate it from the title on save)
        await req.payload.update({ collection, id, locale: locale as any, data: { ...data, ...(doc.slug && { slug: doc.slug }) }, req, overrideAccess: true });
      }
      return { content: [{ type: "text" as const, text: JSON.stringify({ id, collection, locale, saved: !dryRun && total > 0, matches: replacements.map((r, i) => ({ find: r.find, count: counts[i] })) }) }] };
    } catch (err: any) {
      return { content: [{ type: "text" as const, text: `replaceText failed: ${err?.data?.errors ? JSON.stringify(err.data.errors) : err?.message || String(err)}` }] };
    }
  },
};

/**
 * Keys and passwords kept in the settings (mail password, AI key, sign-in provider secrets, app keys).
 * They are recognised by the end of the field's name, so a field added later is covered without a list to keep.
 */
const SECRET_FIELD = /(password|secret|secretkey|privatekey|private_key|apikey|token|serviceaccountjson|credentials)$/i;
/** What an AI tool is shown in place of a saved key. Sending it back unchanged keeps the saved key. */
const HIDDEN = "[hidden]";
const SECRET_IN_JSON = /"([A-Za-z0-9_]*(?:password|secret|secretkey|privatekey|private_key|apikey|token|serviceaccountjson|credentials))":"(?:[^"\\]|\\.)+"/gi;
/** A private key pasted anywhere (a service account file kept under any name), escaped inside JSON or not. */
const PRIVATE_KEY = /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----(?:\\n|\n)?/g;
const hideSecretsInText = (text: string) => text.replace(SECRET_IN_JSON, `"$1":"${HIDDEN}"`).replace(PRIVATE_KEY, HIDDEN);

type MCPAnswer = { content: Array<{ text: string; type: string }> };
/** Every answer of the MCP tools passes here: saved keys are replaced by "[hidden]" wherever they appear. */
const hideSecretsInAnswer = (response: MCPAnswer): MCPAnswer => ({
  ...response,
  content: response.content.map((part) => (typeof part.text === "string" ? { ...part, text: hideSecretsInText(part.text) } : part)),
});
/**
 * The MCP Keys page as a table: one row per collection or setting, its Find / Create / Update / Delete in fixed
 * columns (styled in src/app/(payload)/custom.scss), split into tabs instead of one long column of boxes. Only the
 * layout changes: every permission keeps its name, so saved keys and the plugin's checks work as before.
 */
const OPERATION_LABELS: Record<string, AdminKey> = { find: "mcpKeys_find", create: "mcpKeys_create", update: "mcpKeys_update", delete: "mcpKeys_delete" };
const humanize = (name: string) => {
  const words = String(name).replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
// The header row of a tab's table: tick a whole column (or every tool) at once; stores nothing
const columnSelectAll = (kind: string, groups: string[], tools = false): Field =>
  ({ name: `selectAll_${kind}`, type: "ui", admin: { custom: { groups, tools }, components: { Field: "@/amerta/components/McpKeys#ColumnSelectAll" } } }) as Field;
// A row's name: the collection's or setting's own name from the dictionary (collection_<…>, global_<…>)
const rowName = (kind: "collection" | "global", name: string, fallback?: string) => {
  const key = `${kind}_${name}`;
  return key in adminEn ? L(key as AdminKey) : humanize(fallback || name);
};
const compactMcpKeys = (collection: CollectionConfig): CollectionConfig => {
  const rows: Record<"collection" | "global" | "tool", Field[]> = { collection: [], global: [], tool: [] };
  const main: Field[] = [];
  for (const field of collection.fields as any[]) {
    if (field.type !== "collapsible" || field.admin?.position !== "sidebar") {
      if (field.name === "user") main.push({ ...field, label: L("mcpKeys_user"), admin: { ...field.admin, description: L("mcpKeys_userDescription") } });
      else if (field.name === "label") main.push({ ...field, label: L("mcpKeys_label"), admin: { ...field.admin, description: undefined, width: "40%" } });
      else if (field.name === "description") main.push({ ...field, label: L("mcpKeys_description"), admin: { ...field.admin, description: undefined, width: "60%" } });
      else main.push(field);
      continue;
    }
    const group = field.fields?.[0];
    if (!group || group.type !== "group") continue;
    if (group.name === "payload-mcp-tool") {
      // One row per tool: its name and one checkbox
      rows.tool.push({ ...group, label: false, admin: { ...group.admin, hideGutter: true, className: "mcp-tools" }, fields: group.fields.map((f: any) => ({ ...f, label: humanize(f.label || f.name) })) });
      continue;
    }
    const kind = group.label === "global" ? "global" : "collection";
    rows[kind].push({
      ...group,
      label: rowName(kind, group.name, field.label),
      admin: { ...group.admin, hideGutter: true, className: "mcp-perm" },
      fields: group.fields.map((f: any) => ({ ...f, label: f.name in OPERATION_LABELS ? L(OPERATION_LABELS[f.name] as AdminKey) : f.label, admin: { ...f.admin, description: undefined, className: `mcp-op mcp-op--${f.name}` } })),
    });
  }
  const labelRow = main.filter((f: any) => f.name === "label" || f.name === "description");
  const rest = main.filter((f: any) => f.name !== "label" && f.name !== "description");
  const names = (list: Field[]) => list.map((f: any) => f.name as string);
  const tabs = [
    { label: L("mcpKeys_tabCollections"), fields: rows.collection.length ? [columnSelectAll("collections", names(rows.collection)), ...rows.collection] : [] },
    { label: L("mcpKeys_tabSettings"), fields: rows.global.length ? [columnSelectAll("settings", names(rows.global)), ...rows.global] : [] },
    { label: L("mcpKeys_tabTools"), fields: rows.tool.length ? [columnSelectAll("tools", names(rows.tool), true), ...rows.tool] : [] },
  ].filter((tab) => tab.fields.length);
  // Administrators only (each still to their own keys, as the plugin has it). A key's tools act for the shop: the
  // custom ones below (uploadMedia, updateLayout, replaceText) save with overrideAccess, so a staff account that is
  // not an admin could make itself a key and change products and pages it may not change through /api.
  const isAdmin = (req: { user?: any }) => req.user?.collection === "users" && (req.user?.roles || []).includes("admin");
  const access = Object.fromEntries(
    Object.entries(collection.access || {}).map(([operation, rule]) => [operation, (args: any) => (isAdmin(args.req) ? (rule as any)(args) : false)]),
  );
  return {
    ...collection,
    access,
    labels: { singular: L("mcpKeys_singular"), plural: L("mcpKeys_plural") },
    admin: { ...collection.admin, group: S("nav_manage"), description: L("mcpKeys_pageDescription") },
    fields: [...rest, { type: "row", fields: labelRow }, { type: "tabs", tabs }] as Field[],
  };
};

const quiet = <T extends Record<string, Record<string, unknown>>>(entries: T): T =>
  Object.fromEntries(Object.entries(entries).map(([slug, entry]) => [slug, { ...entry, overrideResponse: hideSecretsInAnswer }])) as unknown as T;

/** A copy without the fields that hold keys, for readers who are not signed in as an admin. */
const withoutSecrets = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutSecrets);
  if (!value || typeof value !== "object" || value instanceof Date) return value;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key, inner]) => !(typeof inner === "string" && (SECRET_FIELD.test(key) || inner.includes("PRIVATE KEY-----"))))
      .map(([key, inner]) => [key, withoutSecrets(inner)]),
  );
};

/** Where "[hidden]" comes back in a save, the saved value is put in its place (rows of a list are matched by position). */
const keepHidden = (data: unknown, saved: unknown): unknown => {
  if (data === HIDDEN) return typeof saved === "string" ? saved : undefined;
  if (Array.isArray(data)) return data.map((item, index) => keepHidden(item, Array.isArray(saved) ? saved[index] : undefined));
  if (!data || typeof data !== "object" || data instanceof Date) return data;
  return Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([key, inner]) => [key, keepHidden(inner, (saved as Record<string, unknown> | undefined)?.[key])]));
};

/**
 * A list saved without row ids (the built-in MCP update tools cannot send them) used to count as all-new
 * rows, and what the other languages had in each row was lost: saving the Arabic city names wiped the
 * English ones. When the list has as many rows as before and none carries an id, each row takes the id of
 * the row at its place, so Payload treats it as the same row and keeps its other languages.
 */
const hasRowsWithoutIds = (data: unknown): boolean => {
  if (Array.isArray(data)) return (data.length > 0 && data.every((item) => item && typeof item === "object" && !Array.isArray(item) && !(item as any).id)) || data.some(hasRowsWithoutIds);
  if (!data || typeof data !== "object" || data instanceof Date) return false;
  return Object.values(data as Record<string, unknown>).some(hasRowsWithoutIds);
};
const keepRowIds = (data: unknown, saved: unknown): unknown => {
  if (Array.isArray(data)) {
    const rows = data.every((item) => item && typeof item === "object" && !Array.isArray(item));
    const before = Array.isArray(saved) ? saved : [];
    const same = rows && data.length > 0 && data.length === before.length && data.every((item: any) => !item.id) && before.every((item: any) => item && typeof item === "object" && item.id);
    return data.map((item: any, index) => {
      const earlier: any = before[index];
      const kept = same && (item.blockType === undefined || item.blockType === earlier.blockType) ? { ...item, id: earlier.id } : item;
      return keepRowIds(kept, same || (earlier && item?.id && earlier.id === item.id) ? earlier : undefined);
    });
  }
  if (!data || typeof data !== "object" || data instanceof Date) return data;
  return Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([key, inner]) => [key, keepRowIds(inner, (saved as Record<string, unknown> | undefined)?.[key])]));
};

/**
 * The settings are public to read, because the storefront needs them, and they also hold keys. So:
 * - over the web (REST, GraphQL) only an admin gets the keys; the shop's own server code still does;
 * - a save that carries "[hidden]" for a key (an AI tool sending back what it read) keeps the saved key.
 */
const guardSecrets = (config: Config): Config => ({
  ...config,
  globals: (config.globals || []).map((global) => ({
    ...global,
    hooks: {
      ...global.hooks,
      afterRead: [...(global.hooks?.afterRead || []), ({ doc, req }) => (req.payloadAPI === "local" || ((req.user as any)?.roles || []).includes("admin") ? doc : withoutSecrets(doc))],
      beforeChange: [...(global.hooks?.beforeChange || []), ({ data, originalDoc }) => keepHidden(data, originalDoc) as typeof data],
      // Before Payload gives new ids to rows that came without one
      beforeOperation: [
        ...(global.hooks?.beforeOperation || []),
        async ({ args, operation, req }) => {
          if (operation !== "update" || !hasRowsWithoutIds(args?.data)) return args;
          const saved = await req.payload.findGlobal({ slug: global.slug as any, depth: 0, draft: true, req, overrideAccess: true }).catch(() => null);
          return saved ? { ...args, data: keepRowIds(args.data, saved) } : args;
        },
      ],
    },
  })),
  collections: (config.collections || []).map((collection) => ({
    ...collection,
    hooks: {
      ...collection.hooks,
      // Before Payload gives new ids to rows that came without one
      beforeOperation: [
        ...(collection.hooks?.beforeOperation || []),
        async ({ args, operation, req }) => {
          const { id, data } = (args || {}) as { id?: string | number; data?: unknown };
          if (operation !== "update" || !id || !hasRowsWithoutIds(data)) return args;
          const saved = await req.payload.findByID({ collection: collection.slug as any, id, depth: 0, draft: true, req, overrideAccess: true }).catch(() => null);
          return saved ? { ...args, data: keepRowIds(data, saved) } : args;
        },
      ],
    },
  })),
});

/** The lists whose rows `updateRows` may change: those the other tools can already update. */
const ROW_GLOBALS = ["ecommerce-settings", "settings", "header", "footer"] as const;
const ROW_COLLECTIONS = ["shipping", "menu", "products", "collections", "pages", "posts", "coupons", "cart-rules", "tax-rate", "currency", "country"] as const;

/**
 * MCP tool: change rows of a list in one language without replacing the list.
 * The built-in update tools send a list as a whole; its rows then count as new, and what the other
 * languages had in them (a city's Arabic name, a message's English text) is lost. Here every row keeps
 * its id, so Payload keeps the other languages, and fields that are not passed stay as they are.
 */
const updateRowsTool = (themeCollections: string[], themeGlobals: string[]): MCPTool => ({
  name: "updateRows",
  description:
    "Change, add or remove rows of a list (array field) in ONE language without replacing the list, so every row keeps its text in the other languages. Use it for lists with translated text: the announcement bar at the top of the site (global `ecommerce-settings`, path `announcementBar.announcements`, field `text`), a shipping method's cities (collection `shipping`, path `specificCities`, field `city`). Read the document first to get each row's `id`. Rows with an `id` are changed (only the fields you pass), rows without one are added at the end. Call once per language.",
  parameters: {
    global: z.enum([...ROW_GLOBALS, ...themeGlobals] as [string, ...string[]]).optional().describe("The global that holds the list (or use collection + id)"),
    collection: z.enum([...ROW_COLLECTIONS, ...themeCollections] as [string, ...string[]]).optional().describe("The collection that holds the list (with id)"),
    id: z.string().optional().describe("Document id, with collection"),
    path: z.string().describe("Path of the list inside the document, with dots, e.g. announcementBar.announcements or specificCities"),
    locale: z.string().describe("Language to write, e.g. en or ar"),
    rows: z.array(z.record(z.string(), z.any())).optional().describe("Rows to change ({ id, ...fields }) or add ({ ...fields })"),
    removeIds: z.array(z.string()).optional().describe("Ids of rows to remove (in every language)"),
  } as unknown as MCPTool["parameters"],
  handler: async (args, req) => {
    const { global, collection, id, path: listPath, locale, rows = [], removeIds = [] } = args as { global?: string; collection?: string; id?: string; path: string; locale: string; rows?: Record<string, any>[]; removeIds?: string[] };
    const fail = (msg: string) => ({ content: [{ type: "text" as const, text: `updateRows failed: ${msg}` }] });
    try {
      if (!global === !collection) return fail("pass exactly one of global or collection");
      if (collection && !id) return fail("id is required with collection");
      const keys = listPath.split(".").filter(Boolean);
      if (!keys.length || keys.some((key) => !/^[A-Za-z0-9_]+$/.test(key))) return fail("path must be field names joined by dots");
      // Same as the other custom tools: the key's "updateRows" permission (checked by the plugin) is the authorization.
      const attempt = async (fallbackLocale: false | undefined) => {
        const doc: any = global
          ? await req.payload.findGlobal({ slug: global as any, locale: locale as any, fallbackLocale: fallbackLocale as any, depth: 0, req, overrideAccess: true })
          : await req.payload.findByID({ collection: collection as any, id: id!, locale: locale as any, fallbackLocale: fallbackLocale as any, depth: 0, req, overrideAccess: true });
        const current = keys.reduce((value: any, key) => value?.[key], doc);
        if (!Array.isArray(current)) return { problem: `there is no list at "${listPath}"` };
        const unknown = [...rows.filter((row) => row.id).map((row) => String(row.id)), ...removeIds].filter((rowId) => !current.some((row) => String(row.id) === rowId));
        if (unknown.length) return { problem: `no row with id ${unknown.join(", ")}; the list has: ${current.map((row) => row.id).join(", ")}` };
        const next = current
          .filter((row) => !removeIds.includes(String(row.id)))
          .map((row) => ({ ...row, ...(rows.find((change) => change.id && String(change.id) === String(row.id)) || {}) }))
          .concat(rows.filter((row) => !row.id));
        // Only the list is sent, inside its parents, so nothing else in the document is touched
        const data = keys.reduceRight((value: any, key) => ({ [key]: value }), next as any);
        const saved: any = global
          ? await req.payload.updateGlobal({ slug: global as any, locale: locale as any, data, depth: 0, req, overrideAccess: true })
          : await req.payload.update({ collection: collection as any, id: id!, locale: locale as any, data, depth: 0, req, overrideAccess: true });
        return { saved };
      };
      // First without borrowing from the default language, so a field nobody translated stays untranslated.
      // Where that leaves a required field empty in this language, the default language's text fills it,
      // which is what the site shows there anyway.
      let outcome: { problem?: string; saved?: any };
      try {
        outcome = await attempt(false);
      } catch (err: any) {
        if (!err?.data?.errors) throw err;
        outcome = await attempt(undefined);
      }
      if (outcome.problem) return fail(outcome.problem);
      const saved = outcome.saved;
      const result = keys.reduce((value: any, key) => value?.[key], saved);
      return { content: [{ type: "text" as const, text: hideSecretsInText(JSON.stringify({ saved: true, locale, path: listPath, rows: result })) }] };
    } catch (err: any) {
      return fail(err?.data?.errors ? JSON.stringify(err.data.errors) : err?.message || String(err));
    }
  },
});

export default buildConfig(
  guardSecrets(withAmerta({
    telemetry: false,
    debug: process.env.NODE_ENV !== "production",
    admin: {
      suppressHydrationWarning: true,
      importMap: {
        baseDir: path.resolve(dirname),
        // The admin folder keeps its name when PAYLOAD_ADMIN_ROUTE moves the admin to another address, so the
        // import map is named outright rather than looked for under that address
        importMapFile: path.resolve(dirname, "app/(payload)/admin/importMap.js"),
      },
      autoLogin: {
        prefillOnly: true,
      },
    },
    routes: {
      admin: process.env.PAYLOAD_ADMIN_ROUTE || "/admin",
    },
    collections: [],
    editor: lexicalEditor(),
    secret: process.env.PAYLOAD_SECRET || "",
    typescript: {
      outputFile: path.resolve(dirname, "payload-types.ts"),
    },
    db: mongooseAdapter({
      url: process.env.DATABASE_URL || "",
      prodMigrations: migrations, // each runs once, when the store starts after an update
      connectOptions: {
        maxPoolSize: 50, // Default is usually 5 or 10. Bump this up.
        minPoolSize: 10,
        socketTimeoutMS: 30000,
        connectTimeoutMS: 30000,
      },
    }),
    sharp,
    plugins: [
      // Set up once every collection is known, so what the theme added (src/theme/extend.ts) is offered too
      (incoming) => {
        const fromTheme = <T extends { slug: string; custom?: Record<string, any> }>(entries: T[] | undefined) => (entries || []).filter((entry) => entry.custom?.fromTheme && entry.custom?.ai !== false).map((entry) => entry.slug);
        const themeCollections = fromTheme(incoming.collections);
        const themeGlobals = fromTheme(incoming.globals);
        return mcpPlugin({
        // MCP Keys: in Manage, laid out as a table (see compactMcpKeys)
        overrideApiKeyCollection: compactMcpKeys,
        // Delete is intentionally not exposed, except for redirects; payment-method and integrations (API keys/secrets) are not exposed.
        // Saved keys inside what is exposed (mail password, AI key, sign-in secrets, app keys) are answered as "[hidden]".
        collections: quiet({
          // Catalog
          products: { enabled: { find: true, create: true, update: true }, description: "Store products. Images go in `images` (ids from product-media, upload with uploadMedia). Set _status: 'published' to publish." },
          "product-media": { enabled: { find: true, update: true }, description: "Product images. Upload new ones with the uploadMedia tool (collection: product-media)." },
          collections: { enabled: { find: true, create: true, update: true }, description: "Product collections (shop categories)" },
          "product-brands": { enabled: { find: true, create: true, update: true } },
          "product-tags": { enabled: { find: true, create: true, update: true } },
          "product-options": { enabled: { find: true, create: true, update: true }, description: "Variant options (e.g. size, weight)" },
          "product-reviews": { enabled: { find: true, create: true, update: true } },
          // Content
          pages: { enabled: { find: true, create: true, update: true } },
          posts: { enabled: { find: true, create: true, update: true }, description: "Blog posts. Set _status: 'published' to publish." },
          categories: { enabled: { find: true, create: true, update: true }, description: "Blog categories" },
          tags: { enabled: { find: true, create: true, update: true }, description: "Blog tags" },
          media: { enabled: { find: true, update: true }, description: "Site media (pages, blog). Upload new files with the uploadMedia tool (collection: media)." },
          menu: { enabled: { find: true, create: true, update: true } },
          translations: { enabled: { find: true, create: true, update: true } },
          // The one place delete is offered: a redirect is small and made again in a moment
          redirects: {
            enabled: { find: true, create: true, update: true, delete: true },
            description:
              "Send an old address to a new one. `from` is the old path from the shop's root (e.g. /old-page). `to.type` is 'reference' (with `to.reference`: { relationTo: 'pages' | 'products' | 'collections' | 'posts', value: id }) or 'custom' (with `to.url`: a path like /new-page or a full address). `type` is '301' (permanent, the default) or '302' (for a short while). The shop follows it within a minute.",
          },
          "email-templates": { enabled: { find: true, update: true } },
          // Commerce
          orders: { enabled: { find: true, update: true } },
          customers: { enabled: { find: true, update: true } },
          coupons: { enabled: { find: true, create: true, update: true } },
          "cart-rules": { enabled: { find: true, create: true, update: true } },
          shipping: { enabled: { find: true, create: true, update: true } },
          currency: { enabled: { find: true, update: true } },
          country: { enabled: { find: true, update: true } },
          "tax-rate": { enabled: { find: true, create: true, update: true } },
          "sales-channel": { enabled: { find: true } },
          // The theme's own collections
          ...Object.fromEntries(themeCollections.map((slug) => [slug, { enabled: { find: true, create: true, update: true }, description: "Added by the theme" }])),
        }),
        globals: quiet({
          settings: { enabled: true },
          "ecommerce-settings": { enabled: true },
          header: { enabled: true },
          footer: { enabled: true },
          apps: { enabled: true, description: "Active apps (activeApps) and their settings (appSettings), e.g. loyalty" },
          ...Object.fromEntries(themeGlobals.map((slug) => [slug, { enabled: true, description: "Added by the theme" }])),
        }),
        mcp: {
          tools: [
            uploadMediaTool,
            updateLayoutTool(themeCollections),
            replaceTextTool,
            updateRowsTool(themeCollections, themeGlobals),
            // What the apps offer (e.g. CJ Dropshipping: search and import products)
            ...availableApps.flatMap((app) => (app.aiTools || []) as unknown as MCPTool[]),
          ],
        },
        })({ ...incoming, endpoints: [...(incoming.endpoints || []), uploadLinkEndpoint("put"), uploadLinkEndpoint("post")] });
      },
    ],
  })),
);
