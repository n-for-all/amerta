import configPromise from "@payload-config";
import { getPayload } from "payload";
import { DEFAULT_LOCALE, LOCALES, LocaleCode } from "@/amerta/localization/locales";
import { getURL, getServerSideURL } from "@/amerta/utilities/getURL";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";
import { getCurrentCurrency } from "@/amerta/core/utilities/get-current-currency";
import { getProductPricing } from "@/amerta/core/utilities/get-product-pricing";
import type { Product, ProductMedia, Settings } from "@/payload-types";

/**
 * What AI agents may read of the shop, for its public MCP (/mcp) and its ARD listing (/.well-known/ard.json):
 * the catalogue as a visitor sees it, and the shop's public details. Never customers, orders, carts, staff,
 * settings or keys, and nothing that changes anything. A shop turns it off in the admin: Settings, SEO,
 * "Let AI agents find and browse the shop".
 */

const MOST = 20;

export const agentsAllowed = async (): Promise<boolean> => {
  const payload = await getPayload({ config: configPromise });
  const settings = (await payload.findGlobal({ slug: "settings" as any, depth: 0 })) as Settings & { agentDiscovery?: boolean | null };
  return settings?.agentDiscovery !== false;
};

const languages = async (): Promise<string[]> => {
  const payload = await getPayload({ config: configPromise });
  const settings = (await payload.findGlobal({ slug: "settings" as any, depth: 0 })) as Settings;
  const enabled = Array.isArray(settings?.locales) ? (settings.locales as string[]) : [];
  return [DEFAULT_LOCALE, ...enabled.filter((code) => code !== DEFAULT_LOCALE)];
};

const language = async (asked: unknown): Promise<LocaleCode> => {
  const code = typeof asked === "string" ? asked : "";
  return ((await languages()).includes(code) && LOCALES.some((locale) => locale.code === code) ? code : DEFAULT_LOCALE) as LocaleCode;
};

// Only what the storefront lists: published, sold on its own, and in the shop's sales channel
const listed = async (extra: Record<string, any>[] = []) => {
  const salesChannel = await getSalesChannel();
  return { and: [{ salesChannels: { in: [salesChannel!.id] } }, { notSoldSeparately: { not_equals: true } }, { _status: { equals: "published" } }, ...extra] };
};

const summary = (product: Product, currencyCode: string, locale: LocaleCode, currency: any) => {
  const pricing: any = getProductPricing(product, currency);
  const price = pricing ? pricing.minPrice || pricing.price || 0 : 0;
  const image = Array.isArray(product.images) && product.images[0] && typeof product.images[0] === "object" ? (product.images[0] as ProductMedia).url : null;
  const stock = product.type === "variant" ? (pricing?.variants || []).some((variant: any) => variant.stockStatus !== "out_of_stock") : product.stockStatus !== "out_of_stock";
  return {
    handle: product.slug,
    title: product.title,
    price,
    sale_price: pricing?.salePrice || null,
    currency: currencyCode,
    in_stock: stock,
    image: image ? new URL(image, getServerSideURL()).toString() : null,
    url: getURL(`/product/${product.slug}`, locale),
    summary: product.excerpt || product.meta?.description || null,
  };
};

const shopCurrency = async () => {
  const salesChannel = await getSalesChannel();
  const currency: any = await getCurrentCurrency(salesChannel!);
  return { currency, code: String(currency?.code || "").toUpperCase() };
};

export const shopTools = [
  {
    name: "store_info",
    title: "About the shop",
    description: "The shop's name, description, address, currency and languages.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => {
      const payload = await getPayload({ config: configPromise });
      const settings = (await payload.findGlobal({ slug: "settings" as any, depth: 0 })) as any;
      return { name: settings?.siteTitle || null, description: settings?.siteDescription || null, url: getServerSideURL(), currency: (await shopCurrency()).code, languages: await languages() };
    },
  },
  {
    name: "search_products",
    title: "Search products",
    description: "Finds products by words in their name, optionally within a price range. Returns name, price, stock, picture and the product's page.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Words to look for in the product's name" },
        min_price: { type: "number" },
        max_price: { type: "number" },
        language: { type: "string", description: "A language code the shop offers, like en or ar" },
        limit: { type: "integer", minimum: 1, maximum: MOST },
      },
      additionalProperties: false,
    },
    run: async (input: any) => {
      const payload = await getPayload({ config: configPromise });
      const locale = await language(input.language);
      const extra: Record<string, any>[] = [];
      if (typeof input.query === "string" && input.query.trim()) extra.push({ title: { like: input.query.trim().slice(0, 100) } });
      if (typeof input.min_price === "number") extra.push({ price: { greater_than_equal: input.min_price } });
      if (typeof input.max_price === "number") extra.push({ price: { less_than_equal: input.max_price } });
      const found = await payload.find({ collection: "products", where: await listed(extra), limit: Math.min(MOST, Math.max(1, Number(input.limit) || 10)), depth: 1, locale });
      const { currency, code } = await shopCurrency();
      return { products: found.docs.map((product) => summary(product as Product, code, locale, currency)), total: found.totalDocs };
    },
  },
  {
    name: "get_product",
    title: "Product details",
    description: "One product by its handle (from search_products): price, stock, options and its page.",
    inputSchema: {
      type: "object",
      properties: { handle: { type: "string" }, language: { type: "string" } },
      required: ["handle"],
      additionalProperties: false,
    },
    run: async (input: any) => {
      const payload = await getPayload({ config: configPromise });
      const locale = await language(input.language);
      const found = await payload.find({ collection: "products", where: await listed([{ slug: { equals: String(input.handle || "").slice(0, 200) } }]), limit: 1, depth: 1, locale });
      const product = found.docs[0] as Product | undefined;
      if (!product) throw new Error("There is no such product in the shop.");
      const { currency, code } = await shopCurrency();
      const pricing: any = getProductPricing(product, currency);
      return {
        ...summary(product, code, locale, currency),
        options: product.type === "variant" ? (pricing?.variants || []).map((variant: any) => ({ options: variant.variantOptions, price: variant.price, sale_price: variant.salePrice, in_stock: variant.stockStatus !== "out_of_stock" })) : [],
      };
    },
  },
  {
    name: "list_categories",
    title: "Categories",
    description: "The shop's product categories, with their pages.",
    inputSchema: { type: "object", properties: { language: { type: "string" } }, additionalProperties: false },
    run: async (input: any) => {
      const payload = await getPayload({ config: configPromise });
      const locale = await language(input.language);
      const found = await payload.find({ collection: "categories", where: { _status: { equals: "published" } }, limit: 100, depth: 0, locale });
      return { categories: found.docs.map((category: any) => ({ title: category.title, url: getURL(`/categories/${category.slug}`, locale) })) };
    },
  },
];
