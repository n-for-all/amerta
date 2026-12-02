import type { Endpoint, PayloadRequest } from "payload";
import { z } from "zod/v3"; // the MCP plugin expects zod v3 schemas
import { AmertaAiTool, AmertaApp } from "../types";
import { getActiveApps } from "@/amerta/core/utilities/get-active-apps";
import { getAppSettings } from "@/amerta/core/utilities/get-app-settings";
import { CJClient } from "./services/cjClient";
import { CJImporter } from "./services/cjImporter";
import { CJ_REPLACE_FIELDS, CJReplaceField, CJSettings } from "./types";
import { connectAuthEndpoint } from "./endpoints/connectAuth";
import { searchProductsEndpoint } from "./endpoints/searchProducts";
import { productDetailsEndpoint } from "./endpoints/productDetails";
import { importProductEndpoint } from "./endpoints/importProduct";
import { getCategoriesEndpoint } from "./endpoints/getCategories";
import { calculateShippingEndpoint } from "./endpoints/calculateShipping";
import { importedProductsEndpoint } from "./endpoints/importedProducts";
import { cjOrderEndpoints } from "./endpoints/orders";

const SLUG = "cj-dropshipping";
const say = (value: unknown) => ({ content: [{ type: "text" as const, text: typeof value === "string" ? value : JSON.stringify(value) }] });
const cjSettings = async () => ((await getAppSettings(SLUG)) || {}) as CJSettings;

/**
 * Runs one of the app's admin endpoints for an AI tool, so the tool and the admin page give the same answer
 * (prices after markup, shipping rules, what is already in the shop). The endpoints are for signed-in admins;
 * here the AI key's own switch for the tool, which the MCP plugin checks, is the permission, as with the
 * other custom tools.
 */
const viaEndpoint = async (endpoint: Endpoint, req: PayloadRequest, input: { query?: Record<string, unknown>; body?: Record<string, unknown> }) => {
  const url = new URL("http://localhost/api" + endpoint.path);
  for (const [key, value] of Object.entries(input.query || {})) if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  const asAdmin = { payload: req.payload, i18n: req.i18n, t: req.t, locale: req.locale, context: {}, user: { id: "ai-tools", collection: "users", roles: ["admin"] }, url: url.toString(), body: input.body, json: async () => input.body || {} };
  const response = await endpoint.handler(asAdmin as unknown as PayloadRequest);
  const data: any = await response.json().catch(() => ({}));
  if (!response.ok || data?.error) throw new Error(data?.error || data?.message || `the shop answered ${response.status}`);
  return data;
};

/** Why the tools cannot work yet, in words the AI can act on (null = ready). */
const notReady = async (needs: "nothing" | "active" | "connected"): Promise<string | null> => {
  if (needs === "nothing") return null;
  if (!(await getActiveApps()).includes(SLUG)) return 'The CJ Dropshipping app is not switched on in this shop. Switch it on in the admin under Apps (or add "cj-dropshipping" to `activeApps` with the updateApps tool), then call cjStatus.';
  if (needs === "connected" && !(await cjSettings()).apiKey) return "CJ Dropshipping is not connected yet. The shop's owner connects it in the admin (CJ Dropshipping, Settings), or call cjConnect with the CJ account's email and API key.";
  return null;
};

const cjTool = (name: string, needs: "nothing" | "active" | "connected", description: string, parameters: Record<string, unknown>, run: (args: any, req: PayloadRequest) => Promise<unknown>): AmertaAiTool => ({
  name,
  description,
  parameters,
  handler: async (args, req) => {
    try {
      const problem = await notReady(needs);
      return say(problem || (await run(args || {}, req)));
    } catch (err: any) {
      return say(`${name} failed: ${err?.message || String(err)}`);
    }
  },
});

