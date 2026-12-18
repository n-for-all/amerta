import { Cart } from "@/payload-types";
import { Payload } from "payload";
import { hasStock } from "./has-stock";
import { isInStock } from "./is-in-stock";
import { variantsMatch } from "./variants-match";
import { getAllProductOptions } from "./get-product-options";
import { cleanFrequency, getSubscriptionOffer, offersSubscription, sameFrequency, subscriberPrice } from "./subscriptions";
import { unitPrice } from "./cart";

/** `locale`: the shopper's language, so titles (and bundle contents) show translated in the cart, checkout and order. */
export async function populateCartItems(items: Cart["items"], payload: Payload, locale?: string): Promise<Cart["items"]> {
  const allOptions = await getAllProductOptions();
  // Lines bought as a subscription get the subscriber price, while the shop offers subscriptions
  const settings: any = await payload.findGlobal({ slug: "ecommerce-settings", depth: 0 }).catch(() => null);
  const subscriptionsOn = !!settings?.subscriptions?.enabled;
  return (await Promise.all(
    (items || [])
      .map(async (item: any) => {
        const productId = typeof item.product === "string" ? item.product : item.product.id;
        try {
          const productDoc = await payload.findByID({
            collection: "products",
            id: productId,
            depth: 2,
            ...(locale && { locale: locale as any }),
            select: {
              id: true,
              title: true,
              slug: true,
              price: true,
              salePrice: true,
              type: true,
              trackInventory: true,
              quantity: true,
              variants: true,
              images: true,
              stockStatus: true,
              collections: true, // cart rules triggered by a collection
              bundleItems: true, // bundle stock comes from the products inside
              bundleChoices: true,
              subscription: true,
              _status: true,
            },
          });

          let price = 0;
          let salePrice: number | null = 0;
          let matchedVariant: any = null;
          // get the matched variant options for the item
          if (productDoc.type === "variant") {
            if (!item.variantOptions || item.variantOptions.length === 0) {
              return null;
            }
            const variant = productDoc.variants?.find((v) => {
              //!filter out invalid variant options, especially when you delete an option, sometime it is not removed from the db
              const validVariantOptions = Object.entries(v.variant || {}).filter(([key]) => allOptions.some((opt) => opt.id === key));
              return variantsMatch(
                validVariantOptions
                  ? validVariantOptions.map(([key, value]) => {
                      const variantOptionValue = typeof value === "object" && value !== null && "value" in value ? value.value : value;
                      return { option: key, value: variantOptionValue };
                    })
                  : [],
                item.variantOptions,
              );
            });
            if (variant) {
              matchedVariant = variant;
              price = variant.price || 0;
              salePrice = variant.salePrice || 0;
            } else {
              console.error("No matching variant found for item:", item, item.variantOptions, productDoc.variants);
              return null;
            }
          } else {
            price = productDoc.price || 0;
            salePrice = productDoc.salePrice || 0;
          }

          if (price == 0 && salePrice == 0) {
            return null;
          }

          // A subscription line: still offered with this frequency, it costs the subscriber price (shown as a sale
          // against the regular price); otherwise it goes back to a one-off purchase
          let subscription: any = null;
          let subscriptionDiscount = 0;
          const frequency = cleanFrequency(item.subscription);
          if (frequency) {
            const offer = getSubscriptionOffer(productDoc, matchedVariant);
            if (subscriptionsOn && offersSubscription(offer) && offer.frequencies.some((f) => sameFrequency(f, frequency))) {
              subscription = frequency;
              subscriptionDiscount = offer.discount;
              if (offer.discount > 0) salePrice = subscriberPrice(unitPrice({ price, salePrice }), offer.discount);
            }
          }

          return {
            ...item,
            subscription,
            subscriptionDiscount,
            price: price,
            salePrice: salePrice,
            product: productDoc,
            inStock: productDoc.type === "bundle" ? isInStock(productDoc, null, item.quantity, item.bundleChoices) : hasStock(productDoc, item.quantity),
          };
        } catch (e) {
          console.error("Error populating cart item:", e);
          return item;
        }
      })
      .filter((item) => item),
  )) as Cart["items"];
}
