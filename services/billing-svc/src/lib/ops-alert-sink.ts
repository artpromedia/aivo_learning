/**
 * Request-time ops alerts for billing-svc.
 *
 * The ops-alerts pager is created in start() (after buildApp), so webhook
 * handlers and admin routes cannot close over it the way scheduled jobs do.
 * start() installs the pager here once it exists; until then (and in tests
 * that do not install one) an alert is still logged, never dropped silently.
 * Raising an alert never throws: a pager outage must not fail the payment
 * event that triggered it.
 */
import { createLogger } from "@aivo/observability";
import { opsAlertsRaised } from "./metrics.js";

const log = createLogger("billing-svc.ops-alerts");

export type BillingOpsAlertKind =
  | "billing.price_unmapped"
  | "billing.plan.refund_revoked"
  | "billing.plan.partial_refund"
  | "billing.dispute.opened"
  | "billing.dispute.lost"
  | "billing.dispute.unattributed";

export interface BillingOpsAlert {
  kind: BillingOpsAlertKind;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  context?: Record<string, unknown>;
}

export type BillingOpsAlertSink = (input: {
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  context?: Record<string, unknown>;
}) => Promise<unknown>;

let sink: BillingOpsAlertSink | null = null;

export function setBillingOpsAlertSink(next: BillingOpsAlertSink | null): void {
  sink = next;
}

export async function raiseBillingOpsAlert(alert: BillingOpsAlert): Promise<void> {
  opsAlertsRaised.increment(1, { kind: alert.kind, severity: alert.severity });
  const fields = { kind: alert.kind, severity: alert.severity, ...(alert.context ?? {}) };
  if (alert.severity === "critical") log.error(alert.title, fields);
  else log.warn(alert.title, fields);
  if (!sink) return;
  try {
    await sink({
      severity: alert.severity,
      title: alert.title,
      message: alert.message,
      context: { kind: alert.kind, ...(alert.context ?? {}) },
    });
  } catch (err: any) {
    log.warn("ops alert delivery failed", { kind: alert.kind, err: err?.message ?? String(err) });
  }
}
