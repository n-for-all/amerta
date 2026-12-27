import { Block } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopReviewsBlock: Block = {
  slug: "themeShopReviews",
  interfaceName: "ThemeShopReviewsBlock",
  labels: {
    singular: L("label_themeShopReviews"),
    plural: L("label_themeShopReviews"),
  },
  fields: [
    {
      name: "eyebrow",
      label: L("label_eyebrow"),
      type: "text",
      localized: true,
      admin: { description: L("blocks_smallLabelAboveTheHeading") },
    },
    {
      name: "heading",
      label: L("label_heading"),
      type: "text",
      localized: true,
    },
    {
      name: "description",
      label: L("label_description"),
      type: "textarea",
      localized: true,
    },
    {
      name: "source",
      label: L("label_source"),
      type: "select",
      defaultValue: "all",
      required: true,
      options: [
        { label: L("label_allApprovedReviews"), value: "all" },
        { label: L("blocks_reviewsOfSelectedProducts"), value: "products" },
      ],
    },
    {
      name: "products",
      label: L("label_products"),
      type: "relationship",
      relationTo: "products",
      hasMany: true,
      admin: {
        condition: (_, siblingData) => siblingData?.source === "products",
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "limit",
          label: L("label_limit"),
          type: "number",
          defaultValue: 6,
          min: 1,
          max: 50,
          admin: { description: L("label_mostRecentFirst") },
        },
        {
          name: "showSummary",
          type: "checkbox",
          defaultValue: true,
          label: L("blocks_showTheAverageRating"),
        },
      ],
    },
  ],
};
