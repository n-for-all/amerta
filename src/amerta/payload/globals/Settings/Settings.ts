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

export const Settings: GlobalConfig = {
  slug: "settings",
  label: {
    singular: "General",
    plural: "General",
  },
  admin: {
    group: "Settings",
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
          label: "General",
          fields: GeneralFields,
        },
        {
          label: "SEO",
          fields: SEOFields,
        },
        {
          label: "Emails",
          fields: EmailFields,
        },
        {
          label: "Localization",
          fields: LocalizationFields,
        },
        {
          label: "Notifications",
          fields: NotificationsFields,
        },
        {
          label: "Authentication",
          fields: AuthenticationFields,
        },
        {
          label: "Social Media",
          fields: SocialMediaFields,
        },
        {
          label: "AI Settings",
          fields: AIFields,
        },
        {
          label: "Google",
          fields: GTagFields,
        },
        {
          label: "Manifest",
          fields: ManifestFields,
        },
      ],
    },
    {
      // When the store's first setup (the admin's Set up your store page) was finished or skipped
      name: "onboarding",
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
