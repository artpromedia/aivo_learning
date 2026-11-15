/**
 * The ops pager the request handlers use (X14).
 *
 * The scheduled jobs receive the pager as an argument
 * (runSafetyQueueResendOnce's `page`), but the routes are registered in
 * buildApp() before start() bootstraps @aivo/ops-alerts, so start() hands
 * the same OpsAlertClient.page to this holder once it exists. Without one
 * (tests, a process that never called start()), pageOps logs at error level
 * and reports "no_pager"; a pager that throws is reported as
 * "pager_failed" (the client's own outbox normally keeps an undelivered
 * alert, so a throw is unusual). It never throws itself: a page is never a
 * reason to change the answer a route gives, and a route does not wait
 * for it (X14: the Speech Buddy route answers within ai-svc's 2 s timeout).
 */
import type { OpsPage } from "./safety-hard-flag.js";
import { commsRouteLog } from "./route-log.js";

let pager: OpsPage | null = null;

/** start() (index.ts) installs OpsAlertClient.page; tests install a recorder; null removes it. */
export function setCommsOpsPager(page: OpsPage | null): void {
  pager = page;
}

export type OpsPageOutcome = "paged" | "no_pager" | "pager_failed";

export async function pageOps(input: Parameters<OpsPage>[0]): Promise<OpsPageOutcome> {
  if (!pager) {
    commsRouteLog.logger.error({ title: input.title }, "ops alert not raised: no ops pager is installed");
    return "no_pager";
  }
  try {
    await pager(input);
    return "paged";
  } catch (err) {
    try {
      commsRouteLog.logger.error({ title: input.title, err }, "ops alert could not be raised");
    } catch {
      /* a log failure is never a reason to reject: callers do not await this */
    }
    return "pager_failed";
  }
}
