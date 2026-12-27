import type { Field } from "payload";

import { L } from "@/amerta/i18n/admin";
/**
 * Shared editor fields for integration-focused theme blocks.
 *
 * Keeping the content model separate lets future integration layouts reuse the
 * same Payload data without duplicating the schema.
 */
export const integrationFields: Field[] = [
  {
    name: "heading",
    label: L("label_heading"),
    type: "text",
    required: true,
    localized: true,
  },
  {
    name: "subtext",
    label: L("label_subtext"),
    type: "textarea",
    localized: true,
  },
  {
    name: "integrations",
    label: L("label_integrations"),
    type: "array",
    required: true,
    minRows: 2,
    maxRows: 12,
    admin: {
      initCollapsed: true,
    },
    fields: [
      {
        name: "logo",
        label: L("label_logo"),
        type: "upload",
        relationTo: "media",
        required: true,
      },
      {
        name: "name",
        label: L("label_name"),
        type: "text",
        required: true,
      },
      {
        name: "description",
        label: L("label_description"),
        type: "textarea",
        localized: true,
      },
      {
        name: "href",
        label: L("label_url"),
        type: "text",
      },
    ],
  },
];
