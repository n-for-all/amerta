import { COUNTRIES } from "@/amerta/constants";
import { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
export const GeneralFields: Field[] = [
  {
    name: "siteTitle",
    type: "text",
    label: L("label_siteTitle"),
    localized: true,
    required: true,
    admin: {
      description: L("settings_theMainTitleOfYourWebsite"),
    },
  },
  {
    name: "siteDescription",
    type: "textarea",
    label: L("label_siteDescription"),
    localized: true,
    required: true,
    admin: {
      description: L("settings_aBriefDescriptionOfYourWebsite"),
    },
  },
  {
    name: "siteKeywords",
    type: "text",
    label: L("label_siteKeywords"),
    localized: true,
    admin: {
      description: L("settings_commaSeparatedKeywordsRelevantToYourSite"),
    },
  },
  {
    name: "dateFormat",
    type: "text",
    label: L("label_dateFormat"),
    localized: true,
    defaultValue: "MMM dd, yyyy",
    admin: {
      description: L("settings_formatForDisplayingDatesThroughoutThe"),
    },
  },
  {
    name: "defaultPhoneCountryCode",
    type: "select",
    label: L("settings_defaultPhoneCountryCode"),
    defaultValue: "+1",
    options: COUNTRIES.map((country) => ({
      label: `${country.name} (${country.code})`,
      value: country.code,
    })),
    admin: {
      description: L("settings_defaultCountryCodeForPhoneNumber"),
    },
  },
  {
    name: "favicon",
    type: "upload",
    label: L("label_favicon"),
    relationTo: "media",
    admin: {
      description: L("settings_siteFaviconIcoPngOrSvg"),
    },
  },
  {
    name: "appleTouchIcon",
    type: "upload",
    label: L("label_appleTouchIcon"),
    relationTo: "media",
    admin: {
      description: L("settings_appleTouchIconForIosDevices"),
    },
  },
  {
    name: "androidIcon",
    type: "upload",
    label: L("label_androidIcon"),
    relationTo: "media",
    admin: {
      description: L("settings_androidIconForHomeScreen192x192"),
    },
  },
];
