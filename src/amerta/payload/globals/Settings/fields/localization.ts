import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const LocalizationFields: Field[] = [
  {
    name: "locales",
    type: "json",
    label: L("label_availableLocales"),
    admin: {
      description: L("settings_configureWhichLocalesAreEnabledOn"),
      components: {
        Field: "@/amerta/fields/localeSelector/index#LocaleSelector",
      },
    },
    jsonSchema: {
      uri: "a://variant-schema.json",
      fileMatch: ["*"],
      schema: {
        type: "array",
        description: "Simple list of variant values",
        items: {
          type: "string",
        },
      },
    },
  },
];
