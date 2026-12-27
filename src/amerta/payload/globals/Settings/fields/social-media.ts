import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const SocialMediaFields: Field[] = [
  {
    name: "twitterHandle",
    type: "text",
    label: L("label_twitterHandle"),
    admin: {
      description: L("settings_yourTwitterUsernameWithout"),
    },
  },
  {
    name: "facebookAppId",
    type: "text",
    label: L("label_facebookAppId"),
    admin: {
      description: L("settings_facebookAppIdForOpenGraph"),
    },
  },
  {
    name: "ogType",
    type: "select",
    label: L("settings_defaultOpenGraphType"),
    defaultValue: "website",
    options: [
      { label: L("label_website"), value: "website" },
      { label: L("label_article"), value: "article" },
    ],
  },
  {
    name: "enableWhatsappChat",
    type: "checkbox",
    label: L("label_enableWhatsappChat"),
    defaultValue: false,
    admin: {
      description: L("settings_toggleToEnableOrDisableWhatsapp"),
    },
  },
  {
    name: "whatsappChatLink",
    type: "text",
    label: L("label_whatsappChatLink"),
    defaultValue: "",
    admin: {
      description: L("settings_linkToEnableWhatsappChatSupport"),
      condition: (data) => Boolean(data?.enableWhatsappChat),
    },
  },
];