const plainText = (html: unknown, most: number) => {
  const text = String(html || "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  return text.length > most ? text.slice(0, most) + "…" : text;
};

/** The shop's AI tools for CJ Dropshipping. The saved API key and access token are never part of an answer. */
const cjAiTools: AmertaAiTool[] = [
  cjTool("cjStatus", "nothing", "CJ Dropshipping: whether the app is switched on and connected in this shop, whether the connection works right now (with the CJ wallet balance), and the pricing rules used when importing. Call it first. The API key is never returned and the account's email is shortened.", {}, async () => {
    const active = (await getActiveApps()).includes(SLUG);
    const settings = await cjSettings();
    const connected = Boolean(settings.apiKey);
    const status: Record<string, unknown> = { active, connected, account: settings.email ? settings.email.replace(/^(.{2})[^@]*/, "$1…") : null };
    if (active && connected) {
      try {
        status.balanceUSD = await CJClient.getBalance();
        status.working = true;
      } catch (err: any) {
        status.working = false;
        status.problem = err?.message || String(err);
      }
    }
    status.importSettings = {
      markupType: settings.markupType || "multiplier",
      markupValue: settings.markupValue ?? null,
      roundTo99: Boolean(settings.roundTo99),
      autoPublish: Boolean(settings.autoPublish),
      defaultStock: settings.defaultStock ?? null,
      defaultShippingCountry: settings.defaultShippingCountry || null,
      categoryMappingMode: settings.categoryMappingMode || "auto_create",
      shippingRules: (settings.shippingImportRules || []).filter((rule) => rule.enabled).map((rule) => ({ name: rule.name, action: rule.action, bufferUSD: rule.bufferUSD ?? 0 })),
    };
    return status;
  }),
  cjTool(
    "cjConnect",
    "active",
    "CJ Dropshipping: connect the shop to a CJ account with the account's email and API key (CJ website: My CJ, Authorization, API). The key is checked with CJ, saved in the shop and never shown again. Only call it when the shop's owner gave you the key for this purpose.",
    { email: z.string().email().describe("The CJ account's email"), apiKey: z.string().min(8).describe("The CJ API key") },
    async ({ email, apiKey }: { email: string; apiKey: string }, req) => {
      const result = await viaEndpoint(connectAuthEndpoint, req, { body: { email, apiKey } });
      return { connected: true, tokenExpiryDate: result.tokenExpiryDate || null };
    },
  ),
  cjTool("cjCategories", "connected", "CJ Dropshipping: CJ's product categories (id and name), to narrow cjSearchProducts. Pass `search` to get only the categories whose name contains it.", { search: z.string().optional().describe("Part of a category name, e.g. coffee") }, async ({ search }: { search?: string }) => {
    const all = await CJClient.getCategories();
    const wanted = (search || "").trim().toLowerCase();
    const categories = wanted ? all.filter((category) => category.categoryName.toLowerCase().includes(wanted)) : all;
    return { total: categories.length, categories: categories.slice(0, 400) };
  }),
  cjTool(
    "cjSearchProducts",
    "connected",
    "CJ Dropshipping: search CJ's catalog. Each result has the CJ product id (`pid`), CJ's cost in USD, the price it would get in this shop after the shop's markup (`shopPrice`, in `currency`), whether a shipping rule blocks importing it, and `importedProductId` when it is already in the shop.",
    {
      keyword: z.string().optional().describe("What to look for, in English, e.g. pour over kettle"),
      categoryId: z.string().optional().describe("A CJ category id from cjCategories"),
      page: z.number().int().min(1).optional().describe("Page of results (default 1)"),
      pageSize: z.number().int().min(1).max(50).optional().describe("Results per page (default 20, at most 50)"),
      minCostUSD: z.number().optional().describe("Lowest CJ cost in USD"),
      maxCostUSD: z.number().optional().describe("Highest CJ cost in USD"),
      warehouseCountry: z.string().length(2).optional().describe("Only products stocked in this country's CJ warehouse, e.g. AE, US, CN"),
      minStock: z.number().int().optional().describe("Only products with at least this much warehouse stock"),
    },
    async (args: { keyword?: string; categoryId?: string; page?: number; pageSize?: number; minCostUSD?: number; maxCostUSD?: number; warehouseCountry?: string; minStock?: number }, req) => {
      const found = await viaEndpoint(searchProductsEndpoint, req, {
        query: { keyword: args.keyword, categoryId: args.categoryId, pageNum: args.page || 1, pageSize: args.pageSize || 20, startPrice: args.minCostUSD, endPrice: args.maxCostUSD, countryCode: args.warehouseCountry?.toUpperCase(), startWarehouseInventory: args.minStock },
      });
      return {
        total: found.total,
        page: found.pageNum,
        pageSize: found.pageSize,
        currency: found.currencyCode,
        products: (found.products || []).map((item: any) => ({
          pid: item.pid,
          name: item.productNameEn,
          sku: item.productSku,
          image: item.productImage,
          costUSD: Number(item.sellPrice) || item.sellPrice,
          shopPrice: item.calculatedRetailPrice,
          category: (item.categoryPath || []).map((level: any) => level.name).join(" > ") || item.categoryName || "",
          categoryId: item.categoryId || undefined,
          weightGrams: item.weightPending ? undefined : item.productWeight,
          importedProductId: item.importedProductId,
          importBlocked: item.importBlocked || undefined,
          importBlockedReason: item.importBlocked ? item.importBlockedReason : undefined,
        })),
      };
    },
  ),
  cjTool("cjProductDetails", "connected", "CJ Dropshipping: one CJ product in full, before importing it: description, pictures, weight, and every variant with its CJ cost in USD and the price it would get in this shop. `rule` tells whether the shop's shipping rules allow importing it.", { pid: z.string().describe("CJ product id, from cjSearchProducts") }, async ({ pid }: { pid: string }, req) => {
    const found = await viaEndpoint(productDetailsEndpoint, req, { query: { pid } });
    const product = found.product || {};
    const variants: any[] = product.variants || [];
    return {
      pid: product.pid,
      name: product.productNameEn || product.productName,
      sku: product.productSku,
      category: product.categoryName,
      weightGrams: product.productWeight,
      costUSD: product.sellPrice,
      currency: found.currencyCode,
      rule: found.ruleEval,
      description: plainText(product.description, 2000),
      images: (product.productImageSet || []).slice(0, 12),
      variantCount: variants.length,
      variants: variants.slice(0, 100).map((variant) => ({ vid: variant.vid, name: variant.variantNameEn || variant.variantName, sku: variant.variantSku, options: variant.variantKey, costUSD: variant.variantSellPrice, shopPrice: variant.calculatedRetailPrice, weightGrams: variant.variantWeight, stock: variant.inventory })),
    };
  }),
  cjTool(
    "cjShippingEstimate",
    "connected",
    "CJ Dropshipping: what CJ charges to ship a product (or one variant) to a country, per shipping method, cheapest first, with delivery time. Ships from the warehouses that hold stock unless `fromCountry` is given.",
    {
      pid: z.string().optional().describe("CJ product id (or pass vid)"),
      vid: z.string().optional().describe("CJ variant id, from cjProductDetails"),
      countryCode: z.string().length(2).optional().describe("Destination country, e.g. AE (default: the shop's CJ default shipping country, else US)"),
      fromCountry: z.string().length(2).optional().describe("Warehouse country to ship from, e.g. CN"),
      quantity: z.number().int().min(1).optional().describe("How many (default 1)"),
    },
    async (args: { pid?: string; vid?: string; countryCode?: string; fromCountry?: string; quantity?: number }, req) => {
      if (!args.pid && !args.vid) throw new Error("pass pid or vid");
      const countryCode = (args.countryCode || (await cjSettings()).defaultShippingCountry || "US").toUpperCase();
      // CJ prices freight per variant; with only a product id, its first variant stands for the product
      const vid = args.vid || (args.pid ? (await CJClient.getProductDetails(args.pid)).variants?.[0]?.vid : undefined);
      const found = await viaEndpoint(calculateShippingEndpoint, req, { body: { pid: args.pid, vid, countryCode, startCountryCode: args.fromCountry?.toUpperCase(), quantity: args.quantity || 1 } });
      return { countryCode: found.countryCode, vid, shipsFrom: found.stockOrigins, options: found.options, problems: found.originErrors };
    },
  ),
  cjTool(
    "cjImportProduct",
    "connected",
    "CJ Dropshipping: import one CJ product into the shop as a product, with its pictures, description, variants, stock and prices from the shop's CJ pricing rules. It takes up to a few minutes because the pictures are copied. A product that is already in the shop is only changed in the parts named in `replace`, and refused without it. Returns the shop's product id; use the product tools to edit it afterwards.",
    {
      pid: z.string().describe("CJ product id, from cjSearchProducts"),
      title: z.string().optional().describe("The product's title in the shop (default: CJ's name)"),
      price: z.number().positive().optional().describe("The shop price, in the shop's currency, in place of the calculated one"),
      collectionId: z.string().optional().describe("Id of the shop collection to put it in (default: by the shop's CJ category settings)"),
      publish: z.boolean().optional().describe("true = published, false = draft (default: the shop's CJ auto-publish setting)"),
      variantIds: z.array(z.string()).optional().describe("Only import these CJ variants (vid); default: all"),
      ignoreRules: z.boolean().optional().describe("true = import even when a shipping rule of the shop blocks it. Only when the shop's owner asked for it."),
      replace: z.array(z.enum(CJ_REPLACE_FIELDS.map((field) => field.value) as [CJReplaceField, ...CJReplaceField[]])).optional().describe("For a product already in the shop: the parts to take again from CJ"),
    },
    async (args: { pid: string; title?: string; price?: number; collectionId?: string; publish?: boolean; variantIds?: string[]; ignoreRules?: boolean; replace?: CJReplaceField[] }, req) => {
      const result = await CJImporter.importProduct(req.payload, {
        pid: args.pid,
        customTitle: args.title,
        customPrice: args.price,
        collectionId: args.collectionId,
        publishStatus: args.publish === undefined ? undefined : args.publish ? "published" : "draft",
        selectedVariantVids: args.variantIds?.length ? args.variantIds : undefined,
        ignoreRules: args.ignoreRules === true,
        replaceFields: args.replace?.length ? args.replace : undefined,
      });
      return { success: result.success, productId: result.productId, message: result.message };
    },
  ),
  cjTool(
    "cjImportedProducts",
    "active",
    "CJ Dropshipping: the shop's products that came from CJ, newest first, with their shop product id, CJ product id, price and whether they are published.",
    { query: z.string().optional().describe("Part of a title or SKU"), page: z.number().int().min(1).optional(), limit: z.number().int().min(1).max(100).optional().describe("Per page (default 25)") },
    async (args: { query?: string; page?: number; limit?: number }, req) => {
      const found = await viaEndpoint(importedProductsEndpoint, req, { query: { query: args.query, page: args.page || 1, limit: args.limit || 25 } });
      return {
        total: found.totalDocs,
        page: found.page,
        totalPages: found.totalPages,
        products: (found.docs || []).map((doc: any) => ({ id: doc.id, title: doc.title, slug: doc.slug, sku: doc.sku, cjProductId: doc.cjProductId, price: doc.price, status: doc._status, variants: Array.isArray(doc.variants) ? doc.variants.length : 0 })),
      };
    },
  ),
];

export const cjDropshippingApp: AmertaApp = {
  name: "CJ Dropshipping",
  slug: "cj-dropshipping",
  description: "Find, source, and import winning products directly from CJ Dropshipping into your store.",
  version: "1.0.0",
  adminNavigation: {
    label: "CJ Dropshipping",
    path: "/admin/cj-dropshipping-settings",
  },
  aiTools: cjAiTools,
  extendConfig: (config) => {
    // Products remember their CJ product id, orders keep the CJ order state and show the
    // "Send to CJ" panel (it renders nothing on orders without CJ products).
    const collections = (config.collections || []).map((collection) => {
      if (collection.slug === "products") {
        return {
          ...collection,
          fields: [
            ...collection.fields,
            {
              name: "cjProductId",
              type: "text",
              index: true,
              label: "CJ Product ID",
              admin: { position: "sidebar", readOnly: true, description: "Dropshipped from CJ Dropshipping", condition: (data: any) => Boolean(data?.cjProductId) },
            },
          ],
        } as typeof collection;
      }
      if (collection.slug === "collections") {
        return {
          ...collection,
          fields: [
            ...collection.fields,
            {
              name: "cjCategories",
              type: "textarea",
              label: "CJ categories",
              admin: {
                position: "sidebar",
                description:
                  "CJ categories that import into this collection, one per line (e.g. Bags & Shoes). Everything under them lands here instead of creating new collections.",
              },
            },
          ],
        } as typeof collection;
      }
      if (collection.slug === "orders") {
        return {
          ...collection,
          fields: [
            ...collection.fields,
            {
              name: "cjDropshippingPanel",
              type: "ui",
              admin: {
                position: "sidebar",
                components: { Field: "@/amerta/apps/cj-dropshipping/components/OrderPanel#CJOrderPanel" },
              },
            },
            {
              name: "cjOrder",
              type: "json",
              // Not part of the admin form, so saving an order that was open during a CJ sync can't overwrite it
              admin: { disabled: true },
            },
          ],
        } as typeof collection;
      }
      return collection;
    });

    return {
      ...config,
      collections,
      admin: {
        ...(config.admin || {}),
        components: {
          ...(config.admin?.components || {}),
          views: {
            ...(config.admin?.components?.views || {}),
            CJDropshippingSettingsPage: {
              Component: "@/amerta/apps/cj-dropshipping/components/SettingsView#SettingsView",
              path: "/cj-dropshipping-settings",
            },
          },
        },
      },
      endpoints: [
        ...(config.endpoints || []),
        connectAuthEndpoint,
        searchProductsEndpoint,
        productDetailsEndpoint,
        importProductEndpoint,
        getCategoriesEndpoint,
        calculateShippingEndpoint,
        importedProductsEndpoint,
        ...cjOrderEndpoints,
      ],
    };
  },
};
