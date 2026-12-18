import { formatPrice } from "@/amerta/core/utilities/format-price";
import { ImageOrPlaceholder } from "@/amerta/theme/components/Thumbnail";
import { CartDiscountLines, CartGiftLines, CartOfferMessages, CouponForm, CartBundleContents } from "@/amerta/theme/components/CouponForm";
import { CircleAlert, Loader2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/amerta/theme/ui/button";
import { getURL } from "@/amerta/utilities/getURL";
import { CartWithCalculations } from "@/amerta/core/types";
import { Currency } from "@/payload-types";
import { useEcommerce } from "@/amerta/core/providers/EcommerceProvider";

import { AppSlot } from "@/amerta/apps/components/AppSlot";
import { CartSubscriptionLabel } from "@/amerta/theme/components/CartPage/CartSubscriptionSelect";

export const OrderSummary = ({
  cart,
  exchangeRate,
  currency,
  locale,
  shippingCost,
  onCartUpdate,
  tax,
  loadingTaxes,
  qualifiesForFree,
  total,
  isSubmitting,
  isValid,
  beforeSubmit,
}: {
  cart: CartWithCalculations;
  exchangeRate: number;
  currency: Currency;
  locale?: string;
  shippingCost: number;
  onCartUpdate: (cart: CartWithCalculations) => void;
  orderTaxPercentage: number;
  tax: number;
  loadingTaxes: boolean;
  qualifiesForFree: boolean;
  total: number;
  isSubmitting: boolean;
  isValid: boolean;
  /** Shown just above the Confirm button, e.g. the subscription agreement */
  beforeSubmit?: React.ReactNode;
}) => {
  const { __ } = useEcommerce();

  return (
    <div className="sticky mt-10 lg:mt-0 top-24">
      <h3 className="text-2xl font-medium">{__("Order Summary")}</h3>
      <div className="relative sticky mt-5 bg-white border rounded-lg top-24 border-zinc-200 dark:bg-zinc-900 dark:border-zinc-800">
        <h3 className="sr-only">{__("Items in your cart")}</h3>
        <ul role="list" className="divide-y divide-zinc-200">
          {cart.items!.map((item) => {
            const product = typeof item.product === "object" ? item.product : null;
            if (!product) return null;

            const salePrice = item.salePrice && item.salePrice > 0 && item.salePrice < item.price ? item.salePrice : item.price;
            const productImage = product.images && product.images.length > 0 ? product.images[0] : product.images && product.images.length > 0 ? product.images[0] : null;

            return (
              <li key={item.id || product.id} className="flex px-4 py-6 sm:px-6">
                <div className="relative w-24 h-32 overflow-hidden rounded-md shrink-0">
                  <ImageOrPlaceholder image={productImage} alt={product.title} className="object-contain size-full" />
                </div>
                <div className="flex flex-row items-center justify-between flex-1 ms-4">
                  <div className="flex flex-col font-medium">
                    <h3 className="leading-tight uppercase text-sm/6">{product.title}</h3>

                    {item.variantOptions && item.variantOptions.length > 0 && (
                      <div className="mt-1.5 flex gap-2 text-sm">
                        {item.variantOptions.map((variant, idx) => (
                          <div key={idx} className="flex gap-1">
                            <p className="uppercase text-zinc-500 text-sm/6 dark:text-zinc-400">{typeof variant.option === "string" ? variant.option : variant.option?.label || "Option"}</p>
                            {idx < (item.variantOptions || []).length - 1 && <p className="uppercase text-zinc-300 text-sm/6 dark:text-zinc-600">/</p>}
                            <p className="uppercase text-zinc-500 text-sm/6 dark:text-zinc-400">{variant.value}</p>
                          </div>
                        ))}
                      </div>
                    )}
                    <CartBundleContents item={item} />
                    <CartSubscriptionLabel item={item} />
                    <p className="mt-1 text-xs uppercase text-zinc-500 dark:text-zinc-400">
                      {__("Qty:")} {item.quantity}
                    </p>
                  </div>
                  <div className="flex flex-col">
                    {salePrice < item.price ? <span className="mr-1 text-red-400 line-through rtl:ml-1 rtl:mr-0">{formatPrice(item.price * item.quantity, currency, exchangeRate)}</span> : null}
                    {formatPrice(salePrice * item.quantity, currency, exchangeRate)}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <CartGiftLines cart={cart} className="px-4 border-t border-zinc-200 sm:px-6 dark:border-zinc-800" />
        <CartOfferMessages cart={cart} currency={currency} className="px-4 py-3 border-t border-zinc-200 sm:px-6 dark:border-zinc-800" />
        <CouponForm showLabel={false} cart={cart} onCartUpdate={onCartUpdate} currency={currency} className={"px-6 border-t border-zinc-200 py-4 bg-zinc-50 mb-0 dark:bg-zinc-900 dark:border-zinc-800"} />
        <AppSlot target="checkout.order_summary.before_totals" className="px-4 py-3 border-t border-zinc-200 sm:px-6 dark:border-zinc-800" />
        <dl className="px-4 py-6 space-y-2 border-t border-zinc-200 sm:px-6 dark:border-zinc-800">
          <div className="flex items-center justify-between">
            <dt className="text-sm uppercase">{__("Subtotal")}</dt>
            <dd className="text-sm font-medium text-zinc-900">{formatPrice(cart.subtotal, currency, exchangeRate)}</dd>
          </div>

          <div className="flex items-center justify-between">
            <dt className="text-sm uppercase">{__("Shipping")}</dt>
            <dd className="flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {formatPrice(shippingCost, currency, exchangeRate)}
              {qualifiesForFree ? <span className="px-2 py-1 text-xs font-semibold text-white bg-green-600 rounded-full">FREE</span> : null}
            </dd>
          </div>

          <CartDiscountLines cart={cart} currency={currency} definitionList labelClassName="text-sm uppercase" valueClassName="text-sm font-medium" />

          <div className="flex items-center justify-between">
            <dt className="text-sm uppercase">{__("Taxes")}</dt>
            <dd className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {loadingTaxes ? (
                <span className="flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Loading...
                </span>
              ) : (
                formatPrice(tax, currency, exchangeRate)
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between pt-6 border-t border-zinc-200 dark:border-zinc-800">
            <dt className="text-base font-medium uppercase">{__("Total")}</dt>
            <dd className="text-base font-medium text-zinc-900 dark:text-zinc-100">{formatPrice(total, currency, exchangeRate)}</dd>
          </div>
        </dl>
        <div className="px-4 py-6 border-t border-zinc-200 sm:px-6 dark:border-zinc-800">
          {beforeSubmit}
          <Button size="lg" type="submit" disabled={isSubmitting} variant={!isValid ? "destructive" : "default"} className={"w-full"}>
            {isSubmitting ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : !isValid ? <CircleAlert className="w-5 h-5 mr-2" /> : null}
            {isSubmitting ? __("Processing...") : __("Confirm Order")}
          </Button>

          <div className="flex justify-center mt-4 text-sm text-center text-zinc-500 dark:text-zinc-400">
            <span className="text-xs">
              {__("or")}{" "}
              <Link href={getURL("/", locale)} className="text-xs font-medium uppercase text-zinc-900 dark:text-zinc-100 hover:underline">
                {__("Continue Shopping →")}
              </Link>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
