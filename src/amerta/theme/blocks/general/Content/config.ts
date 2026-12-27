import type { Block, Field } from "payload";

import { FixedToolbarFeature, HeadingFeature, InlineToolbarFeature, lexicalEditor } from "@payloadcms/richtext-lexical";

import { link } from "@/amerta/fields/link/link";

import { L } from "@/amerta/i18n/admin";
const columnFields: Field[] = [
  {
    name: "size",
    label: L("label_size"),
    type: "select",
    defaultValue: "12",
    options: [
      {
        label: "1",
        value: "1",
      },
      {
        label: "2",
        value: "2",
      },
      {
        label: "3",
        value: "3",
      },
      {
        label: "4",
        value: "4",
      },
      {
        label: "5",
        value: "5",
      },
      {
        label: "6",
        value: "6",
      },
      {
        label: "7",
        value: "7",
      },
      {
        label: "8",
        value: "8",
      },
      {
        label: "9",
        value: "9",
      },
      {
        label: "10",
        value: "10",
      },
      {
        label: "11",
        value: "11",
      },
      {
        label: "12",
        value: "12",
      },
      {
        label: L("label_full"),
        value: "full",
      },
      {
        label: L("label_twoThirds"),
        value: "twoThirds",
      },
    ],
  },
  {
    name: "richText",
    type: "richText",
    localized: true,
    editor: lexicalEditor({
      features: ({ rootFeatures }) => {
        return [...rootFeatures, HeadingFeature({ enabledHeadingSizes: ["h1", "h2", "h3", "h4", "h5"] }), FixedToolbarFeature(), InlineToolbarFeature()];
      },
    }),
    label: false,
  },
  {
    type: "row",
    fields: [
      {
        name: "enableLink",
        label: L("label_enableLink"),
        type: "checkbox",
        admin: {
          width: "50%",
        },
      },
      {
        name: "className",
        label: L("label_className"),
        type: "text",
        required: false,
        admin: {
          width: "50%",
          description: L("blocks_customCssClassesForThisColumn"),
        },
      },
    ],
  },
  link({
    overrides: {
      admin: {
        condition: (_, { enableLink }) => Boolean(enableLink),
      },
    },
  }),
];

export const ThemeShopContentBlock: Block = {
  slug: "themeShopContentBlock",
  interfaceName: "ThemeShopContentBlock",
  fields: [
    {
      name: "columns",
      label: L("label_columns"),
      type: "array",
      admin: {
        initCollapsed: true,
      },
      fields: columnFields,
    },
    {
      name: "removeContainer",
      label: L("label_removeContainer"),
      type: "checkbox",
    },
  ],
};
