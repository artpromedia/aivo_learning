import { bffGet, bffMutate } from "./client";
import type {
  Result,
  PlatformKpi,
  PlatformHealthRow,
  TenantRow,
  ImpersonationRow,
  BillingRow,
  FeatureFlagRow,
  AuditRow,
  SecurityIncidentRow,
  JobRow,
  ComplianceRow,
  AiCostRow,
  SafetyIncidentRow,
  SupportTicketRow,
  ContentItemRow,
  ContractCollaborationLimits,
  LearnerRow,
  LearnerProfile,
  OperatorRow,
  SessionRow,
  ApiKeyRow,
  WebhookRow,
  IntegrationRow,
  NotificationPref,
} from "./types";

export type {
  Result,
  PlatformKpi,
  PlatformHealthRow,
  TenantRow,
  ImpersonationRow,
  BillingRow,
  FeatureFlagRow,
  AuditRow,
  SecurityIncidentRow,
  JobRow,
  ComplianceRow,
  AiCostRow,
  SafetyIncidentRow,
  SupportTicketRow,
  ContentItemRow,
  ContractCollaborationLimits,
  LearnerRow,
  LearnerProfile,
  OperatorRow,
  SessionRow,
  ApiKeyRow,
  WebhookRow,
  IntegrationRow,
  NotificationPref,
};

// ---------------------------------------------------------------------------
// Real backend wiring. Each function targets an endpoint that EXISTS in
// services/admin-svc (or identity-svc), served behind the PLATFORM namespace
// guard. admin-svc commonly wraps arrays (`{ accounts: [...] }`,
// `{ flags: { enterprise, sprintPipeline } }`) or returns a different field set,
// so each call passes a DEFENSIVE ADAPTER that maps the real response into the
// console row shape. Adapters tolerate field/shape variance (optional chaining +
// fallbacks) so a minor backend shape change degrades gracefully rather than
// crashing. Fixtures render only when NEXT_PUBLIC_PLATFORM_FIXTURES=true (dev).
// See docs/admin/platform-admin-separation.md §8.
// ---------------------------------------------------------------------------

// Adapters receive untyped backend JSON; `any` is intentional at this boundary.
const A = (w: any, ...keys: string[]): any[] => {
  for (const k of keys) if (Array.isArray(w?.[k])) return w[k];
  return Array.isArray(w) ? w : [];
};
const iso = (v: any): string => (typeof v === "string" ? v : v ? String(v) : "");
const str = (v: any, d = ""): string => (v == null ? d : String(v));

// --- Overview / system health ----------------------------------------------

export const getPlatformKpis = (): Promise<Result<PlatformKpi[]>> =>
  bffGet<PlatformKpi[]>(
    "admin/api/admin-svc/platform/system-health",
    () => [
      { key: "tenants", label: "Tenants", value: "412" },
      { key: "learners", label: "Active learners", value: "186,204" },
      { key: "users", label: "Users", value: "24,910" },
      { key: "ai", label: "AI requests (24h)", value: "1.2M" },
    ],
    (w: any) => [
      { key: "tenants", label: "Tenants", value: String(w?.tenantsTotal ?? 0) },
      { key: "learners", label: "Active learners", value: String(w?.learnersTotal ?? 0) },
      { key: "users", label: "Users", value: String(w?.usersTotal ?? 0) },
      { key: "ai", label: "AI requests (24h)", value: String(w?.aiRequests24h ?? 0) },
      ...(w?.degraded ? [{ key: "issues", label: "Degraded signals", value: String((w?.issues ?? []).length), trend: -1 }] : []),
    ],
  );

export const getSystemHealth = (): Promise<Result<PlatformHealthRow[]>> =>
  bffGet<PlatformHealthRow[]>(
    "admin/api/admin-svc/services",
    () => [
      { service: "identity-svc", status: "ok", latencyMs: 28, uptime: "Operational" },
      { service: "admin-svc", status: "ok", latencyMs: 41, uptime: "Operational" },
    ],
    (w: any) =>
      A(w, "services").map((r: any) => ({
        service: str(r.name ?? r.detail),
        status: (r.tone === "warn" ? "degraded" : r.tone === "down" ? "down" : "ok") as PlatformHealthRow["status"],
        latencyMs: Number(r.latencyMs ?? 0),
        uptime: str(r.status, "—"),
      })),
  );

