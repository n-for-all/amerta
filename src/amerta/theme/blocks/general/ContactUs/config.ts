import { socialLinksField } from "@/amerta/fields/socialLinks";
import type { Block } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopContactUsBlock: Block = {
  slug: "themeShopContactUs",
  interfaceName: "ThemeShopContactUsBlock",
  labels: {
    singular: L("blocks_themeShopContactUsBlock"),
    plural: L("blocks_themeShopContactUsBlocks"),
  },
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "titlePrefix",
          label: L("blocks_titlePrefixEGContact"),
          type: "text",
          required: true,
          localized: true,
          defaultValue: "Contact",
        },
        {
          name: "titleSuffix",
          label: L("blocks_titleSuffixEGUs"),
          type: "text",
          required: true,
          localized: true,
          defaultValue: "US",
        },
      ],
    },
    {
      name: "image",
      type: "upload",
      relationTo: "media",
      label: L("label_featureImage"),
    },
    {
      type: "group",
      name: "contactDetails",
      label: L("label_contactInformation"),
      fields: [
        {
          name: "email",
          label: L("label_email"),
          type: "text",
          localized: true,
          required: false,
        },
        {
          name: "phone",
          label: L("label_phone"),
          type: "text",
          localized: true,
          required: false,
        },
        {
          name: "address",
          label: L("label_address"),
          type: "textarea",
          localized: true,
          required: false,
        },
      ],
    },
    {
      ...socialLinksField
    },
    {
      name: "form",
      label: L("label_selectForm"),
      type: "relationship",
      relationTo: "forms",
      admin: {
        description: L("blocks_selectTheFormToDisplayIn"),
      },
    },
  ],
};
