import type { OpsAlertClient } from "@aivo/ops-alerts";
import { tutorRouteLog } from "./route-log.js";

const PAGE_INTERVAL_MS = 5 * 60 * 1000;
let pager: Pick<OpsAlertClient, "page"> | undefined;
let nextPageAt = 0;

export function installHomeworkSafetyPager(client: Pick<OpsAlertClient, "page">): void {
  pager = client;
  nextPageAt = 0;
}

/** One ops alert per affected tutor process per five minutes. Delivery and
 * outbox retries run independently of the learner's holding response. */
export function reportHomeworkSafetyOutage(): void {
  const now = Date.now();
  if (!pager || now < nextPageAt) return;
  nextPageAt = now + PAGE_INTERVAL_MS;
  void pager.page({
    severity: "warning",
    title: "Homework Helper safety evaluator unavailable",
    message: "Tutor-svc withheld a homework response because it could not obtain a valid safety verdict. Check responsible-ai-svc health, connectivity and request authentication.",
  }).catch((err: unknown) => {
    tutorRouteLog.logger.error({ err }, "Could not deliver or queue the Homework Helper safety alert");
  });
}
