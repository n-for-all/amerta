/**
 * @module Collections/Orders/Handlers
 * @title Send Order Email Handler
 * @description This handler sends emails related to order status changes. It validates the request, fetches the order and customer details, and sends the appropriate email based on the action specified.
 */

import { NextResponse } from "next/server";
import { PayloadRequest } from "payload";
import { Order, Customer } from "@/payload-types";
import { addActivity, staffName, withActivityActor } from "@/amerta/fields/activity";
import { sendAbandonedOrderEmail, noteText, resultText, RESULT_KEYS } from "@/amerta/collections/CronJobs/abandoned";
import { at } from "@/amerta/i18n/admin";
import { sendNewOrderEmail, sendInvoiceEmail, sendProcessingOrderEmail, sendShippedOrderEmail, sendCompletedOrderEmail, sendCancelledOrderEmail, sendRefundedOrderEmail, sendOnHoldOrderEmail } from "@/amerta/utilities/emails/sendOrderEmail"; // Update your path

// Emails sent from the order's Email Actions are logged on its Activity tab as sent by this staff member
export const sendOrderEmailHandler = async (req: PayloadRequest): Promise<Response> => withActivityActor(staffName(req.user), () => handleSendOrderEmail(req));

const handleSendOrderEmail = async (req: PayloadRequest): Promise<Response> => {
  const { payload, routeParams } = req;
  const id = routeParams?.id as string;

  if (!id) {
    return NextResponse.json({ error: at("orderEmails_missingOrderId", null, req) }, { status: 400 });
  }

  try {
    const body = await req.json!();
    const { action } = body;

    // 1. Fetch the Order from DB
    const order = await payload.findByID({
      collection: "orders",
      id,
    });

    if (!order) {
      return NextResponse.json({ error: at("reminder_orderNotFound", null, req) }, { status: 404 });
    }

    // Abandoned order: only if it is still waiting for payment, checked with the payment gateway first
    if (action === "send_abandoned_order") {
      const outcome = await sendAbandonedOrderEmail(payload, order.id, { manual: true });
      if (!outcome.sent) {
        await addActivity(payload, "orders", order.id, { kind: "reminder", key: "activity_reminderNotSent", values: { result: `@${RESULT_KEYS[outcome.result]}` }, ...(outcome.noteKey ? { noteKey: outcome.noteKey, noteValues: outcome.noteValues } : { note: outcome.note }) });
        return NextResponse.json({ error: at("orderActions_notSent", { reason: noteText(outcome, req) || resultText(outcome, req) }, req) }, { status: 400 });
      }
      return NextResponse.json({ success: true, message: noteText(outcome, req) || resultText(outcome, req) });
    }

    // 2. Resolve Customer
    let customer: Customer | null = null;
    if (order.orderedBy) {
      if (typeof order.orderedBy === "object") {
        customer = order.orderedBy as Customer;
      } else {
        customer = await payload.findByID({
          collection: "customers",
          id: order.orderedBy as string,
        });
      }
    }

    if (!customer) {
      return NextResponse.json({ error: at("orderEmails_noCustomer", null, req) }, { status: 400 });
    }

    // 3. Execute Action
    switch (action) {
      case "resend_receipt":
        await sendNewOrderEmail(customer, order, false);
        break;

      case "resend_invoice":
        await sendInvoiceEmail(customer, order);
        break;

      case "send_status_email":
        // Sends the email matching the CURRENT status in the DB
        switch (order.status) {
          case "processing":
            await sendProcessingOrderEmail(customer, order);
            break;
          case "shipped":
            await sendShippedOrderEmail(customer, order);
            break;
          case "completed":
            await sendCompletedOrderEmail(customer, order);
            break;
          case "cancelled":
            await sendCancelledOrderEmail(customer, order);
            break;
          case "refunded":
            await sendRefundedOrderEmail(customer, order);
            break;
          case "on-hold":
            await sendOnHoldOrderEmail(customer, order);
            break;
          default:
            return NextResponse.json({ error: at("orderEmails_noTemplateForStatus", { status: order.status }, req) }, { status: 400 });
        }
        break;

      default:
        return NextResponse.json({ error: at("common_unknownAction", null, req) }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Email API Error:", error);
    return NextResponse.json({ error: at("common_somethingWentWrong", null, req) }, { status: 500 });
  }
};
