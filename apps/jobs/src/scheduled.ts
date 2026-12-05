import { captureServerException } from "@hasaweb/analytics";
import { sweepContactOutbox } from "@hasaweb/db";
import { emailProvider } from "@hasaweb/email";
import { sweepAccountDeletions } from "./account-deletion";
import { sweepGitHubCleanups, sweepGitHubRefreshes } from "./github-routes";
import { logDatabaseSize, runMaintenance } from "./maintenance";
import { sweepPublicationTasks } from "./publication-dispatch";
import { sweepUnpublishWithdrawals } from "./publication-unpublish";
import { sweepPublicationWithdrawals } from "./publication-withdrawal";

export const CRON_EVERY_MINUTE = "* * * * *";
export const CRON_EVERY_TWO_MINUTES = "*/2 * * * *";
export const CRON_EVERY_FIVE_MINUTES = "*/5 * * * *";
export const CRON_HOURLY = "0 * * * *";

export const SCHEDULED_CRONS = [
  CRON_EVERY_MINUTE,
  CRON_EVERY_TWO_MINUTES,
  CRON_EVERY_FIVE_MINUTES,
  CRON_HOURLY,
] as const;

export type ScheduledCron = (typeof SCHEDULED_CRONS)[number];

type ScheduledEnv = Parameters<typeof sweepPublicationTasks>[0] & {
  POSTHOG_KEY?: string | undefined;
  POSTHOG_HOST?: string | undefined;
} & Parameters<typeof sweepPublicationWithdrawals>[0] &
  Parameters<typeof sweepUnpublishWithdrawals>[0] &
  Parameters<typeof sweepAccountDeletions>[0] &
  Parameters<typeof sweepGitHubCleanups>[0] &
  Parameters<typeof sweepGitHubRefreshes>[0] &
  Parameters<typeof runMaintenance>[0] &
  Parameters<typeof emailProvider>[0];

async function runSweep(
  env: ScheduledEnv,
  label: string,
  sweep: () => unknown,
) {
  try {
    await sweep();
  } catch (error: unknown) {
    console.error(label, error instanceof Error ? error.name : typeof error);
    await captureServerException(env, error, {
      worker: "jobs",
      handler: label,
    });
  }
}

export async function runScheduled(
  event: { cron: string; scheduledTime: number },
  env: ScheduledEnv,
): Promise<void> {
  switch (event.cron) {
    case CRON_EVERY_MINUTE:
      await runSweep(env, "publication sweep failed", () =>
        sweepPublicationTasks(env),
      );
      await runSweep(env, "publication withdrawal sweep failed", () =>
        sweepPublicationWithdrawals(env),
      );
      await runSweep(env, "unpublish sweep failed", () =>
        sweepUnpublishWithdrawals(env),
      );
      await runSweep(env, "account deletion sweep failed", () =>
        sweepAccountDeletions(env),
      );
      // Pending cleanups retry until GitHub confirms them. Uncertain ones
      // wait for reconciliation in Phase 11D.
      await runSweep(env, "github cleanup sweep failed", () =>
        sweepGitHubCleanups(env),
      );
      return;
    case CRON_EVERY_TWO_MINUTES:
      // The sweep retries delivery, finishes interrupted attempts, and sends
      // owner notices.
      await runSweep(env, "contact sweep failed", () =>
        sweepContactOutbox(env.DB, emailProvider(env), Date.now()),
      );
      return;
    case CRON_EVERY_FIVE_MINUTES:
      await runSweep(env, "maintenance sweep failed", () =>
        runMaintenance(env, event.scheduledTime),
      );
      return;
    case CRON_HOURLY:
      await runSweep(env, "github refresh sweep failed", () =>
        sweepGitHubRefreshes(env),
      );
      await runSweep(env, "d1 size check failed", () => logDatabaseSize(env));
      return;
    default:
      throw new Error(`Unknown cron ${event.cron}`);
  }
}
