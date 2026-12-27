import type { Block } from "payload";
import { link } from "@/amerta/fields/link/link";
import { colorPickerField } from "@/amerta/fields/color";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopHero: Block = {
  slug: "themeShopHero",
  interfaceName: "ThemeShopHeroBlock",

  fields: [
    colorPickerField({
      name: "backgroundColor",
      label: L("label_backgroundColor"),
      defaultValue: "#ECFF9F",
      required: false,
      admin: {
        description: L("blocks_hexColorCodeEGEcff9f"),
      },
    }),
    {
      name: "image",
      label: L("label_heroImage"),
      type: "upload",
      relationTo: "media",
      required: false,
      admin: {
        description: L("blocks_heroImageDisplayedOnTheRight"),
      },
      filterOptions: {
        mimeType: {
          in: ["image/svg+xml", "image/png", "image/jpeg", "image/webp"],
        },
      },
    },
    link({
      appearances: ["default", "destructive", "ghost", "outline", "link", "secondary"],
      required: false,
      overrides: { name: "logoLink", label: L("label_logoLink") },
    }),
    {
      name: "logo",
      label: L("label_logo"),
      type: "upload",
      relationTo: "media",
      required: false,
      admin: {
        description: L("blocks_svgRecommendedForBestQualityPng"),
      },
      filterOptions: {
        mimeType: {
          in: ["image/svg+xml", "image/png", "image/jpeg", "image/webp"],
        },
      },
    },
    {
      name: "topTitle",
      label: L("label_topTitle"),
      type: "text",
      required: false,
      localized: true,
    },
    {
      name: "title",
      label: L("label_title"),

      type: "text",
      required: false,
      localized: true,
    },
    {
      ...link({
        appearances: ["default", "destructive", "ghost", "outline", "link", "secondary"],
        required: false,
        overrides: {
          name: "buttonPrimary",
          label: L("label_primaryButton"),
        },
      }),
    },
    {
      ...link({
        appearances: ["default", "destructive", "ghost", "outline", "link", "secondary"],
        required: false,
        overrides: {
          name: "buttonSecondary",
          label: L("label_secondaryButton"),
        },
      }),
    },
    {
      name: "subtitle",
      label: L("label_subTitle"),
      type: "textarea",
      required: false,
      localized: true,
    },
    {
      name: "className",
      label: L("label_className"),
      type: "text",
      required: false,
    },
  ],
  labels: {
    plural: L("blocks_themeShopHeroBlocks"),
    singular: L("blocks_themeShopHeroBlock"),
  },
};
