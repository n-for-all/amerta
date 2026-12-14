import { type Product } from "@/payload-types";
import { hasStock } from "@/amerta/core/utilities/has-stock";

/** A shipping method as Google is told about it: one country, its cost, when it becomes free, and its delivery days. */
export type JSONLDShipping = { country: string; /** ISO 3166-2 code of a region of the country (e.g. AE-DU), when the delivery differs by region */ region?: string; cost: number; freeThreshold?: number | null; minDays?: number | null; maxDays?: number | null };
/** The store's return policy (Ecommerce settings > Returns) and the days it takes to prepare an order. */
export type JSONLDStorePolicies = {
  shipping?: JSONLDShipping[];
  returns?: { policy?: string | null; days?: number | null; fees?: string | null; method?: string | null } | null;
  handlingDays?: { min?: number | null; max?: number | null } | null;
};

/** The price a shopper pays, as the page shows it: the sale price when there is a lower one. */
const shownPrice = (price?: number | null, salePrice?: number | null) => (salePrice && salePrice > 0 && price && salePrice < price ? salePrice : price || 0);

const money = (value: number) => (Math.round(value * 100) / 100).toFixed(2);

/** schema.org OfferShippingDetails for an item at this price, one per shipping method. */
const shippingDetails = (price: number, currencyCode: string, policies?: JSONLDStorePolicies) => {
  const handlingMin = policies?.handlingDays?.min ?? 0;
  const handlingMax = Math.max(policies?.handlingDays?.max ?? 1, handlingMin);
  const list = (policies?.shipping || []).map((method) => {
    const free = typeof method.freeThreshold === "number" && method.freeThreshold > 0 && price >= method.freeThreshold;
    const details: any = {
      "@type": "OfferShippingDetails",
      shippingRate: { "@type": "MonetaryAmount", value: money(free ? 0 : method.cost || 0), currency: currencyCode },
      shippingDestination: { "@type": "DefinedRegion", addressCountry: method.country.toUpperCase(), ...(method.region ? { addressRegion: method.region.toUpperCase() } : {}) },
    };
    if (typeof method.minDays === "number" || typeof method.maxDays === "number") {
      const min = method.minDays ?? method.maxDays ?? 0;
      details.deliveryTime = {
        "@type": "ShippingDeliveryTime",
        handlingTime: { "@type": "QuantitativeValue", minValue: handlingMin, maxValue: handlingMax, unitCode: "DAY" },
        transitTime: { "@type": "QuantitativeValue", minValue: min, maxValue: Math.max(method.maxDays ?? min, min), unitCode: "DAY" },
      };
    }
    return details;
  });
  return list.length ? list : undefined;
};

/** schema.org MerchantReturnPolicy, only when the store has set one. */
const returnPolicy = (policies?: JSONLDStorePolicies) => {
  const returns = policies?.returns;
  const countries = Array.from(new Set((policies?.shipping || []).map((method) => method.country.toUpperCase())));
  if (!returns || !countries.length || !returns.policy || returns.policy === "unset") return undefined;
  if (returns.policy === "none") return { "@type": "MerchantReturnPolicy", applicableCountry: countries, returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted" };
  if (returns.policy !== "days" || !returns.days) return undefined;
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: countries,
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: returns.days,
    returnMethod: returns.method === "store" ? "https://schema.org/ReturnInStore" : returns.method === "pickup" ? "https://schema.org/ReturnAtKiosk" : "https://schema.org/ReturnByMail",
    returnFees: returns.fees === "customer" ? "https://schema.org/ReturnFeesCustomerResponsibility" : "https://schema.org/FreeReturn",
  };
};

/**
 * @param fallbackBrand used when the product has no brand assigned (e.g. the store's own name),
 * Google Merchant listings expect a brand on every product.
 */
