import { revalidatePath } from "next/cache";
import { revalidateCacheTags } from "@/amerta/utilities/revalidate";
import { GlobalConfig } from "payload";
import { link } from "@/amerta/fields/link/link";
import { socialLinksField } from "@/amerta/fields/socialLinks";
import { admins } from "@/amerta/access/admins";
import { pauseSubscriptionsWhenOff } from "@/amerta/collections/Subscriptions/hooks/pauseWhenOff";

export const EcommerceSettings: GlobalConfig = {
  slug: "ecommerce-settings",
  label: {
    singular: "Settings",
    plural: "Settings",
  },
  admin: {
    group: "Ecommerce",
  },
  typescript: {
    interface: "EcommerceSettings",
  },
  access: {
    update: admins,
    read: () => true,
  },
  hooks: {
    afterChange: [
      pauseSubscriptionsWhenOff,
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
          label: "Orders",
          fields: [
            {
              name: "enableGuestCheckout",
              type: "checkbox",
              label: "Enable Guest Checkout",
              defaultValue: true,
              admin: {
                description: "Allow customers to place orders without creating an account",
              },
            },
            {
              name: "orderIdTemplate",
              type: "text",
              label: "Order ID Template",
              defaultValue: "ORD-{YYYY}{MM}{DD}-{COUNTER}",
              required: true,
              admin: {
                description: "Template for generating order IDs. Available variables: {YYYY} - year, {MM} - month, {DD} - day, {COUNTER} - sequential number",
                placeholder: "ORD-{YYYY}{MM}{DD}-{COUNTER}",
              },
            },
            {
              name: "startOrderIdFrom",
              type: "number",
              label: "Start Order ID From",
              defaultValue: 1000,
              required: true,
              min: 1,
              admin: {
                description: "The starting number for order IDs (e.g., 1000 will start from ORD-20260107-1000)",
                step: 1,
              },
            },
            {
              name: "allowOrderNotes",
              type: "checkbox",
              label: "Allow Order Notes",
              defaultValue: true,
              admin: {
                description: "Allow customers to add notes to their orders",
              },
            }
          ],
        },
        {
          label: "Subscriptions",
          description: "Customers can subscribe to products that offer \"Subscribe and save\" (set on each product). The shop renews each subscription itself and charges the card the customer saved with the payment provider; no card details are kept here.",
          fields: [
            {
              name: "subscriptions",
              type: "group",
              label: false,
              fields: [
                {
                  name: "enabled",
                  type: "checkbox",
                  label: "Enable subscriptions",
                  defaultValue: false,
                },
                {
                  name: "whenOff",
                  type: "select",
                  label: "Existing subscriptions while subscriptions are off",
                  defaultValue: "keep",
                  options: [
                    { label: "Keep renewing", value: "keep" },
                    { label: "Pause them all", value: "pause" },
                  ],
                  admin: {
                    condition: (_, sibling) => !sibling?.enabled,
                    description: "New subscriptions can't be started while this is off. Choose what happens to the ones customers already have; paused ones can be resumed later.",
                  },
                },
                {
                  name: "activeNotice",
                  type: "ui",
                  admin: {
                    condition: (_, sibling) => !sibling?.enabled,
                    components: { Field: "@/amerta/components/Subscription/ActiveNotice#ActiveSubscriptionsNotice" },
                  },
                },
                {
                  type: "row",
                  fields: [
                    {
                      name: "reminderDays",
                      type: "number",
                      label: "Reminder before a renewal (days)",
                      defaultValue: 3,
                      min: 0,
                      max: 30,
                      admin: { width: "50%", description: "The customer is emailed this many days before each renewal, with links to skip or cancel. 0 sends no reminder." },
                    },
                    {
                      name: "reminderDaysLong",
                      type: "number",
                      label: "Reminder for monthly or longer (days)",
                      defaultValue: 7,
                      min: 0,
                      max: 30,
                      admin: { width: "50%", description: "Used instead for subscriptions that renew every month or less often." },
                    },
                  ],
                },
                {
                  name: "confirmAfterMonths",
                  type: "number",
                  label: "Ask the customer to confirm after this many months without activity",
                  min: 1,
                  max: 36,
                  admin: {
                    description: "Optional. When a customer has not paid, changed or confirmed a subscription for this long, the reminder asks them to confirm it, and it is paused instead of renewed if they don't. Leave empty to never ask.",
                  },
                },
                {
                  name: "allowPayByLink",
                  type: "checkbox",
                  label: "Allow paying each time by link",
                  defaultValue: false,
                  admin: {
                    description: "Lets customers subscribe with a payment method that can't charge a saved card. Each renewal is then emailed as a link to pay (cash on delivery renewals are simply sent and paid on delivery).",
                  },
                },
                {
                  name: "customersCanCancel",
                  type: "checkbox",
                  label: "Customers can cancel by themselves",
                  defaultValue: true,
                  admin: { description: "When off, customers can only skip or pause; cancelling is done by the shop." },
                },
              ],
            },
          ],
        },
        {
          label: "Returns",
          description: "Your return policy, shown to Google with your products so search results can say so (for example \"30-day returns\"). Optional: left as \"Not set\", nothing about returns is shown.",
          fields: [
            {
              name: "returns",
              type: "group",
              label: false,
              fields: [
                {
                  name: "policy",
                  type: "select",
                  label: "Returns",
                  defaultValue: "unset",
                  options: [
                    { label: "Not set", value: "unset" },
                    { label: "Accepted within a number of days", value: "days" },
                    { label: "Not accepted", value: "none" },
                  ],
                },
                {
                  type: "row",
                  admin: { condition: (_, sibling) => sibling?.policy === "days" },
                  fields: [
                    {
                      name: "days",
                      type: "number",
                      label: "Days to return",
                      min: 1,
                      max: 365,
                      admin: { width: "33%", description: "Counted from delivery." },
                      validate: (value: unknown, { siblingData }: any) => (siblingData?.policy !== "days" || (typeof value === "number" && value >= 1) ? true : "Enter how many days customers have to return an item."),
                    },
                    {
                      name: "fees",
                      type: "select",
                      label: "Return shipping",
                      defaultValue: "free",
                      admin: { width: "33%" },
                      options: [
                        { label: "Free for the customer", value: "free" },
                        { label: "Paid by the customer", value: "customer" },
                      ],
                    },
                    {
                      name: "method",
                      type: "select",
                      label: "How items come back",
                      defaultValue: "mail",
                      admin: { width: "33%" },
                      options: [
                        { label: "Sent back by post or courier", value: "mail" },
                        { label: "Brought to the shop", value: "store" },
                        { label: "Picked up from the customer", value: "pickup" },
                      ],
                    },
                  ],
                },
              ],
            },
            {
              name: "handlingDays",
              type: "group",
              label: "Time to prepare an order",
              admin: { description: "Days between an order and its dispatch, added to each shipping method's delivery days for Google. Left empty, 0 to 1 day is assumed." },
              fields: [
                {
                  type: "row",
                  fields: [
                    { name: "min", type: "number", label: "From (days)", min: 0, max: 30, admin: { width: "50%" } },
                    { name: "max", type: "number", label: "To (days)", min: 0, max: 30, admin: { width: "50%" } },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: "Product Page",
          fields: [
            {
              name: "showProductHighlights",
              type: "checkbox",
              label: "Show highlights",
              defaultValue: true,
              admin: { description: "Icons with short promises shown under the buy box on every product page." },
            },
            {
              name: "productHighlights",
              type: "array",
              label: "Highlights",
              labels: { singular: "Highlight", plural: "Highlights" },
              maxRows: 4,
              admin: {
                condition: (data) => data?.showProductHighlights !== false,
                description: "Leave empty to show the built-in four (Best Price, Free Shipping, 100% Quality Guarantee, Rich & Earthy Tones).",
              },
              fields: [
                { name: "title", type: "text", label: "Title", required: true, localized: true },
                { name: "icon", type: "text", label: "Icon", admin: { components: { Field: "@/amerta/fields/icon/IconField" } } },
              ],
            },
          ],
        },
        {
          label: "Announcement Bar",
          name: "announcementBar",
          fields: [
            {
              type: "row",
              fields: [
                {
                  name: "enabled",
                  label: "Enable Announcement Bar",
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
                  label: "Show Carousel Buttons",
                  type: "checkbox",
                  defaultValue: true,
                },
                {
                  name: "showSocial",
                  label: "Show Social Icons",
                  type: "checkbox",
                  defaultValue: false,
                },
                {
                  name: "autoRotate",
                  label: "Auto Rotate Messages",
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
                  label: "Animation Direction",
                  type: "select",
                  defaultValue: "scrollTop",
                  options: [
                    { label: "Scroll Up (Vertical)", value: "scrollTop" },
                    { label: "Scroll Left (Horizontal)", value: "scrollLeft" },
                  ],
                },
                {
                  name: "speed",
                  label: "Rotation Speed (Seconds)",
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
              label: "Messages",
              type: "array",
              minRows: 1,
              labels: {
                singular: "Message",
                plural: "Messages",
              },
              fields: [
                {
                  name: "text",
                  label: "Text",
                  type: "text",
                  required: true,
                  localized: true,
                },
                link({
                  appearances: ["default", "destructive", "ghost", "outline", "link", "secondary"],
                  required: false,
                  overrides: {
                    name: "link",
                    label: "Link",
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
          label: "Import Data",
          description: "Bring in sample data, or your products and posts from WooCommerce or Shopify. An import starts from its own button; nothing here is saved with the settings.",
          fields: [
            {
              name: "importData",
              type: "ui",
              admin: { components: { Field: "@/amerta/components/Imports/ImportDataField#ImportDataField" } },
            },
          ],
        },
      ],
    },
  ],
};
