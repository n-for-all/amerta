import { Block } from "payload";
import { FixedToolbarFeature, InlineToolbarFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import { link } from "@/amerta/fields/link/link";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopCollectionArchive: Block = {
  slug: "themeShopCollectionArchive",
  interfaceName: "ThemeShopCollectionArchiveBlock",
  fields: [
    {
      name: "collectionObj",
      label: L("label_collection"),
      type: "relationship",
      relationTo: "collections",
      admin: {
        description: L("blocks_selectTheCollectionToDisplayProducts"),
      },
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
      name: "title",
      label: L("label_title"),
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
      name: "description",
      label: L("label_description"),
      type: "textarea",
      localized: true,
      defaultValue: "",
    },
    {
      name: "limit",
      label: L("label_limit"),
      type: "number",
      defaultValue: 8,
      admin: {
        description: L("blocks_numberOfProductsToShow"),
      },
    },
  ],
};
