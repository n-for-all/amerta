/**
 * @module Collections/CronJobs
 * @title Cron Job Runs
 * @description The log: one entry per run of a cron job, with what it did to each order or cart. Shown on the job's
 * page (Runs), not in the menu. Entries older than 30 days are removed by the runner.
 */
import type { CollectionConfig } from "payload";
import { admins } from "@/amerta/access/admins";
import { L } from "@/amerta/i18n/admin";

export const CronJobRuns: CollectionConfig = {
  slug: "cron-job-runs",
  labels: { singular: "Cron Job Run", plural: "Cron Job Runs" },
  admin: {
    group: false as any, // not in the menu: runs are opened from their job's page
    useAsTitle: "summary",
    defaultColumns: ["job", "startedAt", "trigger", "status", "summary", "durationMs"],
  },
  access: {
    read: admins,
    create: () => false,
    update: () => false,
    delete: admins,
  },
  timestamps: true,
  fields: [
    { name: "job", label: L("cronRun_job"), type: "relationship", relationTo: "cron-jobs", index: true, admin: { readOnly: true } },
    {
      type: "row",
      fields: [
        { name: "startedAt", label: L("cronRun_started"), type: "date", index: true, admin: { readOnly: true, width: "33%", date: { pickerAppearance: "dayAndTime" } } },
        { name: "finishedAt", label: L("cronRun_finished"), type: "date", admin: { readOnly: true, width: "33%", date: { pickerAppearance: "dayAndTime" } } },
        { name: "durationMs", label: L("cronRun_took"), type: "number", admin: { readOnly: true, width: "33%" } },
      ],
    },
    {
      type: "row",
      fields: [
        {
          name: "trigger",
          label: L("cronRun_trigger"),
          type: "select",
          options: [
            { label: L("cron_triggerSchedule"), value: "schedule" },
            { label: L("cron_triggerServer"), value: "server-cron" },
            { label: L("cron_triggerManual"), value: "manual" },
          ],
          admin: { readOnly: true, width: "33%" },
        },
        {
          name: "status",
          label: L("cron_status"),
          type: "select",
          options: [
            { label: L("cron_resultRunning"), value: "running" },
            { label: L("cron_resultOk"), value: "ok" },
            { label: L("cron_resultFailed"), value: "failed" },
            { label: L("cron_resultStopped"), value: "stopped" },
            { label: L("cron_resultSkipped"), value: "skipped" },
          ],
          admin: { readOnly: true, width: "33%" },
        },
        { name: "by", label: L("cronRun_by"), type: "text", admin: { readOnly: true, width: "33%" } },
      ],
    },
    { name: "summary", label: L("cronRun_summary"), type: "text", admin: { readOnly: true } },
    { name: "error", label: L("cronRun_error"), type: "textarea", admin: { readOnly: true, condition: (data) => !!data?.error } },
    {
      name: "items",
      label: L("cronRun_items"),
      type: "array",
      admin: { readOnly: true, initCollapsed: false, components: { RowLabel: "@/amerta/collections/CronJobs/JobControls#RunItemLabel" } },
      fields: [
        {
          type: "row",
          fields: [
            { name: "label", label: L("cronRun_itemLabel"), type: "text", admin: { width: "30%" } },
            { name: "result", label: L("cronRun_itemResult"), type: "text", admin: { width: "20%" } },
            { name: "note", label: L("cronRun_itemNote"), type: "text", admin: { width: "50%" } },
          ],
        },
        { name: "url", type: "text", admin: { hidden: true } },
      ],
    },
  ],
};
