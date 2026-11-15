/**
 * The billing-svc ops pager, reachable from code that runs outside start().
 *
 * The ops-alerts client is created in start() after the routes are
 * registered (bootstrapOpsAlerts needs the app), and the Stripe dispatcher
 * also runs from the provider-inbox replay job and the test-helper route,
 * so a handler cannot take the client as an argument. start() installs the
 * client here once it exists; until then (buildApp for the OpenAPI dump,
 * unit tests that install nothing) a page is written to the route log only.
 *
 * Tests install a capture function with setBillingOpsPager and reset it to
 * null afterwards.
 */
import { billingRouteLog } from "./route-log.js";

export interface BillingOpsPageInput {
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  context?: Record<string, unknown>;
}

export type BillingOpsPager = (input: BillingOpsPageInput) => Promise<unknown>;

let installed: BillingOpsPager | null = null;

export function setBillingOpsPager(pager: BillingOpsPager | null): void {
  installed = pager;
}

/** Page ops. Never throws: a pager failure must not fail the caller. */
export async function pageBillingOps(input: BillingOpsPageInput): Promise<void> {
  if (!installed) {
    billingRouteLog.logger.error(
      { event: "billing.ops_page_unwired", title: input.title, ...(input.context ?? {}) },
      "billing-svc: ops page raised before the pager was installed",
    );
    return;
  }
  try {
    await installed(input);
  } catch (err) {
    billingRouteLog.logger.error(
      { event: "billing.ops_page_failed", title: input.title, err },
      "billing-svc: ops page failed",
    );
  }
}
