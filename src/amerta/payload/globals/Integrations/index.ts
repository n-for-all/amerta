import { GlobalConfig } from "payload";
import { admins } from "@/amerta/access/admins";
import { withGuard } from "@/amerta/utilities/withGuard";
import { testN8N } from "./handlers/test-n8n";

import { L, S } from "@/amerta/i18n/admin";
export const Integrations: GlobalConfig = {
  slug: "integrations",
  label: "Integrations",
  admin: { group: "Ecommerce" },
  typescript: {
    interface: "Integrations",
  },
  // Administrators only, for reading too: the n8n webhook address and secret token, and a test order. The store's own
  // code (the order events sent to n8n) reads it with the local API, which does not ask.
  access: { update: admins, read: admins },
  endpoints: [
    {
      path: "/test-n8n",
      method: "post",
      handler: withGuard(testN8N),
    },
  ],
  fields: [
    {
      type: "tabs",
      tabs: [
        {
          label: L("label_n8nAutomation"),
          fields: [
            { name: "enabled", type: "checkbox", label: L("label_enableAutomation"), defaultValue: false },
            {
              type: "row",
              fields: [
                { name: "webhookUrl", type: "text", label: L("label_webhookUrl"), required: true },
                {
                  name: "environment",
                  label: L("label_environment"),
                  type: "select",
                  options: [
                    { label: L("label_prod"), value: "prod" },
                    { label: L("label_dev"), value: "dev" },
                  ],
                },
              ],
            },
            { name: "secretToken", type: "text", label: L("label_secretToken") },
            {
              name: "testOrder",
              type: "relationship",
              relationTo: "orders",
              label: L("integrations_selectOrderForTesting"),
              admin: { description: L("integrations_chooseAnOrderToSendAs") },
            },
            {
              name: "testTrigger",
              type: "ui",
              admin: {
                components: {
                  Field: "@/amerta/globals/Integrations/fields/N8NTestButton#N8NTestButton",
                },
              },
            },
            {
              name: "setupInstructions",
              type: "ui",
              admin: {
                components: {
                  Field: "@/amerta/globals/Integrations/fields/N8NHelp#N8NHelp",
                },
              },
            },
          ],
        },
      ],
    },
  ],
};
