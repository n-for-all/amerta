/**
 * @module Collections/CartRules
 * @title Cart Rules Collection
 * @description This module defines the collections related to the cart rules functionality in Amerta, including rule types, triggers, applicability, and discount details.
 */

import { CollectionConfig } from "payload";

import { L } from "@/amerta/i18n/admin";
export const CartRules: CollectionConfig = {
  slug: "cart-rules",
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "ruleType", "triggerType", "status", "priority"],
    group: "Collections",
  },
  fields: [
    {
      name: "name",
      label: L("cron_name"),
      type: "text",
      required: true,
      admin: {
        description: L("cartRules_internalNameForThisRuleEG"),
      },
    },
    {
      name: "description",
      label: L("cron_jobDescription"),
      type: "textarea",
      localized: true,
      required: false,
      admin: {
        description: L("cartRules_nameOfTheOfferShownTo"),
      },
    },
    {
      name: "ruleType",
      label: L("label_ruleType"),
      type: "select",
      required: true,
      options: [
        {
          label: L("label_freeDelivery"),
          value: "free_delivery",
        },
        {
          label: L("label_discount"),
          value: "discount",
        },
        {
          label: L("label_freeGift"),
          value: "free_gift",
        },
        {
          label: L("cartRules_buyXGetY"),
          value: "buy_x_get_y",
        },
      ],
      admin: {
        description: L("cartRules_typeOfCartRule"),
        width: "33%",
      },
    },
    {
      name: "triggerType",
      label: L("label_triggerType"),
      type: "select",
      required: true,
      options: [
        {
          label: L("label_minimumPurchaseAmount"),
          value: "min_amount",
        },
        {
          label: L("label_minimumQuantity"),
          value: "min_quantity",
        },
        {
          label: L("label_specificProduct"),
          value: "specific_product",
        },
        {
          label: L("label_productCollection"),
          value: "collection",
        },
      ],
      admin: {
        description: L("cartRules_whatTriggersThisRule"),
        width: "33%",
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
          label: L("label_allCustomers"),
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
        description: L("cartRules_whoThisRuleAppliesTo"),
        width: "33%",
      },
    },
    {
      name: "triggerValue",
      label: L("label_triggerValue"),
      type: "number",
      required: false,
      min: 0,
      admin: {
        condition: (data) => data.triggerType === "min_amount" || data.triggerType === "min_quantity",
        description: L("cartRules_minimumAmountOrQuantityRequired"),
        width: "50%",
      },
    },
    {
      name: "triggerProducts",
      label: L("label_triggerProducts"),
      type: "relationship",
      relationTo: "products",
      hasMany: true,
      required: false,
      admin: {
        condition: (data) => data.triggerType === "specific_product",
        description: L("cartRules_selectSpecificProductsThatTriggerThis"),
      },
    },
    {
      name: "triggerCollection",
      label: L("label_triggerCollection"),
      type: "relationship",
      relationTo: "collections",
      hasMany: true,
      required: false,
      admin: {
        condition: (data) => data.triggerType === "collection",
        description: L("cartRules_selectCategoriesThatTriggerThisRule"),
      },
    },
    {
      name: "discountType",
      label: L("label_discountType"),
      type: "select",
      required: false,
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
        condition: (data) => data.ruleType === "discount",
        description: L("label_typeOfDiscount"),
      },
    },
    {
      name: "discountValue",
      label: L("label_discountValue"),
      type: "number",
      required: false,
      min: 0,
      admin: {
        condition: (data) => data.ruleType === "discount",
        description: L("cartRules_discountAmountOrPercentage"),
      },
    },
    {
      name: "stackable",
      type: "checkbox",
      label: L("cartRules_combineWithOtherDiscounts"),
      defaultValue: false,
      admin: {
        condition: (data) => data.ruleType === "discount",
        description: L("cartRules_whenSeveralDiscountRulesMatchThe"),
      },
    },
    {
      name: "freeGiftProduct",
      label: L("label_freeGiftProduct"),
      type: "relationship",
      relationTo: "products",
      required: false,
      admin: {
        condition: (data) => data.ruleType === "free_gift",
        description: L("cartRules_productToGiveForFree"),
      },
    },
    {
      name: "freeGiftQuantity",
      label: L("label_freeGiftQuantity"),
      type: "number",
      required: false,
      min: 1,
      defaultValue: 1,
      admin: {
        condition: (data) => data.ruleType === "free_gift",
        description: L("cartRules_quantityOfGiftToGive"),
      },
    },
    {
      name: "buyXGetYBuyQuantity",
      label: L("cartRules_bxgyBuyQuantity"),
      type: "number",
      required: false,
      min: 1,
      admin: {
        condition: (data) => data.ruleType === "buy_x_get_y",
        description: L("label_buyQuantity"),
      },
    },
    {
      name: "buyXGetYBuyProduct",
      label: L("cartRules_bxgyBuyProduct"),
      type: "relationship",
      relationTo: "products",
      required: false,
      admin: {
        condition: (data) => data.ruleType === "buy_x_get_y",
        description: L("cartRules_leaveEmptyToCountEveryProduct"),
      },
    },
    {
      name: "buyXGetYGetQuantity",
      label: L("cartRules_bxgyGetQuantity"),
      type: "number",
      required: false,
      min: 1,
      admin: {
        condition: (data) => data.ruleType === "buy_x_get_y",
        description: L("cartRules_getQuantityDiscountOrFree"),
      },
    },
    {
      name: "buyXGetYGetProduct",
      label: L("cartRules_bxgyGetProduct"),
      type: "relationship",
      relationTo: "products",
      required: false,
      admin: {
        condition: (data) => data.ruleType === "buy_x_get_y",
        description: L("cartRules_productTheCustomerGetsLeaveEmpty"),
      },
    },
    {
      name: "buyXGetYDiscountType",
      label: L("cartRules_bxgyDiscountType"),
      type: "select",
      required: false,
      options: [
        {
          label: L("label_free"),
          value: "free",
        },
        {
          label: L("label_fixedDiscount"),
          value: "fixed",
        },
        {
          label: L("label_percentageDiscount"),
          value: "percentage",
        },
      ],
      admin: {
        condition: (data) => data.ruleType === "buy_x_get_y",
        description: L("cartRules_discountTypeForTheGetProduct"),
      },
    },
    {
      name: "buyXGetYDiscountValue",
      label: L("cartRules_bxgyDiscountValue"),
      type: "number",
      required: false,
      min: 0,
      admin: {
        condition: (data) => data.ruleType === "buy_x_get_y" && data.buyXGetYDiscountType !== "free",
        description: L("cartRules_discountAmountOrPercentage"),
      },
    },
    {
      name: "customers",
      label: L("collection_customers"),
      type: "relationship",
      relationTo: "customers",
      hasMany: true,
      required: false,
      admin: {
        condition: (data) => data.applicability === "specific_customers",
        description: L("label_selectSpecificCustomers"),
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
        description: L("label_selectCustomerGroups"),
      },
    },
    {
      name: "priority",
      label: L("label_priority"),
      type: "number",
      required: true,
      defaultValue: 0,
      admin: {
        description: L("cartRules_higherPriorityRulesAreAppliedFirst"),
        position: "sidebar",
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "upsellMessage",
          label: L("label_upsellMessage"),
          type: "textarea",
          localized: true,
          required: false,
          admin: {
            description: L("cartRules_shownInTheCartUntilThe"),
            width: "50%",
          },
        },
        {
          name: "activeMessage",
          label: L("label_activeMessage"),
          type: "textarea",
          localized: true,
          required: false,
          admin: {
            description: L("cartRules_messageShownWhenRuleIsActive"),
            width: "50%",
          },
        },
      ],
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
        description: L("label_ruleStatus"),
        position: "sidebar",
      },
    },
    {
      name: "startDate",
      label: L("label_startDate"),
      type: "date",
      required: true,
      admin: {
        description: L("cartRules_dateWhenRuleBecomesActive"),
        position: "sidebar",
      },
    },
    {
      name: "expiryDate",
      label: L("label_expiryDate"),
      type: "date",
      required: false,
      admin: {
        description: L("cartRules_dateWhenRuleExpiresLeaveEmpty"),
        position: "sidebar",
      },
    },
    {
      name: "usageLimit",
      label: L("label_usageLimit"),
      type: "number",
      required: false,
      min: 1,
      admin: {
        description: L("cartRules_totalUsageLimitLeaveEmptyFor"),
        position: "sidebar",
      },
    },
    {
      name: "timesUsed",
      label: L("label_timesUsed"),
      type: "number",
      required: true,
      defaultValue: 0,
      admin: {
        description: L("cartRules_numberOfTimesThisRuleHas"),
        readOnly: true,
        position: "sidebar",
      },
    },
  ],
  hooks: {
    beforeChange: [
      async ({ data }) => {
        // Check if rule has expired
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
