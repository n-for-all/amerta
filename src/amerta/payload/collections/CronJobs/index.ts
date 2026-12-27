/**
 * @module Collections/CronJobs
 * @title Cron Jobs
 * @description Work the store does on a schedule (abandoned order and cart reminders, more later). Each job is a row
 * here with its status, schedule and last run; every run is logged in Cron Job Runs. Jobs are run either by a small
 * timer inside the store (built-in) or by the server's own cron calling a secret URL, chosen on this page.
 */
import crypto from "node:crypto";
import type { CollectionConfig, GlobalConfig, PayloadRequest } from "payload";
import { admins } from "@/amerta/access/admins";
import { withGuard } from "@/amerta/utilities/withGuard";
import { runDueJobs, runJob, requestStop, CRON_JOBS } from "./runner";
import { at, L, S } from "@/amerta/i18n/admin";

const json = (body: unknown, status = 200) => Response.json(body, { status });

/** Settings of the runner itself: how jobs are started, Pause all, and the server cron's key. Edited on the Cron Jobs page. */
export const CronSettings: GlobalConfig = {
  slug: "cron-settings",
  label: L("cron_plural"),
  admin: { hidden: true },
  access: { read: admins, update: admins },
  fields: [
    {
      name: "runner",
      type: "select",
      defaultValue: "builtin",
      options: [
        { label: L("cron_runnerBuiltin"), value: "builtin" },
        { label: L("cron_runnerServer"), value: "server" },
      ],
    },
    { name: "pausedAll", type: "checkbox", defaultValue: false },
    { name: "key", type: "text" },
    { name: "lastServerCallAt", type: "date" },
  ],
};

export const getCronSettings = async (payload: any) => {
  const settings: any = await payload.findGlobal({ slug: "cron-settings", depth: 0, overrideAccess: true }).catch(() => ({}));
  return { runner: settings?.runner === "server" ? "server" : "builtin", pausedAll: !!settings?.pausedAll, key: settings?.key || "", lastServerCallAt: settings?.lastServerCallAt || null } as { runner: "builtin" | "server"; pausedAll: boolean; key: string; lastServerCallAt: string | null };
};

const newKey = () => crypto.randomBytes(24).toString("base64url");

/** The runner's settings for the Cron Jobs page, making a key the first time */
async function runnerSettingsHandler(req: PayloadRequest) {
  const { payload } = req;
  let settings = await getCronSettings(payload);
  if (req.method === "POST") {
    const body: any = req.json ? await req.json().catch(() => ({})) : {};
    const data: any = {};
    if (body.runner === "builtin" || body.runner === "server") data.runner = body.runner;
    if (typeof body.pausedAll === "boolean") data.pausedAll = body.pausedAll;
    if (body.newKey) data.key = newKey();
    if (Object.keys(data).length) await payload.updateGlobal({ slug: "cron-settings", data, overrideAccess: true });
  }
  settings = await getCronSettings(payload);
  if (!settings.key) {
    await payload.updateGlobal({ slug: "cron-settings", data: { key: newKey() }, overrideAccess: true });
    settings = await getCronSettings(payload);
  }
  const base = (process.env.NEXT_PUBLIC_SERVER_URL || "").replace(/\/$/, "");
  return json({ ...settings, url: `${base}/api/cron-jobs/run?key=${settings.key}` });
}

/** The server cron's entry point: GET or POST /api/cron-jobs/run?key=… runs every job that is due */
async function serverCronHandler(req: PayloadRequest) {
  const { payload } = req;
  const settings = await getCronSettings(payload);
  const given = String((req.query as any)?.key || req.headers.get("x-cron-key") || "");
  const ok = !!settings.key && given.length === settings.key.length && crypto.timingSafeEqual(Buffer.from(given), Buffer.from(settings.key));
  if (!ok) return json({ message: at("cron_wrongKey", null, req) }, 401);
  await payload.updateGlobal({ slug: "cron-settings", data: { lastServerCallAt: new Date().toISOString() }, overrideAccess: true }).catch(() => null);
  const result = await runDueJobs(payload, "server-cron");
  return json(result);
}

