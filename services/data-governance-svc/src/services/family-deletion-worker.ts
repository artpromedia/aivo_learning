import { dataGovernanceRouteLog } from "../lib/route-log.js";
import {
  advanceFamilyDeletion,
  alertFamilyDeletionDeadline,
  resolveStagingDeletionFastPath,
} from "./family-deletion-queue.js";
function boundedSetting(raw: string | undefined, fallback: number, min: number, max: number) {
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}
export function familyWorkerSchedule(env = process.env) {
  return {
    enabled: env.ACCOUNT_DELETION_WORKER_ENABLED === "true",
    pollMs: boundedSetting(env.ACCOUNT_DELETION_POLL_INTERVAL_MS, 30000, 1000, 3600000),
    warningHours: boundedSetting(env.ACCOUNT_DELETION_SLA_HOURS, 24, 1, 720),
  };
}
export function startFamilyDeletionWorker(db: any) {
  const schedule = familyWorkerSchedule();
  if (!schedule.enabled) return;
  const fastPath = resolveStagingDeletionFastPath();
  if (fastPath) {
    dataGovernanceRouteLog.logger.info(
      {
        event: "staging_deletion_fast_path_active",
        graceSeconds: fastPath.graceSeconds,
        syntheticTenantCount: fastPath.tenantIds.length,
      },
      "Family deletion worker running with staging-only synthetic tenant grace override",
    );
  }
  let running: Promise<void> | null = null;
  const tick = () => {
    if (!running)
      running = (async () => {
        try {
          await alertFamilyDeletionDeadline(db, schedule.warningHours);
        } catch (error) {
          dataGovernanceRouteLog.logger.error({ err: error }, "Family deletion deadline alert failed");
        }
        for (let i = 0; i < 20; i++) if (!(await advanceFamilyDeletion(db))) break;
      })()
        .catch((err) =>
          dataGovernanceRouteLog.logger.error({ err }, "Family deletion queue could not advance"),
        )
        .finally(() => {
          running = null;
        });
  };
  const timer = setInterval(tick, schedule.pollMs);
  timer.unref();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
