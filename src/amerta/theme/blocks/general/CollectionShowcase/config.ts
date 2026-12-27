import type { Block } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopCollectionShowcase: Block = {
  slug: "themeShopCollectionShowcase",
  interfaceName: "ThemeShopCollectionShowcaseBlock",
  
  fields: [
    {
      name: "title",
      label: L("label_title"),
      type: "text",
      required: false,
      localized: true,
      admin: {
        description: L("blocks_mainHeadingForTheCollectionsShowcase"),
      },
    },
    {
      name: "subtitle",
      label: L("label_subtitle"),
      type: "textarea",
      localized: true,
      required: false,
      admin: {
        description: L("blocks_subtitleDescriptionTextDisplayedBelowTitle"),
      },
    },
    {
      name: "collections",
      label: L("label_collections"),
      type: "relationship",
      relationTo: "collections",
      hasMany: true,
      maxDepth: 4,   
      required: false,
      admin: {
        description: L("blocks_selectProductCollectionsToDisplayIn"),
      },
    },
    {
      name: "className",
      label: L("label_className"),
      type: "text",
      required: false,
      admin: {
        description: L("blocks_additionalCssClassesForCustomStyling"),
      },
    },
  ],
  labels: {
    plural: L("blocks_themeShopCollectionShowcaseBlocks"),
    singular: L("blocks_themeShopCollectionShowcaseBlock"),
  },
};
