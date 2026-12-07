import { Metadata } from "next";
import { notFound } from "next/navigation";
import { type Product } from "@/payload-types";
import { breadcrumbJSONLD, generateMeta, jsonLdString } from "@/amerta/utilities/generateMeta";
import { createTranslator } from "@/amerta/core/utilities/translation";

import ProductDetail from "@/amerta/theme/components/ProductDetail";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";
import { getProductPricing } from "@/amerta/core/utilities/get-product-pricing";
import { getAllProductOptions } from "@/amerta/core/utilities/get-product-options";
import { getProductBySlug } from "@/amerta/core/utilities/get-product-by-slug";
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency";



import { generateProductJSONLD } from "@/amerta/utilities/generateProductJSONLD";
import { getURL } from "@/amerta/utilities/getURL";
import { getCachedGlobal } from "@/amerta/utilities/getGlobals";
import { getProductReviews } from "@/amerta/core/utilities/get-product-reviews";
import { getPayload } from "payload";
import configPromise from "@payload-config";

/** The store's shipping methods and return policy, for the delivery and returns Google shows with the price. */
async function storePolicies(salesChannelId?: string | null) {
  try {
    const payload = await getPayload({ config: configPromise });
    const [methods, ecommerce]: any[] = await Promise.all([
      payload.find({
        collection: "shipping",
        where: { and: [{ active: { equals: true } }, ...(salesChannelId ? [{ salesChannel: { equals: salesChannelId } }] : [])] },
        depth: 1,
        limit: 100,
        pagination: false,
      }),
      getCachedGlobal("ecommerce-settings" as never, 0)(),
    ]);
    const shipping = (methods.docs as any[]).flatMap((method) => {
      const country = typeof method.country === "object" ? method.country?.iso_2 : null;
      if (!country) return [];
      if (method.citiesType !== "specific") return [{ country, cost: method.cost || 0, freeThreshold: method.freeThreshold, minDays: method.estimatedDaysMin, maxDays: method.estimatedDaysMax }];
      // Prices that differ by city: the highest cost, the lowest free-over amount that applies to every city and the widest days, so nothing promises more than every city gets
      const cities = ((method.specificCities || []) as any[]).filter((city) => city.active !== false);
      if (!cities.length) return [];
      // A city that costs nothing is free from the first item
      const thresholds = cities.map((city) => (!city.cost ? 0 : city.freeThreshold));
      return [{
        country,
        cost: Math.max(...cities.map((city) => city.cost || 0)),
        freeThreshold: thresholds.every((value) => typeof value === "number" && value >= 0) ? Math.max(...thresholds) || null : null,
        minDays: Math.min(...cities.map((city) => city.estimatedDaysMin ?? 0)),
        maxDays: Math.max(...cities.map((city) => city.estimatedDaysMax ?? city.estimatedDaysMin ?? 0)),
      }];
    });
    return { shipping, returns: ecommerce?.returns, handlingDays: ecommerce?.handlingDays };
  } catch (err) {
    console.error("Failed to read shipping and returns for JSON-LD:", err);
    return undefined;
  }
}

export default async function ProductPage({ params, searchParams }: { params: Promise<{ slug: string; locale: string }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug, locale } = await params;
  // Bundles: ?choice=<product id>[,<product id>] preselects the customer's choices
  const choiceParam = (await searchParams)?.choice;
  const choices = (Array.isArray(choiceParam) ? choiceParam.join(",") : choiceParam || "").split(",").filter(Boolean);
  let product: Product | null = null;

  try {
    product = await getProductBySlug({ slug, locale });
  } catch (error) {
    console.error(error);
  }

  if (!product) {
    return notFound();
  }

  const options = await getAllProductOptions(locale);

  const salesChannel = await getSalesChannel();
  const currency = getDefaultCurrency(salesChannel!);
  const url = getURL(`/product/${slug}`, locale);
  
  let jsonLd: any = null;
  try {
    const settings: any = await getCachedGlobal("settings" as never, 1, locale)();
    const reviews = product.reviewCount ? await getProductReviews(product.id, 1, 20) : [];
    jsonLd = generateProductJSONLD(product, currency, url, settings?.siteTitle, reviews, await storePolicies(salesChannel?.id));
  } catch (err) {
    console.error("Failed to generate product JSON-LD:", err);
  }
  const __ = await createTranslator(locale);
  const breadcrumbs = breadcrumbJSONLD([
    { name: __("Home"), url: getURL("/", locale) },
    { name: __("Products"), url: getURL("/products", locale) },
    { name: product.title || "", url },
  ]);

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }}
        />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(breadcrumbs) }} />
      <ProductDetail product={product} locale={locale} options={options} choices={choices} />
    </>
  );
}

type Args = {
  params: Promise<{
    slug?: string;
    locale: string;
  }>;
};

export async function generateMetadata({ params: paramsPromise }: Args): Promise<Metadata> {
  const { slug, locale } = await paramsPromise;
  if (!slug) {
    return {};
  }

  const salesChannel = await getSalesChannel();
  const currency = getDefaultCurrency(salesChannel!);
  const product = await getProductBySlug({
    locale,
    slug,
  });

  if(!product) {
    return {};
  }

  const price = await getProductPricing(product!, currency);

  return generateMeta({ doc: product, type: "products", locale, ogType: "product", price: { amount: price?.minPrice, currencyCode: currency?.code } });
}
