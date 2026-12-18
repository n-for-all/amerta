import type { JobsConfig, TaskConfig } from "payload";

/**
 * The daily subscription run, on Payload's jobs queue: reminders, renewals that are due, and declined payments to
 * try again. The task schedules itself for every morning; the store's server picks it up (see subscriptionJobs).
 * A store on a host that stops the server between requests can call POST /api/subscriptions/run instead, from any
 * scheduler, with the header x-cron-secret set to SUBSCRIPTIONS_CRON_SECRET.
 */
export const subscriptionRenewalsTask: TaskConfig<{ input: Record<string, never>; output: { reminded: number; renewed: number; retried: number; errors: number } }> = {
  slug: "subscriptionRenewals",
  label: "Subscription renewals",
  // Every day at 06:00 server time
  schedule: [{ cron: "0 0 6 * * *", queue: "subscriptions" }],
  retries: 2,
  handler: async ({ req }) => {
    const { runSubscriptions } = await import("./renewal");
    const { reminded, renewed, retried, errors } = await runSubscriptions(req.payload);
    return { output: { reminded, renewed, retried, errors } };
  },
};

/** Looks at the subscriptions queue every 15 minutes, so the daily run starts soon after its time */
export const subscriptionJobs: JobsConfig = {
  tasks: [subscriptionRenewalsTask as TaskConfig<any>],
  autoRun: [{ cron: "0 */15 * * * *", queue: "subscriptions", limit: 5 }],
};
