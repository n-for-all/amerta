import { AUTH_PROVIDERS } from "@/amerta/auth";
import { admins } from "@/amerta/access/admins";
import { camelSlug } from "@/amerta/utilities/camelSlug";
import { Field, Tab } from "payload";
import { L } from "@/amerta/i18n/admin";

export const AuthenticationFields: Field[] = [
  {
    type: "tabs",
    tabs: [
      ...(AUTH_PROVIDERS.map((adapter) => {
        const groupKey = `${camelSlug(adapter.slug)}Settings`; // e.g. "googleSettings", "webauthnSettings"

        return {
          label: adapter.labelKey ? L(adapter.labelKey) : adapter.label,
          fields: [
            {
              name: groupKey,
              label: ``,
              type: "group",
              fields: [
                {
                  name: "enabled",
                  type: "checkbox",
                  label: ({ t }: { t: (key: any, values?: any) => string }) => t("amerta:settings_enableSignInMethod", { name: adapter.labelKey ? t(`amerta:${adapter.labelKey}`) : adapter.label }),
                  defaultValue: false,
                } as Field,
                ...adapter.settingsFields.map((field: Field): Field => {
                  return {
                    ...field,
                    // A method's settings (client secrets, private keys, PubSub and Twilio keys): administrators only,
                    // for reading too. The settings are public to read; the shop's own code uses the local API.
                    access: { ...(field as { access?: Record<string, unknown> }).access, read: admins },
                    admin: {
                      ...field.admin,
                      // Shown once the method is on, and then only when its own condition says so
                      condition: (data: any, siblingData: any, context: any) => Boolean(siblingData?.enabled) && ((field.admin as any)?.condition ? (field.admin as any).condition(data, siblingData, context) : true),
                    },
                  } as Field;
                }),
              ],
            },
          ],
        };
      }) as Tab[]),
    ],
  },
];
