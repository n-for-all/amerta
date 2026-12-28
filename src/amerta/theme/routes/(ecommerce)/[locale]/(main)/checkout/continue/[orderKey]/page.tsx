import { forBrowser } from "@/amerta/collections/Payment/PaymentMethods/handlers/get-payment-methods";
import { notFound } from "next/navigation";
import { getPayload } from "payload";
import config from "@payload-config";
import type { Currency, Order, Product } from "@/payload-types";
import { decryptSignature } from "@/amerta/core/utilities/decrypt-signature";
import { getCheckoutData } from "@/amerta/core/utilities/get-checkout-data";
import { isInStock } from "@/amerta/core/utilities/is-in-stock";
import { createOrderKey } from "@/amerta/core/utilities/create-order-key";
import { getURL } from "@/amerta/utilities/getURL";
import { createTranslator } from "@/amerta/core/utilities/translation";
import ContinueOrder from "@/amerta/theme/components/ContinueOrder";

// "Continue your order": the link in the Abandoned Order email. Pays the same order (same number, items and price)
// with its payment method. The link holds the order's private key, so only someone who got the email can open it.
export default async function ContinueOrderPage({ params }: { params: Promise<{ orderKey: string; locale: string }> }) {
  const { orderKey, locale } = await params;
  const __ = await createTranslator(locale);
  const decrypted = decryptSignature(decodeURIComponent(orderKey));
  if (!decrypted) return notFound();

  const message = (title: string, text: string, link?: { href: string; label: string }) => (
    <div className="max-w-xl px-4 py-24 mx-auto text-center">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-3 text-zinc-600 dark:text-zinc-400">{text}</p>
      {link ? (
        <a href={link.href} className="inline-block mt-6 underline">
          {link.label}
        </a>
      ) : null}
    </div>
  );

  const expiry = decrypted.split(":")[1];
  if (expiry && Date.now() > parseInt(expiry, 10)) return message(__("This link has expired"), __("Please place your order again."), { href: getURL("/cart", locale), label: __("Go to your cart") });

  const orderData = decrypted.split(":")[0]!;
  const splitIndex = orderData.lastIndexOf("__");
  const id = orderData.substring(0, splitIndex);
  const publicId = orderData.substring(splitIndex + 2);

  const payload = await getPayload({ config });
  const {
    docs: [order],
  } = (await payload.find({ collection: "orders", where: { id: { equals: id }, orderId: { equals: publicId } }, depth: 2, limit: 1, overrideAccess: true })) as { docs: Order[] };
  if (!order) return notFound();

  // Already paid or closed: show where it stands instead of asking for money again
  if (order.status !== "pending") {
    return message(__("This order is already taken care of"), __("There's nothing left to pay for this order."), { href: getURL(`/checkout/order-received/${encodeURIComponent(await createOrderKey(order))}`, locale), label: __("See your order") });
  }

  // Still in stock?
  const productIds = (order.items || []).map((item: any) => (typeof item.product === "object" ? item.product?.id : item.product)).filter(Boolean);
  const { docs: products } = await payload.find({ collection: "products", where: { id: { in: productIds } }, depth: 1, limit: productIds.length || 1, pagination: false, overrideAccess: true });
  const byId = Object.fromEntries((products as Product[]).map((p) => [p.id, p]));
  const unavailable = (order.items || [])
    .filter((item: any) => !item.isGift)
    .filter((item: any) => {
      const product = byId[typeof item.product === "object" ? item.product?.id : item.product];
      return !product || product._status !== "published" || !isInStock(product, item.variantOptions as any, item.quantity || 1, item.bundleChoices as any);
    })
    .map((item: any) => item.productName || (typeof item.product === "object" ? item.product?.title : "") || __("A product"));
  if (unavailable.length) {
    return message(__("Some items are no longer available"), `${unavailable.join(", ")}. ${__("Please place your order again with what's in stock.")}`, { href: getURL("/products", locale), label: __("Continue shopping") });
  }

  const own: any = typeof order.paymentMethod === "object" ? order.paymentMethod : null;
  if (own?.type === "cod") return message(__("Nothing to pay online"), __("This order is paid on delivery."));

  // The method the order was placed with: as the checkout offers it today, or (if it's no longer offered on this
  // sales channel but still switched on) as it is
  const { paymentMethods } = await getCheckoutData(locale);
  const method =
    paymentMethods.find((m) => m.id === own?.id) ||
    (own?.active
      ? { id: own.id, name: own.name, label: own.label, type: own.type, publicDescription: own.publicDescription || "", icons: own.icons || [], createdAt: own.createdAt, updatedAt: own.updatedAt }
      : null);
  if (!method) {
    return message(__("This payment method is no longer available"), __("Please place your order again and choose another way to pay."), { href: getURL("/cart", locale), label: __("Go to your cart") });
  }

  const currency = order.customerCurrency as Currency;
  // Read whole (gateway keys, the full customer): only a cleaned copy goes to the browser
  return <ContinueOrder locale={locale} order={forBrowser(order)} method={forBrowser(method)} amount={Number(order.customerTotal || 0)} currency={currency} />;
}
