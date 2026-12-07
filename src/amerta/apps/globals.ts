import { GlobalConfig } from "payload";
import { availableApps } from "./index";

export const AppSettings: GlobalConfig = {
  slug: "apps",
  label: "Settings",
  admin: {
    group: false,
    description: "Manage installed apps and features.",
    components: {
      elements: {
        beforeDocumentControls: ["@/amerta/apps/components/ReloadOnSave#ReloadOnSave"],
      },
    },
  },
  // Admin-panel users only: the settings hold the apps' keys, and a signed-in shop customer is a user too.
  // The shop's own server code reads them through the local API, which does not ask.
  access: {
    read: ({ req: { user } }) => user?.collection === "users",
    update: ({ req: { user } }) => user?.collection === "users",
  },
  fields: [
    {
      name: "activeApps",
      type: "select",
      hasMany: true,
      label: "Active Apps",
      admin: {
        description: "Select which apps should be active.",
      },
      options: availableApps.map((app) => ({
        label: app.name,
        value: app.slug,
      })),
    },
    {
      name: "appSettings",
      type: "json",
      label: "App Settings Store",
      admin: {
        description: "Internal JSON store for all app configurations. (Key = App Slug, Value = App Settings)",
      },
    },
  ],
};
