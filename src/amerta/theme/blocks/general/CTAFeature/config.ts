import type { Block } from "payload";
import { link } from "@/amerta/fields/link/link";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopCTAFeatureBlock: Block = {
  slug: "themeShopCtaFeature",
  interfaceName: "ThemeShopCTAFeatureBlock",
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: L("label_content"),
          fields: [
            {
              name: "title",
              label: L("label_title"),
              type: "text",
              required: false,
              localized: true,
              admin: {
                description: L("blocks_mainHeadlineForTheCtaSection"),
              },
            },
            {
              name: "description",
              label: L("label_description"),
              type: "textarea",
              required: false,
              localized: true,
              admin: {
                description: L("label_detailedDescriptionText"),
              },
            },
            link({
              appearances: ["default", "destructive", "ghost", "outline", "link", "outline", "secondary"],
              required: false,
            }),
          ],
        },
        {
          label: L("label_images"),
          fields: [
            {
              name: "leftImage",
              label: L("blocks_leftSideImage34Aspect"),
              type: "upload",
              relationTo: "media",
              required: false,
              admin: {
                description: L("blocks_mainFeatureImageOnLeftSide"),
              },
            },
            {
              name: "rightImage",
              label: L("blocks_rightSideImageFullHeight"),
              type: "upload",
              relationTo: "media",
              required: false,
              admin: {
                description: L("blocks_largeFeatureImageOnRightSide"),
              },
            },
          ],
        },
        {
          label: L("label_settings"),
          fields: [
            {
              name: "className",
              label: L("label_customCssClasses"),
              type: "text",
              required: false,
              admin: {
                description: L("blocks_additionalTailwindClassesForCustomStyling"),
              },
            },
            {
              name: "backgroundColor",
              label: L("label_backgroundColor"),
              type: "select",
              options: [
                { label: L("label_white"), value: "white" },
                { label: L("label_offWhite"), value: "off-white" },
                { label: L("label_lightGray"), value: "light-gray" },
              ],
              defaultValue: "white",
            },
          ],
        },
      ],
    },
  ],
  labels: {
    plural: L("blocks_themeShopCtaFeatures"),
    singular: L("blocks_themeShopCtaFeature"),
  },
};