// --- Tenants ----------------------------------------------------------------

export const listTenants = (): Promise<Result<TenantRow[]>> =>
  bffGet<TenantRow[]>(
    "admin/api/admin-svc/tenants",
    () => [
      { id: "t_001", name: "Riverside USD", type: "district", seats: 12400, status: "active", createdAt: "2024-08-01" },
    ],
    (w: any) =>
      A(w, "tenants", "items", "data").map((r: any) => ({
        id: str(r.id),
        name: str(r.name ?? r.displayName),
        type: ((t) => (t.includes("DISTRICT") ? "district" : t.includes("SCHOOL") ? "school" : t.includes("PILOT") || t.includes("TRIAL") ? "pilot" : "district"))(str(r.type).toUpperCase()) as TenantRow["type"],
        seats: Number(r.seats ?? r.seatCount ?? 0),
        status: ((s) => (s.startsWith("susp") ? "suspended" : s.startsWith("trial") ? "trial" : "active"))(str(r.status).toLowerCase()) as TenantRow["status"],
        createdAt: iso(r.createdAt).slice(0, 10),
      })),
  );

// --- Impersonation (identity-svc) -------------------------------------------

export const getImpersonationHistory = (): Promise<Result<ImpersonationRow[]>> =>
  bffGet<ImpersonationRow[]>(
    "identity/api/impersonation/history",
    () => [
      { id: "i_1", actor: "ops@aivo", subject: "principal@riverside", reason: "Ticket SUP-2231", startedAt: "2026-06-20T14:02:00Z", endedAt: "2026-06-20T14:19:00Z", status: "ended" },
    ],
    (w: any) =>
      A(w, "sessions", "history", "items").map((r: any) => ({
        id: str(r.id),
        actor: str(r.actorId ?? r.actorEmail ?? r.act),
        subject: str(r.subjectId ?? r.subjectEmail ?? r.sub),
        reason: str(r.reason ?? r.justificationTicketId, "—"),
        startedAt: iso(r.startedAt),
        endedAt: r.endedAt ? iso(r.endedAt) : undefined,
        status: (r.endedAt ? "ended" : "active") as ImpersonationRow["status"],
      })),
  );

// --- Global billing ---------------------------------------------------------

export const listBilling = (): Promise<Result<BillingRow[]>> =>
  bffGet<BillingRow[]>(
    "admin/api/admin-svc/billing/accounts",
    () => [{ tenant: "Riverside USD", plan: "Enterprise", mrr: 41000, seats: 12400, status: "current" }],
    (w: any) =>
      A(w, "accounts", "items").map((r: any) => ({
        tenant: str(r.tenantName ?? r.tenantId),
        plan: str(r.plan, "—"),
        mrr: Number(r.mrr ?? 0),
        seats: Number(r.seats ?? 0),
        status: ((s) => (s.includes("past") ? "past_due" : s.includes("cancel") ? "canceled" : "current"))(str(r.status).toLowerCase()) as BillingRow["status"],
      })),
  );

// --- Feature flags ----------------------------------------------------------

export const listFeatureFlags = (): Promise<Result<FeatureFlagRow[]>> =>
  bffGet<FeatureFlagRow[]>(
    "admin/api/admin-svc/feature-flags",
    () => [{ key: "brain_clone_v2", description: "Two-brain provenance clone", enabled: true, rollout: 100, scope: "global" }],
    (w: any) => {
      const groups = [w?.flags?.enterprise, w?.flags?.sprintPipeline].filter(Array.isArray) as any[][];
      const flat = groups.length ? groups.flat() : A(w, "flags", "items");
      return flat.map((r: any) => ({
        key: str(r.key ?? r.envVar),
        description: str(r.label ?? r.description ?? r.name, ""),
        enabled: Boolean(r.active ?? r.enabled),
        rollout: (r.active ?? r.enabled) ? 100 : 0,
        scope: "global" as const,
      }));
    },
  );

