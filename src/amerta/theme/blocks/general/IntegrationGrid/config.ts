import type { Block } from "payload";

import { integrationFields } from "@/amerta/theme/blocks/shared/integrationFields";

import { L } from "@/amerta/i18n/admin";
export const ThemeShopIntegrationGridBlock: Block = {
  slug: "themeShopIntegrationGrid",
  dbName: "theme_int_grid",
  interfaceName: "ThemeShopIntegrationGridBlock",
  fields: [...integrationFields],
  labels: {
    plural: L("blocks_themeShopIntegrationGrids"),
    singular: L("blocks_themeShopIntegrationGrid"),
  },
};
