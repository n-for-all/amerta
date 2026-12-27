import type { Block } from "payload";
import { link } from "@/amerta/fields/link/link";
import { colorPickerField } from "@/amerta/fields/color";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopGridShowcaseBlock: Block = {
  slug: "themeShopGridShowcase",
  interfaceName: "ThemeShopGridShowcaseBlock",
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: L("label_leftSection"),
          fields: [
            {
              name: "leftTitle",
              label: L("label_title"),
              type: "text",
              required: false,
              localized: true,
              admin: {
                description: L("blocks_mainTitleForTheLeftSection"),
              },
            },
            {
              name: "leftDescription",
              label: L("label_description"),
              type: "textarea",
              required: false,
              localized: true,
              admin: {
                description: L("blocks_descriptionTextBelowTitle"),
              },
            },
            {
              name: "leftImage",
              label: L("label_decorativeImage"),
              type: "upload",
              relationTo: "media",
              required: false,
              admin: {
                description: L("blocks_decorativeImageEGCircleLinePattern"),
              },
            },
            colorPickerField({
              name: "leftBackgroundColor",
              label: L("label_backgroundColor"),
              required: false,
              defaultValue: "#ECFF9F",
              admin: {
                description: L("blocks_hexColorCodeForBackground"),
              },
            })
          ],
        },
        {
          label: L("label_centerImage"),
          fields: [
            {
              name: "centerImage",
              label: L("label_centerHeroImage"),
              type: "upload",
              relationTo: "media",
              required: false,
              admin: {
                description: L("blocks_mainHeroImageInCenterSquare"),
              },
            },
          ],
        },
        {
          label: L("label_rightSection"),
          fields: [
            {
              name: "rightTopImage",
              label: L("label_rightTopImage"),
              type: "upload",
              relationTo: "media",
              required: false,
              admin: {
                description: L("blocks_topImageOnRightSide"),
              },
            },
            {
              name: "rightBottomTitle",
              label: L("label_rightBottomTitle"),
              type: "text",
              localized: true,
              required: false,
              admin: {
                description: L("blocks_titleForTheBottomRightContent"),
              },
            },
            {
              name: "rightBottomDescription",
              label: L("label_rightBottomDescription"),
              type: "textarea",
              required: false,
              localized: true,
              admin: {
                description: L("blocks_descriptionTextForBottomRightSection"),
              },
            },
            link({
              appearances: ["default"],
              overrides: {
                admin: {
                  description: L("blocks_optionalButtonLinkForRightSection"),
                },
              },
            }),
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
          ],
        },
      ],
    },
  ],
  labels: {
    plural: L("blocks_themeShopGridShowcases"),
    singular: L("blocks_themeShopGridShowcase"),
  },
};
