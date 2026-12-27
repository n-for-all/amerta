import type { Block } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopSpacerBlock: Block = {
  slug: "themeShopSpacerBlock",
  interfaceName: "ThemeShopSpacerBlock",
  labels: {
    singular: L("label_spacer"),
    plural: L("label_spacers"),
  },
  fields: [
    {
      name: "size",
      type: "select",
      label: L("label_desktopSize"),
      defaultValue: "medium",
      required: true,
      options: [
        { label: L("label_small16px"), value: "small" },
        { label: L("label_medium32px"), value: "medium" },
        { label: L("label_large64px"), value: "large" },
        { label: L("label_xLarge128px"), value: "xlarge" },
      ],
      admin: {
        width: "50%",
      },
    },
    {
      type: "group",
      name: "responsive",
      label: L("label_responsiveOverridesOptional"),
      admin: {
        description: L("blocks_leaveBlankToInheritTheDesktop"),
      },
      fields: [
        {
          type: "row",
          fields: [
            {
              name: "tabletSize",
              type: "select",
              label: L("label_tabletIpad"),
              options: [
                { label: L("label_hidden"), value: "hidden" },
                { label: L("label_small16px"), value: "small" },
                { label: L("label_medium32px"), value: "medium" },
                { label: L("label_large64px"), value: "large" },
              ],
              admin: {
                width: "50%",
              },
            },
            {
              name: "mobileSize",
              type: "select",
              label: L("label_mobile"),
              options: [
                { label: L("label_hidden"), value: "hidden" },
                { label: L("label_small16px"), value: "small" },
                { label: L("label_medium32px"), value: "medium" },
                { label: L("label_large64px"), value: "large" },
              ],
              admin: {
                width: "50%",
              },
            },
          ],
        },
      ],
    },
  ],
};
