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
  ModelPolicyRow,
  SafetyIncidentRow,
  SupportTicketRow,
  ContentItemRow,
  ContractCollaborationLimits,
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
  ModelPolicyRow,
  SafetyIncidentRow,
  SupportTicketRow,
  ContentItemRow,
  ContractCollaborationLimits,
};

// --- Reads ------------------------------------------------------------------
// Wire paths target admin-svc's stable `/api/admin-svc/*` routes, which are
// served behind the PLATFORM namespace guard (requirePlatformActor) — see
// services/admin-svc/src/index.ts and docs/admin/platform-admin-separation.md §8.
// The platform BFF (/api/bff/admin/<path>) attaches the server-authoritative
// identity; fixtures render only when NEXT_PUBLIC_PLATFORM_FIXTURES=true.

export const getPlatformKpis = (): Promise<Result<PlatformKpi[]>> =>
  bffGet("admin/api/admin-svc/platform/system-health", () => [
    { key: "tenants", label: "Active tenants", value: "412", trend: 3 },
    { key: "learners", label: "Active learners", value: "186,204", trend: 5 },
    { key: "mrr", label: "MRR", value: "$1.92M", trend: 2 },
    { key: "incidents", label: "Open safety incidents", value: "2", trend: -1 },
  ]);

export const getSystemHealth = (): Promise<Result<PlatformHealthRow[]>> =>
  bffGet("admin/api/admin-svc/platform/system-health", () => [
    { service: "identity-svc", status: "ok", latencyMs: 28, uptime: "99.99%" },
    { service: "admin-svc", status: "ok", latencyMs: 41, uptime: "99.98%" },
    { service: "billing-svc", status: "degraded", latencyMs: 220, uptime: "99.71%" },
    { service: "audit-svc", status: "ok", latencyMs: 33, uptime: "99.99%" },
  ]);

export const listTenants = (): Promise<Result<TenantRow[]>> =>
  bffGet("admin/api/admin-svc/tenants", () => [
    { id: "t_001", name: "Riverside USD", type: "district", seats: 12400, status: "active", createdAt: "2024-08-01" },
    { id: "t_002", name: "Lakeside Charter", type: "school", seats: 820, status: "active", createdAt: "2025-01-12" },
    { id: "t_003", name: "Pilot — Aspen Prep", type: "pilot", seats: 60, status: "trial", createdAt: "2026-05-02" },
  ]);

export const getImpersonationHistory = (): Promise<Result<ImpersonationRow[]>> =>
  bffGet("admin/api/admin-svc/activity", () => [
    { id: "i_1", actor: "ops@aivo", subject: "principal@riverside", reason: "Ticket SUP-2231 — reproduce roster bug", startedAt: "2026-06-20T14:02:00Z", endedAt: "2026-06-20T14:19:00Z", status: "ended" },
  ]);

export const listBilling = (): Promise<Result<BillingRow[]>> =>
  bffGet("admin/api/admin-svc/billing/accounts", () => [
    { tenant: "Riverside USD", plan: "Enterprise", mrr: 41000, seats: 12400, status: "current" },
    { tenant: "Lakeside Charter", plan: "Growth", mrr: 3200, seats: 820, status: "past_due" },
  ]);

export const listFeatureFlags = (): Promise<Result<FeatureFlagRow[]>> =>
  bffGet("admin/api/admin-svc/feature-flags", () => [
    { key: "brain_clone_v2", description: "Two-brain provenance clone", enabled: true, rollout: 100, scope: "global" },
    { key: "sales_pilots", description: "Self-serve pilot provisioning", enabled: false, rollout: 0, scope: "global" },
  ]);

export const listAudit = (): Promise<Result<AuditRow[]>> =>
  bffGet("admin/api/admin-svc/audit-log", () => [
    { id: "a_1", occurredAt: "2026-06-26T09:00:00Z", actor: "ops@aivo", action: "tenant.suspend", target: "t_044", outcome: "success" },
    { id: "a_2", occurredAt: "2026-06-26T08:41:00Z", actor: "finance@aivo", action: "billing.refund", target: "t_002", outcome: "success" },
  ]);

