import { type CollectionConfig } from "payload";
import { admins } from "../../access/admins";
import { L, S } from "@/amerta/i18n/admin";

export const EmailLogs: CollectionConfig = {
  slug: "email-logs",
  admin: {
    group: S("nav_manage"),
    useAsTitle: "subject",
    defaultColumns: ["to", "subject", "createdAt"],
  },
  access: {
    read: admins,
    create: admins,
    update: admins,
    delete: admins,
  },
  fields: [
    {
      name: "to",
      label: L("label_to"),
      type: "text",
      required: true,
      admin: {
        readOnly: true,
      },
    },
    {
      name: "from",
      label: L("label_from"),
      type: "text",
      admin: {
        readOnly: true,
      },
    },
    {
      name: "subject",
      label: L("label_subject"),
      type: "text",
      required: true,
      admin: {
        readOnly: true,
      },
    },
    {
      name: "html",
      label: L("label_html"),
      type: "textarea",
      admin: {
        readOnly: true,
      },
    },
    {
      name: "bcc",
      label: L("label_bcc"),
      type: "text",
      admin: {
        readOnly: true,
      },
    },
    {
      name: "replyTo",
      label: L("label_replyTo"),
      type: "text",
      admin: {
        readOnly: true,
      },
    },
    {
      name: "status",
      label: L("cron_status"),
      type: "select",
      defaultValue: "sent",
      admin: {
        readOnly: true,
        position: "sidebar",
      },
      options: [
        { label: L("reminder_sent"), value: "sent" },
        { label: L("reminder_failed"), value: "failed" },
      ],
    },
    {
      name: "error",
      label: L("cronRun_error"),
      type: "textarea",
      admin: {
        readOnly: true,
        condition: (data) => data.status === "failed",
      },
    },
  ],
};
