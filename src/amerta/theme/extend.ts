import type { CollectionConfig, GlobalConfig } from "payload";

/**
 * What a theme adds to the shop's admin beyond pages and blocks: its own collections (a list of things to
 * manage, like recipes or stockists) and its own globals (one settings page, like a size guide).
 *
 * A theme brings its own `extend.ts`; it is used in place of this empty one. Example:
 *
 *   const extension: ThemeExtension = {
 *     collections: [
 *       { slug: "recipes", access: { read: () => true }, admin: { useAsTitle: "title" }, fields: [{ name: "title", type: "text", required: true, localized: true }] },
 *     ],
 *   };
 *   export default extension;
 *
 * Rules:
 * - A name Amerta or the site already uses, or one starting with "payload-", is left out with a warning:
 *   a theme adds to the shop, it does not replace parts of it.
 * - Without `access`, only signed-in admin users can read a collection. Give `read: () => true` to what the
 *   storefront shows.
 * - Each addition also appears in the shop's AI tools (find, create, update; never delete). Set
 *   `custom: { ai: false }` on one to keep it out.
 */
export type ThemeExtension = {
  collections?: CollectionConfig[];
  globals?: GlobalConfig[];
};

const extension: ThemeExtension = {};

export default extension;
