/**
 * F6 — full service cost: shared vocabulary for the collect / revenue /
 * allocate / reconcile / read-model steps.
 *
 * Nothing here carries a learner: subjects are tenants, cohorts or the
 * platform; quantities are counts and token sums; provenance names ledger
 * row counts, export digests and policy versions.
 */
import {
  SERVICE_COST_CATEGORIES,
  SERVICE_COST_VALUE_STATUSES,
  type ServiceCostCategory,
  type ServiceCostValueStatus,
} from "@aivo/db";

export const CONTRACT = "product-success/v1" as const;
export const SERVICE = "billing-svc" as const;

export const CATEGORIES = SERVICE_COST_CATEGORIES;
export const VALUE_STATUSES = SERVICE_COST_VALUE_STATUSES;
export type Category = ServiceCostCategory;
export type ValueStatus = ServiceCostValueStatus;

export const COMPONENT_SOURCES = [
  "provider_usage",
  "provider_billing",
  "allocation",
  "manual_record",
  "derived",
] as const;
export type ComponentSource = (typeof COMPONENT_SOURCES)[number];

/** Categories that only a manual record (finance declaration) can value. */
export const MANUAL_CATEGORIES: readonly Category[] = ["onboarding", "support", "content_review"];

export const REVENUE_KINDS = ["gross", "discount", "refund", "credit", "fee"] as const;
export type RevenueKind = (typeof REVENUE_KINDS)[number];

export const ALLOCATION_BASES = [
  "active_learners",
  "completed_sessions",
  "equal_share",
  "declared_share",
] as const;
export type AllocationBasis = (typeof ALLOCATION_BASES)[number];

export const ACTIVE_LEARNER_DEFINITION =
  "distinct learners with ≥ 1 completed lesson session in the period";
export const ACTIVE_LEARNER_VERSION = "active-learner/1";
export const COMPLETED_VALID_SESSION_DEFINITION =
  "lesson sessions completed with server-verified evidence";
export const COMPLETED_VALID_SESSION_VERSION = "completed-valid-session/1";

export interface FxProvenance {
  rate: number;
  from: string;
  to: string;
  source: string;
  asOf: string;
}

export interface Denominator {
  definition: string;
  version: string;
  value: number | null;
  asOf: string | null;
  /** Why the value is null (cohort membership undeclared, …). */
  reason?: string;
}

export interface Denominators {
  activeLearner: Denominator;
  completedValidSession: Denominator;
  /** Declared FX rates keyed `FROM:TO` → { rate, source, asOf }. */
  fx?: Record<string, { rate: number; source: string; asOf: string }>;
  [k: string]: unknown;
}

/** A cost component as written to `service_cost_components` (minus ids). */
export interface ComponentDraft {
  category: Category;
  componentKey: string;
  source: ComponentSource;
  valueStatus: ValueStatus;
  valueMinor: number | null;
  currency: string;
  fxProvenance: FxProvenance | null;
  quantity: Record<string, unknown>;
  provenance: Record<string, unknown>;
  allocationPolicyVersion: number | null;
  drivers: { p95Minor?: number | null; topDrivers?: { key: string; shareBps: number }[] };
  asOf: string;
}

/** A revenue component as written to `service_revenue_components`. */
export interface RevenueDraft {
  kind: RevenueKind;
  componentKey: string;
  valueStatus: ValueStatus;
  valueMinor: number | null;
  currency: string;
  fxProvenance: FxProvenance | null;
  provenance: Record<string, unknown>;
  asOf: string;
}

export interface PeriodRow {
  id: string;
  period: string;
  subjectKind: "tenant" | "cohort" | "platform";
  subjectKey: string;
  status: "open" | "reconciled" | "closed";
  currency: string;
  denominators: Denominators;
  allocationPolicyId: string | null;
  version: number;
}

export interface PolicyRow {
  id: string;
  policyKey: string;
  version: number;
  rule: { basis: AllocationBasis; shares?: Record<string, number>; note?: string };
  categories: string[];
}

export interface ProviderRecordRow {
  id: string;
  provider: string;
  period: string;
  exportDigest: string;
  currency: string;
  totalMinor: number;
  lines: ProviderLine[];
  importedAt: Date | string;
}

/** One line of an imported provider export. Only shapes we read are typed. */
export interface ProviderLine {
  sku?: string;
  model?: string;
  category?: string;
  kind?: string;
  quantity?: number;
  unit?: string;
  amountMinor?: number;
  tenantRef?: string;
  /** fx_rate lines */
  from?: string;
  to?: string;
  rate?: number;
  source?: string;
  asOf?: string;
}

export interface MonthRange {
  start: Date;
  end: Date;
}

export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function monthRange(period: string): MonthRange {
  if (!PERIOD_RE.test(period)) throw new Error(`invalid period: ${period}`);
  const [y, m] = period.split("-").map((s) => parseInt(s, 10));
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m, 1));
  return { start, end };
}

export function isoNow(now: Date = new Date()): string {
  return now.toISOString();
}

export function normalizeCurrency(c: string | null | undefined, fallback = "USD"): string {
  const v = (c ?? "").trim().toUpperCase();
  return /^[A-Z]{3}$/.test(v) ? v : fallback;
}

/** Postgres `undefined_table` — the SQL-only source ledgers may be absent. */
export function isUndefinedTable(err: unknown): boolean {
  const code = (err as { code?: string; cause?: { code?: string } })?.code
    ?? (err as { cause?: { code?: string } })?.cause?.code;
  return code === "42P01";
}

export function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "string" && v.trim() !== "") return Number(v);
  return 0;
}

/**
 * Resolve a conversion into the period currency from declarations only.
 * Returns null when no rate was declared — the caller marks the component
 * `pending` with `fx_rate_not_declared`; nothing converts silently.
 */
export function resolveDeclaredFx(
  from: string,
  to: string,
  denominators: Denominators | null | undefined,
  providerRecords: ProviderRecordRow[],
): FxProvenance | null {
  const f = normalizeCurrency(from);
  const t = normalizeCurrency(to);
  if (f === t) return null;
  const declared = denominators?.fx?.[`${f}:${t}`];
  if (declared && typeof declared.rate === "number" && declared.rate > 0) {
    return { rate: declared.rate, from: f, to: t, source: declared.source ?? "period_declaration", asOf: declared.asOf ?? "" };
  }
  for (const rec of providerRecords) {
    for (const line of rec.lines ?? []) {
      if (line.kind !== "fx_rate") continue;
      if (normalizeCurrency(line.from) !== f || normalizeCurrency(line.to) !== t) continue;
      if (typeof line.rate !== "number" || line.rate <= 0) continue;
      return {
        rate: line.rate,
        from: f,
        to: t,
        source: line.source ?? `provider_record:${rec.provider}:${rec.exportDigest}`,
        asOf: line.asOf ?? new Date(rec.importedAt).toISOString(),
      };
    }
  }
  return null;
}

export function convertMinor(valueMinor: number, fx: FxProvenance | null): number {
  if (!fx) return valueMinor;
  return Math.round(valueMinor * fx.rate);
}
