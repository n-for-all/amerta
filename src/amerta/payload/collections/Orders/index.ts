/**
 * @module Collections/Orders
 * @title Orders Collection
 * @description This module defines the collections related to the orders functionality in Amerta, including order details, status, and related handlers.
 */

import { type CollectionConfig } from "payload";

import { admins } from "../../access/admins";
import { adminsOrOrderedBy } from "./access/adminsOrOrderedBy";
import { populateOrderedBy } from "./hooks/populateOrderedBy";
import { activityField, addActivity, currentActor, keepStoredValue, staffName } from "@/amerta/fields/activity";
import { L, type AdminKey } from "@/amerta/i18n/admin";
import { addressField } from "@/amerta/fields/addressField";
import { createOrder } from "./handlers/create-order";
import { populateOrderData } from "./hooks/populateOrderData";
import { checkPaymentStatus, lookupOrderPaymentHandler } from "./handlers/check-status";
import { sendOrderEmailHandler } from "./handlers/send-email-handler";
import { withGuard } from "@/amerta/utilities/withGuard";
import { sendToN8N } from "./hooks/sendToN8N";
import { processAppOrderHooks, processAppOrderDeleted } from "@/amerta/apps/appHooks";

const ORDER_STATUS_KEYS: Record<string, AdminKey> = { pending: "orderStatus_pending", processing: "orderStatus_processing", shipped: "orderStatus_shipped", completed: "orderStatus_completed", cancelled: "orderStatus_cancelled", refunded: "orderStatus_refunded", "on-hold": "orderStatus_onHold" };