export const listSecurityIncidents = (): Promise<Result<SecurityIncidentRow[]>> =>
  bffGet("admin/api/admin-svc/security/incidents", () => [
    { id: "s_1", severity: "medium", title: "Anomalous login burst — tenant t_120", status: "investigating", openedAt: "2026-06-25T22:10:00Z" },
  ]);

export const listJobs = (): Promise<Result<JobRow[]>> =>
  bffGet("admin/api/admin-svc/jobs", () => [
    { id: "j_1", name: "audit-retention", schedule: "0 3 * * *", lastRun: "2026-06-26T03:00:00Z", status: "ok" },
    { id: "j_2", name: "soc2-evidence", schedule: "0 4 * * 1", lastRun: "2026-06-22T04:00:00Z", status: "ok" },
  ]);

export const listCompliance = (): Promise<Result<ComplianceRow[]>> =>
  bffGet("admin/api/admin-svc/compliance", () => [
    { framework: "SOC 2", control: "CC6.1 — Logical access", status: "met", evidence: "evidence/cc6.1.pdf" },
    { framework: "FERPA", control: "Directory information", status: "in_progress" },
  ]);

export const listModelPolicies = (): Promise<Result<ModelPolicyRow[]>> =>
  bffGet("admin/api/admin-svc/security/model-policies", () => [
    { model: "claude-opus-4-8", surface: "tutor", policy: "Safety guardrails v3 + COPPA filter", status: "enforced", updatedAt: "2026-06-20" },
    { model: "claude-haiku-4-5", surface: "grading", policy: "PII redaction + bias monitor", status: "monitor", updatedAt: "2026-06-18" },
  ]);

export const listSafetyIncidents = (): Promise<Result<SafetyIncidentRow[]>> =>
  bffGet("admin/api/admin-svc/moderation/incidents", () => [
    { id: "si_1", severity: "high", category: "self-harm signal", summary: "Crisis phrase detected — counselor notified", tenant: "Riverside USD", status: "reviewing", openedAt: "2026-06-25T19:30:00Z" },
    { id: "si_2", severity: "low", category: "prompt-injection", summary: "Blocked jailbreak attempt", tenant: null, status: "resolved", openedAt: "2026-06-24T11:05:00Z" },
  ]);

export const listSupportTickets = (): Promise<Result<SupportTicketRow[]>> =>
  bffGet("admin/api/admin-svc/support/tickets", () => [
    { id: "SUP-2231", subject: "Roster sync stuck for 2 schools", tenant: "Riverside USD", priority: "high", status: "escalated", updatedAt: "2026-06-26T08:10:00Z" },
    { id: "SUP-2240", subject: "SSO metadata refresh", tenant: "Lakeside Charter", priority: "normal", status: "open", updatedAt: "2026-06-26T07:02:00Z" },
  ]);

export const listContentItems = (): Promise<Result<ContentItemRow[]>> =>
  bffGet("admin/api/admin-svc/lessons", () => [
    { id: "c_1", title: "Fractions — visual models", kind: "lesson", status: "published", owner: "content@aivo", updatedAt: "2026-06-19" },
    { id: "c_2", title: "CCSS.MATH.4.NF.A.1", kind: "standard", status: "published", owner: "content@aivo", updatedAt: "2026-05-30" },
    { id: "c_3", title: "Reading pack — grade 3 (review)", kind: "pack", status: "in_review", owner: "editorial@aivo", updatedAt: "2026-06-26" },
  ]);

// --- High-risk mutations (require step-up; backend re-verifies) -------------

export const suspendTenant = (tenantId: string, reason: string, stepUpToken: string) =>
  bffMutate("POST", `admin/api/admin-svc/tenants/${tenantId}/suspend`, { reason }, stepUpToken);

export const setFeatureFlag = (key: string, enabled: boolean, stepUpToken: string) =>
  bffMutate("PATCH", `admin/api/admin-svc/feature-flags/${key}`, { enabled }, stepUpToken);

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
