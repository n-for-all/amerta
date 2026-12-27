import { colorPickerField } from "@/amerta/fields/color";
import { admins } from "@/amerta/access/admins";
import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const EmailFields: Field[] = [
  {
    type: "row",
    fields: [
      {
        name: "fromEmail",
        type: "email",
        label: L("label_fromEmailAddress"),
        admin: {
          description: L("settings_defaultSenderEmailAddressForAll"),
        },
      },
      {
        name: "fromName",
        type: "text",
        label: L("label_fromName"),
        admin: {
          description: L("settings_defaultSenderNameForAllOutgoing"),
        },
      },
    ],
  },
  {
    type: "collapsible",
    label: L("label_smtpConfiguration"),
    fields: [
      {
        name: "smtpEnabled",
        type: "checkbox",
        label: L("label_enableSmtp"),
        defaultValue: false,
        admin: {
          description: L("settings_enableSmtpToSendEmails"),
        },
      },
      {
        name: "smtpHost",
        type: "text",
        // Administrators only, for reading too: the settings are public to read (the storefront needs them)
        access: { read: admins },
        label: L("label_smtpHost"),
        admin: {
          condition: (data) => data.smtpEnabled,
          description: L("settings_smtpServerHostnameEGSmtpGmailCom"),
        },
      },
      {
        name: "smtpPort",
        type: "number",
        label: L("label_smtpPort"),
        defaultValue: 587,
        admin: {
          condition: (data) => data.smtpEnabled,
          description: L("settings_smtpPortNumberTypically587For"),
        },
      },
      {
        name: "smtpSecure",
        type: "checkbox",
        label: L("settings_useSecureConnectionSslTls"),
        defaultValue: true,
        admin: {
          condition: (data) => data.smtpEnabled,
          description: L("settings_enableSslTlsEncryptionForSmtpConnection"),
        },
      },
      {
        name: "smtpUsername",
        type: "text",
        access: { read: admins },
        label: L("label_smtpUsername"),
        admin: {
          condition: (data) => data.smtpEnabled,
          description: L("settings_usernameForSmtpAuthentication"),
        },
      },
      {
        name: "smtpPassword",
        type: "text",
        access: { read: admins },
        label: L("label_smtpPassword"),
        admin: {
          condition: (data) => data.smtpEnabled,
          description: L("settings_passwordForSmtpAuthentication"),
        },
      },
      {
        name: "testEmailPlaceholder",
        type: "ui",
        admin: {
          condition: (data) => data.smtpEnabled,
          components: {
            Field: "@/amerta/components/SendTestEmailButton/index#SendTestEmailButton",
          },
        },
      },
    ],
  },
  {
    type: "collapsible",
    label: L("label_emailLogoFooter"),
    fields: [
      {
        name: "emailLogo",
        type: "upload",
        label: L("label_emailLogo"),
        relationTo: "media",
        admin: {
          description: L("settings_logoToDisplayAtTheTop"),
        },
        filterOptions: {
          mimeType: {
            in: ["image/jpeg", "image/png", "image/gif"],
          },
        },
      },
      colorPickerField({
        name: "emailThemeColor",
        label: L("label_emailThemeColor"),
        defaultValue: "#6F8FAF",
        admin: {
          description: L("settings_chooseAColorForThisEmail"),
        },
      }),
      {
        type: "collapsible",
        label: L("label_emailFooter"),
        fields: [
          {
            name: "emailFooterAddress",
            type: "text",
            label: L("label_footerAddress"),
            admin: {
              description: L("settings_businessAddressToDisplayInEmail"),
            },
          },
          {
            name: "emailFooterEmail",
            type: "email",
            label: L("label_footerEmailAddress"),
            admin: {
              description: L("settings_contactEmailToDisplayInEmail"),
            },
          },
          {
            name: "emailFooterPhone",
            type: "text",
            label: L("label_footerPhoneNumber"),
            admin: {
              description: L("settings_phoneNumberToDisplayInEmail"),
            },
          },
          {
            name: "emailFooterHtml",
            type: "richText",
            label: L("label_footerCustomHtml"),
            admin: {
              description: L("settings_additionalCustomHtmlToAppendAt"),
            },
          },
        ],
      },
    ],
  },
];
