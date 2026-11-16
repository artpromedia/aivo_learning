import { z } from "zod";
import { bffGet, bffMutate } from "./client";
import type { Result } from "./types";

const text = z.string().min(1);
const time = z.string().datetime({ offset: true });
const nullableTime = z.string().min(1).nullable();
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
    reauthRequired: z.boolean().optional(), remediationOwner: z.string().nullable().optional(),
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
export const connectionLogsSchema = z.object({
  contract: z.literal("integration-connection-logs/v1"),
  connectionId: text,
  source: text,
  tenantId: text.nullable(),
  providerId: text,
  reauthRequired: z.boolean(),
  remediationOwner: z.string().nullable(),
  items: z.array(z.object({
    id: text,
    syncType: text,
    status: text,
    recordsSynced: count,
    recordsFailed: count,
    recordsSkipped: count,
    errorCount: count,
    errorSummaries: z.array(z.object({ code: z.string().nullable(), summary: z.string() })),
    startedAt: z.string().nullable(),
    completedAt: z.string().nullable(),
    durationMs: z.number().nullable(),
  })),
  nextCursor: text.nullable(),
  readAt: time,
});
export const integrationPostureSchema = z.object({
  contract: z.literal("integration-posture/v1"),
  scope: z.enum(["fleet", "tenant"]),
  tenantId: text.nullable(),
  lti: z.object({
    platforms: count,
    tenantsWithPlatform: count,
    deployments: count,
    registeredDeployments: count,
    lastLaunchAt: nullableTime,
    passbackAttempts: z.object({ total: count, pending: count, posted: count, failed: count }),
  }),
  sso: z.object({ samlEnabledTenants: count, oidcEnabledTenants: count, enforcedTenants: count }),
  scim: z.object({ activeTokens: count, lastUsedAt: nullableTime, unresolvedGroups: count }),
  sisImport: z.object({ totalJobs: count, succeeded: count, withErrors: count, lastRunAt: nullableTime }),
  edfiSedm: z.object({
    featureEnabled: z.boolean(),
    availability: text,
    exportRuns: count,
    completedRuns: count,
    failedRuns: count,
    lastExportAt: nullableTime,
  }),
  readAt: time,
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
export const getTenantIntegrations = (id: string, cursor?: string) =>
  read(bffGet(`integration/api/platform/integrations/tenants/${encodeURIComponent(id)}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, () => null), tenantSchema, true);
export const getProviderTenants = (id: string, cursor?: string) =>
  read(bffGet(`integration/api/platform/integrations/providers/${encodeURIComponent(id)}/tenants${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, () => null), providerTenantsSchema);
export const getConnectionLogs = (connectionId: string, cursor?: string) =>
  read(bffGet(`integration/api/platform/integrations/connections/${encodeURIComponent(connectionId)}/logs${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`, () => null), connectionLogsSchema, true);
export const getIntegrationPosture = (tenantId?: string) =>
  read(
    bffGet(
      tenantId ? `integration/api/platform/integrations/posture?tenantId=${encodeURIComponent(tenantId)}` : "integration/api/platform/integrations/posture",
      () => null,
    ),
    integrationPostureSchema,
  );
export const retryIntegrationConnection = (connectionId: string, body?: { syncType?: "delta" | "full"; reason?: string }) =>
  bffMutate<{ status: string; connectionId: string; tenantId?: string; syncId: string; receiptId: string; startedAt: string; remediationOwner?: string }>(
    "POST",
    `integration/api/platform/integrations/connections/${encodeURIComponent(connectionId)}/retry`,
    body ?? {},
  );

export interface LtiPlatformSummary {
  id: string;
  tenantId: string;
  issuer: string;
  clientId: string;
  jwksUrl?: string;
  authTokenUrl?: string;
  authLoginUrl?: string;
  label?: string | null;
  agsEndpoints?: string[];
  deployments?: Array<{ id?: string; deploymentId: string; label?: string | null; registered?: boolean }>;
}

export const listLtiPlatforms = (tenantId: string) =>
  bffGet<{ platforms: LtiPlatformSummary[]; count: number; tenantId: string }>(
    `integration/api/lti/platforms?tenantId=${encodeURIComponent(tenantId)}`,
    () => null,
  );
export const createLtiPlatform = (input: {
  tenantId: string;
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authTokenUrl: string;
  authLoginUrl: string;
  label?: string;
  deployments?: Array<{ deploymentId: string; label?: string }>;
}) =>
  bffMutate<{ platformId: string; deploymentIds: string[] }>("POST", "integration/api/lti/platforms", input);
export const updateLtiPlatform = (
  id: string,
  input: {
    tenantId: string;
    label?: string | null;
    jwksUrl?: string;
    authTokenUrl?: string;
    authLoginUrl?: string;
    deployments?: Array<{ deploymentId: string; label?: string }>;
  },
) =>
  bffMutate<LtiPlatformSummary>("PUT", `integration/api/lti/platforms/${encodeURIComponent(id)}`, input);
export const deleteLtiPlatform = (id: string, tenantId: string) =>
  bffMutate("DELETE", `integration/api/lti/platforms/${encodeURIComponent(id)}?tenantId=${encodeURIComponent(tenantId)}`);
export const mintLtiDynamicRegistrationToken = (input: { tenantId: string; label?: string }) =>
  bffMutate<{ registrationUrl: string; expiresAt: string; tenantId: string }>(
    "POST",
    "integration/api/lti/dynamic-registration/tokens",
    input,
  );
export const getLtiToolConfiguration = () =>
  bffGet<Record<string, unknown>>("integration/api/lti/tool-configuration", () => null);

export const getStatusPreview = () => read(bffGet("status/api/statuspage/preview", () => null), previewSchema);
export const getTutorOutcomes = (id: string) => read(bffGet(`tutor/api/tutor/agent/ops/${encodeURIComponent(id)}/outcomes`, () => null), outcomesSchema, true);
export const getTutorAudit = (id: string) => read(bffGet(`tutor/api/tutor/agent/ops/${encodeURIComponent(id)}/audit`, () => null), auditSchema, true);
