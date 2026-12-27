import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const socialLinksField: Field = {
  name: "socialLinks",
  type: "array",
  label: L("label_socialMediaLinks"),
  fields: [
    {
      name: "platform",
      label: L("label_platform"),
      type: "select",
      options: [
        { label: "Facebook", value: "facebook" },
        { label: "Instagram", value: "instagram" },
        { label: "X (Twitter)", value: "x" },
        { label: "GitHub", value: "github" },
        { label: "YouTube", value: "youtube" },
      ],
      required: true,
    },
    {
      name: "url",
      label: L("label_url"),
      type: "text",
      required: true,
    },
  ],
};