// --- Global audit -----------------------------------------------------------

export const listAudit = (): Promise<Result<AuditRow[]>> =>
  bffGet<AuditRow[]>(
    "admin/api/admin-svc/audit-log",
    () => [{ id: "a_1", occurredAt: "2026-06-26T09:00:00Z", actor: "ops@aivo", action: "tenant.suspend", target: "t_044", outcome: "success" }],
    (w: any) =>
      A(w, "entries", "items", "rows").map((r: any) => ({
        id: str(r.id),
        occurredAt: iso(r.createdAt ?? r.occurredAt),
        actor: str(r.actorEmail ?? r.actorId ?? r.actor),
        action: str(r.action),
        target: str(r.resourceId ?? r.resourceType ?? r.target, "—"),
        outcome: (str(r.outcome ?? "success").toLowerCase().startsWith("fail") ? "failure" : "success") as AuditRow["outcome"],
      })),
  );

// --- Security operations ----------------------------------------------------

export const listSecurityIncidents = (): Promise<Result<SecurityIncidentRow[]>> =>
  bffGet<SecurityIncidentRow[]>(
    "admin/api/admin-svc/security/incidents",
    () => [{ id: "s_1", severity: "medium", title: "Anomalous login burst — tenant t_120", status: "investigating", openedAt: "2026-06-25T22:10:00Z" }],
    (w: any) =>
      A(w, "incidents", "items").map((r: any) => ({
        id: str(r.id),
        severity: str(r.severity ?? "low").toLowerCase() as SecurityIncidentRow["severity"],
        title: str(r.title ?? r.summary, "incident"),
        status: ((s) => (s.includes("resolv") || s.includes("closed") ? "resolved" : s.includes("invest") || s.includes("review") ? "investigating" : "open"))(str(r.status).toLowerCase()) as SecurityIncidentRow["status"],
        openedAt: iso(r.detectedAt ?? r.createdAt),
      })),
  );

// --- Background jobs --------------------------------------------------------

export const listJobs = (): Promise<Result<JobRow[]>> =>
  bffGet<JobRow[]>(
    "admin/api/admin-svc/jobs",
    () => [{ id: "j_1", name: "audit-retention", schedule: "0 3 * * *", lastRun: "2026-06-26T03:00:00Z", status: "ok" }],
    (w: any) =>
      A(w, "jobs", "items").map((r: any) => ({
        id: str(r.id ?? r.name),
        name: str(r.name ?? r.jobName),
        schedule: str(r.schedule, "—"),
        lastRun: iso(r.lastRun ?? r.lastSeenAt ?? r.lastRunAt) || "—",
        status: ((s) => (s.includes("fail") || s.includes("error") ? "failed" : s.includes("run") ? "running" : "ok"))(str(r.status ?? r.freshness ?? "ok").toLowerCase()) as JobRow["status"],
      })),
  );

// --- Compliance (live control probes) ---------------------------------------

export const listCompliance = (): Promise<Result<ComplianceRow[]>> =>
  bffGet<ComplianceRow[]>(
    "admin/api/admin-svc/compliance/controls",
    () => [{ framework: "SOC 2", control: "CC6.1 — Logical access", status: "met", evidence: "evidence/cc6.1.pdf" }],
    (w: any) =>
      A(w, "controls", "items").map((r: any) => ({
        framework: str(r.category, "Control"),
        control: str(r.label ?? r.id),
        status: ((s) => (["pass", "ok", "met", "green"].includes(s) ? "met" : ["fail", "gap", "red"].includes(s) ? "gap" : "in_progress"))(str(r.status).toLowerCase()) as ComplianceRow["status"],
        evidence: r.evidence ? str(r.evidence) : undefined,
      })),
  );

