import { Block } from "payload";
import { FixedToolbarFeature, InlineToolbarFeature, lexicalEditor } from "@payloadcms/richtext-lexical";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopFeaturesBlock: Block = {
  slug: "themeShopFeaturesBlock",
  interfaceName: "ThemeShopFeaturesBlock",
  fields: [
    {
      name: "image",
      label: L("label_image"),
      type: "upload",
      relationTo: "media",
      admin: {
        description: L("blocks_imageDisplayedOnTheLeftSide"),
      },
    },
    {
      name: "headline",
      label: L("label_headline"),
      type: "richText",
      localized: true,
      editor: lexicalEditor({
        features: ({ defaultFeatures }) => [...defaultFeatures.filter((feature) => ["bold", "italic"].includes(feature.key)), FixedToolbarFeature(), InlineToolbarFeature()],
      }),
      admin: {
        description: L("blocks_useBoldForDimmedTextAnd"),
      },
    },
    {
      name: "features",
      label: L("label_features"),
      type: "array",
      required: true,
      minRows: 1,
      maxRows: 6,
      fields: [
        {
          name: "title",
          label: L("label_title"),
          type: "text",
          localized: true,
        },
        {
          name: "description",
          label: L("label_description"),
          type: "richText",
          localized: true,
          editor: lexicalEditor({
            features: ({ rootFeatures }) => {
              return [...rootFeatures, FixedToolbarFeature(), InlineToolbarFeature()];
            },
          }),
        },
      ],
    },
  ],
};
