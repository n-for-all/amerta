import { Field } from "payload";
import { validateKey } from "../handlers/google-reports";

import { L } from "@/amerta/i18n/admin";
import { isStaff } from "@/amerta/access/checkRole";
export const GTagFields: Field[] = [
  {
    name: "gtagEnabled",
    type: "checkbox",
    label: L("label_enableGoogleGtag"),
    defaultValue: false,
    admin: {
      description: L("settings_enableGoogleAnalytics4TrackingVia"),
    },
  },
  {
    name: "gtagConsentEnabled",
    type: "checkbox",
    label: L("label_enableConsentMode"),
    defaultValue: false,
    admin: {
      description: L("settings_enableGoogleConsentModeForGdpr"),
    },
  },
  {
    name: "gtagId",
    type: "text",
    label: L("label_gtagId"),
    admin: {
      description: L("settings_yourGoogleAnalytics4MeasurementId"),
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
    label: L("settings_consentPrivacyPolicyUrl"),
    admin: {
      description: L("settings_urlToYourPrivacyPolicyFor"),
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
    label: L("settings_reportsOnTheDashboard"),
    admin: {
      initCollapsed: false,
      description: L("settings_showsGoogleAnalyticsVisitsAndGoogle"),
    },
    fields: [
      {
        name: "googleCredentialsEmail",
        type: "text",
        label: L("settings_savedKeyBelongsTo"),
        access: { read: ({ req }) => isStaff(req.user) },
        admin: {
          readOnly: true,
          condition: (data) => !!data?.googleCredentialsEmail,
          description: L("settings_addThisAddressAsAViewer"),
        },
      },
      {
        name: "googleCredentials",
        type: "textarea",
        label: L("settings_serviceAccountKeyJson"),
        validate: validateKey,
        admin: { rows: 4, description: L("settings_pasteTheWholeJsonKeyFile") },
      },
      {
        name: "googleCredentialsRemove",
        type: "checkbox",
        label: L("settings_removeTheSavedKey"),
        admin: { condition: (data) => !!data?.googleCredentialsEmail },
      },
      {
        name: "googlePropertyId",
        type: "text",
        label: L("label_googleAnalyticsProperty"),
        admin: { components: { Field: { path: "@/amerta/components/GoogleReportFields/index#GoogleChoiceField", clientProps: { kind: "property" } } } },
      },
      {
        name: "googleSearchSite",
        type: "text",
        label: L("label_searchConsoleSite"),
        admin: { components: { Field: { path: "@/amerta/components/GoogleReportFields/index#GoogleChoiceField", clientProps: { kind: "site" } } } },
      },
    ],
  },
];
