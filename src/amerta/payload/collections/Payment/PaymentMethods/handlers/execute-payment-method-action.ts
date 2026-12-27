/**
 * @module Collections/PaymentMethods/Handlers
 * @title Execute Payment Method Action
 * @description This module defines the handler for executing payment method actions in the Payment Methods collection in Amerta, including settings, confirmation, and execution of payment actions.
 */

import { Currency, Order, PaymentMethod } from "@/payload-types";
import { getServerSideURL } from "@/amerta/utilities/getURL";
import { getPaymentAdapter, isTestPayment } from "@/amerta/payments";
import { getCurrencyByCode } from "@/amerta/core/utilities/get-currency-by-code";
import { getDefaultCurrency } from "@/amerta/core/utilities/get-default-currency";
import { getExchangeRate } from "@/amerta/core/utilities/get-exchange-rate";
import { getSalesChannel } from "@/amerta/core/utilities/get-sales-channel";
import { sendUncachedResponse } from "@/amerta/utilities/sendUncachedResponse";

export const executePaymentMethodAction = async (req) => {
  const { payload } = req;

  try {
    const { action, amount, orderId, currencyCode, paymentMethodId, paymentIntentId, redirectTo } = await req.json!();
    if (!paymentMethodId) {
      return sendUncachedResponse(400, {
        success: false,
        error: "Payment method ID is required",
      });
    }

    const paymentMethod: PaymentMethod = await payload.findByID({
      collection: "payment-method",
      id: paymentMethodId,
    });

    if (!paymentMethod) {
      return sendUncachedResponse(404, {
        success: false,
        error: "Payment method not found",
      });
    }

    const { type } = paymentMethod;
    const adapter = await getPaymentAdapter(type);
    if (!adapter) {
      return sendUncachedResponse(400, {
        success: false,
        error: "Payment adapter or action not found",
      });
    }

    const salesChannel = await getSalesChannel();
    const currency = await getCurrencyByCode(currencyCode, salesChannel!);
    if (!currency) {
      return sendUncachedResponse(400, {
        success: false,
        error: `Currency ${currencyCode.toUpperCase()} is not supported in this sales channel.`,
      });
    }

    const supportedCurrencies: Currency[] | null = (paymentMethod.currencies || []) as Currency[];
    if (supportedCurrencies === null || supportedCurrencies.length === 0) {
      return sendUncachedResponse(400, {
        success: false,
        error: `No currencies are configured for this payment method.`,
      });
    }
    const found = supportedCurrencies.find((c) => c.code?.toLowerCase() === currencyCode.toLowerCase());

    let exchangeRate = 1;
    let orderCurrency = currencyCode;
    //!if the currency is not found, we don need to convert it to a currency because it is not supported by the payment method
    if (!found) {
      const firstSupportedCurrency = supportedCurrencies[0]!;
      const defaultCurrency = getDefaultCurrency(salesChannel!);
      exchangeRate = getExchangeRate(defaultCurrency, firstSupportedCurrency, salesChannel!);
      orderCurrency = firstSupportedCurrency.code!.toUpperCase();
    }

    let orderAmount = amount;
    orderAmount = (amount * exchangeRate).toFixed(2);

    // Test mode is decided here, server-side, from the order (or the logged-in test customer)
    let order: Order | null = null;
    if (orderId) {
      try {
        order = await payload.findByID({ collection: "orders", id: String(orderId), depth: 1 });
      } catch {
        order = null;
      }
      if (!order) {
        return sendUncachedResponse(404, { success: false, error: "Order not found" });
      }
      // Once there is an order, what is charged is the order's total, worked out here like at confirm: the amount the
      // browser sends is only for showing the card form before the order exists
      const customerCurrency = order.customerCurrency as Currency | null;
      if (!order.customerTotal || !customerCurrency || typeof customerCurrency !== "object") {
        return sendUncachedResponse(400, { success: false, error: "Payment amount or currency is missing from the order." });
      }
      const supported = supportedCurrencies.find((c) => c.code?.toLowerCase() === customerCurrency.code?.toLowerCase());
      if (supported) {
        exchangeRate = 1;
        orderCurrency = customerCurrency.code!;
        orderAmount = Number(order.customerTotal).toFixed(2);
      } else {
        const firstSupportedCurrency = supportedCurrencies[0]!;
        exchangeRate = getExchangeRate(customerCurrency, firstSupportedCurrency, salesChannel!);
        orderCurrency = firstSupportedCurrency.code!.toUpperCase();
        orderAmount = (order.customerTotal * exchangeRate).toFixed(2);
      }
    }
    const context = { isTest: isTestPayment(order, req.user) };

    // Where a payment page sends the shopper back: this store only
    const base = getServerSideURL().replace(/\/$/, "");
    const safeRedirect = typeof redirectTo === "string" && (redirectTo === base || redirectTo.startsWith(`${base}/`)) ? redirectTo : base;

    const result = await adapter.executeAction(action, { amount: orderAmount, orderId, currencyCode: orderCurrency, paymentIntentId, redirectTo: safeRedirect }, paymentMethod, context);
    return sendUncachedResponse(200, {
      success: true,
      result,
      amount: orderAmount,
      currency: orderCurrency,
      exchangeRate,
    });
  } catch (error) {
    console.error("Error executing payment method action:", error);
    return sendUncachedResponse(500, {
      success: false,
      error: "Error executing payment method action",
    });
  }
};
