/**
 * @module Collections/Orders/Handlers
 * @title Create Order Handler
 * @description This handler creates a new order. It validates the request, calculates shipping and tax, and processes the payment accordingly.
 */

import { Order, Product, ProductMedia } from "@/payload-types";
import { getPaymentAdapter } from "@/amerta/payments";
import { orderSubmissionSchema } from "@/amerta/core/types/order-submission";
import { calculateShippingById } from "@/amerta/core/utilities/calculate-shipping-by-id";
import { calculateTax } from "@/amerta/core/utilities/calculate-tax";
import { getCart } from "@/amerta/core/utilities/get-cart";
import { ruleIsAvailable } from "@/amerta/core/utilities/cart";
import { getCurrentCurrency } from "@/amerta/core/utilities/get-current-currency";
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency";
import { getExchangeRate } from "@/amerta/core/utilities/get-exchange-rate";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";
import { isInStock } from "@/amerta/core/utilities/is-in-stock";
import { NextResponse } from "next/server";
import { Config, PayloadRequest } from "payload";
import { getCachedGlobal } from "@/amerta/utilities/getGlobals";
import { addActivity } from "@/amerta/fields/activity";
import { cookies } from "next/headers";
import crypto from "node:crypto";
import { parse } from "cookie";
import { SOURCE_COOKIE, cleanSource } from "@/amerta/apps/catalog/settings";
import { isStaff } from "@/amerta/access/checkRole";

// The browser that placed an order gets a signed cookie naming it. Paying for the order afterwards (the payment
// step, and the gateway sending the shopper back) answers only that browser, the signed-in customer who owns the
// order, or staff: order ids are easy to guess, and these answers carry the billing address and the order's link.
const CHECKOUT_COOKIE = "amerta-checkout-order";
const checkoutMac = (secret: string, orderId: string) => crypto.createHmac("sha256", secret).update(`checkout:${orderId}`).digest("base64url");

