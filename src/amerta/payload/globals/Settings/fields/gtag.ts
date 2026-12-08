import { Field } from "payload";
import { validateKey } from "../handlers/google-reports";

export const GTagFields: Field[] = [
  {
    name: "gtagEnabled",
    type: "checkbox",
    label: "Enable Google GTag",
    defaultValue: false,
    admin: {
      description: "Enable Google Analytics 4 tracking via GTag",
    },
  },
  {
    name: "gtagConsentEnabled",
    type: "checkbox",
    label: "Enable Consent Mode",
    defaultValue: false,
    admin: {
      description: "Enable Google Consent Mode for GDPR compliance",
    },
  },
  {
    name: "gtagId",
    type: "text",
    label: "GTag ID",
    admin: {
      description: "Your Google Analytics 4 Measurement ID (e.g., GTM-XXXXXXXX)",
      condition: (data) => data.gtagEnabled,
    },
    validate: (value, { data }) => {
      if (data.gtagEnabled && !value) {
        return "GTag ID is required when GTag is enabled";
      }
      return true;
    },
  },
  {
    name: "consentPrivacyPolicy",
    type: "relationship",
    relationTo: "pages",
    label: "Consent Privacy Policy URL",
    admin: {
      description: "URL to your privacy policy for consent purposes",
      condition: (data) => data.gtagConsentEnabled,
    },
    validate: (value, { data }) => {
      if (data.gtagConsentEnabled && !value) {
        return "Privacy Policy URL is required when Consent Mode is enabled";
      }
      return true;
    },
  },
  {
    type: "collapsible",
    label: "Reports on the dashboard",
    admin: {
      initCollapsed: false,
      description:
        "Shows Google Analytics visits and Google Search results on the admin dashboard. It reads them with a Google service account: in Google Cloud, create a service account, add a JSON key to it, and paste the key here.",
    },
    fields: [
      {
        name: "googleCredentialsEmail",
        type: "text",
        label: "Saved key belongs to",
        access: { read: ({ req }) => !!req.user },
        admin: {
          readOnly: true,
          condition: (data) => !!data?.googleCredentialsEmail,
          description: "Add this address as a Viewer in Google Analytics (Admin, Property access management) and as a user in Search Console (Settings, Users and permissions).",
        },
      },
      {
        name: "googleCredentials",
        type: "textarea",
        label: "Service account key (JSON)",
        validate: validateKey,
        admin: { rows: 4, description: "Paste the whole JSON key file. It is encrypted when saved and never shown again. Leave empty to keep the saved key." },
      },
      {
        name: "googleCredentialsRemove",
        type: "checkbox",
        label: "Remove the saved key",
        admin: { condition: (data) => !!data?.googleCredentialsEmail },
      },
      {
        name: "googlePropertyId",
        type: "text",
        label: "Google Analytics property ID",
        admin: { description: "Leave empty: it is found from the key. Fill it in only if the key can see several properties and the wrong one shows (the number in Google Analytics, Admin, Property details, like 123456789)." },
      },
      {
        name: "googleSearchSite",
        type: "text",
        label: "Search Console property",
        admin: { description: "Leave empty: it is found from the key. Fill it in only if the wrong site shows (a domain property is written sc-domain:example.com, a web address property as https://example.com/)." },
      },
    ],
  },
];
