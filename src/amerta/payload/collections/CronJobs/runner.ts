/**
 * @module Collections/CronJobs
 * @title Cron runner
 * @description Runs the cron jobs. Started either by the built-in timer (once a minute, inside the store) or by the
 * server's cron calling /api/cron-jobs/run. Each run of a job:
 * - takes a lock on the job (so two copies of the store, or the timer and a server cron, never run it at once);
 * - is logged in Cron Job Runs with what it did to each item;
 * - checks between items whether Stop was pressed.
 * Jobs are written so a missed run is picked up by the next one and an item is never handled twice.
 */
import type { Payload } from "payload";
import { withActivityActor, staffName } from "@/amerta/fields/activity";
import { abandonedCartsJob, abandonedOrdersJob, cartCleanupJob } from "./abandoned";
import { at, type AdminKey } from "@/amerta/i18n/admin";

export type RunItem = { label: string; result: string; note?: string; url?: string };
export type JobContext = {
  payload: Payload;
  trigger: "schedule" | "server-cron" | "manual";
  /** Adds a line to the run's log */
  log: (item: RunItem) => void;
  /** True once Stop was pressed: finish the current item and return */
  shouldStop: () => Promise<boolean>;
};
export type CronJobDefinition = {
  key: string;
  name: string;
  description: string;
  everyMinutes: number;
  /** A reason when the job is switched off in settings (the run is then logged as skipped) */
  offReason?: (payload: Payload) => Promise<string | null>;
  run: (ctx: JobContext) => Promise<{ summary: string }>;
};

/** Every job the store knows. Add new ones here. */
export const CRON_JOBS: CronJobDefinition[] = [abandonedOrdersJob, abandonedCartsJob, cartCleanupJob];

const LOCK_MINUTES = 15; // a run that died (store restarted mid-run) frees its lock after this long
const KEEP_RUNS_DAYS = 30;
const MAX_ITEMS_LOGGED = 500;

const model = (payload: Payload, slug: string) => (payload.db as any)?.collections?.[slug];

/** Adds any job from CRON_JOBS that isn't in the database yet */
export async function ensureJobs(payload: Payload) {
  for (const def of CRON_JOBS) {
    const found = await payload.find({ collection: "cron-jobs" as any, where: { key: { equals: def.key } }, limit: 1, depth: 0, overrideAccess: true });
    if (found.docs.length) continue;
    await payload.create({
      collection: "cron-jobs" as any,
      data: { key: def.key, name: def.name, description: def.description, status: "active", everyMinutes: def.everyMinutes, nextRunAt: new Date(Date.now() + 60_000).toISOString() } as any,
      overrideAccess: true,
    });
  }
}

/**
 * A job whose feature is switched off in the settings (e.g. abandoned order emails) shows as "Off in settings" and
 * doesn't run; switched back on there, it is active again and runs at once. Paused and stopped jobs are left as they are.
 */
export async function syncSettingSwitches(payload: Payload) {
  const jobs = model(payload, "cron-jobs");
  if (!jobs) return;
  for (const def of CRON_JOBS) {
    if (!def.offReason) continue;
    const off = !!(await def.offReason(payload).catch(() => null));
    if (off) await jobs.updateOne({ key: def.key, status: "active" }, { $set: { status: "off" }, $unset: { nextRunAt: "" } }, { timestamps: false });
    else await jobs.updateOne({ key: def.key, status: "off" }, { $set: { status: "active", nextRunAt: new Date() } }, { timestamps: false });
  }
}

/** Runs every active job whose time has come */
export async function runDueJobs(payload: Payload, trigger: "schedule" | "server-cron") {
  const { getCronSettings } = await import("./index");
  const settings = await getCronSettings(payload);
  if (trigger === "schedule" && settings.runner !== "builtin") return { ran: [], skipped: at("cron_serverRuns") };
  if (settings.pausedAll) return { ran: [], skipped: at("cron_allPaused") };

  await ensureJobs(payload);
  await syncSettingSwitches(payload);
  const now = new Date().toISOString();
  const due = await payload.find({
    collection: "cron-jobs" as any,
    where: { and: [{ status: { equals: "active" } }, { or: [{ nextRunAt: { less_than_equal: now } }, { nextRunAt: { exists: false } }] }] },
    limit: 50,
    depth: 0,
    overrideAccess: true,
  });
  const ran: { job: string; status: string; summary: string }[] = [];
  for (const job of due.docs as any[]) {
    const outcome = await runJob(payload, job, trigger);
    ran.push({ job: job.name, status: outcome.status, summary: outcome.summary });
  }
  await cleanOldRuns(payload);
  return { ran };
}

/** Asks a running job to stop after its current item. Returns whether it was running. */
export async function requestStop(payload: Payload, id: string) {
  const jobs = model(payload, "cron-jobs");
  const doc = await jobs?.findOne({ _id: id }, { runningSince: 1 }).lean();
  await jobs?.updateOne({ _id: id }, { $set: { stopRequested: true } }, { timestamps: false });
  return !!doc?.runningSince;
}

