/**
 * @module Collections/Orders
 * @title Orders Collection
 * @description This module defines the collections related to the orders functionality in Amerta, including order details, status, and related handlers.
 */

import { type CollectionConfig } from "payload";

import { admins } from "../../access/admins";
import { adminsOrOrderedBy } from "./access/adminsOrOrderedBy";
import { populateOrderedBy } from "./hooks/populateOrderedBy";
import { addressField } from "@/amerta/fields/addressField";
import { createOrder } from "./handlers/create-order";
import { populateOrderData } from "./hooks/populateOrderData";
import { checkPaymentStatus, lookupOrderPaymentHandler } from "./handlers/check-status";
import { sendOrderEmailHandler } from "./handlers/send-email-handler";
import { withGuard } from "@/amerta/utilities/withGuard";
import { sendToN8N } from "./hooks/sendToN8N";
import { processAppOrderHooks, processAppOrderDeleted } from "@/amerta/apps/appHooks";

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
    afterChange: [sendToN8N, processAppOrderHooks],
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
      label: "Order ID",
      unique: true,
      admin: {
        position: "sidebar",
        readOnly: true,
        description: "Automatically generated order ID",
      },
    },
    {
      name: "orderCounter",
      type: "number",
      admin: {
        hidden: true,
      },
    },
    {
      name: "orderedBy",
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
      name: "salesChannel",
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
      label: "Source",
      index: true,
      admin: {
        position: "sidebar",
        readOnly: true,
        description: "Where the order came from, e.g. catalog. Empty means the regular website.",
      },
    },
    {
      name: "status",
      type: "select",
      defaultValue: "pending",
      options: [
        {
          label: "Pending",
          value: "pending",
        },
        {
          label: "Processing",
          value: "processing",
        },
        {
          label: "Shipped",
          value: "shipped",
        },
        {
          label: "Completed",
          value: "completed",
        },
        {
          label: "Cancelled",
          value: "cancelled",
        },
        {
          label: "Refunded",
          value: "refunded",
        },
        {
          label: "On Hold",
          value: "on-hold",
        },
      ],
      admin: {
        position: "sidebar",
      },
    },
    {
      name: "isTest",
      label: "TEST order",
      type: "checkbox",
      defaultValue: false,
      access: {
        update: admins,
      },
      admin: {
        position: "sidebar",
        readOnly: true,
        description: "Placed by a test customer and paid via the gateway sandbox. Runs every live-order function; delete it to revert.",
      },
    },
    {
      name: "stockReduced",
      type: "checkbox",
      defaultValue: false,
      admin: {
        hidden: true,
      },
    },
    {
      name: "orderNote",
      type: "textarea",
      label: "Order Note",
      admin: {
        readOnly: true,
        position: "sidebar",
        description: "Customer's notes or special instructions for this order",
      },
    },
    {
      name: "subscription",
      type: "relationship",
      relationTo: "subscriptions",
      admin: {
        position: "sidebar",
        readOnly: true,
        condition: (data) => !!data?.subscription,
        description: "The subscription this order renews",
      },
    },
    {
      name: "subscriptionConsent",
      type: "group",
      label: "Subscription consent",
      admin: {
        position: "sidebar",
        readOnly: true,
        condition: (data) => !!data?.subscriptionConsent?.text,
        description: "What the customer agreed to at checkout",
      },
      fields: [
        { name: "text", type: "textarea", label: "Text shown" },
        { name: "acceptedAt", type: "date", label: "Accepted", admin: { date: { pickerAppearance: "dayAndTime" } } },
        { name: "ip", type: "text", label: "IP address" },
        { name: "userAgent", type: "text", label: "Browser" },
        { name: "locale", type: "text", label: "Language" },
      ],
    },
    {
      type: "tabs",
      tabs: [
        {
          label: "Details",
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
          label: "Edit",
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "subtotal",
                  type: "number",
                  required: true,
                  min: 0,
                  admin: {
                    width: "50%",
                    readOnly: true,
                    description: "Automatically calculated from items",
                  },
                },
                {
                  name: "shippingTotal",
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
                  type: "number",
                  defaultValue: 0,
                  min: 0,
                  admin: {
                    width: "50%",
                    description: "Discount amount applied to this order",
                  },
                },
                {
                  name: "couponCode",
                  type: "text",
                  admin: {
                    width: "50%",
                    description: "Coupon code used for discount",
                  },
                },
              ],
            },
            {
              name: "isFreeShipping",
              type: "checkbox",
              defaultValue: false,
              admin: {
                description: "Whether free shipping was applied to this order",
              },
            },
            {
              type: "row",
              fields: [
                {
                  name: "appliedRules",
                  type: "relationship",
                  relationTo: "cart-rules",
                  hasMany: true,
                  admin: {
                    width: "50%",
                    readOnly: true,
                    description: "Offers (cart rules) applied to this order",
                  },
                },
                {
                  name: "rulesDiscount",
                  type: "number",
                  defaultValue: 0,
                  min: 0,
                  admin: {
                    width: "50%",
                    readOnly: true,
                    description: "Part of the discount that comes from offers (the rest is the coupon)",
                  },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "total",
                  type: "number",
                  required: true,
                  min: 0,
                  admin: {
                    readOnly: true,
                    description: "Automatically calculated: subtotal - discount + shipping",
                  },
                },
                {
                  name: "tax",
                  type: "number",
                  required: true,
                  min: 0,
                  admin: {
                    description: "Taxes applied to this order",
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
                  label: "Presented Total",
                  required: true,
                  admin: {
                    description: "Amount shown to user (e.g. 100.00)",
                  },
                },
                {
                  name: "customerCurrency",
                  type: "relationship",
                  relationTo: "currency",
                  label: "Presented Currency",
                  required: true,
                  admin: {
                    description: "Currency shown to user (e.g. USD)",
                  },
                },
                {
                  name: "exchangeRate",
                  type: "number",
                  label: "Exchange Rate Used",
                  required: true,
                  defaultValue: 1,
                  admin: {
                    description: "Exchange rate from sales channel currency to customer currency at the time of order",
                  },
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "shippingMethod",
                  type: "relationship",
                  relationTo: "shipping",
                  required: true,
                  admin: {
                    width: "50%",
                  },
                },
                {
                  name: "paymentMethod",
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
              type: "text",
              admin: {
                hidden: true,
              },
            },
            {
              name: "paymentMethodName",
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
                        type: "text",
                        admin: {
                            width: "50%",
                            description: "Shipping tracking number for this order"
                        }
                    },
                    {
                        name: "shippingCarrier",
                        type: "text",
                        admin: {
                            width: "50%",
                            description: "Shipping carrier for this order (e.g. UPS, FedEx)"
                        }
                    }
                ]
            },
            {
              name: "paidAt",
              type: "date",
              admin: {
                date: {
                  pickerAppearance: "dayAndTime",
                },
              },
            },
            {
              name: "items",
              type: "array",
              fields: [
                {
                  name: "product",
                  type: "relationship",
                  relationTo: "products",
                  required: true,
                },
                {
                  name: "variant",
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
                  type: "relationship",
                  relationTo: "product-media",
                },
                {
                  name: "metaData",
                  type: "json",
                  admin: {
                    description: "Metadata for the products.",
                    readOnly: true,
                  },
                },
                {
                  name: "productName",
                  type: "text",
                  admin: {
                    hidden: true,
                  },
                },
                {
                  name: "productSKU",
                  type: "text",
                  admin: {
                    hidden: true,
                  },
                },
                {
                  name: "bundleChoices",
                  type: "array",
                  admin: { readOnly: true, description: "Products the customer chose for a bundle" },
                  fields: [
                    { name: "group", type: "text", required: true },
                    { name: "product", type: "relationship", relationTo: "products", required: true },
                  ],
                },
                {
                  name: "variantText",
                  type: "text",
                  admin: {
                    hidden: true,
                    description: "Human readable variant options (e.g., 'Color: Red, Size: Large')",
                  },
                },
                {
                  type: "row",
                  fields: [
                    {
                      name: "price",
                      type: "number",
                      admin: {
                        readOnly: true,
                      },
                      required: true,
                      min: 0,
                    },
                    {
                      name: "quantity",
                      type: "number",
                      min: 1,
                      defaultValue: 1,
                    },
                  ],
                },
                {
                  name: "isGift",
                  type: "checkbox",
                  defaultValue: false,
                  admin: {
                    readOnly: true,
                    description: "Added for free by an offer",
                  },
                },
                {
                  name: "subscription",
                  type: "group",
                  label: "Subscription",
                  admin: {
                    readOnly: true,
                    condition: (_, sibling) => !!sibling?.subscription?.every,
                    description: "Bought as a subscription that renews on its own",
                  },
                  fields: [
                    {
                      type: "row",
                      fields: [
                        { name: "every", type: "number", admin: { width: "33%" } },
                        { name: "unit", type: "select", options: ["day", "week", "month"], admin: { width: "33%" } },
                        { name: "discount", type: "number", label: "Discount (%)", admin: { width: "33%" } },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              name: "address",
              type: "group",
              label: "Shipping Address",
              fields: [
                addressField,
                {
                  name: "countryName",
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
              label: "Billing Address",
              fields: [
                addressField,
                {
                  name: "countryName",
                  type: "text",
                  admin: {
                    hidden: true,
                  },
                },
              ],
            },
          ],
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
