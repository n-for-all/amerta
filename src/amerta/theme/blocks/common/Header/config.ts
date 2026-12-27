import type { GlobalConfig } from "payload";

import { link } from "@/amerta/fields/link/link";
import { revalidateHeader } from "@/amerta/theme/blocks/common/Header/hooks/revalidateHeader";
import { L, S } from "@/amerta/i18n/admin";

export const Header: GlobalConfig = {
  admin: {
    group: S("nav_manage"),
  },
  label: {
    singular: "Header",
    plural: "Headers",
  },
  slug: "header",
  access: {
    read: () => true,
  },
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "menu",
          label: L("label_primaryMenu"),
          type: "relationship",
          relationTo: "menu", // adjust to your menu collection name
          required: false,
          admin: {
            description: L("blocks_selectAMenuToDisplayIn2"),
          },
        },
        {
          name: "secondary-menu",
          label: L("label_secondaryMenu"),
          type: "relationship",
          relationTo: "menu", // adjust to your menu collection name
          required: false,
          admin: {
            description: L("blocks_selectAMenuToDisplayIn2"),
          },
        },
      ],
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
        description: L("blocks_customCssClassesToApplyTo3"),
      },
    },
    {
      type: "row",
      fields: [
        {
          name: "enableThemeSwitch",
          label: L("label_enableThemeSwitch"),
          type: "checkbox",
          defaultValue: false,
          admin: {
            width: "50%",
            description: L("blocks_allowUsersToToggleBetweenLight"),
          },
        },
        {
          name: "defaultTheme",
          label: L("label_defaultTheme"),
          type: "select",
          defaultValue: "light",
          options: [
            {
              label: L("label_light"),
              value: "light",
            },
            {
              label: L("label_dark"),
              value: "dark",
            },
            {
              label: L("label_system"),
              value: "system",
            },
          ],
          admin: {
            width: "50%",
            description: L("blocks_defaultThemeWhenUsersFirstVisit"),
            condition: (_, siblingData) => siblingData?.enableThemeSwitch,
          },
        },
      ],
    },
    link({
      appearances: ["default", "destructive", "ghost", "outline", "link", "secondary"],
      required: false,
      overrides: {
        name: "buttonLink",
        label: L("label_headerButton"),
      },
    }),
    {
      name: "className",
      label: L("label_className"),
      type: "text",
      required: false,
    },
  ],
  hooks: {
    afterChange: [revalidateHeader],
  },
};
