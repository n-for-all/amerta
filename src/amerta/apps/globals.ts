import type { Field, GlobalBeforeChangeHook, GlobalConfig, PayloadRequest, Tab } from "payload";
import { availableApps } from "./index";
import { L, S } from "@/amerta/i18n/admin";
import { isStaff } from "@/amerta/access/checkRole";

/** Administrators only: a staff account that is not an admin cannot open the admin, and must not change or read the apps' keys through /api */
const isAdmin = ({ req: { user } }: { req: PayloadRequest }) => user?.collection === "users" && ((user as { roles?: string[] }).roles || []).includes("admin");

/**
 * Where the apps are turned on and keep their settings. Its page is no longer in the admin: the same fields are
 * edited from Ecommerce → Settings → Apps (appsSettingsTab below). The global itself stays as it was (same slug,
 * same stored document), so what stores have saved here keeps working, and the apps read and write it as before.
 */
export const AppSettings: GlobalConfig = {
  slug: "apps",
  label: "Settings",
  admin: {
    group: false,
    hidden: true,
    description: S("apps_manageInstalledAppsAndFeatures"),
  },
  // Administrators only (who can open the admin): the settings hold the apps' keys, and a signed-in shop customer is a user too.
  // The shop's own server code reads them through the local API, which does not ask.
  access: {
    read: isAdmin,
    update: isAdmin,
  },
  fields: [
    {
      name: "activeApps",
      type: "select",
      hasMany: true,
      label: L("label_activeApps"),
      admin: {
        description: L("apps_selectWhichAppsShouldBeActive"),
      },
      options: availableApps.map((app) => ({
        label: app.name,
        value: app.slug,
      })),
    },
    {
      name: "appSettings",
      type: "json",
      label: L("label_appSettingsStore"),
      admin: {
        description: L("apps_internalJsonStoreForAllApp"),
      },
    },
  ],
};

/** The apps global, read once per request, and only for staff (the storefront reads the ecommerce settings too) */
const readAppsGlobal = async (req: PayloadRequest): Promise<any> => {
  if (!isStaff(req.user)) return null;
  const context = req.context as Record<string, any>;
  if (!context.__appsGlobal) context.__appsGlobal = req.payload.findGlobal({ slug: "apps", depth: 0, req, overrideAccess: true }).catch(() => null);
  return context.__appsGlobal;
};

/** A field of the Apps tab: not stored with the ecommerce settings, it shows and saves the apps global's own field */
const fromAppsGlobal = (field: Field & { name: "activeApps" | "appSettings" }): Field =>
  ({
    ...field,
    // Not virtual: Payload shows virtual fields read-only. saveAppsSettingsTab keeps the values out of this document.
    access: { read: isAdmin, update: isAdmin },
    hooks: {
      afterRead: [async ({ req }) => (await readAppsGlobal(req))?.[field.name] ?? undefined],
    },
  }) as Field;

/** Ecommerce → Settings → Apps: the apps global's fields, edited from the ecommerce settings */
export const appsSettingsTab: Tab = {
  label: L("appSettings_tab"),
  description: L("appSettings_tabDescription"),
  fields: AppSettings.fields.map((field) => fromAppsGlobal(field as any)),
};

/**
 * On saving the ecommerce settings, the Apps tab's values go to the apps global (only what changed, so a save
 * elsewhere in the settings never overwrites what an app wrote meanwhile) and are kept out of the ecommerce settings.
 */
export const saveAppsSettingsTab: GlobalBeforeChangeHook = async ({ data, req }) => {
  const names = ["activeApps", "appSettings"] as const;
  const sent = names.filter((name) => data && name in data);
  if (!sent.length) return data;
  if (isStaff(req.user)) {
    const current = (await req.payload.findGlobal({ slug: "apps", depth: 0, req, overrideAccess: true }).catch(() => null)) as any;
    const changes: Record<string, unknown> = {};
    for (const name of sent) {
      if (JSON.stringify(data[name] ?? null) !== JSON.stringify(current?.[name] ?? null)) changes[name] = data[name] ?? null;
    }
    if (Object.keys(changes).length) {
      await req.payload.updateGlobal({ slug: "apps", data: changes, depth: 0, req, overrideAccess: true });
      delete (req.context as Record<string, any>).__appsGlobal;
    }
  }
  for (const name of sent) delete data[name];
  return data;
};
