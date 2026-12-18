"use client";

import { useState } from "react";
import { Product, ProductOption } from "@/payload-types";
import { ProductVariantSelector } from "@/amerta/theme/components/ProductVariantSelector";
import { hasStock } from "@/amerta/core/utilities/has-stock";
import { availableQuantity } from "@/amerta/core/utilities/is-in-stock";
import { hasMatchingVariant } from "@/amerta/core/utilities/has-matching-variant";
import { Button } from "@/amerta/theme/ui/button";
import { cn } from "@/amerta/utilities/ui";
import { useToast } from "@/amerta/theme/ui/toast";
import { Loader2 } from "lucide-react";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";
import { printf } from "fast-printf";
import { addToCart } from "@/amerta/core/utilities/cart.client";
import { trackEcommerce } from "@/amerta/components/GTM/GTM.client";
import { unitPrice } from "@/amerta/core/utilities/cart";
import { variantsMatch } from "@/amerta/core/utilities/variants-match";
import { useRouter } from "next/navigation";
import { getURL } from "@/amerta/utilities/getURL";
import { getSubscriptionOffer, sameFrequency, type Frequency } from "@/amerta/core/utilities/subscriptions";
import { SubscribeOption } from "./SubscribeOption";

interface AddToCartFormProps {
  product: Product;
  options: ProductOption[];
  noDefaults?: boolean;
  compact?: boolean;
  children?: React.ReactNode;
  buttonClassName?: string;
  buttonVariant?: "default" | "outline" | "ghost" | "link";
  className?: string;
  icon?: React.ReactNode;
  onVariantChange?: (variant: NonNullable<Product["variants"]>[number] | null) => void;
  /** Bundles: the product chosen for each choice */
  bundleChoices?: { group: string; product: string }[];
  /** The shop offers subscriptions: products set up for it show "Subscribe and save" */
  subscriptions?: boolean;
}

const CartQty = ({ label, loading, quantity, onChange }: { label: string; loading: boolean; quantity: number; onChange: (value: number) => void }) => {
  return (
    <div>
      <p data-slot="text" className="uppercase text-sm/6">
        {label}
      </p>
      <div className="flex items-center justify-between w-24 mt-2 sm:w-28">
        <button
          disabled={loading}
          className="flex items-center justify-center w-8 h-8 bg-white border rounded-full border-zinc-950/15 hover:border-zinc-950/20 focus:outline-none disabled:cursor-default dark:border-neutral-500 dark:bg-neutral-900 dark:hover:border-neutral-400"
          type="button"
          onClick={() => onChange(-1)}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
            <path fillRule="evenodd" d="M4.25 12a.75.75 0 0 1 .75-.75h14a.75.75 0 0 1 0 1.5H5a.75.75 0 0 1-.75-.75Z" clipRule="evenodd" />
          </svg>
        </button>
        <span className="flex-1 block leading-none text-center select-none">{quantity}</span>
        <button
          className="flex items-center justify-center w-8 h-8 bg-white border rounded-full border-zinc-950/15 hover:border-zinc-950/20 focus:outline-none disabled:cursor-default dark:border-neutral-500 dark:bg-neutral-900 dark:hover:border-neutral-400"
          type="button"
          onClick={() => onChange(1)}
          disabled={loading}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
            <path fillRule="evenodd" d="M12 3.75a.75.75 0 0 1 .75.75v6.75h6.75a.75.75 0 0 1 0 1.5h-6.75v6.75a.75.75 0 0 1-1.5 0v-6.75H4.5a.75.75 0 0 1 0-1.5h6.75V4.5a.75.75 0 0 1 .75-.75Z" clipRule="evenodd" />
          </svg>
        </button>
      </div>
    </div>
  );
};

