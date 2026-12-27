import type { Block } from "payload";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopMediaBlock: Block = {
  slug: "themeShopMediaBlock",
  interfaceName: "ThemeShopMediaBlock",
  fields: [
    {
      name: "media",
      label: L("label_media"),
      type: "upload",
      relationTo: "media",
      required: true,
    },
    {
      name: "position",
      label: L("label_position"),
      type: "number",
      defaultValue: 0,
      required: false,
    },
  ],
};
