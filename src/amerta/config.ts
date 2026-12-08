import { FixedToolbarFeature, HeadingFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import { BlocksField, Config } from "payload";
import { defaultLexical } from "@/amerta/fields/defaultLexical";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import { nodemailerAdapter } from "@payloadcms/email-nodemailer";
import { ar } from "@payloadcms/translations/languages/ar";
import { en } from "@payloadcms/translations/languages/en";
import { Media, storagePlugins } from "@/amerta/collections/Media";
import { Orders } from "@/amerta/collections/Orders";
import { Pages } from "@/amerta/collections/Pages";
import ProductsConfig from "@/amerta/collections/Products";
import Users from "@/amerta/collections/Users";
import { Menu } from "@/amerta/collections/Menu";
import { Settings } from "@/amerta/globals/Settings/Settings";
import { formBuilderPlugin } from "@payloadcms/plugin-form-builder";
import { nestedDocsPlugin } from "@payloadcms/plugin-nested-docs";
import { seoPlugin } from "@payloadcms/plugin-seo";
import { redirectsPlugin } from "@payloadcms/plugin-redirects";
import { revalidateRedirects } from "@/amerta/hooks/revalidate-redirects";
import BlogConfig from "@/amerta/collections/Blog";
import { GenerateDescription, GenerateImage, GenerateTitle, GenerateURL } from "@payloadcms/plugin-seo/dist/types";
import { type Field } from "payload";
import { Customers, CustomerGroups, CustomerTags } from "@/amerta/collections/Customers";
import { Currencies } from "@/amerta/collections/Currencies";
import { Countries } from "@/amerta/collections/Countries";
import { TaxRates } from "@/amerta/collections/TaxRates";
import { SalesChannel, Store } from "@/amerta/collections/Store";
import { Footer } from "@/amerta/theme/blocks/common/Footer/config";
import { Header } from "@/amerta/theme/blocks/common/Header/config";

import { generateIconsJson } from "@/amerta/fields/icon/generateIcons";
import { Cart } from "@/amerta/collections/Cart";
import { Wishlist } from "@/amerta/collections/Wishlist";
import { CartRules } from "@/amerta/collections/CartRules";
import { Coupons } from "@/amerta/collections/Coupons";
import { Shipping } from "@/amerta/collections/Shipping";
import PaymentsConfig from "@/amerta/collections/Payment";
import { createStoreData, importBaseData } from "@/amerta/core/utilities/seed-data";
import { importWooProductsHandler } from "@/amerta/core/data/imports/import-woo-products";
import { importWpXmlHandler } from "@/amerta/core/data/imports/import-wp-xml";
import { DEFAULT_LOCALE, LOCALES } from "@/amerta/localization/locales";
import { Translations } from "@/amerta/collections/Translations";
import { searchHandler } from "@/amerta/core/utilities/search-handler";
import { adminSearchHandler } from "@/amerta/core/utilities/admin-search-handler";
import { EmailTemplates } from "@/amerta/collections/EmailTemplates";
import { EmailLogs } from "@/amerta/collections/EmailLogs";
import { dynamicTransport } from "@/amerta/utilities/emails/dynamicEmailTransport";
import { sendTestEmail } from "@/amerta/utilities/emails/sendTestEmail";
import { importMediaStock } from "@/amerta/utilities/media-stock/import";
import { searchMediaStock } from "@/amerta/utilities/media-stock/search";
import { afterError } from "@/amerta/hooks/after-error";
import { filterAvailableLocales } from "@/amerta/hooks/filter-available-locales";
import { authenticateOauth } from "@/amerta/auth/handlers/authenticate-oauth";
import { oauthCallback } from "@/amerta/auth/handlers/oauth-callback";
import { getEnabledAuthProviders } from "@/amerta/auth/handlers/get-enabled-providers";
import { getDashboardStats } from "@/amerta/stats/handlers/getDashboardStats";
import deepmerge from "deepmerge";
import { Page, Post, User } from "@/payload-types";
import { getAdminPath } from "@/amerta/utilities/getAdminURL";
import { checkRole } from "@/amerta/access/checkRole";
import { generateSitemapsHandler } from "@/amerta/globals/Settings/handlers/generateSitemaps";

import { importSampleDataHandler } from "@/amerta/core/data/imports/import-sample-data";
import { importShopifyDataHandler } from "@/amerta/core/data/imports/import-shopify-data";
import { importPagesHandler } from "@/amerta/core/data/imports/import-sample-pages";
import { importBlogsHandler } from "@/amerta/core/data/imports/import-sample-blogs";
import { withGuard } from "@/amerta/utilities/withGuard";
import { Integrations } from "@/amerta/globals/Integrations";
import { EcommerceSettings } from "@/amerta/globals/EcommerceSettings";
import { AppSettings } from "./apps/globals";
import { availableApps } from "./apps";
import themeExtension from "@/amerta/theme/extend";

const generateDescription: GenerateDescription<Post | Page> = async ({ doc, req }) => {
  const settings = await req.payload.findGlobal({
    slug: "settings",
  });

  try {
    if (doc?.meta?.description) {
      return doc.meta.description;
    }
    if ("isFrontPage" in doc && doc.isFrontPage) {
      return settings?.siteDescription || "";
    }

    return settings?.defaultSeoDescription || settings?.siteDescription || "";
  } catch (error) {
    console.error("Error generating description:", error);
    return settings?.siteDescription || "";
  }
};

const generateImage: GenerateImage<Post | Page> = async ({ doc, req }) => {
  const settings = await req.payload.findGlobal({
    slug: "settings",
  });

  try {
    if (doc?.meta?.image) {
      return doc.meta.image;
    }

    return settings?.defaultSeoImage || "";
  } catch (error) {
    console.error("Error generating SEO image:", error);
    return settings?.defaultSeoImage || "";
  }
};
const generateTitle: GenerateTitle<Post | Page> = async ({ doc, req }) => {
  const settings = await req.payload.findGlobal({
    slug: "settings",
  });

  const siteTitle = settings?.siteTitle || "";
  const titleTemplate = settings?.seoTitleTemplate || "%s | {siteName}";
  try {
    if (doc?.meta?.title) {
      return titleTemplate.replace("%s", doc.meta.title).replace("{siteName}", siteTitle);
    }

    if (doc?.title) {
      return titleTemplate.replace("%s", doc.title).replace("{siteName}", siteTitle);
    }

    return settings?.defaultSeoTitle || siteTitle;
  } catch (error) {
    console.error("Error generating title:", error);
    return siteTitle;
  }
};

const generateURL: GenerateURL<Post | Page> = ({ doc }) => {
  const url = getServerSideURL();
  return doc?.slug ? `${url}/${doc.slug}` : url;
};

const arrayMerge = (destinationArray: any[], sourceArray: any[]) => {
  return [...destinationArray, ...sourceArray];
};

const isPlainObject = (item: any) => {
  if (Array.isArray(item)) return true;
  return (
    item && typeof item === "object" && item.constructor === Object && !item.$$typeof // Protect React Components
  );
};


/** An address as the redirects compare it: the path only, from the root, without a closing slash, in small letters. */
export const redirectPath = (address: string): string => {
  let path = String(address || "").trim();
  try {
    if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  } catch {
    return "";
  }
  path = path.split(/[?#]/)[0] || "";
  try {
    path = decodeURI(path);
  } catch {
    /* kept as written */
  }
  path = ("/" + path.replace(/^\/+/, "")).replace(/\/+$/, "") || "/";
  return path.toLowerCase();
};

export function withAmerta(config: Config): Config {
  const UserCollectionOverrides = config.collections?.find((col) => col.slug === Users.slug);
  let FinalUsersCollection = Users;
  if (UserCollectionOverrides) {
    FinalUsersCollection = deepmerge(Users, UserCollectionOverrides, {
      arrayMerge,
      isMergeableObject: isPlainObject,
    });
  }

  const adminPath = getAdminPath();
  const { onInit: configOnInit, ...configWithoutOnInit } = config;

  // The admin's screens are in the site's chosen language (`languages` in src/theme/extend.ts, read by next.config.js), whatever
  // the browser asks for, so a shop can be run in English while its storefront is Arabic first, or the other way
  const adminLanguages = { en, ar };
  const adminLanguage = (process.env.ADMIN_LANGUAGE && process.env.ADMIN_LANGUAGE in adminLanguages ? process.env.ADMIN_LANGUAGE : "en") as keyof typeof adminLanguages;

  const amertaConfig: Omit<Config, "secret" | "db"> = {
    i18n: {
      fallbackLanguage: adminLanguage,
      supportedLanguages: { [adminLanguage]: adminLanguages[adminLanguage] },
    },
    admin: {
      // The admin's pages name Amerta, never what it is built with: Payload's own title, description, icons and
      // generated share picture are replaced
      meta: {
        titleSuffix: "- Amerta",
        description: "The shop's admin",
        defaultOGImageType: "off",
        openGraph: { siteName: "Amerta", title: "Amerta", description: "The shop's admin" },
        icons: [
          {
            rel: "icon",
            type: "image/svg+xml",
            // Amerta's mark, as on amerta.io; its dark parts turn white on a dark browser tab
            url:
              "data:image/svg+xml," +
              encodeURIComponent(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88"><style>.k{fill:#000}@media (prefers-color-scheme:dark){.k{fill:#fff}}</style><g transform="translate(0 11.5)"><path class="k" d="M30.89 47.01 47.39.02H64.8L87.78 65.5H72.79L62.5 33.63c-1.27-4.17-2.57-8.48-3.89-12.93-1.33-4.45-2.77-9.49-4.32-15.13H58c-1.59 5.64-3.05 10.68-4.4 15.13-1.34 4.45-2.67 8.76-3.98 12.93L39 65.5 30.89 47.01Zm8.11 4.23V40.41h34.21v10.83H39Z"/><polygon fill="#0891B2" points="39 0 24.5 0 6.45 47.53 13.5 65.5 28.5 65.5 21 47.5"/><circle class="k" cx="10" cy="46.5" r="10"/></g></svg>',
              ),
          },
        ],
      },
      avatar: {
        Component: "@/amerta/theme/components/Avatar#AdminAvatar",
      },
      components: {
        beforeNavLinks: ["@/amerta/components/DashboardLink"],
        // The quick search's button, in the header beside the language
        actions: ["@/amerta/components/AdminSearch#VisitStoreButton", "@/amerta/components/AdminSearch#SetupButton", "@/amerta/components/AdminSearch#AdminSearchButton"],
        beforeLogin: ["@/amerta/components/BeforeLogin"],
        graphics: {
          Logo: "@/amerta/theme/admin/Logo#Logo",
          Icon: "@/amerta/theme/admin/Icon#Icon",
        },
        afterNavLinks: ["@/amerta/apps/components/AppLinks#AppLinks", "@/amerta/components/Imports/index", "@/amerta/components/Branding/AmertaBranding#AmertaBranding"],
        views: {
          dashboard: {
            path: "/",
            Component: "@/amerta/components/Dashboard",
          },
          list: {
            path: "/versions",
            Component: "@/amerta/components/Versions/Pages/PageVersions#PageVersions",
          },
          CustomImportPage: {
            Component: "@/amerta/components/Imports/ImportView#ImportView",
            path: "/import-wp",
            meta: { title: "Import from WordPress", description: "Bring in posts, pages and products from a WordPress export" },
          },
          CustomSampleDataPage: {
            Component: "@/amerta/components/Imports/ImportSampleData#ImportSampleData",
            path: "/import-sample-data",
            meta: { title: "Import sample data", description: "Fill the store with sample products and pages" },
          },
          CustomShopifyDataPage: {
            Component: "@/amerta/components/Imports/ImportShopifyData#ImportShopifyData",
            path: "/import-shopify-data",
            meta: { title: "Import from Shopify", description: "Bring in products from a Shopify store" },
          },
          GoogleMerchantSettingsPage: {
            Component: "@/amerta/apps/google-merchant/components/SettingsView#SettingsView",
            path: "/google-merchant-settings",
            meta: { title: "Google Merchant settings", description: "Connect the store to Google Merchant Center" },
          },
        },
        // The quick search (⌘K); what it finds comes from the config itself, see admin-search-handler.ts
        providers: ["@/amerta/components/AdminSearch#AdminSearchProvider", "@/amerta/components/Onboarding/OnboardingClient#OnboardingGate"],
      },
    },
    hooks: {
      afterError: [afterError],
    },
    editor: defaultLexical,
    serverURL: getServerSideURL(),
    globals: [EcommerceSettings, Settings, Header, Footer, Integrations, AppSettings],
    collections: [
      ...ProductsConfig,
      Pages,
      ...BlogConfig,
      Translations,
      Store,
      SalesChannel,
      Orders,
      Customers,
      CustomerGroups,
      CustomerTags,
      FinalUsersCollection,
      Menu,
      Media,
      Currencies,
      Countries,
      TaxRates,
      Shipping,
      ...PaymentsConfig,
      Cart,
      CartRules,
      Wishlist,
      Coupons,
      EmailTemplates,
      EmailLogs,
    ],
    email: nodemailerAdapter({
      defaultFromAddress: process.env.EMAIL_FROM || "",
      defaultFromName: process.env.EMAIL_APP_NAME || "",
      transport: dynamicTransport,
    }),
    localization: {
      defaultLocale: DEFAULT_LOCALE,
      locales: LOCALES as any,
      filterAvailableLocales: filterAvailableLocales,
    },
    plugins: [
      // Uploaded files go to an S3-compatible bucket when one is configured; otherwise they stay on this server
      ...storagePlugins(),
      nestedDocsPlugin({
        collections: ["categories", "collections"],
        generateURL: (docs: Array<Record<string, unknown>>) => docs.reduce((url, doc) => `${url}/${doc.slug || ""}`, "") as any,
      }),
      // Old addresses sent on to new ones; the storefront follows them before it shows any page (see src/proxy.ts)
      redirectsPlugin({
        collections: ["pages", "products", "collections", "posts"],
        redirectTypes: ["301", "302"],
        redirectTypeFieldOverride: { defaultValue: "301", admin: { description: "301 for a move that stays; 302 for a short while." } },
        overrides: {
          admin: {
            group: "Settings",
            description: "Send visitors of an old address to a new one: a page, product, collection or post, or any address. The old address is written from the shop's root, like /old-page.",
          },
          access: {
            read: ({ req: { user } }) => user?.collection === "users",
            create: ({ req: { user } }) => user?.collection === "users",
            update: ({ req: { user } }) => user?.collection === "users",
            delete: ({ req: { user } }) => user?.collection === "users",
          },
          hooks: {
            beforeValidate: [
              ({ data }) => (data && typeof data.from === "string" ? { ...data, from: redirectPath(data.from) || data.from } : data),
            ],
            afterChange: [revalidateRedirects],
            afterDelete: [revalidateRedirects as any],
          },
          endpoints: [
            {
              // The storefront's table of redirects: old path -> where to and how. Public, as visiting the old address shows the same.
              path: "/table",
              method: "get",
              handler: async (req) => {
                const { docs } = await req.payload.find({ collection: "redirects" as any, limit: 5000, depth: 1, pagination: false, overrideAccess: true, req });
                const paths: Record<string, (slug: string, doc?: any) => string> = {
                  pages: (slug, doc) => (doc?.isFrontPage ? "/" : `/${slug}`),
                  products: (slug) => `/product/${slug}`,
                  collections: (slug) => `/collections/${slug}`,
                  posts: (slug) => `/blog/article/${slug}`,
                };
                const table: Record<string, { to: string; permanent: boolean }> = {};
                for (const entry of docs as any[]) {
                  const from = redirectPath(entry.from || "");
                  const reference = entry.to?.reference;
                  const to =
                    entry.to?.type === "custom"
                      ? String(entry.to?.url || "").trim()
                      : reference?.value && typeof reference.value === "object" && reference.value.slug && paths[reference.relationTo]
                        ? paths[reference.relationTo]!(reference.value.slug, reference.value)
                        : "";
                  if (from && to && redirectPath(to) !== from) table[from] = { to, permanent: entry.type !== "302" };
                }
                return Response.json(table, { headers: { "Cache-Control": "no-store" } });
              },
            },
          ],
        },
      }),
      seoPlugin({
        generateImage,
        generateDescription,
        generateTitle,
        generateURL,
        tabbedUI: true,
      }),
      formBuilderPlugin({
        fields: {
          payment: false,
        },
        formSubmissionOverrides: {
          admin: {
            group: "Content",
            components: { views: { list: { actions: ["@/amerta/components/FormSubmissions/ExportButton#ExportSubmissionsButton"] } } },
          },
          endpoints: [
            {
              // The submissions the list shows (same filters), as a CSV file: one column per form field
              path: "/export",
              method: "get",
              handler: withGuard(async (req) => {
                if (!req.user || !checkRole(["admin"], req.user as User)) return Response.json({ error: "Unauthorized" }, { status: 401 });
                const where = ((req.query as any)?.where || {}) as any;
                const found = await req.payload.find({ collection: "form-submissions", where, pagination: false, depth: 1, sort: "-createdAt", req, overrideAccess: false });
                const columns: string[] = [];
                for (const doc of found.docs as any[]) for (const item of doc.submissionData || []) if (item?.field && !columns.includes(item.field)) columns.push(item.field);
                // Quoted, and a value a spreadsheet would run as a formula is kept as text
                const cell = (value: unknown) => {
                  let text = value === null || value === undefined ? "" : String(value);
                  if (/^[=+\-@\t\r]/.test(text) && !/^[+-][\d\s().-]*$/.test(text)) text = "'" + text; // phone numbers stay as they are
                  return `"${text.replace(/"/g, '""')}"`;
                };
                const rows = [["Submitted", "Form", ...columns].map(cell).join(",")];
                for (const doc of found.docs as any[]) {
                  const values = Object.fromEntries((doc.submissionData || []).map((item: any) => [item?.field, item?.value]));
                  rows.push([doc.createdAt, typeof doc.form === "object" ? doc.form?.title : doc.form, ...columns.map((column) => values[column])].map(cell).join(","));
                }
                const day = new Date().toISOString().slice(0, 10);
                return new Response("\uFEFF" + rows.join("\r\n"), {
                  headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="form-submissions-${day}.csv"`, "Cache-Control": "no-store" },
                });
              }),
            },
          ],
        },
        formOverrides: {
          admin: {
            group: "Settings",
          },
          fields: ({ defaultFields }: { defaultFields: Field[] }) => {
            return defaultFields.map((field) => {
              if ("name" in field && field.name === "fields") {
                const blocks = (field as BlocksField).blocks.map((block) => {
                  if (block.slug == "country") {
                    return {
                      ...block,
                      slug: "country_field",
                    };
                  }

                  if (["text", "email", "tel", "url"].includes(block.slug)) {
                    block.fields.push({ name: "placeholder", type: "text", localized: true, label: "Placeholder" });
                  }
                  return block;
                });

                return {
                  ...field,
                  blocks: blocks,
                };
              }
              if ("name" in field && field.name === "confirmationMessage") {
                return {
                  ...field,
                  localized: true,
                  editor: lexicalEditor({
                    features: ({ rootFeatures }) => {
                      return [...rootFeatures, FixedToolbarFeature(), HeadingFeature({ enabledHeadingSizes: ["h1", "h2", "h3", "h4"] })];
                    },
                  }),
                };
              }

              return field;
            });
          },
        },
      }),
    ],
    onInit: async (payload) => {
      try {
        const stores = await payload.find({
          collection: "store",
          limit: 1,
        });
        if (stores.totalDocs > 0) {
          return;
        }

        console.log("✓ Amerta initialization started.");
        const { logs, error } = await importBaseData(payload);
        if (error) {
          console.error("Error importing base data on init:", error);
        } else {
          (logs || []).forEach((log) => console.log(log));
        }

        const { logs: storeLogs, error: storeError } = await createStoreData(payload, "USD");
        if (storeError) {
          console.error("Error creating store data on init:", storeError);
        } else {
          (storeLogs || []).forEach((log) => console.log(log));
        }
      } catch (error) {
        console.error("Error during onInit data seeding:", error);
      }

      console.log("✓ Amerta initialization complete.");
      if (configOnInit) {
        await configOnInit(payload);
      }
    },
    endpoints: [
      {
        path: "/fields/icons",
        method: "get",
        handler: withGuard(async () => {
          try {
            const icons = await generateIconsJson();
            return Response.json(icons || []);
          } catch (error) {
            console.error("Error generating icons:", error);
            return Response.json({ error: "Internal server error" }, { status: 500 });
          }
        }),
      },
      {
        path: `/${adminPath}/media-stock/search`,
        method: "get",
        handler: withGuard(searchMediaStock),
      },
      {
        path: `/${adminPath}/media-stock/import`,
        method: "post",
        handler: withGuard(importMediaStock),
      },
      {
        path: `/${adminPath}/setup/import`,
        method: "post",
        handler: withGuard(async (req) => {
          if (!req.user || !checkRole(["admin"], req.user as User)) return Response.json({ error: "Unauthorized" }, { status: 401 });
          const result = await importBaseData(req.payload);
          return Response.json(result);
        }),
      },
      {
        path: `/${adminPath}/setup/currencies`,
        method: "get",
        handler: withGuard(async (req) => {
          const currencies = await req.payload.find({
            collection: "currency",
            limit: 300,
            sort: "code",
          });
          return Response.json({ docs: currencies.docs });
        }),
      },
      {
        path: `/${adminPath}/setup/store`,
        method: "post",
        handler: withGuard(async (req) => {
          const { currency } = await req.json!();
          const result = await createStoreData(req.payload, currency);
          return Response.json(result);
        }),
      },
      {
        path: `/${adminPath}/setup-status`,
        method: "get",
        handler: withGuard(async (req) => {
          const store = await req.payload.find({ collection: "store", limit: 1 });
          return Response.json({ isSetup: store.totalDocs > 0 });
        }),
      },
      {
        path: `/${adminPath}/import-woo-products`,
        method: "post",
        handler: withGuard(importWooProductsHandler),
      },
      {
        path: `/${adminPath}/import-wp-xml`,
        method: "post",
        handler: withGuard(importWpXmlHandler),
      },
      {
        path: `/${adminPath}/import-sample-data`,
        method: "post",
        handler: withGuard(importSampleDataHandler),
      },
      {
        path: `/${adminPath}/import-shopify-data`,
        method: "post",
        handler: withGuard(importShopifyDataHandler),
      },
      {
        path: `/${adminPath}/import-pages`,
        method: "post",
        handler: withGuard(importPagesHandler),
      },
      {
        path: `/${adminPath}/import-blogs`,
        method: "post",
        handler: withGuard(importBlogsHandler),
      },
      {
        path: "/live-search",
        method: "get",
        handler: searchHandler,
      },
      {
        // The admin's quick search (⌘K): signed-in admin users only
        path: "/admin-search",
        method: "get",
        handler: adminSearchHandler,
      },
      {
        path: `/${adminPath}/send-test-email`,
        method: "post",
        handler: withGuard(sendTestEmail),
      },
      {
        path: "/auth/:provider/:locale/authenticate",
        method: "post",
        handler: authenticateOauth,
      },
      {
        path: "/auth/:provider/callback",
        method: "get",
        handler: oauthCallback,
      },
      {
        path: "/auth/providers",
        method: "get",
        handler: getEnabledAuthProviders,
      },
      {
        path: "/stats/dashboard",
        method: "get",
        handler: withGuard(getDashboardStats),
      },
      {
        path: `/${adminPath}/settings/generate-sitemaps`,
        method: "post",
        handler: withGuard(generateSitemapsHandler),
      },
      {
        path: "/404",
        method: "get",
        handler: () => {
          return new Response(null, { status: 404 });
        },
      },
    ],
    experimental: {
      localizeStatus: true,
    },
  };

  // Warn about duplicate collection slugs and return unique ones only
  const amertaCollectionSlugs = new Set(amertaConfig.collections?.map((col: any) => col.slug) || []);

  const filteredConfigCollections = (config.collections || []).filter((col: any) => {
    if (col.slug && amertaCollectionSlugs.has(col.slug) && col.slug !== FinalUsersCollection.slug) {
      console.warn(`\x1b[33mDuplicate collection slug detected: "${col.slug}" - removing from config to avoid conflicts\x1b[0m`);
      return false;
    }
    return col.slug !== FinalUsersCollection.slug;
  });

  const mergedConfig = {
    ...configWithoutOnInit,
    collections: filteredConfigCollections,
  };

  if (!config.admin?.user) {
    mergedConfig.admin = {
      ...(mergedConfig.admin || {}),
      user: FinalUsersCollection.slug,
    };
  }

  let finalConfig = deepmerge(amertaConfig, mergedConfig, { arrayMerge, isMergeableObject: isPlainObject }) as Config;

  // The theme's own collections and globals (src/theme/extend.ts). They are added, never put in place of
  // something that exists, and are marked so the AI tools can offer them.
  const NAME = /^[a-z][a-z0-9-]{1,39}$/;
  const added = <T extends { slug: string; custom?: Record<string, unknown> }>(kind: string, wanted: T[] | undefined, existing: { slug: string }[]): T[] => {
    const taken = new Set(existing.map((entry) => entry.slug));
    return (wanted || []).filter((entry) => {
      const fine = typeof entry?.slug === "string" && NAME.test(entry.slug) && !entry.slug.startsWith("payload-") && !taken.has(entry.slug);
      if (!fine) console.warn(`\x1b[33mTheme ${kind} "${entry?.slug}" is left out: the name is taken, reserved, or not lowercase letters, digits and dashes\x1b[0m`);
      else taken.add(entry.slug);
      return fine;
    }).map((entry) => ({ ...entry, custom: { ...entry.custom, fromTheme: true } }));
  };
  finalConfig = {
    ...finalConfig,
    collections: [...(finalConfig.collections || []), ...added("collection", themeExtension.collections, finalConfig.collections || [])],
    globals: [...(finalConfig.globals || []), ...added("global", themeExtension.globals, finalConfig.globals || [])],
  };

  for (const app of availableApps) {
    if (app.extendConfig) {
      finalConfig = app.extendConfig(finalConfig);
    }
  }

  return finalConfig;
}
