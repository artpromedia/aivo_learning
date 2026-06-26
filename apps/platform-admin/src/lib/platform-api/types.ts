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
