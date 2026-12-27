import type { GlobalConfig } from "payload";

import { link } from "@/amerta/fields/link/link";
import { revalidateFooter } from "@/amerta/theme/blocks/common/Footer/hooks/revalidateFooter";
import { L, S } from "@/amerta/i18n/admin";

export const Footer: GlobalConfig = {
  slug: "footer",
  admin: {
    group: S("nav_manage"),
  },
  access: {
    read: () => true,
  },
  fields: [
    {
      name: "title",
      label: L("label_footerTitle"),
      type: "text",
      localized: true,
      required: false,
      admin: {
        description: L("blocks_optionalTitleToDisplayAboveThe"),
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "logoLight",
          label: L("label_logoLightMode"),
          type: "upload",
          relationTo: "media",
          required: false,
          admin: {
            width: "50%",
            description: L("blocks_logoToDisplayInLightMode"),
          },
          filterOptions: {
            mimeType: {
              in: ["image/svg+xml", "image/png", "image/jpeg", "image/webp"],
            },
          },
        },
        {
          name: "logoDark",
          label: L("label_logoDarkMode"),
          type: "upload",
          relationTo: "media",
          required: false,
          admin: {
            width: "50%",
            description: L("blocks_logoToDisplayInDarkMode"),
          },
          filterOptions: {
            mimeType: {
              in: ["image/svg+xml", "image/png", "image/jpeg", "image/webp"],
            },
          },
        },
      ],
    },
    {
      name: "logoClassName",
      label: L("label_logoClassName"),
      type: "text",
      required: false,
      admin: {
        description: L("blocks_customCssClassesToApplyTo"),
      },
    },
    {
      name: "description",
      label: L("label_footerDescription"),
      type: "textarea",
      localized: true,
      required: false,
      admin: {
        description: L("blocks_descriptionTextToDisplayUnderThe"),
      },
    },
    link({
      appearances: ["default", "destructive", "ghost", "outline", "link", "secondary"],
      required: false,
      overrides: {
        name: "footerButton",
        label: L("label_footerButton"),
      },
    }),
    {
      name: "footerMenus",
      label: L("label_footerMenus"),
      type: "array",
      fields: [
        {
          name: "title",
          label: L("label_menuTitle"),
          type: "text",
          localized: true,
          required: true,
          admin: {
            description: L("blocks_customTitleForThisMenuSection"),
          },
        },
        {
          name: "menu",
          label: L("label_menu"),
          type: "relationship",
          relationTo: "menu", // adjust to your menu collection name
          required: false,
          admin: {
            description: L("blocks_selectAMenuToDisplayIn"),
          },
        },
      ],
      maxRows: 4,
      admin: {
        initCollapsed: true,
        components: {
          RowLabel: "@/amerta/theme/blocks/common/Footer/RowLabel#RowLabel",
        },
      },
    }, {
      name: "footerBottomMenu",
      label: L("label_footerBottomMenu"),
      type: "group",
      fields: [
        {
          name: "menu",
          label: L("label_menu"),
          type: "relationship",
          relationTo: "menu", // adjust to your menu collection name
          required: false,
          admin: {
            description: L("blocks_selectAMenuToDisplayIn"),
          },
        },
      ]
    },
    {
      name: "footerForm",
      label: L("label_footerForm"),
      type: "group",
      fields: [
        {
          name: "enable",
          label: L("blocks_enableFormExNewsletter"),
          type: "checkbox",
          defaultValue: false,
          admin: {
            description: L("blocks_enableAFormInTheFooter"),
          },
        },
        {
          name: "form",
          label: L("label_selectForm"),
          type: "relationship",
          relationTo: "forms", // adjust to your forms collection name
          required: false,
          admin: {
            condition: (_, siblingData) => siblingData?.enable,
            description: L("blocks_selectWhichFormToDisplayIn"),
          },
        },
        {
          name: "title",
          label: L("label_formTitle"),
          type: "text",
          required: false,
          localized: true,
          admin: {
            condition: (_, siblingData) => siblingData?.enable,
            description: L("blocks_optionalCustomTitleForTheForm"),
          },
        },
        {
          name: "description",
          label: L("label_formDescription"),
          type: "textarea",
          required: false,
          localized: true,
          admin: {
            condition: (_, siblingData) => siblingData?.enable,
            description: L("blocks_optionalDescriptionTextAboveTheForm"),
          },
        },
      ],
    },
    {
      name: "socialMedia",
      label: L("label_socialMediaLinks"),
      type: "array",
      admin: {
        initCollapsed: true,
        description: L("blocks_addLinksToYourSocialMedia"),
        components: {
          RowLabel: "@/amerta/theme/blocks/common/Footer/RowLabel#SocialMediaRowLabel",
        },
      },
      fields: [
        {
          name: "platform",
          label: L("label_platform"),
          type: "select",
          required: true,
          options: [
            { label: "Facebook", value: "facebook" },
            { label: "Twitter", value: "twitter" },
            { label: "Instagram", value: "instagram" },
            { label: "LinkedIn", value: "linkedin" },
            { label: "YouTube", value: "youtube" },
            { label: "TikTok", value: "tiktok" },
            { label: "GitHub", value: "github" },
            { label: "Discord", value: "discord" },
          ],
        },
        {
          name: "url",
          label: L("label_url"),
          type: "text",
          required: true,
          validate: (val) => {
            if (!val) return "URL is required";
            try {
              new URL(val);
              return true;
            } catch {
              return "Please enter a valid URL";
            }
          },
        },
      ],
      maxRows: 8,
    },
    {
      name: "copyright",
      label: L("label_copyrightText"),
      type: "text",
      required: false,
      localized: true,
      defaultValue: "© 2024 Your Company Name. All rights reserved.",
      admin: {
        description: L("blocks_copyrightNoticeDisplayedAtTheBottom"),
      },
    },
    {
      name: "className",
      label: L("label_footerClassName"),
      type: "text",
      required: false,
      admin: {
        description: L("blocks_customCssClassesToApplyTo2"),
      },
    },
  ],
  hooks: {
    afterChange: [revalidateFooter],
  },
};
