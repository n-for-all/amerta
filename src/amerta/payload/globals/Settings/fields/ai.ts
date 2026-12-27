import { admins } from "@/amerta/access/admins";
import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const AIFields: Field[] = [
  {
    name: "aiModel",
    type: "select",
    label: L("label_aiModel"),
    options: [
      {
        label: "Gemini 2.0 Flash",
        value: "gemini-2.0-flash",
      },
      {
        label: "Gemini 2.5 Flash",
        value: "gemini-2.5-flash",
      },
      {
        label: "Gemini 2.0 Flash Lite",
        value: "gemini-2.0-flash-lite",
      },
      {
        label: "Gemini Flash Latest",
        value: "gemini-flash-latest",
      },
      {
        label: "Gemini Pro",
        value: "gemini-pro-latest",
      },
    ],
    defaultValue: "gemini-2.0-flash-lite",
    admin: {
      description: L("settings_selectTheAiModelToUse"),
    },
  },
  {
    name: "geminiTranslateApiKey",
    type: "text",
    // Administrators only, for reading too: the settings are public to read (the storefront needs them)
    access: { read: admins },
    label: L("label_geminiApiKey"),
    admin: {
      description: L("settings_apiKeyForTheSelectedAi"),
    },
  },
];