export default function AddToCartForm({ product, options, noDefaults, compact, icon, buttonVariant = "default", buttonClassName, className, onVariantChange, bundleChoices, subscriptions }: AddToCartFormProps) {
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<NonNullable<Product["variants"]>[number] | null>(null);
  const [subscription, setSubscription] = useState<Frequency | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [variantOptions, setVariantOptions] = useState<Array<{ option: string; value: string }>>([]);
  const { toast } = useToast();
  const router = useRouter();
  const { __, locale, currency, exchangeRate } = useEcommerce();

  // Units left (Infinity when stock isn't tracked); the quantity can't go above it
  const available = availableQuantity(product, variantOptions, bundleChoices);
  const soldOut = !hasStock(product) || available <= 0;
  const maxQuantity = Math.max(1, Math.min(10, available));

  // "Subscribe and save": what the product (or the chosen variant) offers; a frequency it no longer offers goes back to buying once
  const offer = subscriptions && !compact && product.type !== "bundle" ? getSubscriptionOffer(product, selectedVariant) : null;
  const chosenSubscription = offer?.enabled && subscription && offer.frequencies.some((f) => sameFrequency(f, subscription)) ? subscription : null;

  const handleQuantityChange = (value: number) => {
    const newQuantity = Math.max(1, Math.min(maxQuantity, quantity + value));
    setQuantity(newQuantity);
  };

  const handleAddToCart = async () => {
    if (!product.id) return;

    setIsLoading(true);

    try {
      const filteredOptions = variantOptions.filter((vo) =>
        options.some((opt) => opt.id === vo.option)
      );

      const added = Math.min(quantity, maxQuantity);
      const { cart, error } = await addToCart(product, added, filteredOptions, locale!, bundleChoices, chosenSubscription);
      if(error) {
        throw new Error(error.message);
      }
      toast(printf(__(`%s was added to cart (%sx)`), product.title, quantity), "success", true, __("View cart"), () => router.push(getURL("/cart", locale)));

      setQuantity(1);

      if (cart) {
        // The cart line for this product with the options just chosen (e.g. 200g, not another size already in the cart):
        // its price is the chosen variant's price, after sale
        const line = cart.items?.find((i) => (typeof i.product === "string" ? i.product : i.product?.id) === product.id && variantsMatch(i.variantOptions || [], filteredOptions));
        const price = (line ? unitPrice(line) : unitPrice(product)) * (Number(exchangeRate) || 1);
        trackEcommerce("add_to_cart", {
          currency: currency?.code || "",
          value: price * added,
          items: [
            {
              item_id: product.sku || product.id,
              item_name: product.title,
              price,
              quantity: added,
              ...(filteredOptions.length && { item_variant: filteredOptions.map((o) => o.value).join(" / ") }),
            },
          ],
        });
        localStorage.setItem("cart", JSON.stringify(cart));
        window.dispatchEvent(new CustomEvent("cartUpdated", { detail: cart }));
      }
    } catch (error: any) {
      toast(error.message ? error.message : printf(__(`Error adding %s to cart`), product.title), "error", true);
    } finally {
      setIsLoading(false);
    }
  };

  const isActive = () => {
    switch (product.type) {
      case "simple":
        return quantity > 0;
      case "bundle":
        return quantity > 0 && (bundleChoices || []).length >= (product.bundleChoices || []).length;
      case "variant":
        return hasMatchingVariant(product, variantOptions) && quantity > 0;
      default:
        return false;
    }
  };

  if (soldOut && compact) return null;
  // Only sold inside a bundle; a bundle with choices needs its page to pick them
  if (product.notSoldSeparately) return null;
  if (compact && product.type === "bundle" && (product.bundleChoices || []).length) return null;

  return (
    <form className={cn(compact ? "flex items-center justify-between gap-4" : "block mt-10", className)} onSubmit={(e) => e.preventDefault()}>
      {product.type == "variant" ? (
        <ProductVariantSelector
          compact={compact}
          options={options}
          product={product}
          noDefaults={noDefaults}
          onVariantChange={(productVariant: NonNullable<Product["variants"]>[number] | null) => {
            setSelectedVariant(productVariant);
            if (!productVariant) {
              setVariantOptions([]);
              return;
            }
            setVariantOptions(Object.entries(productVariant.variant || {}).map(([optionId, value]) => ({ option: optionId, value: value.value as string })));
            onVariantChange?.(productVariant);
          }}
        />
      ) : null}
      {compact ? (
        <Button tooltip={__("Add to cart")} variant={buttonVariant} disabled={!isActive() || isLoading} className={cn("disabled:opacity-50 disabled:cursor-not-allowed", buttonClassName)} type="button" onClick={handleAddToCart}>
          {isLoading ? (
            <Loader2 className="w-4 h-4 cursor-not-allowed animate-spin" />
          ) : icon ? (
            icon
          ) : (
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 24 24" fill="none" color="currentColor" stroke="currentColor" strokeWidth="1.5">
              <path
                d="M3.06164 14.4413L3.42688 12.2985C3.85856 9.76583 4.0744 8.49951 4.92914 7.74975C5.78389 7 7.01171 7 9.46734 7H14.5327C16.9883 7 18.2161 7 19.0709 7.74975C19.9256 8.49951 20.1414 9.76583 20.5731 12.2985L20.9384 14.4413C21.5357 17.946 21.8344 19.6983 20.9147 20.8491C19.995 22 18.2959 22 14.8979 22H9.1021C5.70406 22 4.00504 22 3.08533 20.8491C2.16562 19.6983 2.4643 17.946 3.06164 14.4413Z"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M7.5 9L7.71501 5.98983C7.87559 3.74176 9.7462 2 12 2C14.2538 2 16.1244 3.74176 16.285 5.98983L16.5 9" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </Button>
      ) : (
        <div className="flex flex-col mt-6 gap-7">
          {!soldOut && available <= 3 && (
            <p role="status" className="inline-flex w-fit items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-medium text-amber-700 dark:text-amber-300">
              <span aria-hidden className="h-2 w-2 rounded-full bg-amber-500" />
              {available === 1 ? __("Only 1 left") : printf(__("Only %s left"), available)}
            </p>
          )}
          {offer?.enabled && offer.frequencies.length > 0 && !soldOut && (product.type !== "variant" || selectedVariant) && (
            <SubscribeOption offer={offer} value={chosenSubscription} onChange={setSubscription} unitPrice={unitPrice(selectedVariant || product)} />
          )}
          {!soldOut && available > 1 && <CartQty label={__("Qty")} loading={isLoading} quantity={Math.min(quantity, maxQuantity)} onChange={handleQuantityChange} />}
          <div className="flex flex-col gap-8 mt-4">
            <button
              disabled={soldOut || !isActive() || isLoading}
              className={cn(
                "w-full max-w-4xl cursor-pointer py-5 font-medium tracking-wide sm:py-6 relative isolate inline-flex shrink-0 items-center justify-center gap-x-2 rounded-full border uppercase px-5 sm:px-6 sm:py-6 text-sm/none focus:not-data-focus:outline-hidden data-focus:outline-2 data-focus:outline-offset-2 data-focus:outline-blue-500 data-disabled:opacity-50 border-zinc-900 text-zinc-950 active:bg-zinc-950 transition-all duration-500 hover:text-zinc-100 hover:bg-zinc-950 dark:border-white/40 dark:text-white disabled:opacity-50 disabled:cursor-not-allowed",
                buttonClassName,
              )}
              type="button"
              onClick={handleAddToCart}
            >
              {soldOut ? __("Sold out") : isLoading ? __("Adding...") : __("Add to cart")}
              <div className="absolute right-1.5 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-white sm:h-12 sm:w-12">
                {icon ? (
                  icon
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" color="currentColor" stroke="currentColor" strokeWidth="1.5">
                    <path
                      d="M3.06164 14.4413L3.42688 12.2985C3.85856 9.76583 4.0744 8.49951 4.92914 7.74975C5.78389 7 7.01171 7 9.46734 7H14.5327C16.9883 7 18.2161 7 19.0709 7.74975C19.9256 8.49951 20.1414 9.76583 20.5731 12.2985L20.9384 14.4413C21.5357 17.946 21.8344 19.6983 20.9147 20.8491C19.995 22 18.2959 22 14.8979 22H9.1021C5.70406 22 4.00504 22 3.08533 20.8491C2.16562 19.6983 2.4643 17.946 3.06164 14.4413Z"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path d="M7.5 9L7.71501 5.98983C7.87559 3.74176 9.7462 2 12 2C14.2538 2 16.1244 3.74176 16.285 5.98983L16.5 9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
