import { revalidatePath } from "next/cache";
import { revalidateCacheTags } from "@/amerta/utilities/revalidate";
import { GlobalConfig } from "payload";
import { L, S } from "@/amerta/i18n/admin";
import { link } from "@/amerta/fields/link/link";
import { socialLinksField } from "@/amerta/fields/socialLinks";
import { admins } from "@/amerta/access/admins";
import { appsSettingsTab, saveAppsSettingsTab } from "@/amerta/apps/globals";

export const EcommerceSettings: GlobalConfig = {
  slug: "ecommerce-settings",
  label: {
    singular: "Settings",
    plural: "Settings",
  },
  admin: {
    group: "Ecommerce",
    components: {
      elements: {
        // Turning an app on or off changes the Apps group in the sidebar
        beforeDocumentControls: ["@/amerta/apps/components/ReloadOnSave#ReloadOnSave"],
      },
    },
  },
  typescript: {
    interface: "EcommerceSettings",
  },
  access: {
    update: admins,
    read: () => true,
  },
  hooks: {
    beforeChange: [saveAppsSettingsTab],
    afterChange: [
      // Cron jobs follow the on/off switches here at once (Manage → Cron Jobs shows "Off in settings")
      async ({ req }) => {
        try {
          const { syncSettingSwitches } = await import("@/amerta/collections/CronJobs/runner");
          await syncSettingSwitches(req.payload);
        } catch (e) {
          console.error("Cron job sync failed", e);
        }
      },
      async ({ req }) => {
        // The pages read these settings from a cache: a save must reach them (the return policy shown to Google, the announcement bar, ...)
        revalidateCacheTags(["global_ecommerce-settings", "layout"], req);
        try {
          revalidatePath("/", "layout");
        } catch {
          /* outside a Next.js request there is no page cache to expire */
        }
      },
    ],
  },
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: L("label_orders"),
          fields: [
            {
              name: "enableGuestCheckout",
              type: "checkbox",
              label: L("label_enableGuestCheckout"),
              defaultValue: true,
              admin: {
                description: L("ecommerceSettings_allowCustomersToPlaceOrdersWithout"),
              },
            },
            {
              name: "orderIdTemplate",
              type: "text",
              label: L("label_orderIdTemplate"),
              defaultValue: "ORD-{YYYY}{MM}{DD}-{COUNTER}",
              required: true,
              admin: {
                description: L("ecommerceSettings_templateForGeneratingOrderIdsAvailable"),
                placeholder: S("ecommerceSettings_ordYyyyMmDdCounter"),
              },
            },
            {
              name: "startOrderIdFrom",
              type: "number",
              label: L("ecommerceSettings_startOrderIdFrom"),
              defaultValue: 1000,
              required: true,
              min: 1,
              admin: {
                description: L("ecommerceSettings_theStartingNumberForOrderIds"),
                step: 1,
              },
            },
            {
              name: "allowOrderNotes",
              type: "checkbox",
              label: L("label_allowOrderNotes"),
              defaultValue: true,
              admin: {
                description: L("ecommerceSettings_allowCustomersToAddNotesTo"),
              },
            }
          ],
        },
        {
          label: L("abandoned_tab"),
          description: L("ecommerceSettings_reminderEmailsForCustomersWhoLeft"),
          fields: [
            {
              name: "abandonedOrders",
              type: "group",
              label: L("abandoned_ordersGroup"),
              admin: { description: L("abandoned_ordersGroupDescription") },
              fields: [
                { name: "enabled", type: "checkbox", label: L("abandoned_ordersEnabled"), defaultValue: false, admin: { description: L("abandoned_ordersEnabledDescription") } },
                {
                  type: "row",
                  fields: [
                    { name: "firstAfterMinutes", type: "number", label: L("abandoned_firstAfterMinutes"), defaultValue: 60, min: 15, max: 10080, admin: { width: "33%", condition: (_, siblingData) => !!siblingData?.enabled } },
                    { name: "secondAfterHours", type: "number", label: L("abandoned_secondAfterHours"), defaultValue: 24, min: 0, max: 720, admin: { width: "33%", description: L("abandoned_secondAfterHoursDescription"), condition: (_, siblingData) => !!siblingData?.enabled } },
                    { name: "maxAgeDays", type: "number", label: L("abandoned_maxAgeDaysOrders"), defaultValue: 3, min: 1, max: 30, admin: { width: "33%", description: L("abandoned_maxAgeDaysOrdersDescription"), condition: (_, siblingData) => !!siblingData?.enabled } },
                  ],
                },
              ],
            },
            {
              name: "abandonedCarts",
              type: "group",
              label: L("abandoned_cartsGroup"),
              admin: { description: L("abandoned_cartsGroupDescription") },
              fields: [
                { name: "enabled", type: "checkbox", label: L("abandoned_cartsEnabled"), defaultValue: false },
                {
                  type: "row",
                  fields: [
                    { name: "afterHours", type: "number", label: L("abandoned_afterHours"), defaultValue: 3, min: 1, max: 720, admin: { width: "50%", condition: (_, siblingData) => !!siblingData?.enabled } },
                    { name: "maxAgeDays", type: "number", label: L("abandoned_maxAgeDaysCarts"), defaultValue: 7, min: 1, max: 60, admin: { width: "50%", condition: (_, siblingData) => !!siblingData?.enabled } },
                  ],
                },
              ],
            },
            {
              name: "cartCleanup",
              type: "group",
              label: L("cleanup_group"),
              admin: { description: L("cleanup_groupDescription") },
              fields: [
                { name: "enabled", type: "checkbox", label: L("cleanup_enabled"), defaultValue: true },
                {
                  type: "row",
                  fields: [
                    { name: "emptyAfterHours", type: "number", label: L("cleanup_emptyAfterHours"), defaultValue: 24, min: 1, max: 720, admin: { width: "50%", condition: (_, siblingData) => siblingData?.enabled !== false } },
                    { name: "deleteAfterDays", type: "number", label: L("cleanup_deleteAfterDays"), defaultValue: 30, min: 1, max: 365, admin: { width: "50%", description: L("cleanup_deleteAfterDaysDescription"), condition: (_, siblingData) => siblingData?.enabled !== false } },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: L("label_returns"),
          description: L("ecommerceSettings_yourReturnPolicyShownToGoogle"),
          fields: [
            {
              name: "returns",
              type: "group",
              label: false,
              fields: [
                {
                  name: "policy",
                  type: "select",
                  label: L("label_returns"),
                  defaultValue: "unset",
                  options: [
                    { label: L("label_notSet"), value: "unset" },
                    { label: L("ecommerceSettings_acceptedWithinANumberOfDays"), value: "days" },
                    { label: L("label_notAccepted"), value: "none" },
                  ],
                },
                {
                  type: "row",
                  admin: { condition: (_, sibling) => sibling?.policy === "days" },
                  fields: [
                    {
                      name: "days",
                      type: "number",
                      label: L("label_daysToReturn"),
                      min: 1,
                      max: 365,
                      admin: { width: "33%", description: L("label_countedFromDelivery") },
                      validate: (value: unknown, { siblingData }: any) => (siblingData?.policy !== "days" || (typeof value === "number" && value >= 1) ? true : "Enter how many days customers have to return an item."),
                    },
                    {
                      name: "fees",
                      type: "select",
                      label: L("label_returnShipping"),
                      defaultValue: "free",
                      admin: { width: "33%" },
                      options: [
                        { label: L("ecommerceSettings_freeForTheCustomer"), value: "free" },
                        { label: L("ecommerceSettings_paidByTheCustomer"), value: "customer" },
                      ],
                    },
                    {
                      name: "method",
                      type: "select",
                      label: L("ecommerceSettings_howItemsComeBack"),
                      defaultValue: "mail",
                      admin: { width: "33%" },
                      options: [
                        { label: L("ecommerceSettings_sentBackByPostOrCourier"), value: "mail" },
                        { label: L("ecommerceSettings_broughtToTheShop"), value: "store" },
                        { label: L("ecommerceSettings_pickedUpFromTheCustomer"), value: "pickup" },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              name: "handlingDays",
              type: "group",
              label: L("ecommerceSettings_timeToPrepareAnOrder"),
              admin: { description: L("ecommerceSettings_daysBetweenAnOrderAndIts") },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "min", type: "number", label: L("label_fromDays"), min: 0, max: 30, admin: { width: "50%" } },
                    { name: "max", type: "number", label: L("label_toDays"), min: 0, max: 30, admin: { width: "50%" } },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: L("label_productPage"),
          fields: [
            {
              name: "showProductHighlights",
              type: "checkbox",
              label: L("label_showHighlights"),
              defaultValue: true,
              admin: { description: L("ecommerceSettings_iconsWithShortPromisesShownUnder") },
            },
            {
              name: "productHighlights",
              type: "array",
              label: L("label_highlights"),
              labels: { singular: L("label_highlight"), plural: L("label_highlights") },
              maxRows: 4,
              admin: {
                condition: (data) => data?.showProductHighlights !== false,
                description: L("ecommerceSettings_leaveEmptyToShowTheBuiltIn"),
              },
              fields: [
                { name: "title", type: "text", label: L("label_title"), required: true, localized: true },
                { name: "icon", type: "text", label: L("label_icon"), admin: { components: { Field: "@/amerta/fields/icon/IconField" } } },
              ],
            },
          ],
        },
        {
          label: L("label_announcementBar"),
          name: "announcementBar",
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "enabled",
                  label: L("label_enableAnnouncementBar"),
                  type: "checkbox",
                  defaultValue: true,
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "showButtons",
                  label: L("label_showCarouselButtons"),
                  type: "checkbox",
                  defaultValue: true,
                },
                {
                  name: "showSocial",
                  label: L("label_showSocialIcons"),
                  type: "checkbox",
                  defaultValue: false,
                },
                {
                  name: "autoRotate",
                  label: L("label_autoRotateMessages"),
                  type: "checkbox",
                  defaultValue: true,
                },
              ],
            },
            {
              type: "row",
              fields: [
                {
                  name: "direction",
                  label: L("label_animationDirection"),
                  type: "select",
                  defaultValue: "scrollTop",
                  options: [
                    { label: L("label_scrollUpVertical"), value: "scrollTop" },
                    { label: L("label_scrollLeftHorizontal"), value: "scrollLeft" },
                  ],
                },
                {
                  name: "speed",
                  label: L("label_rotationSpeedSeconds"),
                  type: "number",
                  defaultValue: 5,
                  min: 1,
                  max: 20,
                  admin: {
                    condition: (_, siblingData) => siblingData.autoRotate,
                    width: "50%",
                  },
                },
              ],
            },
            {
              name: "announcements",
              label: L("label_messages"),
              type: "array",
              minRows: 1,
              labels: {
                singular: L("label_message"),
                plural: L("label_messages"),
              },
              fields: [
                {
                  name: "text",
                  label: L("label_text"),
                  type: "text",
                  required: true,
                  localized: true,
                },
                link({
                  appearances: ["default", "destructive", "ghost", "outline", "link", "secondary"],
                  required: false,
                  overrides: {
                    name: "link",
                    label: L("label_link"),
                  },
                }),
              ],
            },
            {
              ...socialLinksField,
            },
          ],
        },
        {
          label: L("label_importData"),
          description: L("ecommerceSettings_bringInSampleDataOrYour"),
          fields: [
            {
              name: "importData",
              type: "ui",
              admin: { components: { Field: "@/amerta/components/Imports/ImportDataField#ImportDataField" } },
            },
          ],
        },
        appsSettingsTab,
      ],
    },
  ],
};
