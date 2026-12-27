import { Block } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopBenefitsBlock: Block = {
  slug: "themeShopBenefitsBlock",
  interfaceName: "ThemeShopBenefitsBlock",
  labels: {
    singular: L("blocks_themeShopBenefitsGrid"),
    plural: L("blocks_themeShopBenefitsGrids"),
  },
  fields: [
    {
      name: "items",
      type: "array",
      label: L("label_benefitItems"),
      minRows: 1,
      maxRows: 5,
      fields: [
        {
          name: "title",
          type: "text",
          required: true,
          label: L("label_title"),
          localized: true,
        },
        {
          name: "description",
          type: "textarea",
          required: true,
          label: L("label_description"),
          localized: true,
        },
        {
          name: "icon",
          label: L("label_icon"),
          type: "text",
          required: false,
          admin: {
            components: {
              Field: "@/amerta/fields/icon/IconField",
            },
          },
        },
      ],
    },
  ],
};