export const generateProductJSONLD = (
  product: Product,
  currency: any,
  url: string,
  fallbackBrand?: string,
  /** Approved reviews of the product; output as schema.org `review` so Google can show review snippets. */
  reviews?: { author: string; rating: number; title?: string | null; content: string; createdAt: string }[],
  /** Shipping methods and the return policy, so Google can show delivery and returns with the price. */
  policies?: JSONLDStorePolicies,
) => {
  const brandName = (typeof product.brand === 'object' && product.brand ? product.brand.title : undefined) || fallbackBrand || undefined;
  
  const defaultImage = product.meta?.image && typeof product.meta.image === 'object' 
    ? product.meta.image.url 
    : (product.images && product.images.length > 0 && typeof product.images[0] === 'object' 
        ? product.images[0].url 
        : undefined);

  const currencyCode = (currency?.code || "USD").toUpperCase();
  const returns = returnPolicy(policies);
  /** Delivery and returns, added to an offer at this price. */
  const policiesFor = (price: number) => {
    const shipping = shippingDetails(price, currencyCode, policies);
    return { ...(shipping ? { shippingDetails: shipping } : {}), ...(returns ? { hasMerchantReturnPolicy: returns } : {}) };
  };

  const commonData: any = {
    "@context": "https://schema.org",
    "name": product.title,
    "description": product.meta?.description || product.excerpt || product.title,
    "url": url,
  };

  if (defaultImage) {
    commonData.image = [defaultImage];
  }

  if (brandName) {
    commonData.brand = {
      "@type": "Brand",
      "name": brandName
    };
  }

  if (product.reviewCount && product.reviewCount > 0 && product.rating) {
    commonData.aggregateRating = {
      "@type": "AggregateRating",
      "ratingValue": Number(product.rating.toFixed(1)),
      "reviewCount": product.reviewCount,
      "bestRating": 5,
      "worstRating": 1,
    };
  }

  if (reviews && reviews.length > 0) {
    commonData.review = reviews.slice(0, 20).map((r) => ({
      "@type": "Review",
      "author": { "@type": "Person", "name": r.author },
      "datePublished": r.createdAt?.slice(0, 10),
      "reviewRating": { "@type": "Rating", "ratingValue": r.rating, "bestRating": 5, "worstRating": 1 },
      ...(r.title ? { "name": r.title } : {}),
      "reviewBody": r.content,
    }));
  }

  if (product.type === 'variant' && product.variants && product.variants.length > 0) {
    const variesBySet = new Set<string>();
    product.variants.forEach(v => {
      if (v.variant) {
        Object.values(v.variant).forEach(opt => {
          if (opt.name) variesBySet.add(`https://schema.org/${opt.name.toLowerCase()}`);
        });
      }
    });

    // One price range for the whole product ("AED X to AED Y"), from the prices the page shows
    const prices = product.variants.map((v) => shownPrice(v.price, (v as any).salePrice)).filter((price) => price > 0);
    const range = prices.length
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: currencyCode,
            lowPrice: money(Math.min(...prices)),
            highPrice: money(Math.max(...prices)),
            offerCount: prices.length,
            availability: product.variants.some((v) => v.stockStatus === "in_stock") ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          },
        }
      : {};

    return {
      ...commonData,
      ...range,
      "@type": "ProductGroup",
      "productGroupID": product.sku || product.id,
      "variesBy": Array.from(variesBySet),
      "hasVariant": product.variants.map(v => {
        const variantNameParts: string[] = [];
        let colorValue;
        let sizeValue;
        let weightValue;
        let materialValue;
        let patternValue;

        if (v.variant) {
          Object.values(v.variant).forEach(opt => {
            variantNameParts.push(opt.value);
            const optName = opt.name?.toLowerCase() || '';
            if (optName === 'color') colorValue = opt.value;
            if (optName === 'size') sizeValue = opt.value;
            if (optName === 'weight') weightValue = opt.value;
            if (optName === 'material') materialValue = opt.value;
            if (optName === 'pattern') patternValue = opt.value;
          });
        }
        const variantName = variantNameParts.length > 0 ? `${product.title} - ${variantNameParts.join(' ')}` : product.title;
        
        const variantImage = v.image && typeof v.image === 'object' ? v.image.url : defaultImage;
        
        const price = shownPrice(v.price, (v as any).salePrice);
        const variantData: any = {
          "@type": "Product",
          "sku": v.sku || product.sku || `${product.id}-${v.id}`,
          "name": variantName,
          // Google reads each variant as a product of its own and flags one without a description or brand
          "description": commonData.description,
          ...(commonData.brand ? { "brand": commonData.brand } : {}),
          "offers": {
            "@type": "Offer",
            "url": `${url}?variant=${v.id}`,
            "priceCurrency": currencyCode,
            "price": money(price),
            "availability": v.stockStatus === 'in_stock' ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            ...policiesFor(price),
          }
        };
        
        if (variantImage) variantData.image = [variantImage];
        if (v.barcode) variantData.gtin13 = v.barcode;
        if (colorValue) variantData.color = colorValue;
        if (sizeValue) variantData.size = sizeValue;
        if (weightValue) variantData.weight = weightValue;
        if (materialValue) variantData.material = materialValue;
        if (patternValue) variantData.pattern = patternValue;
        
        return variantData;
      })
    };
  } else {
    return {
      ...commonData,
      "@type": "Product",
      "sku": product.sku || product.id,
      "gtin13": product.barcode,
      "offers": {
        "@type": "Offer",
        "url": url,
        "priceCurrency": currencyCode,
        "price": money(shownPrice(product.price, (product as any).salePrice)),
        "availability": (product.type === "bundle" ? hasStock(product) : product.stockStatus === 'in_stock') ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
        ...policiesFor(shownPrice(product.price, (product as any).salePrice)),
      }
    };
  }
};
