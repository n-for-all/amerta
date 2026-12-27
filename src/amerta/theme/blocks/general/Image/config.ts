import type { Block } from "payload";
import { FixedToolbarFeature, HeadingFeature, InlineToolbarFeature, lexicalEditor } from "@payloadcms/richtext-lexical";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopImageBlock: Block = {
  slug: "themeShopImageBlock",
  interfaceName: "ThemeShopImageBlock",
  fields: [
    {
      name: "image",
      label: L("label_image"),
      type: "upload",
      relationTo: "media",
    },
    {
      type: "row",
      fields: [
        {
          name: "enableParallax",
          type: "checkbox",
          label: L("label_enableParallaxEffect"),
          defaultValue: false,
          admin: {
            width: "50%",
          },
        },
        {
          name: "height",
          label: L("label_height"),
          type: "select",
          defaultValue: "medium",
          options: [
            { label: L("label_small300px"), value: "small" },
            { label: L("label_medium500px"), value: "medium" },
            { label: L("label_large700px"), value: "large" },
            { label: L("label_fullScreen"), value: "screen" },
          ],
          admin: {
            width: "50%",
          },
        },
      ],
    },
    {
      type: "group",
      name: "contentSettings",
      label: L("label_contentOverlay"),
      fields: [
        {
          name: "text",
          label: L("label_text"),
          type: "richText",
          localized: true,
          editor: lexicalEditor({
            features: ({ rootFeatures }) => [...rootFeatures, HeadingFeature({ enabledHeadingSizes: ["h1", "h2", "h3"] }), FixedToolbarFeature(), InlineToolbarFeature()],
          }),
        },
        {
          type: "row",
          fields: [
            {
              name: "position",
              label: L("label_position"),
              type: "select",
              defaultValue: "center",
              options: [
                { label: L("label_left"), value: "left" },
                { label: L("label_center"), value: "center" },
                { label: L("label_right"), value: "right" },
              ],
            },
            {
              name: "overlayOpacity",
              label: L("label_overlayOpacity"),
              type: "select",
              defaultValue: "50",
              options: [
                { label: L("label_none"), value: "0" },
                { label: L("label_light20"), value: "20" },
                { label: L("label_medium50"), value: "50" },
                { label: L("label_dark80"), value: "80" },
              ],
            },
          ],
        },
      ],
    },
  ],
};
