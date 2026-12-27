/**
 * @module Collections/Coupons
 * @title Coupons Collection
 * @description This module defines the collections related to the coupons functionality in Amerta, including coupon codes, discount types, values, and usage restrictions.
 */

import { CollectionConfig } from "payload";

import { L } from "@/amerta/i18n/admin";
import { admins } from "@/amerta/access/admins";

export const Coupons: CollectionConfig = {
  slug: "coupons",
  // Administrators only, like products and orders: the shop applies coupons through the cart (local API), never /api
  access: { read: admins, create: admins, update: admins, delete: admins, readVersions: admins },
  admin: {
    useAsTitle: "code",
    defaultColumns: ["code", "discountType", "discountValue", "status", "expiryDate"],
  },
  fields: [
    {
      name: "code",
      label: L("label_code"),
      type: "text",
      required: true,
      unique: true,
      admin: {
        description: L("coupons_couponCodeEGSummer20"),
      },
    },
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "textarea",
      localized: true,
      required: false,
      admin: {
        description: L("coupons_internalDescriptionOfTheCoupon"),
      },
    },
    {
      name: "discountType",
      label: L("label_discountType"),
      type: "select",
      required: true,
      options: [
        {
          label: L("label_fixedAmount"),
          value: "fixed",
        },
        {
          label: L("label_percentage"),
          value: "percentage",
        },
      ],
      admin: {
        description: L("label_typeOfDiscount"),
      },
    },
    {
      name: "discountValue",
      label: L("label_discountValue"),
      type: "number",
      required: true,
      min: 0,
      admin: {
        description: L("coupons_discountAmountFixedCurrencyOrPercentage"),
      },
    },
    {
      name: "applicability",
      label: L("label_applicability"),
      type: "select",
      required: true,
      defaultValue: "all",
      options: [
        {
          label: L("label_anyCustomer"),
          value: "all",
        },
        {
          label: L("label_specificCustomers"),
          value: "specific_customers",
        },
        {
          label: L("collection_customerGroups"),
          value: "customer_groups",
        },
      ],
      admin: {
        description: L("coupons_whoCanUseThisCoupon"),
      },
    },
    {
      name: "customers",
      label: L("collection_customers"),
      type: "relationship",
      // The shop's customers (it pointed at staff accounts, so no customer could ever be chosen)
      relationTo: "customers",
      hasMany: true,
      required: false,
      admin: {
        condition: (data) => data.applicability === "specific_customers",
        description: L("coupons_selectSpecificCustomersWhoCanUse"),
      },
    },
    {
      name: "customerGroups",
      label: L("collection_customerGroups"),
      type: "relationship",
      relationTo: "customer-groups",
      hasMany: true,
      required: false,
      admin: {
        condition: (data) => data.applicability === "customer_groups",
        description: L("coupons_selectCustomerGroupsThatCanUse"),
      },
    },
    {
      name: "minimumPurchase",
      label: L("label_minimumPurchase"),
      type: "number",
      required: false,
      min: 0,
      admin: {
        description: L("coupons_minimumCartTotalToApplyCoupon"),
      },
    },
    {
      name: "canCombineWithProductDiscounts",
      label: L("coupons_canCombineWithProductDiscounts"),
      type: "checkbox",
      required: true,
      defaultValue: false,
      admin: {
        description: L("coupons_allowThisCouponToBeCombined"),
      },
    },
    {
      name: "usageLimit",
      label: L("label_usageLimit"),
      type: "number",
      required: false,
      min: 1,
      admin: {
        description: L("coupons_totalNumberOfTimesCouponCan"),
      },
    },
    {
      name: "usagePerCustomer",
      label: L("label_usagePerCustomer"),
      type: "number",
      required: false,
      min: 1,
      defaultValue: 1,
      admin: {
        description: L("coupons_howManyTimesASingleCustomer"),
      },
    },
    {
      name: "timesUsed",
      label: L("label_timesUsed"),
      type: "number",
      required: true,
      defaultValue: 0,
      admin: {
        description: L("coupons_numberOfTimesThisCouponHas"),
        readOnly: true,
      },
    },
    {
      name: "status",
      label: L("cron_status"),
      type: "select",
      required: true,
      defaultValue: "active",
      options: [
        {
          label: L("cartStatus_active"),
          value: "active",
        },
        {
          label: L("label_inactive"),
          value: "inactive",
        },
        {
          label: L("label_expired"),
          value: "expired",
        },
      ],
      admin: {
        description: L("label_couponStatus"),
      },
    },
    {
      name: "startDate",
      label: L("label_startDate"),
      type: "date",
      required: true,
      admin: {
        description: L("coupons_dateWhenCouponBecomesActive"),
      },
    },
    {
      name: "expiryDate",
      label: L("label_expiryDate"),
      type: "date",
      required: false,
      admin: {
        description: L("coupons_dateWhenCouponExpiresLeaveEmpty"),
      },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data }) => {
        // Check if coupon has expired
        if (data.expiryDate && data.status !== "expired") {
          const expiryDate = new Date(data.expiryDate);
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          expiryDate.setHours(0, 0, 0, 0);

          if (expiryDate < today) {
            data.status = "expired";
          }
        }

        // Check if usage limit reached
        if (data.usageLimit && data.timesUsed >= data.usageLimit && data.status !== "expired") {
          data.status = "inactive";
        }

        return data;
      },
    ],
  },
  timestamps: true,
};