/** Runs one job now: lock, log, run, unlock */
export async function runJob(payload: Payload, job: any, trigger: JobContext["trigger"], user?: any): Promise<{ status: string; summary: string }> {
  const def = CRON_JOBS.find((d) => d.key === job.key);
  if (!def) return { status: "skipped", summary: at("cron_noLongerInStore") };
  const jobs = model(payload, "cron-jobs");
  const started = new Date();

  // Lock: only one run of a job at a time, across every copy of the store
  const locked = await jobs.findOneAndUpdate(
    { _id: job.id, $or: [{ runningSince: null }, { runningSince: { $exists: false } }, { runningSince: { $lt: new Date(Date.now() - LOCK_MINUTES * 60_000) } }] },
    { $set: { runningSince: started, stopRequested: false } },
    { new: true, timestamps: false },
  );
  if (!locked) return { status: "skipped", summary: at("cron_alreadyRunning") };

  // Stored as text in the store's language: a staff member's name, or the trigger
  const staff = staffName(user);
  const by = trigger === "manual" ? (staff.startsWith("@") ? at(staff.slice(1) as AdminKey) : staff) : trigger === "server-cron" ? at("cron_triggerServer") : at("cron_triggerSchedule");
  const items: RunItem[] = [];
  let dropped = 0;
  const run: any = await payload.create({
    collection: "cron-job-runs" as any,
    data: { job: job.id, startedAt: started.toISOString(), trigger, status: "running", by, summary: at("cron_runningSummary") } as any,
    overrideAccess: true,
  });

  let status: "ok" | "failed" | "stopped" | "skipped" = "ok";
  let summary = "";
  let error = "";
  let stopped = false;
  try {
    const off = def.offReason ? await def.offReason(payload) : null;
    if (off) {
      status = "skipped";
      summary = off;
    } else {
      const ctx: JobContext = {
        payload,
        trigger,
        log: (item) => (items.length < MAX_ITEMS_LOGGED ? items.push(item) : dropped++),
        shouldStop: async () => {
          if (stopped) return true;
          const doc = await jobs.findOne({ _id: job.id }, { stopRequested: 1 }).lean();
          stopped = !!doc?.stopRequested;
          return stopped;
        },
      };
      // Emails sent inside the job are logged on the order's or cart's timeline as sent by this run
      const result = await withActivityActor(trigger === "manual" ? at("activity_runNow", { name: by }) : "@common_automatic", () => def.run(ctx));
      summary = result.summary;
      if (stopped) status = "stopped";
    }
  } catch (e: any) {
    status = "failed";
    error = e?.stack || e?.message || String(e);
    summary = at("cron_failed", { error: e?.message || e });
    console.error(`Cron job "${def.name}" failed`, e);
  }

  const finished = new Date();
  if (dropped) items.push({ label: "…", result: "", note: at("cron_moreNotListed", { count: dropped }) });
  await model(payload, "cron-job-runs")?.updateOne(
    { _id: run.id },
    { $set: { finishedAt: finished, durationMs: finished.getTime() - started.getTime(), status, summary: stopped ? at("cron_stoppedSummary", { summary }) : summary, error: error || undefined, items } },
  );
  const fresh = await jobs.findOne({ _id: job.id }, { everyMinutes: 1, status: 1 }).lean();
  const every = Math.max(1, Number(fresh?.everyMinutes || def.everyMinutes));
  await jobs.updateOne(
    { _id: job.id },
    {
      $set: {
        runningSince: null,
        stopRequested: false,
        lastRunAt: finished,
        lastRunStatus: status,
        lastRunSummary: stopped ? at("cron_stoppedSummary", { summary }) : summary,
        lastRunMs: finished.getTime() - started.getTime(),
        nextRunAt: new Date(started.getTime() + every * 60_000),
        ...(stopped ? { status: "stopped" } : {}),
      },
    },
    { timestamps: false },
  );
  return { status, summary };
}

let lastClean = 0;
async function cleanOldRuns(payload: Payload) {
  if (Date.now() - lastClean < 60 * 60_000) return;
  lastClean = Date.now();
  try {
    await model(payload, "cron-job-runs")?.deleteMany({ startedAt: { $lt: new Date(Date.now() - KEEP_RUNS_DAYS * 86_400_000) } });
  } catch (e) {
    console.error("Could not remove old cron job runs", e);
  }
}

/** The built-in timer: once a minute, runs what is due (unless the server cron was chosen). Started when the store starts. */
export function startCronTimer(payload: Payload) {
  if (process.env.NEXT_PHASE === "phase-production-build" || process.env.AMERTA_CRON === "off") return;
  const g = globalThis as any;
  if (g.__amertaCronTimer) return; // once per process, also across hot reloads
  let busy = false;
  const tick = async () => {
    if (busy) return; // a long run is still going: skip this minute
    busy = true;
    try {
      await runDueJobs(payload, "schedule");
    } catch (e) {
      console.error("Cron timer tick failed", e);
    } finally {
      busy = false;
    }
  };
  g.__amertaCronTimer = setInterval(tick, 60_000);
  g.__amertaCronTimer.unref?.();
  setTimeout(() => void tick(), 30_000).unref?.();
}
