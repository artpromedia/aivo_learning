/**
 * Subscriber notification dispatch (WS5).
 *
 * status-page-svc stores subscribers (email/webhook/rss) but delivery belongs
 * to comms-svc — the single email chokepoint with the Postmark outbox and
 * audit trail. This module POSTs one internal notification per email
 * subscriber to comms-svc's `/api/comms/internal/status-notification` route,
 * authenticated with the shared internal-service secret on `x-internal-key`
 * (the same header every other /internal/* comms route checks via
 * `matchesInternalServiceToken`).
 *
 * Honesty rules:
 *   - COMMS_SVC_URL unset → log ONCE and skip. Never crash, never pretend a
 *     send happened.
 *   - Delivery is fire-and-forget with error logging. There is deliberately
 *     NO outbox here: comms-svc already owns durable email delivery, and a
 *     second queue would be a parallel store of truth.
 *   - RSS/webhook subscribers are not emailed; only `channel === "email"`
 *     rows are dispatched, filtered by their component subscription (empty
 *     componentIds = all components).
 */
import { createLogger } from "@aivo/observability";
import { emailLogHash, internalServiceToken } from "@aivo/security";
import { getStatusRepo } from "./repository.js";
import type { Maintenance, StatusIncident } from "./types.js";

const logger = createLogger("status-page-svc:notifier");

export type StatusNotificationKind =
  | "incident_created"
  | "incident_resolved"
  | "maintenance_scheduled";

export interface StatusNotificationEvent {
  kind: StatusNotificationKind;
  title: string;
  /** Components the event touches; used to filter component-scoped subscribers. */
  componentIds: string[];
  impact?: string;
  scheduledStart?: string;
  scheduledEnd?: string;
}

/** Public status page URL included in notification emails. */
export function statusPublicUrl(): string {
  return (process.env.STATUS_PUBLIC_URL || "https://help.aivolearning.com/status").replace(
    /\/$/,
    "",
  );
}

let warnedCommsUnconfigured = false;

function commsBaseUrl(): string | null {
  const raw = process.env.COMMS_SVC_URL;
  if (!raw) {
    if (!warnedCommsUnconfigured) {
      warnedCommsUnconfigured = true;
      logger.warn(
        "COMMS_SVC_URL is not set — status subscriber emails are skipped (logged once)",
      );
    }
    return null;
  }
  return raw.replace(/\/$/, "");
}

/** Test seam: re-arm the one-time "comms unconfigured" warning. */
export function resetNotifierForTests(): void {
  warnedCommsUnconfigured = false;
}

async function dispatchOne(base: string, to: string, event: StatusNotificationEvent) {
  const res = await fetch(`${base}/api/comms/internal/status-notification`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-internal-key": internalServiceToken(),
    },
    body: JSON.stringify({
      to,
      kind: event.kind,
      title: event.title,
      impact: event.impact ?? null,
      componentIds: event.componentIds,
      scheduledStart: event.scheduledStart ?? null,
      scheduledEnd: event.scheduledEnd ?? null,
      statusPageUrl: statusPublicUrl(),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    logger.error({ toHash: emailLogHash(to), kind: event.kind, status: res.status }, "status_notification_rejected");
  }
}

/**
 * Fan a status event out to matching email subscribers. Fire-and-forget:
 * callers `void` the promise; every failure is logged, none is thrown.
 */
export async function notifyStatusSubscribers(event: StatusNotificationEvent): Promise<void> {
  const base = commsBaseUrl();
  if (!base) return;
  try {
    const subscribers = (await getStatusRepo().listSubscribers()).filter(
      (s) =>
        s.channel === "email" &&
        (s.componentIds.length === 0 ||
          event.componentIds.length === 0 ||
          s.componentIds.some((c) => event.componentIds.includes(c))),
    );
    await Promise.all(
      subscribers.map((s) =>
        dispatchOne(base, s.target, event).catch((err: any) => {
          logger.error(
            { toHash: emailLogHash(s.target), kind: event.kind, err: err?.message ?? String(err) },
            "status_notification_failed",
          );
        }),
      ),
    );
  } catch (err: any) {
    logger.error({ kind: event.kind, err: err?.message ?? String(err) }, "status_notify_failed");
  }
}

export function notifyIncidentCreated(incident: StatusIncident): Promise<void> {
  return notifyStatusSubscribers({
    kind: "incident_created",
    title: incident.title,
    componentIds: incident.affectedComponentIds,
    impact: incident.impact,
  });
}

export function notifyIncidentResolved(incident: StatusIncident): Promise<void> {
  return notifyStatusSubscribers({
    kind: "incident_resolved",
    title: incident.title,
    componentIds: incident.affectedComponentIds,
    impact: incident.impact,
  });
}

export function notifyMaintenanceScheduled(maintenance: Maintenance): Promise<void> {
  return notifyStatusSubscribers({
    kind: "maintenance_scheduled",
    title: maintenance.title,
    componentIds: maintenance.componentIds,
    scheduledStart: maintenance.scheduledStart,
    scheduledEnd: maintenance.scheduledEnd,
  });
}