// --- AI governance (real AI cost + safety) ----------------------------------

export const getAiCosts = (): Promise<Result<AiCostRow[]>> =>
  bffGet<AiCostRow[]>(
    "admin/api/admin-svc/platform/ai-costs",
    () => [{ tenant: "Riverside USD", type: "district", requests24h: 41200, costUsd24h: 182.5, warned: false, exceeded: false }],
    (w: any) =>
      A(w, "tenants").map((r: any) => ({
        tenant: str(r.tenantName ?? r.tenantId),
        type: str(r.tenantType, "—"),
        requests24h: Number(r.requestCount24h ?? 0),
        costUsd24h: Number(r.estimatedCostUsd24h ?? 0),
        warned: Boolean(r.budget?.warned),
        exceeded: Boolean(r.budget?.exceeded),
      })),
  );

export const listSafetyIncidents = (): Promise<Result<SafetyIncidentRow[]>> =>
  bffGet<SafetyIncidentRow[]>(
    "admin/api/admin-svc/moderation",
    () => [{ id: "si_1", severity: "high", category: "self-harm signal", summary: "tutor-turn", tenant: "Riverside USD", status: "reviewing", openedAt: "2026-06-25T19:30:00Z" }],
    (w: any) =>
      A(w, "items", "moderation").map((r: any) => ({
        id: str(r.id),
        severity: ((c) => (c >= 0.8 ? "high" : c >= 0.5 ? "medium" : "low"))(Number(r.flagConfidence ?? 0)) as SafetyIncidentRow["severity"],
        category: str(r.flagReason ?? r.contentType, "flag"),
        summary: str(r.contentType ?? r.content, ""),
        tenant: r.tenantId ? str(r.tenantId) : null,
        status: ((s) => (s.includes("resolv") || s.includes("clear") ? "resolved" : s.includes("review") ? "reviewing" : "open"))(str(r.status).toLowerCase()) as SafetyIncidentRow["status"],
        openedAt: iso(r.createdAt),
      })),
  );

// --- Platform support -------------------------------------------------------

export const listSupportTickets = (): Promise<Result<SupportTicketRow[]>> =>
  bffGet<SupportTicketRow[]>(
    "admin/api/admin-svc/support/tickets",
    () => [{ id: "SUP-2231", subject: "Roster sync stuck", tenant: "Riverside USD", priority: "high", status: "escalated", updatedAt: "2026-06-26T08:10:00Z" }],
    (w: any) =>
      A(w, "tickets", "items").map((r: any) => ({
        id: str(r.id),
        subject: str(r.subject),
        tenant: str(r.tenantId, "—"),
        priority: str(r.priority ?? "normal").toLowerCase() as SupportTicketRow["priority"],
        status: ((s) => (s.includes("escal") ? "escalated" : s.includes("close") ? "closed" : s.includes("pend") ? "pending" : "open"))(str(r.status).toLowerCase()) as SupportTicketRow["status"],
        updatedAt: iso(r.updatedAt ?? r.createdAt),
      })),
  );

// --- Global content (content-cms packs) -------------------------------------

export const listContentItems = (): Promise<Result<ContentItemRow[]>> =>
  bffGet<ContentItemRow[]>(
    "admin/api/admin/content-cms/packs",
    () => [{ id: "c_1", title: "Fractions — visual models", kind: "pack", status: "published", owner: "content@aivo", updatedAt: "2026-06-19" }],
    (w: any) =>
      A(w, "packs", "items", "data").map((r: any) => ({
        id: str(r.id),
        title: str(r.title ?? r.name),
        kind: "pack" as const,
        status: ((s) => (s.includes("publish") ? "published" : s.includes("review") ? "in_review" : "draft"))(str(r.status).toLowerCase()) as ContentItemRow["status"],
        owner: str(r.owner ?? r.createdBy, "—"),
        updatedAt: iso(r.updatedAt ?? r.createdAt).slice(0, 10),
      })),
  );