export const Orders: CollectionConfig = {
  slug: "orders",
  // The admin's quick search finds an order by its number, the names on it, or its customer's name and email
  custom: { search: { fields: ["address.firstName", "address.lastName", "billingAddress.firstName", "billingAddress.lastName"], through: { field: "orderedBy", collection: "customers" }, order: 2 } },
  versions: false,
  admin: {
    group: "",
    useAsTitle: "orderId",
    defaultColumns: ["orderId", "createdAt", "orderedBy", "status", "source", "isTest"],
    components: {
      edit: {
        beforeDocumentControls: [
          {
             path: "@/amerta/components/Order/Actions/index#OrderActions", 
             exportName: 'OrderActions'
          }
        ]
      }
    }
  },
  hooks: {
    beforeChange: [populateOrderData],
    afterChange: [
      sendToN8N,
      processAppOrderHooks,
      // The order's Activity timeline: placed, and every status change
      async ({ doc, previousDoc, operation, req, context }) => {
        if (context?.inventoryAdjustment) return doc;
        const by = currentActor() || (req.user ? staffName(req.user) : operation === "create" ? "@common_customer" : "@common_automatic");
        if (operation === "create") {
          await addActivity(req.payload, "orders", doc.id, { kind: "placed", key: doc.isTest ? "activity_orderPlacedTest" : "activity_orderPlaced", by });
        } else if (previousDoc?.status && previousDoc.status !== doc.status) {
          const word = (value: string) => (ORDER_STATUS_KEYS[value] ? `@${ORDER_STATUS_KEYS[value]}` : value);
          await addActivity(req.payload, "orders", doc.id, { kind: "status", key: "activity_statusChanged", values: { from: word(previousDoc.status), to: word(doc.status) }, by });
        }
        return doc;
      },
    ],
    afterDelete: [processAppOrderDeleted],
  },
  access: {
    read: adminsOrOrderedBy,
    update: admins,
    create: admins,
    delete: admins,
  },
  fields: [
    {
      name: "orderId",
      type: "text",
      label: L("label_orderId"),
      unique: true,
      admin: {
        position: "sidebar",
        readOnly: true,
        description: L("orders_automaticallyGeneratedOrderId"),
      },
    },
    {
      name: "orderCounter",
      label: L("label_orderCounter"),
      type: "number",
      admin: {
        hidden: true,
      },
    },
    {
      name: "orderedBy",
      label: L("label_orderedBy"),
      type: "relationship",
      relationTo: "customers",
      required: true,
      hooks: {
        beforeChange: [populateOrderedBy],
      },
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "claimedBy",
      label: L("orders_claimedBy"),
      type: "relationship",
      relationTo: "customers",
      admin: {
        readOnly: true,
        position: "sidebar",
        condition: (data) => !!data?.claimedBy,
        description: L("orders_claimedByDescription"),
      },
    },
    {
      name: "lastReminderAt",
      label: L("reminders_lastReminded"),
      type: "date",
      hooks: { beforeChange: [keepStoredValue] },
      admin: {
        readOnly: true,
        position: "sidebar",
        date: { pickerAppearance: "dayAndTime" },
        condition: (data) => !!data?.lastReminderAt,
        description: L("reminders_orderLastDescription"),
      },
    },
    {
      name: "remindersSent",
      label: L("reminders_sent"),
      type: "number",
      defaultValue: 0,
      hooks: { beforeChange: [keepStoredValue] },
      admin: {
        readOnly: true,
        position: "sidebar",
        condition: (data) => !!data?.remindersSent,
      },
    },
    {
      name: "salesChannel",
      label: L("label_salesChannel"),
      type: "relationship",
      relationTo: "sales-channel",
      required: true,
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "source",
      type: "text",
      label: L("label_source"),
      index: true,
      admin: {
        position: "sidebar",
        readOnly: true,
        description: L("orders_whereTheOrderCameFromEG"),
      },
    },
    {
      name: "status",
      label: L("cron_status"),
      type: "select",
      defaultValue: "pending",
      options: [
        {
          label: L("orderStatus_pending"),
          value: "pending",
        },
        {
          label: L("orderStatus_processing"),
          value: "processing",
        },
        {
          label: L("orderStatus_shipped"),
          value: "shipped",
        },
        {
          label: L("orderStatus_completed"),
          value: "completed",
        },
        {
          label: L("orderStatus_cancelled"),
          value: "cancelled",
        },
        {
          label: L("orderStatus_refunded"),
          value: "refunded",
        },
        {
          label: L("orderStatus_onHold"),
          value: "on-hold",
        },
      ],
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "isTest",
      label: L("label_testOrder"),
      type: "checkbox",
      defaultValue: false,
      access: {
        update: admins,
      },
      admin: {
        position: "sidebar",
        readOnly: true,
        description: L("orders_placedByATestCustomerAnd"),
      },
    },
    {
      name: "stockReduced",
      label: L("label_stockReduced"),
      type: "checkbox",
      defaultValue: false,
      admin: {
        hidden: true,
      },
    },
    {
      name: "orderNote",
      type: "textarea",
      label: L("label_orderNote"),
      admin: {
        readOnly: true,
        position: "sidebar",
        description: L("orders_customerSNotesOrSpecialInstructionsFor"),
      },
    },
    {
      type: "tabs",
      tabs: [
        {
          label: L("label_details"),
          fields: [
            {
              type: "row",
              fields: [],
              admin: {
                components: {
                  Field: "@/amerta/components/Order#OrderAdmin",
                },
              },
            },
          ],
          admin: {
            components: {
              Field: "@/amerta/components/Order#OrderAdmin",
            },
            custom: { currency: "" },
          },
        },
        {
          label: L("label_edit"),
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "subtotal",
                  label: L("label_subtotal"),
                  type: "number",
                  required: true,
                  min: 0,
                  admin: {
                    width: "50%",
                    readOnly: true,
                    description: L("orders_automaticallyCalculatedFromItems"),
                  },
                },
                {
                  name: "shippingTotal",
                  label: L("label_shippingTotal"),
                  type: "number",
                  required: true,
                  min: 0,
                  admin: {
                    width: "50%",
                  },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "discountTotal",
                  label: L("label_discountTotal"),
                  type: "number",
                  defaultValue: 0,
                  min: 0,
                  admin: {
                    width: "50%",
                    description: L("orders_discountAmountAppliedToThisOrder"),
                  },
                },
                {
                  name: "couponCode",
                  label: L("label_couponCode"),
                  type: "text",
                  admin: {
                    width: "50%",
                    description: L("orders_couponCodeUsedForDiscount"),
                  },
                },
              ],
            },
            {
              name: "isFreeShipping",
              label: L("label_isFreeShipping"),
              type: "checkbox",
              defaultValue: false,
              admin: {
                description: L("orders_whetherFreeShippingWasAppliedTo"),
              },
            },
            {
              type: "row",
              fields: [
                {
                  name: "appliedRules",
                  label: L("label_appliedRules"),
                  type: "relationship",
                  relationTo: "cart-rules",
                  hasMany: true,
                  admin: {
                    width: "50%",
                    readOnly: true,
                    description: L("orders_offersCartRulesAppliedToThis"),
                  },
                },
                {
                  name: "rulesDiscount",
                  label: L("label_rulesDiscount"),
                  type: "number",
                  defaultValue: 0,
                  min: 0,
                  admin: {
                    width: "50%",
                    readOnly: true,
                    description: L("orders_partOfTheDiscountThatComes"),
                  },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "total",
                  label: L("label_total"),
                  type: "number",
                  required: true,
                  min: 0,
                  admin: {
                    readOnly: true,
                    description: L("orders_automaticallyCalculatedSubtotalDiscount"),
                  },
                },
                {
                  name: "tax",
                  label: L("label_tax"),
                  type: "number",
                  required: true,
                  min: 0,
                  admin: {
                    description: L("orders_taxesAppliedToThisOrder"),
                  },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "customerTotal",
                  type: "number",
                  label: L("label_presentedTotal"),
                  required: true,
                  admin: {
                    description: L("orders_amountShownToUserEG10000"),
                  },
                },
                {
                  name: "customerCurrency",
                  type: "relationship",
                  relationTo: "currency",
                  label: L("label_presentedCurrency"),
                  required: true,
                  admin: {
                    description: L("orders_currencyShownToUserEGUsd"),
                  },
                },
                {
                  name: "exchangeRate",
                  type: "number",
                  label: L("label_exchangeRateUsed"),
                  required: true,
                  defaultValue: 1,
                  admin: {
                    description: L("orders_exchangeRateFromSalesChannelCurrency"),
                  },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "shippingMethod",
                  label: L("label_shippingMethod"),
                  type: "relationship",
                  relationTo: "shipping",
                  required: true,
                  admin: {
                    width: "50%",
                  },
                },
                {
                  name: "paymentMethod",
                  label: L("label_paymentMethod"),
                  type: "relationship",
                  relationTo: "payment-method",
                  required: true,
                  admin: {
                    width: "50%",
                  },
                },
              ],
            },
            {
              name: "shippingMethodName",
              label: L("label_shippingMethodName"),
              type: "text",
              admin: {
                hidden: true,
              },
            },
            {
              name: "paymentMethodName",
              label: L("label_paymentMethodName"),
              type: "text",
              admin: {
                hidden: true,
              },
            },
            {
              type: "row",
                fields: [
                    {
                        name: "shippingTrackingNumber",
                        label: L("label_shippingTrackingNumber"),
                        type: "text",
                        admin: {
                            width: "50%",
                            description: L("orders_shippingTrackingNumberForThisOrder")
                        }
                    },
                    {
                        name: "shippingCarrier",
                        label: L("label_shippingCarrier"),
                        type: "text",
                        admin: {
                            width: "50%",
                            description: L("orders_shippingCarrierForThisOrderEG")
                        }
                    }
                ]
            },
            {
              name: "paidAt",
              label: L("label_paidAt"),
              type: "date",
              admin: {
                date: {
                  pickerAppearance: "dayAndTime",
                },
              },
            },
            {
              name: "items",
              label: L("label_items"),
              type: "array",
              fields: [
                {
                  name: "product",
                  label: L("label_product"),
                  type: "relationship",
                  relationTo: "products",
                  required: true,
                },
                {
                  name: "variant",
                  label: L("label_variant"),
                  type: "text",
                  admin: {
                    components: {
                      Field: "@/amerta/components/Product/ProductVariant", // <--- Renders your Dynamic Dropdown
                    },
                  },
                //   options: [],
                },
                {
                  name: "image",
                  label: L("label_image"),
                  type: "relationship",
                  relationTo: "product-media",
                },
                {
                  name: "metaData",
                  label: L("label_metaData"),
                  type: "json",
                  admin: {
                    description: L("orders_metadataForTheProducts"),
                    readOnly: true,
                  },
                },
                {
                  name: "productName",
                  label: L("label_productName"),
                  type: "text",
                  admin: {
                    hidden: true,
                  },
                },
                {
                  name: "productSKU",
                  label: L("label_productSku"),
                  type: "text",
                  admin: {
                    hidden: true,
                  },
                },
                {
                  name: "bundleChoices",
                  label: L("label_bundleChoices"),
                  type: "array",
                  admin: { readOnly: true, description: L("orders_productsTheCustomerChoseForA") },
                  fields: [
                    { name: "group", type: "text", required: true },
                    { name: "product", type: "relationship", relationTo: "products", required: true },
                  ],
                },
                {
                  name: "variantText",
                  label: L("label_variantText"),
                  type: "text",
                  admin: {
                    hidden: true,
                    description: L("orders_humanReadableVariantOptionsEGColor"),
                  },
                },
                {
                  type: "row",
                  fields: [
                    {
                      name: "price",
                      label: L("label_price"),
                      type: "number",
                      admin: {
                        readOnly: true,
                      },
                      required: true,
                      min: 0,
                    },
                    {
                      name: "quantity",
                      label: L("label_quantity"),
                      type: "number",
                      min: 1,
                      defaultValue: 1,
                    },
                  ],
                },
                {
                  name: "isGift",
                  label: L("label_isGift"),
                  type: "checkbox",
                  defaultValue: false,
                  admin: {
                    readOnly: true,
                    description: L("orders_addedForFreeByAnOffer"),
                  },
                },
              ],
            },
            {
              name: "address",
              type: "group",
              label: L("label_shippingAddress"),
              fields: [
                addressField,
                {
                  name: "countryName",
                  label: L("label_countryName"),
                  type: "text",
                  admin: {
                    hidden: true,
                  },
                },
              ],
            },
            {
              name: "billingAddress",
              type: "group",
              label: L("label_billingAddress"),
              fields: [
                addressField,
                {
                  name: "countryName",
                  label: L("label_countryName"),
                  type: "text",
                  admin: {
                    hidden: true,
                  },
                },
              ],
            },
          ],
        },
        {
          label: L("activity_label"),
          fields: [activityField("activity_orderDescription")],
        },
      ],
    },
  ],
  endpoints: [
    {
      path: "/create",
      method: "post",
      handler: createOrder,
    },
    {
      path: "/check-status",
      method: "get",
      handler: checkPaymentStatus,
    },
    {
        path: "/:id/send-email",
        method: "post",
        handler: withGuard(sendOrderEmailHandler)
    },
    {
        path: "/:id/check-payment",
        method: "post",
        handler: withGuard(lookupOrderPaymentHandler)
    }
  ],
};
