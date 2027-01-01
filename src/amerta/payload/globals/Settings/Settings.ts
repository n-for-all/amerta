import { revalidatePath } from "next/cache";
import { revalidateCacheTags } from "@/amerta/utilities/revalidate";
import { GlobalConfig } from "payload";
import { SEOFields } from "./fields/seo";
import { EmailFields } from "./fields/emails";
import { GeneralFields } from "./fields/general";
import { LocalizationFields } from "./fields/localization";
import { NotificationsFields } from "./fields/notifications";
import { GTagFields } from "./fields/gtag";
import { ManifestFields } from "./fields/manifest";
import { SocialMediaFields } from "./fields/social-media";
import { AIFields } from "./fields/ai";
import { AuthenticationFields } from "./fields/authentication";
import { admins } from "@/amerta/access/admins";
import { keepIndexNowKey } from "@/amerta/utilities/indexNow";
import { loadOnboarding, saveOnboarding } from "./handlers/onboarding";
import { googleOptions, googleReport, hideGoogleKey, keepGoogleKey } from "./handlers/google-reports";
import { L, S } from "@/amerta/i18n/admin";

export const Settings: GlobalConfig = {
  slug: "settings",
  label: {
    singular: "General settings",
    plural: "General settings",
  },
  admin: {
    group: S("nav_manage"),
  },
  typescript: {
    interface: "Settings",
  },
  access: {
    update: admins,    
    read: () => true,
  },
  hooks: {
    beforeChange: [keepGoogleKey as any, keepIndexNowKey],
    afterRead: [hideGoogleKey],
    afterChange: [
      async ({ req }) => {
        revalidateCacheTags(["global_settings", "layout"], req);
        try {
          revalidatePath("/(.*)", "layout");
          revalidatePath("/manifest.webmanifest");
          revalidatePath("/manifest.json");
        } catch {}
      },
    ],
  },
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: L("label_general"),
          fields: GeneralFields,
        },
        {
          label: L("label_seo"),
          fields: SEOFields,
        },
        {
          label: L("label_emails"),
          fields: EmailFields,
        },
        {
          label: L("label_localization"),
          fields: LocalizationFields,
        },
        {
          label: L("label_notifications"),
          fields: NotificationsFields,
        },
        {
          label: L("label_authentication"),
          fields: AuthenticationFields,
        },
        {
          label: L("label_socialMedia"),
          fields: SocialMediaFields,
        },
        {
          label: L("label_aiSettings"),
          fields: AIFields,
        },
        {
          label: "Google",
          fields: GTagFields,
        },
        {
          label: L("label_manifest"),
          fields: ManifestFields,
        },
      ],
    },
    {
      // When the store's first setup (the admin's Set up your store page) was finished or skipped
      name: "onboarding",
      label: L("label_onboarding"),
      type: "group",
      admin: { hidden: true },
      fields: [
        { name: "completedAt", type: "date" },
        { name: "skipped", type: "checkbox" },
      ],
    },
  ],
  endpoints: [
    {
      path: "/onboarding",
      method: "get",
      handler: loadOnboarding,
    },
    {
      path: "/onboarding",
      method: "post",
      handler: saveOnboarding,
    },
    {
      path: "/google-options",
      method: "get",
      handler: googleOptions,
    },
    {
      path: "/google-report",
      method: "get",
      handler: googleReport,
    },
  ],
};