// --- High-risk mutation (step-up + audit; backend re-verifies) --------------
// Tenant suspension is a real platform-namespace endpoint
// (POST /api/admin-svc/tenants/:id/suspend) that requires platform permission +
// a fresh step-up token and writes an audit event. The interactive step-up UI is
// the next increment; this is the wired, verified API surface.
export const suspendTenant = (tenantId: string, reason: string, stepUpToken: string) =>
  bffMutate("POST", `admin/api/admin-svc/tenants/${tenantId}/suspend`, { reason }, stepUpToken);

// --- Enterprise collaboration limits (PLATFORM_ADMIN contract provisioning) --

export const getContractCollaborationLimits = (
  contractId: string,
): Promise<Result<ContractCollaborationLimits>> =>
  bffGet(
    `admin/api/admin-svc/enterprise-contracts/${encodeURIComponent(contractId)}/collaboration-limits`,
    () => ({
      contractId,
      organizationName: "Sample Enterprise (fixture)",
      collaborationLimitsProvisioned: false,
      contractVersion: null,
      limits: {
        parentsPerLearner: 2,
        caregiversPerLearner: 2,
        parentInvitedTherapistsPerLearner: 1,
        parentInvitedTeachersPerLearner: 1,
      },
      allow: {
        allowParentInvitations: true,
        allowCaregiverInvitations: true,
        allowTeacherInvitations: true,
        allowTherapistInvitations: true,
      },
    }),
  );

export const setContractCollaborationLimits = (
  contractId: string,
  body: {
    limits: ContractCollaborationLimits["limits"];
    allow: ContractCollaborationLimits["allow"];
    contractVersion?: string;
  },
  stepUpToken?: string,
): Promise<Result<ContractCollaborationLimits>> =>
  bffMutate(
    "PUT",
    `admin/api/admin-svc/enterprise-contracts/${encodeURIComponent(contractId)}/collaboration-limits`,
    body,
    stepUpToken,
  );

// --- Learners (FERPA/COPPA Tier-1) ------------------------------------------
// The directory is minimised (initials in bulk). The PROFILE read does NOT go
// through the generic BFF: it goes through /api/platform/learners/:id/profile,
// a dedicated route that emits an audit event for the PII access BEFORE
// proxying the field-scoped aggregate from admin-svc. See that route handler.