/** Run now / Pause / Resume / Stop for one job */
async function controlHandler(req: PayloadRequest) {
  const { payload, user } = req;
  const id = req.routeParams?.id as string;
  const body: any = req.json ? await req.json().catch(() => ({})) : {};
  const job: any = await payload.findByID({ collection: "cron-jobs", id, depth: 0, overrideAccess: true }).catch(() => null);
  if (!job) return json({ message: at("cron_jobNotFound", null, req) }, 404);

  switch (body.action) {
    case "run": {
      // Runs in the background so the button answers at once; the run shows in the log
      void runJob(payload, job, "manual", user).catch((e) => console.error("Cron job run failed", e));
      return json({ message: at("cron_started", { name: job.name }, req) });
    }
    case "pause":
      await payload.update({ collection: "cron-jobs", id, data: { status: "paused" }, overrideAccess: true });
      return json({ message: at("cron_paused", { name: job.name }, req) });
    case "resume":
      await payload.update({ collection: "cron-jobs", id, data: { status: "active", nextRunAt: new Date().toISOString() }, overrideAccess: true });
      return json({ message: at("cron_resumed", { name: job.name }, req) });
    case "stop": {
      const running = await requestStop(payload, id);
      await payload.update({ collection: "cron-jobs", id, data: { status: "stopped" }, overrideAccess: true });
      return json({ message: running ? at("cron_stopping", { name: job.name }, req) : at("cron_stopped", { name: job.name }, req) });
    }
    default:
      return json({ message: at("common_unknownAction", null, req) }, 400);
  }
}

export const CronJobs: CollectionConfig = {
  slug: "cron-jobs",
  labels: { singular: L("cron_singular"), plural: L("cron_plural") },
  admin: {
    group: S("nav_manage"),
    useAsTitle: "name",
    defaultColumns: ["name", "status", "everyMinutes", "lastRunAt", "lastRunSummary", "nextRunAt"],
    description: S("cron_description"),
    components: {
      beforeListTable: ["@/amerta/collections/CronJobs/JobControls#CronJobsHeader"],
      edit: { beforeDocumentControls: ["@/amerta/collections/CronJobs/JobControls#JobControls"] },
    },
  },
  access: {
    read: admins,
    create: () => false, // jobs come from the code (see runner.ts) and are added when the store starts
    update: admins,
    delete: () => false,
  },
  timestamps: true,
  fields: [
    { name: "key", type: "text", unique: true, index: true, admin: { hidden: true } },
    { name: "name", label: L("cron_name"), type: "text", required: true, admin: { readOnly: true } },
    { name: "description", label: L("cron_jobDescription"), type: "textarea", admin: { readOnly: true } },
    {
      type: "row",
      fields: [
        {
          name: "status",
          label: L("cron_status"),
          type: "select",
          defaultValue: "active",
          options: [
            { label: L("cron_statusActive"), value: "active" },
            { label: L("cron_statusPaused"), value: "paused" },
            { label: L("cron_statusStopped"), value: "stopped" },
            { label: L("cron_statusOff"), value: "off" },
          ],
          admin: { width: "50%", description: L("cron_statusDescription"), components: { Cell: "@/amerta/collections/CronJobs/JobControls#StatusCell" } },
        },
        {
          name: "everyMinutes",
          label: L("cron_everyMinutes"),
          type: "number",
          min: 1,
          max: 1440,
          defaultValue: 5,
          admin: { width: "50%" },
        },
      ],
    },
    { name: "lastRunAt", label: L("cron_lastRun"), type: "date", admin: { readOnly: true, position: "sidebar", date: { pickerAppearance: "dayAndTime" } } },
    {
      name: "lastRunStatus",
      label: L("cron_lastRunResult"),
      type: "select",
      options: [
        { label: L("cron_resultOk"), value: "ok" },
        { label: L("cron_resultFailed"), value: "failed" },
        { label: L("cron_resultStopped"), value: "stopped" },
        { label: L("cron_resultSkipped"), value: "skipped" },
      ],
      admin: { readOnly: true, position: "sidebar" },
    },
    { name: "lastRunSummary", label: L("cron_lastRunSummary"), type: "text", admin: { readOnly: true, position: "sidebar" } },
    { name: "lastRunMs", label: L("cron_lastRunMs"), type: "number", admin: { readOnly: true, position: "sidebar" } },
    { name: "nextRunAt", label: L("cron_nextRun"), type: "date", admin: { readOnly: true, position: "sidebar", date: { pickerAppearance: "dayAndTime" } } },
    { name: "runningSince", label: L("cron_runningSince"), type: "date", admin: { readOnly: true, position: "sidebar", date: { pickerAppearance: "dayAndTime" }, condition: (data) => !!data?.runningSince } },
    { name: "stopRequested", type: "checkbox", admin: { hidden: true } },
    {
      name: "runs",
      label: L("cron_runs"),
      type: "join",
      collection: "cron-job-runs",
      on: "job",
      defaultSort: "-startedAt",
      defaultLimit: 20,
      admin: { defaultColumns: ["startedAt", "trigger", "status", "summary", "durationMs"], allowCreate: false, description: L("cron_runsDescription") },
    },
  ],
  endpoints: [
    { path: "/run", method: "get", handler: serverCronHandler },
    { path: "/run", method: "post", handler: serverCronHandler },
    { path: "/runner-settings", method: "get", handler: withGuard(runnerSettingsHandler) },
    { path: "/runner-settings", method: "post", handler: withGuard(runnerSettingsHandler) },
    { path: "/:id/control", method: "post", handler: withGuard(controlHandler) },
  ],
};

export { CRON_JOBS };
