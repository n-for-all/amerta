import { getPayload } from "payload";
import configPromise from "@payload-config";
import { getDefaultCurrency } from "./get-default-currency";
import { getOrderById } from "./get-order-by-id";
import { Customer, Payment, SalesChannel } from "@/payload-types";
import { sendNewOrderEmail } from "@/amerta/utilities/emails/sendOrderEmail";

export const saveOrderPayment = async ({
  paymentMethodId,
  transactionId,
  gateway,
  amount,
  currency,
  status,
  orderId,
  rawResponse,
  automatic = false,
}: {
  paymentMethodId: string;
  transactionId: string;
  gateway: string;
  amount: number;
  currency: string;
  status: "pending" | "success" | "failed" | "refunded";
  orderId: string;
  rawResponse: any;
  /** A subscription renewal charged by the shop without the customer */
  automatic?: boolean;
}) => {
  const order = await getOrderById({ id: orderId });
  if (!order) {
    throw new Error(`Order with ID ${orderId} not found`);
  }

  const orderCurrency = getDefaultCurrency(order.salesChannel as SalesChannel);
  if (!orderCurrency) {
    throw new Error("Default currency is not properly configured in this store");
  }

  const payload = await getPayload({ config: configPromise });

  let payment: Payment | null = null;
  const existingPayment = await payload.find({
    collection: "payments",
    where: {
      order: {
        equals: orderId,
      },
    },
  });

  if (!existingPayment || existingPayment.totalDocs === 0) {
    payment = await payload.create({
      collection: "payments",
      data: {
        order: order.id,
        amount: amount,
        currency: currency,
        amountInDefaultCurrency: order.total,
        defaultCurrency: orderCurrency.id,
        status: status,
        gateway: gateway,
        transactionId: transactionId,
        paymentMethod: paymentMethodId,
        rawResponse,
        salesChannel: (order.salesChannel as SalesChannel).id,
      },
    });
  } else {
    payment = existingPayment.docs[0]!;
    payment = await payload.update({
      collection: "payments",
      id: payment.id,
      data: {
        amount: amount,
        currency: currency,
        amountInDefaultCurrency: order.total,
        defaultCurrency: orderCurrency.id,
        status: status,
        gateway: gateway,
        transactionId: transactionId,
        paymentMethod: paymentMethodId,
        rawResponse,
      },
    });
  }
  //send order confirmation email if payment is successful and order was pending
  if (status == "success" && order.status === "pending") {
    await payload.update({
      collection: "orders",
      id: orderId,
      data: { status: "processing", paidAt: new Date().toISOString() },
    });
    if (order.orderedBy) {
      try {
        // Paid order: notify the customer AND the store staff ("new_order" template recipients).
        // (The admin email was previously disabled here, so staff were never notified.)
        // A subscription renewal: the customer gets the subscription's own receipt instead
        await sendNewOrderEmail(order.orderedBy as Customer, order, true, !order.subscription);
      } catch (e) {
        console.error("Error sending order confirmation email:", e);
      }
    }
    // Subscriptions: a checkout with subscription items starts them, a paid renewal brings its subscription back to active
    if (order.subscription || (order.items || []).some((item: any) => item.subscription?.every)) {
      try {
        const { onOrderPaid } = await import("@/amerta/collections/Subscriptions/renewal");
        await onOrderPaid({ orderId: order.id, transactionId, raw: rawResponse, paymentMethodId, automatic });
      } catch (e) {
        console.error("Error starting or renewing the subscription of this order:", e);
      }
    }
  }

  return payment;
};
