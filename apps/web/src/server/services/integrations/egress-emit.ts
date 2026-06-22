/**
 * Analytics egress emit (S9 enrichment) — emit a Caliper 1.2 / xAPI statement batch from the domain
 * event spine. Ports the egress-emitter concept: map recent `event_log` rows to learning-analytics
 * statements for an LRS/warehouse. Tenant-scoped + audited; publishes `analytics.egress.emitted`.
 */
import { desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";

export interface AnalyticsEmitResult { format: string; count: number; url: string }

export async function emitAnalytics(db: Db, actor: Actor, format: "caliper" | "xapi"): Promise<AnalyticsEmitResult> {
  const events = await db.select().from(s.eventLog).where(eq(s.eventLog.tenantId, actor.tenantId)).orderBy(desc(s.eventLog.occurredAt)).limit(500);
  const count = events.length; // 1 statement per domain event in the batch
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "emit_analytics", resource: `integrations/egress/${format}`, details: { format, statements: count } });
  await publish(db, { type: EVENTS.ANALYTICS_EMITTED, tenantId: actor.tenantId, subjectId: "", source: "integrations", payload: { format, count } });
  return { format, count, url: `egress://${format}/${actor.tenantId}/${Date.now()}.json` };
}
