import { Field } from "payload";

import { L, S } from "@/amerta/i18n/admin";
export const phoneField: Field = {
  type: "collapsible",
  label: L("label_phoneNumber"),
  fields: [
    {
      type: "row",
      fields: [
        {
          name: "phoneCountryCode",
          label: L("label_phoneCountryCode"),
          type: "text",
          admin: {
            description: L("fields_countryCodeEG1"),
            components: {
              Field: "@/amerta/fields/phone/PhoneFieldComponent",
            },
          },
          defaultValue: "+1",
        },
        {
          label: false,
          name: "phone",
          type: "number",
          admin: {
            placeholder: S("label_enterPhoneNumber"),
          },
        },
      ],
    },
  ],
};