export function mayPayOrder(req: PayloadRequest, order: any): boolean {
  if (!order?.id) return false;
  if (isStaff(req.user)) return true;
  const idOf = (value: any) => (value && typeof value === "object" ? value.id : value);
  if (req.user?.collection === "customers" && [idOf(order.orderedBy), idOf(order.claimedBy)].includes(req.user.id)) return true;
  const [id, mac] = String(parse(req.headers.get("cookie") || "")[CHECKOUT_COOKIE] || "").split(".");
  if (id !== String(order.id) || !mac) return false;
  const expected = Buffer.from(checkoutMac(req.payload.secret, id));
  const given = Buffer.from(mac);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

function getActualComputedTotal(calculatedItems: Array<{ price: number; quantity: number }>, discount: number, shippingTotal: number, taxAmount: number): number {
  // 1. Loop through all items and sum up the actual item total
  const itemsSubtotal = calculatedItems.reduce((acc, currentItem) => {
    return acc + currentItem.price * currentItem.quantity;
  }, 0);

  // Coupon and offer discounts come off the items, like in the cart
  const finalTotal = Math.max(0, itemsSubtotal - discount) + shippingTotal + taxAmount;
  return finalTotal;
}

export const createOrder = async (req: PayloadRequest) => {
  try {
    const { payload } = req;
    let customerId: string | null = null;
    let isTestOrder = false;

    const salesChannel = await getSalesChannel();
    if (!salesChannel) {
      return NextResponse.json({ error: "E-commerce sales channel settings not found." }, { status: 500 });
    }

    const responseData = await req.json!();

    const validationData = orderSubmissionSchema.parse(responseData);

    let address: Order["address"] | null = null;
    let billingAddress: Order["billingAddress"] | null = null;
    if (validationData.guest) {
      // An account with this email (capitals ignored): a verified one must sign in. An unverified one can't sign in
      // until the email is verified, so the guest checkout goes through; the order joins the account once the
      // customer verifies the email and signs in.
      const email = String(validationData!.email || "").trim().toLowerCase();
      const matches = await payload.find({
        collection: "customers",
        where: { and: [{ email: { like: email } }, { hasAccount: { not_equals: "0" } }] },
        limit: 20,
        depth: 0,
        pagination: false,
        select: { email: true, _verified: true },
      });
      const account: any = matches.docs.find((c: any) => String(c.email || "").toLowerCase() === email);

      if (account?._verified) {
        const settings: any = await getCachedGlobal("settings" as keyof Config["globals"], 1)().catch(() => null);
        const message = settings?.emailCodeSettings?.enabled
          ? "You already have an account with us. Please log in to continue. You can sign in with a code sent to this email, no password needed."
          : "You already have an account with us. Please log in to continue.";
        return NextResponse.json({ error: message, errors: { email: message } }, { status: 400 });
      }

      address = {
        firstName: validationData.address.firstName,
        lastName: validationData.address.lastName,
        address: validationData.address.address,
        street: validationData.address.street,
        apartment: validationData.address.apartment,
        building: validationData.address.building,
        floor: validationData.address.floor,
        city: validationData.address.city,
        country: validationData.address.country,
        state: validationData.address.state,
        postalCode: validationData.address.postalCode,
        phoneCountryCode: validationData.address.phoneCountryCode,
        phone: Number(validationData.address.phone),
        isDefaultShipping: true,
      };

      if (validationData.useShippingAsBilling) {
        billingAddress = address;
      } else if (validationData.billingAddress) {
        billingAddress = {
          firstName: validationData.billingAddress.firstName,
          lastName: validationData.billingAddress.lastName,
          address: validationData.billingAddress.address,
          street: validationData.billingAddress.street,
          apartment: validationData.billingAddress.apartment,
          building: validationData.billingAddress.building,
          floor: validationData.billingAddress.floor,
          city: validationData.billingAddress.city,
          country: validationData.billingAddress.country,
          state: validationData.billingAddress.state,
          postalCode: validationData.billingAddress.postalCode,
          phoneCountryCode: validationData.billingAddress.phoneCountryCode,
          phone: Number(validationData.billingAddress.phone),
          isDefaultShipping: false,
        };
      } else {
        return NextResponse.json({ error: "Billing address is required if not using shipping address as billing." }, { status: 400 });
      }
    } else {
      const customer = req.user;
      if (!customer) {
        return NextResponse.json({ error: "You must be logged in to place an order." }, { status: 401 });
      }

      if (customer && customer.collection === "customers") {
        customerId = customer.id;
        // Get the address from customer's saved addresses
        const customerData = await payload.findByID({
          collection: "customers",
          id: customerId,
        });
        isTestOrder = !!customerData?.isTestCustomer;

        if (customerData && customerData.address && Array.isArray(customerData.address.items)) {
          const savedAddress = customerData.address.items.find((addr) => addr.id === validationData.shippingAddressId);
          if (savedAddress) {
            address = {
              firstName: savedAddress.firstName,
              lastName: savedAddress.lastName,
              address: savedAddress.address,
              street: savedAddress.street,
              apartment: savedAddress.apartment,
              building: savedAddress.building,
              floor: savedAddress.floor,
              city: savedAddress.city,
              country: savedAddress.country,
              state: savedAddress.state,
              postalCode: savedAddress.postalCode,
              phoneCountryCode: savedAddress.phoneCountryCode,
              phone: savedAddress.phone,
              isDefaultShipping: savedAddress.isDefaultShipping,
            };
          } else {
            return NextResponse.json({ error: "The selected shipping address is invalid, Please select a valid address." }, { status: 400 });
          }

          const billingSavedAddress = customerData.address.items.find((addr) => addr.id === validationData.billingAddressId);
          if (billingSavedAddress) {
            billingAddress = {
              firstName: billingSavedAddress.firstName,
              lastName: billingSavedAddress.lastName,
              address: billingSavedAddress.address,
              street: billingSavedAddress.street,
              apartment: billingSavedAddress.apartment,
              building: billingSavedAddress.building,
              floor: billingSavedAddress.floor,
              city: billingSavedAddress.city,
              country: billingSavedAddress.country,
              state: billingSavedAddress.state,
              postalCode: billingSavedAddress.postalCode,
              phoneCountryCode: billingSavedAddress.phoneCountryCode,
              phone: billingSavedAddress.phone,
              isDefaultShipping: billingSavedAddress.isDefaultShipping,
            };
          } else {
            return NextResponse.json({ error: "The selected billing address is invalid, Please select a valid address." }, { status: 400 });
          }
        } else {
          return NextResponse.json({ error: "No saved addresses found for your account, Please add an address before placing an order." }, { status: 400 });
        }
      } else {
        return NextResponse.json({ error: "You session has expired, please reload the page to create a new session." }, { status: 401 });
      }
    }
    const cookiesInstance = await cookies();
    const cartId = cookiesInstance.get("cartId");
    if (!cartId) {
      return NextResponse.json({ error: "Your cart is empty" }, { status: 400 });
    }

    // Offers and the coupon are worked out for whoever places the order (a guest: nobody), not for the customer
    // the cart was last saved with, who may have signed out since
    const cart = await getCart(cartId.value, validationData.locale, { customerId: validationData.guest ? null : customerId });
    if (!cart || !cart.items || cart.items.length === 0) {
      return NextResponse.json({ error: "Your cart is empty" }, { status: 400 });
    }
    const appliedCouponId = typeof cart.appliedCoupon === "object" ? cart.appliedCoupon?.id : cart.appliedCoupon;
    if (appliedCouponId) {
      // The cart shows the coupon without its list of customers, so it is read again here
      const coupon = await payload.findByID({ collection: "coupons", id: appliedCouponId, depth: 0 }).catch(() => null);
      const buyer = customerId && !validationData.guest ? await payload.findByID({ collection: "customers", id: customerId, depth: 0, select: { groups: true } }).catch(() => null) : null;
      if (coupon && !ruleIsAvailable(coupon, buyer as any)) {
        return NextResponse.json({ error: "This coupon can't be used for this order. Please remove it, or sign in to the account it was given to." }, { status: 400 });
      }
    }

    let shipping = await calculateShippingById(validationData.deliveryMethodId, address.country, address.city, cart.subtotal);
    // An offer (cart rule) makes delivery free
    if (cart.freeDelivery) {
      shipping = { baseCost: 0, tax: 0, total: 0, isFree: true };
    }
    const currency = await getCurrentCurrency(salesChannel);
    if (!currency) {
      return NextResponse.json({ error: "Sales channel currency is not properly configured." }, { status: 500 });
    }

    const defaultCurrency = getDefaultCurrency(salesChannel);
    const exchangeRate = getExchangeRate(defaultCurrency, currency, salesChannel); // Using current currency for both params to get 1:1 rate

    const tax = await calculateTax(address.country!, cart.total);
    const total = cart.total + tax.taxAmount + shipping.total;
    const computedCartTotal = total * Number(exchangeRate || 1);
    if (total.toFixed(1) != validationData.cartTotal.toFixed(1)) {
      console.error("Cart total mismatch. Computed total:", tax.taxAmount, shipping.total, cart.total);
      return NextResponse.json({ error: `Cart total ${total.toFixed(1)} ${validationData.cartTotal.toFixed(1)} has changed, Please review your order before placing it or reload the page to update the changes.` }, { status: 400 });
    }

    if (total <= 0) {
      return NextResponse.json({ error: "Order cannot be placed at this time, Your cart is empty, Please add items to your cart before placing an order." }, { status: 400 });
    }

    const paymentMethod = await payload.findByID({
      collection: "payment-method",
      id: validationData.paymentMethodId,
    });

    if (!paymentMethod || !paymentMethod.active) {
      return NextResponse.json({ error: "The selected payment method is invalid, Please select a valid payment method." }, { status: 400 });
    }
    const paymentAdapter = await getPaymentAdapter(paymentMethod.type);
    if (!paymentAdapter) {
      return NextResponse.json({ error: "The selected payment method is not available, Please select a different payment method." }, { status: 500 });
    }

    // Test customers: only gateways whose test/sandbox mode is configured (no real money)
    if (isTestOrder && !paymentAdapter.isTestModeConfigured?.(paymentMethod)) {
      return NextResponse.json({ error: `Test order: "${paymentMethod.name}" has no test/sandbox credentials configured. Add them to the payment method or choose another one.` }, { status: 400 });
    }

    let productIds = cart.items.map((item) => (typeof item.product === "string" ? item.product : item.product.id));
    productIds = Array.from(new Set(productIds)); //get unique ids

    const productsMap: Record<string, Product> = {};
    const products = await payload.find({
      collection: "products",
      where: {
        id: {
          in: productIds,
        },
      },
      limit: productIds.length,
    });

    products.docs.forEach((product) => {
      productsMap[product.id] = product;
    });

    const items = cart.items
      .map((item) => {
        const populatedProduct = typeof item.product === "string" ? null : item.product;
        if (!populatedProduct || populatedProduct._status !== "published") {
          return null;
        }
        const product = productsMap[populatedProduct.id];
        if (!product || !isInStock(product, item.variantOptions, item.quantity || 1, item.bundleChoices)) {
          return null;
        }
        const image = product.images && product.images.length > 0 ? (product.images[0] as ProductMedia).id : null;
        const salePrice = populatedProduct.salePrice && populatedProduct.salePrice > 0 && populatedProduct.salePrice < populatedProduct.price ? populatedProduct.salePrice : populatedProduct.price;
        return {
          product: populatedProduct.id,
          variantOptions: item.variantOptions || null,
          image,
          quantity: item.quantity || 1,
          price: salePrice || 0,
          metaData: item.variantOptions || null,
          ...(item.bundleChoices?.length && { bundleChoices: item.bundleChoices.map((c) => ({ group: c.group, product: typeof c.product === "string" ? c.product : c.product.id })) }),
        };
      })
      .filter((itm) => itm !== null); // Remove null items

    // Free gifts from offers: separate lines at price 0 (reduced from stock like any other item)
    const giftItems = (cart.gifts || [])
      .filter((gift) => isInStock(gift.product, gift.variantOptions, gift.quantity))
      .map((gift) => ({
        product: gift.product.id,
        variantOptions: gift.variantOptions || null,
        image: gift.product.images && gift.product.images.length > 0 ? ((gift.product.images[0] as ProductMedia)?.id ?? (gift.product.images[0] as string)) : null,
        quantity: gift.quantity,
        price: 0,
        metaData: gift.variantOptions || null,
        isGift: true,
      }));

    if (cart.items.length !== items.length) {
      const unavailableProducts = cart.items
        .filter((item) => {
          const populatedProduct = typeof item.product === "string" ? null : item.product;
          if (!populatedProduct || populatedProduct._status !== "published") {
            return true;
          }
          return !populatedProduct || !isInStock(productsMap[populatedProduct.id] || populatedProduct, item.variantOptions, item.quantity || 1, item.bundleChoices);
        })
        .map((item) => {
          const product = productsMap[(item.product as Product).id];
          return product ? product.title : "Unknown Product";
        })
        .join(", ");

      return NextResponse.json({ error: `${unavailableProducts} are not available or not in stock. Please review your cart before placing the order.` }, { status: 400 });
    }

    if (validationData.guest) {
      const newCustomer = await payload.create({
        collection: "customers",
        disableVerificationEmail: true,
        data: {
          email: `guest_${Math.floor(Date.now() / 1000)}@email.com`,
          displayName: `${validationData!.address.firstName} ${validationData!.address.lastName} - Guest`,
          contact_email: validationData!.email,
          firstName: validationData!.address.firstName,
          lastName: validationData!.address.lastName,
          password: Math.random().toString(36).slice(-8),
          hasAccount: "0",
          _verified: true,
          address: {
            items: [address, ...(billingAddress && billingAddress !== address ? [billingAddress] : [])],
          },
        },
      });
      customerId = newCustomer.id;
    }

    const backendCalculatedTotal = getActualComputedTotal(items, cart.discount, shipping.total, tax.taxAmount);

    if (backendCalculatedTotal.toFixed(1) !== validationData.cartTotal.toFixed(1)) {
      console.error("Cart total mismatch. Backend Computed total:", backendCalculatedTotal);
      return NextResponse.json(
        {
          error: `Cart total has changed to ${backendCalculatedTotal.toFixed(1)}. Please review your order before placing it or reload the page to update the changes.`,
        },
        { status: 400 },
      );
    }

    const order = await payload.create({
      collection: "orders",
      data: {
        orderedBy: customerId!,
        status: "pending",
        isTest: isTestOrder,
        // Where the visit started (set by the Catalog app), so the order shows it
        source: cleanSource(cookiesInstance.get(SOURCE_COOKIE)?.value) || undefined,
        discountTotal: cart.discount,
        rulesDiscount: cart.rulesDiscount || 0,
        appliedRules: (cart.offers || []).map((offer) => offer.id),
        couponCode: typeof cart.appliedCoupon === "string" ? cart.appliedCoupon : cart.appliedCoupon?.code || "",
        subtotal: cart.subtotal,
        shippingTotal: shipping.total,
        isFreeShipping: shipping.isFree,
        tax: tax.taxAmount,
        total: total,
        paymentMethod: validationData.paymentMethodId,
        shippingMethod: validationData.deliveryMethodId,
        orderNote: validationData.orderNote || "",
        exchangeRate: exchangeRate,
        customerCurrency: currency,
        customerTotal: computedCartTotal,
        salesChannel,
        items: [...items, ...giftItems],
        address: {
          firstName: address.firstName,
          lastName: address.lastName,
          country: address.country,
          city: address.city,
          address: address.address,
          street: address.street,
          apartment: address.apartment,
          building: address.building,
          floor: address.floor,
          state: address.state,
          postalCode: address.postalCode,
          phoneCountryCode: address.phoneCountryCode,
          phone: address.phone,
        },
        billingAddress,
      },
    });

    // The cart's timeline shows the order it became
    try {
      const { docs: cartDocs } = await payload.find({ collection: "cart", where: { cartId: { equals: cartId.value } }, limit: 1, depth: 0, select: { id: true } as any });
      if (cartDocs[0]) await addActivity(payload, "cart", cartDocs[0].id, { kind: "placed", key: "activity_cartOrderPlaced", values: { orderId: order.orderId ?? "" }, by: customerId && !validationData.guest ? "@common_customer" : "@common_guest" });
    } catch {}

    const response = NextResponse.json({ success: true, id: order.id });
    response.cookies.set(CHECKOUT_COOKIE, `${order.id}.${checkoutMac(payload.secret, String(order.id))}`, {
      path: "/api",
      httpOnly: true,
      sameSite: "lax", // sent when the payment gateway sends the shopper back
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24,
    });
    return response;
  } catch (error) {
    console.error("Error in /orders/create endpoint:", error);
    return NextResponse.json({ error: "An unexpected error occurred." }, { status: 500 });
  }
};
