/** Platform Admin data contracts (self-contained; no import from apps/web). */

export type Result<T> =
  | { status: "success"; data: T }
  | { status: "error"; error: string }
  | { status: "empty" };

export interface PlatformKpi {
  key: string;
  label: string;
  value: string;
  trend?: number;
}

export interface PlatformHealthRow {
  service: string;
  status: "ok" | "degraded" | "down";
  latencyMs: number;
  uptime: string;
}

export interface TenantRow {
  id: string;
  name: string;
  type: "district" | "school" | "pilot";
  seats: number;
  status: "active" | "suspended" | "trial";
  createdAt: string;
}

export interface ImpersonationRow {
  id: string;
  actor: string;
  subject: string;
  reason: string;
  startedAt: string;
  endedAt?: string;
  status: "active" | "ended";
}

export interface BillingRow {
  tenant: string;
  plan: string;
  mrr: number;
  seats: number;
  status: "current" | "past_due" | "canceled";
}

export interface FeatureFlagRow {
  key: string;
  description: string;
  enabled: boolean;
  rollout: number; // 0..100
  scope: "global" | "tenant";
}

export interface AuditRow {
  id: string;
  occurredAt: string;
  actor: string;
  action: string;
  target: string;
  outcome: "success" | "failure";
}

export interface SecurityIncidentRow {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  title: string;
  status: "open" | "investigating" | "resolved";
  openedAt: string;
}

export interface JobRow {
  id: string;
  name: string;
  schedule: string;
  lastRun: string;
  status: "ok" | "failed" | "running";
}

export interface ComplianceRow {
  framework: string;
  control: string;
  status: "met" | "in_progress" | "gap";
  evidence?: string;
}

export interface ModelPolicyRow {
  model: string;
  surface: string;
  policy: string;
  status: "enforced" | "monitor" | "disabled";
  updatedAt: string;
}

export interface SafetyIncidentRow {
  id: string;
  severity: "low" | "medium" | "high" | "critical";
  category: string;
  summary: string;
  tenant: string | null;
  status: "open" | "reviewing" | "resolved";
  openedAt: string;
}

export interface SupportTicketRow {
  id: string;
  subject: string;
  tenant: string;
  priority: "low" | "normal" | "high" | "urgent";
  status: "open" | "pending" | "escalated" | "closed";
  updatedAt: string;
}

export interface ContentItemRow {
  id: string;
  title: string;
  kind: "lesson" | "standard" | "pack";
  status: "draft" | "in_review" | "published";
  owner: string;
  updatedAt: string;
}

/**
 * Enterprise contract per-learner care-team seat limits (PLATFORM_ADMIN). Mirrors
 * admin-svc's GET|PUT /api/admin-svc/enterprise-contracts/:contractId/collaboration-limits.
 * Every role must be explicitly provisioned (a number or `null` = Unlimited) — the
 * resolver denies parent-managed invitations until then (never silently unlimited).
 */
export interface ContractCollaborationLimits {
  contractId: string;
  organizationName?: string | null;
  collaborationLimitsProvisioned: boolean;
  contractVersion?: string | null;
  limits: {
    parentsPerLearner: number | null;
    caregiversPerLearner: number | null;
    parentInvitedTherapistsPerLearner: number | null;
    parentInvitedTeachersPerLearner: number | null;
    districtAssignedTeachers?: number | null;
    districtAssignedTherapists?: number | null;
  };
  allow: {
    allowParentInvitations: boolean;
    allowCaregiverInvitations: boolean;
    allowTeacherInvitations: boolean;
    allowTherapistInvitations: boolean;
  };
}
