import type { Field } from "payload";

/** How often a subscription renews: every N days, weeks or months */
export const frequencyFields: Field[] = [
  {
    type: "row",
    fields: [
      { name: "every", type: "number", label: "Every", required: true, min: 1, max: 365, defaultValue: 1, admin: { width: "50%", step: 1 } },
      {
        name: "unit",
        type: "select",
        label: "Period",
        required: true,
        defaultValue: "month",
        admin: { width: "50%" },
        options: [
          { label: "Days", value: "day" },
          { label: "Weeks", value: "week" },
          { label: "Months", value: "month" },
        ],
      },
    ],
  },
];

/** "Subscribe and save" on a product: on or off, the frequencies a customer can choose, and the subscriber discount */
export const productSubscriptionField: Field = {
  name: "subscription",
  type: "group",
  label: "Subscribe and save",
  admin: {
    description: "Let customers buy this product as a subscription that renews on its own. Subscriptions must also be turned on in Ecommerce → Settings → Subscriptions.",
  },
  fields: [
    { name: "enabled", type: "checkbox", label: "Offer this product as a subscription", defaultValue: false },
    {
      name: "frequencies",
      type: "array",
      label: "Frequencies the customer can choose",
      labels: { singular: "Frequency", plural: "Frequencies" },
      admin: { condition: (_, sibling) => !!sibling?.enabled, initCollapsed: false },
      validate: (value: unknown, { siblingData }: any) => (!siblingData?.enabled || (Array.isArray(value) && value.length > 0) ? true : "Add at least one frequency."),
      fields: frequencyFields,
    },
    {
      name: "discount",
      type: "number",
      label: "Subscriber discount (%)",
      min: 0,
      max: 100,
      defaultValue: 0,
      admin: { condition: (_, sibling) => !!sibling?.enabled, description: "Taken off the price on every delivery, e.g. 10 for 10% off." },
    },
  ],
};

/** A variant can follow the product, turn subscriptions off for itself, or have its own frequencies and discount */
export const variantSubscriptionField: Field = {
  name: "subscription",
  type: "group",
  label: "Subscribe and save",
  admin: { condition: (data) => !!data?.subscription?.enabled },
  fields: [
    {
      name: "mode",
      type: "select",
      label: "For this variant",
      defaultValue: "inherit",
      options: [
        { label: "Same as the product", value: "inherit" },
        { label: "Not offered as a subscription", value: "off" },
        { label: "Its own frequencies and discount", value: "custom" },
      ],
    },
    {
      name: "frequencies",
      type: "array",
      label: "Frequencies",
      labels: { singular: "Frequency", plural: "Frequencies" },
      admin: { condition: (_, sibling) => sibling?.mode === "custom", description: "Left empty, the product's frequencies are offered." },
      fields: frequencyFields,
    },
    {
      name: "discount",
      type: "number",
      label: "Subscriber discount (%)",
      min: 0,
      max: 100,
      admin: { condition: (_, sibling) => sibling?.mode === "custom", description: "Left empty, the product's discount is used." },
    },
  ],
};
