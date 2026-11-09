import { z } from "zod";
import { bffGet } from "./client";
import type { Result } from "./types";

const text = z.string().min(1);
const time = z.string().datetime({ offset: true });
const count = z.number().int().nonnegative();
const counts = z.record(count);
const health = z.enum(["connected", "degraded", "stale", "disconnected", "error", "unknown"]);
const freshness = z.enum(["fresh", "stale", "never_synced", "not_applicable", "not_tracked"]);
const page = { nextCursor: text.nullable(), total: count, readAt: time };
const source = { readAt: time, sourceAsOf: time.nullable() };
const consent = z.object({
  id: text, subjectUserId: text, tenantId: text, policyVersion: text,
  grantedAt: time, expiresAt: time, revokedAt: time.nullable(),
});
const revocation = {
  event: z.literal("support.consent.revoked"), at: time, actorId: text,
  actorRole: text.nullable(), reason: z.string().nullable(),
};
export const consentSchema = z.object({
  contract: z.literal("support-consent-state/v1"), sessionId: text,
  consent: consent.extend({ scope: z.literal("read_only") }).nullable(),
  revocations: z.array(z.object(revocation)), asOf: time, readAt: time,
});
export const revocationsSchema = z.object({
  contract: z.literal("support-consent-revocations/v1"), ...page,
  items: z.array(z.object({
    ...revocation, consent,
    sessions: z.array(z.object({ id: text, actorId: text, startedAt: time, endedAt: time.nullable() })),
  })),
});
const integrationPage = { ...page, ...source, truncated: z.boolean(), staleAfterHours: z.number().positive() };
export const tenantSchema = z.object({
  contract: z.literal("integration-tenant-detail/v1"), ...integrationPage,
  tenant: z.object({ id: text, name: z.string(), type: text }),
  summary: z.object({ connections: count, health, byHealth: counts, byFreshness: counts }),
  items: z.array(z.object({
    connectionId: text, source: text, tenantId: text, providerId: text, kind: text,
    status: text, health, syncMode: z.string().nullable(), connectedAt: time.nullable(),
    lastSuccessfulSyncAt: time.nullable(), lastSyncAt: time.nullable(),
    lastSyncStatus: z.string().nullable(), freshness, updatedAt: time.nullable(),
  })),
});
export const providerTenantsSchema = z.object({
  contract: z.literal("integration-provider-tenants/v1"), ...integrationPage,
  providerId: text, kind: text.nullable(),
  items: z.array(z.object({
    tenantId: text, tenantName: z.string(), tenantType: text, connections: count,
    statusCounts: counts, health, freshCount: count, staleCount: count,
    neverSyncedCount: count, notTrackedCount: count,
    lastSuccessfulSyncAt: time.nullable(), lastSyncAt: time.nullable(), sourceAsOf: time.nullable(),
  })),
});
const status = z.enum(["operational", "degraded_performance", "partial_outage", "major_outage", "under_maintenance"]);
const impact = z.enum(["none", "minor", "major", "critical"]);
export const previewSchema = z.object({
  contract: z.literal("statuspage-preview/v1"), ...source,
  scope: z.object({ tenantId: text.nullable() }),
  publicCache: z.object({ maxAgeSeconds: z.literal(30) }),
  page: z.object({
    overall: status, generatedAt: time,
    components: z.array(z.object({ id: text, name: text, group: z.string().nullable(), status })),
    activeIncidents: z.array(z.object({
      id: text, title: text, lifecycle: z.enum(["investigating", "identified", "monitoring"]),
      impact, affectedComponentIds: z.array(text), updatedAt: time,
    })),
    recentIncidents: z.array(z.object({ id: text, title: text, resolvedAt: time.nullable(), impact })),
    upcomingMaintenances: z.array(z.object({
      id: text, title: text, state: z.enum(["scheduled", "in_progress"]),
      scheduledStart: time, scheduledEnd: time,
    })),
  }),
});
const decisions = { turns: count, accepted: count, fallback: count, rejected: count };
export const outcomesSchema = z.object({
  contract: z.literal("tutor-ops-outcomes/v1"), tutorKey: text, ...source,
  window: z.object({ days: z.number().int().min(1).max(90), from: time, to: time }),
  totals: z.object({ ...decisions, skipped: count }),
  rates: z.object({ accepted: z.number().min(0).max(1), fallback: z.number().min(0).max(1), rejected: z.number().min(0).max(1) }),
  latency: z.object({ avgMs: z.number().nonnegative().nullable(), p95Ms: z.number().nonnegative().nullable() }),
  servingModes: counts,
  topFallbackReasons: z.array(z.object({ reason: text, count })),
  topRejectionReasons: z.array(z.object({ reason: text, count })),
  byDay: z.array(z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), ...decisions })),
  basis: text, note: z.literal("no_traffic").optional(),
});
export const auditSchema = z.object({
  contract: z.literal("tutor-ops-audit/v1"), tutorKey: text, ...page,
  items: z.array(z.object({
    id: text, seq: count, event: text, resourceType: text, at: time,
    actorId: text.nullable(), callerRole: text.nullable(),
    details: z.object({
      action: text.optional(), reason: z.string().optional(), paused: z.boolean().optional(),
      killSwitch: z.boolean().optional(), fromStage: text.optional(), toStage: text.optional(),
      fromRollout: z.number().optional(), toRollout: z.number().optional(),
      toolId: text.optional(), disabled: z.boolean().optional(), incidentId: text.optional(),
      title: z.string().optional(), traceIds: z.array(text).optional(), secondApprover: text.optional(),
    }),
  })),
});
export type ReadState<T> = { state: "ok"; data: T } | { state: "unavailable" | "forbidden" | "not_found" };
async function read<T>(request: Promise<Result<unknown>>, schema: z.ZodType<T>, notFound = false): Promise<ReadState<T>> {
  const result = await request;
  if (result.status !== "success") {
    return { state: result.status === "error" && result.error === "HTTP_403" ? "forbidden"
      : notFound && result.status === "error" && result.error === "HTTP_404" ? "not_found" : "unavailable" };
  }
  const parsed = schema.safeParse(result.data);
  return parsed.success ? { state: "ok", data: parsed.data } : { state: "unavailable" };
}
export const getConsent = (id: string) => read(bffGet(`identity/api/impersonation/sessions/${encodeURIComponent(id)}/consent`, () => null), consentSchema, true);
export const getRevocations = () => read(bffGet("identity/api/impersonation/consent-revocations", () => null), revocationsSchema);
export const getTenantIntegrations = (id: string) => read(bffGet(`integration/api/platform/integrations/tenants/${encodeURIComponent(id)}`, () => null), tenantSchema, true);
export const getProviderTenants = (id: string) => read(bffGet(`integration/api/platform/integrations/providers/${encodeURIComponent(id)}/tenants`, () => null), providerTenantsSchema);
export const getStatusPreview = () => read(bffGet("status/api/statuspage/preview", () => null), previewSchema);
export const getTutorOutcomes = (id: string) => read(bffGet(`tutor/api/tutor/agent/ops/${encodeURIComponent(id)}/outcomes`, () => null), outcomesSchema, true);
export const getTutorAudit = (id: string) => read(bffGet(`tutor/api/tutor/agent/ops/${encodeURIComponent(id)}/audit`, () => null), auditSchema, true);