const initialsOf = (name: string): string =>
  name.split(/\s+/).map((w) => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase();

const clampLevel = (v: unknown): LearnerRow["level"] => {
  const n = Number(v ?? 1);
  return (n >= 1 && n <= 5 ? n : 1) as LearnerRow["level"];
};

export const getLearners = (): Promise<Result<LearnerRow[]>> =>
  bffGet<LearnerRow[]>(
    "admin/api/admin-svc/learners",
    () => [
      { id: "lr_001", name: "Jordan P.", initials: "JP", color: "#7C3AED", tenant: "Riverside USD", grade: "Grade 4", level: 2, primaryTutor: "Nova", status: "active" },
      { id: "lr_002", name: "Sam R.", initials: "SR", color: "#0EA5E9", tenant: "Lakeside Charter", grade: "Grade 7", level: 4, primaryTutor: "Atlas", status: "review" },
    ],
    (w: any) =>
      A(w, "learners", "items", "data").map((r: any) => {
        const name = str(r.displayName ?? r.name, "Learner");
        return {
          id: str(r.id ?? r.learnerId),
          name,
          initials: initialsOf(name),
          color: str(r.color, "#7C3AED"),
          tenant: str(r.tenantName ?? r.tenant, "—"),
          grade: str(r.grade, "Ungraded"),
          level: clampLevel(r.functioningLevel ?? r.level),
          primaryTutor: str(r.primaryTutor, "Nova"),
          status: (r.flagged ? "review" : "active") as LearnerRow["status"],
        };
      }),
  );

/**
 * Field-scoped, audited learner profile. Hits the dedicated platform route
 * (NOT /api/bff/*) so the PII access is logged server-side before any data is
 * returned. Falls back to a fixture only when fixtures are enabled.
 */
export async function getLearnerProfile(id: string): Promise<Result<LearnerProfile>> {
  try {
    const res = await fetch(`/api/platform/learners/${encodeURIComponent(id)}/profile`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) return { status: "error", error: `HTTP_${res.status}` };
    const data = (await res.json()) as LearnerProfile;
    return { status: "success", data };
  } catch {
    return { status: "error", error: "NETWORK" };
  }
}

/**
 * Log in to a learner account — super-admin only, reason-required, step-up
 * gated, FERPA-logged. The backend re-verifies the permission, the step-up
 * token, and writes the audit event independently.
 */
export const startLearnerImpersonation = (learnerId: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", "identity/api/impersonation/start", { learnerId, reason }, stepUpToken);

// --- Access (operator directory) --------------------------------------------

export const getAccessDirectory = (): Promise<Result<OperatorRow[]>> =>
  bffGet<OperatorRow[]>(
    "identity/api/platform-operators",
    () => [
      { id: "op_1", name: "Ada Ops", email: "ada@aivolearning.com", role: "PLATFORM_ADMIN", status: "active", lastActive: "2026-06-28T07:10:00Z" },
      { id: "op_2", name: "Devon Eng", email: "devon@aivolearning.com", role: "DEVOPS", status: "active", lastActive: "2026-06-27T22:40:00Z" },
      { id: "op_3", name: "Fin Lee", email: "fin@aivolearning.com", role: "FINANCE", status: "invited", lastActive: "—" },
    ],
    (w: any) =>
      A(w, "operators", "items", "data").map((r: any) => ({
        id: str(r.id ?? r.userId),
        name: str(r.name ?? r.displayName ?? r.email, "Operator"),
        email: str(r.email),
        role: str(r.role).toUpperCase() || "SUPPORT",
        status: ((s) => (s.includes("invit") ? "invited" : s.includes("susp") ? "suspended" : "active"))(str(r.status, "active").toLowerCase()) as OperatorRow["status"],
        lastActive: iso(r.lastActiveAt ?? r.lastActive) || "—",
      })),
  );

export const inviteOperator = (input: { email: string; role: string }, stepUpToken?: string) =>
  bffMutate("POST", "identity/api/platform-operators/invite", input, stepUpToken);

export const setOperatorRole = (id: string, role: string, reason: string, stepUpToken?: string) =>
  bffMutate("PATCH", `identity/api/platform-operators/${encodeURIComponent(id)}`, { role, reason }, stepUpToken);

export const resetOperatorMfa = (id: string, reason: string, stepUpToken?: string) =>
  bffMutate("POST", `identity/api/platform-operators/${encodeURIComponent(id)}/reset-mfa`, { reason }, stepUpToken);

// --- Settings (operator self-service) ---------------------------------------

export const getActiveSessions = (): Promise<Result<SessionRow[]>> =>
  bffGet<SessionRow[]>(
    "identity/api/me/sessions",
    () => [
      { id: "se_1", device: "Chrome · macOS", ip: "10.4.2.11", lastSeen: "2026-06-28T07:55:00Z", current: true },
      { id: "se_2", device: "Safari · iPhone", ip: "10.4.2.40", lastSeen: "2026-06-27T19:02:00Z", current: false },
    ],
    (w: any) =>
      A(w, "sessions", "items").map((r: any) => ({
        id: str(r.id),
        device: str(r.device ?? r.userAgent, "Unknown device"),
        ip: str(r.ip ?? r.ipAddress, "—"),
        lastSeen: iso(r.lastSeenAt ?? r.lastSeen) || "—",
        current: Boolean(r.current),
      })),
  );

export const revokeSession = (id: string) =>
  bffMutate("DELETE", `identity/api/me/sessions/${encodeURIComponent(id)}`);

export const getApiKeys = (): Promise<Result<ApiKeyRow[]>> =>
  bffGet<ApiKeyRow[]>(
    "identity/api/me/api-keys",
    () => [{ id: "ak_1", label: "CI read-only", prefix: "aivo_pk_8f3", scope: "read-only", createdAt: "2026-05-01", lastUsed: "2026-06-27" }],
    (w: any) =>
      A(w, "keys", "items").map((r: any) => ({
        id: str(r.id),
        label: str(r.label ?? r.name, "API key"),
        prefix: str(r.prefix, "—"),
        scope: (str(r.scope).includes("write") ? "read-write" : "read-only") as ApiKeyRow["scope"],
        createdAt: iso(r.createdAt).slice(0, 10),
        lastUsed: r.lastUsedAt ? iso(r.lastUsedAt).slice(0, 10) : null,
      })),
  );

export const createApiKey = (input: { label: string; scope: "read-only" | "read-write" }, stepUpToken?: string) =>
  bffMutate<{ secret?: string }>("POST", "identity/api/me/api-keys", input, stepUpToken);

export const revokeApiKey = (id: string, stepUpToken?: string) =>
  bffMutate("DELETE", `identity/api/me/api-keys/${encodeURIComponent(id)}`, undefined, stepUpToken);

export const getWebhooks = (): Promise<Result<WebhookRow[]>> =>
  bffGet<WebhookRow[]>(
    "admin/api/admin-svc/webhooks",
    () => [{ id: "wh_1", url: "https://hooks.aivolearning.com/audit", events: "audit.*", status: "active", lastDelivery: "2026-06-28T06:00:00Z" }],
    (w: any) =>
      A(w, "webhooks", "items").map((r: any) => ({
        id: str(r.id),
        url: str(r.url),
        events: Array.isArray(r.events) ? r.events.join(", ") : str(r.events ?? r.eventGlob, "*"),
        status: (str(r.status).includes("paus") ? "paused" : "active") as WebhookRow["status"],
        lastDelivery: r.lastDeliveryAt ? iso(r.lastDeliveryAt) : null,
      })),
  );

export const createWebhook = (input: { url: string; events: string }, stepUpToken?: string) =>
  bffMutate("POST", "admin/api/admin-svc/webhooks", input, stepUpToken);

export const getIntegrations = (): Promise<Result<IntegrationRow[]>> =>
  bffGet<IntegrationRow[]>(
    "admin/api/admin-svc/integrations",
    () => [
      { provider: "Clever", kind: "rostering", status: "connected", lastSync: "2026-06-28T05:30:00Z" },
      { provider: "Google Classroom", kind: "lms", status: "disconnected", lastSync: null },
      { provider: "Canvas", kind: "lms", status: "error", lastSync: "2026-06-26T05:30:00Z" },
    ],
    (w: any) =>
      A(w, "integrations", "items").map((r: any) => ({
        provider: str(r.provider ?? r.name, "Provider"),
        kind: ((k) => (["rostering", "lms", "sis", "sso"].includes(k) ? k : "lms"))(str(r.kind ?? r.type).toLowerCase()) as IntegrationRow["kind"],
        status: ((s) => (s.includes("error") || s.includes("fail") ? "error" : s.includes("connect") && !s.includes("dis") ? "connected" : "disconnected"))(str(r.status, "disconnected").toLowerCase()) as IntegrationRow["status"],
        lastSync: r.lastSyncAt ? iso(r.lastSyncAt) : null,
      })),
  );

export const getNotificationPrefs = (): Promise<Result<NotificationPref[]>> =>
  bffGet<NotificationPref[]>(
    "identity/api/me/notification-prefs",
    () => [
      { key: "security_alerts", label: "Security alerts", email: true, inApp: true },
      { key: "incident_updates", label: "Incident updates", email: true, inApp: true },
      { key: "billing_events", label: "Billing events", email: false, inApp: true },
    ],
    (w: any) =>
      A(w, "prefs", "items", "notificationPrefs").map((r: any) => ({
        key: str(r.key),
        label: str(r.label ?? r.key),
        email: Boolean(r.email),
        inApp: Boolean(r.inApp ?? r.in_app),
      })),
  );
