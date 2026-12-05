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
 *
 * Languages: `languages: { default: "ar", admin: "en" }` makes Arabic the language served at the shop's address
 * (English and the others under /en and so on) and keeps the admin's screens in English. Both are fixed when the
 * shop is compiled, so write them as plain quoted values; without them both are English. Which languages are
 * turned on is chosen in the admin, under Settings, Localization; the main language is always on.
 */
export type ThemeExtension = {
  collections?: CollectionConfig[];
  globals?: GlobalConfig[];
  languages?: {
    /** The language served without a prefix, like "ar" */
    default?: string;
    /** The language of the admin's screens: "en" or "ar" */
    admin?: "en" | "ar";
  };
};

const extension: ThemeExtension = {};

export default extension;
