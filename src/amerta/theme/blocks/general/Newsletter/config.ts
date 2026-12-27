import { FixedToolbarFeature, InlineToolbarFeature, lexicalEditor } from "@payloadcms/richtext-lexical/dist";
import { Block } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopNewsletterBlock: Block = {
  slug: "themeShopNewsletterBlock",
  interfaceName: "ThemeShopNewsletterBlock",
  fields: [
    {
      name: "headline",
      label: L("label_headline"),
      type: "richText",
      required: true,
      localized: true,
      editor: lexicalEditor({
        features: ({ rootFeatures }) => {
          return [...rootFeatures, FixedToolbarFeature(), InlineToolbarFeature()];
        },
      }),
    },
    {
      name: "baseForm",
      label: L("label_form"),
      type: "group",
      fields: [
        {
          name: "form",
          label: L("label_selectForm"),
          type: "relationship",
          relationTo: "forms", // adjust to your forms collection name
          required: false,
        },
        {
          name: "title",
          label: L("label_formTitle"),
          type: "text",
          localized: true,
          required: false,
        },
        {
          name: "description",
          label: L("label_formDescription"),
          type: "textarea",
          localized: true,
          required: false,
          admin: {
            description: L("blocks_optionalDescriptionTextAboveTheForm"),
          },
        },
      ],
    },
    {
      name: "formText",
      label: L("label_formText"),
      type: "richText",
      localized: true,
      required: false,
      editor: lexicalEditor({
        features: ({ rootFeatures }) => {
          return [...rootFeatures, FixedToolbarFeature(), InlineToolbarFeature()];
        },
      }),

      defaultValue: {
        root: {
          children: [
            {
              children: [
                {
                  detail: 0,
                  format: 0,
                  mode: "normal",
                  style: "",
                  text: "We care about your data. Read our privacy policy.",
                  type: "text",
                  version: 1,
                },
              ],
              direction: "ltr",
              format: "",
              indent: 0,
              type: "paragraph",
              version: 1,
            },
          ],
          direction: "ltr",
          format: "",
          indent: 0,
          type: "root",
          version: 1,
        },
      },
    },
  ],
};
