import { Block } from "payload";
import { FixedToolbarFeature, InlineToolbarFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import { link } from "@/amerta/fields/link/link";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopBlogPostsBlock: Block = {
  slug: "themeShopBlogPosts",
  interfaceName: "ThemeShopBlogPostsBlock",
  fields: [
    {
      name: "category",
      label: L("label_category"),
      type: "relationship",
      relationTo: "categories", // Assuming your collection slug is 'collections' or 'categories'
      admin: {
        description: L("blocks_selectTheCategoryToLimitPosts"),
      },
    },
    {
        name: "type",
        label: L("label_type"),
        type: "select",
        options: [
          {
            label: L("label_featuredPosts"),
            value: "featured",
          },
          {
            label: L("label_latestPosts"),
            value: "latest",
          },
        ],
        defaultValue: "latest",
        admin: {
          description: L("blocks_chooseToDisplayFeaturedPostsOr"),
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
      required: true,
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
      required: false,
      defaultValue: "",
    },
    {
      name: "limit",
      label: L("label_limit"),
      type: "number",
      defaultValue: 8,
      required: false,
      admin: {
        description: L("blocks_numberOfPostsToShow"),
      },
    },
  ],
  labels: {
    singular: L("blocks_themeShopBlogPostsBlock"),
    plural: L("blocks_themeShopBlogPostsBlocks"),
  },
};
