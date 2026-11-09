import { bffGet, bffMutate } from "./client";
import type { Result } from "./types";

export const SERVICE_COST_CATEGORIES = [
  "inference",
  "speech",
  "vision",
  "fallback_retry",
  "storage",
  "other_variable",
  "onboarding",
  "support",
  "content_review",
  "shared_infrastructure",
] as const;
export type ServiceCostCategory = (typeof SERVICE_COST_CATEGORIES)[number];

export const SERVICE_COST_VALUE_STATUSES = [
  "actual",
  "estimated",
  "allocated",
  "pending",
  "unavailable",
] as const;
export type ServiceCostValueStatus = (typeof SERVICE_COST_VALUE_STATUSES)[number];
export const SERVICE_COST_PERIOD_STATUSES = ["open", "reconciled", "closed"] as const;
export type ServiceCostPeriodStatus = (typeof SERVICE_COST_PERIOD_STATUSES)[number];
export const SERVICE_COST_SUBJECT_KINDS = ["tenant", "cohort", "platform"] as const;
export type ServiceCostSubjectKind = (typeof SERVICE_COST_SUBJECT_KINDS)[number];
export const SERVICE_COST_ALLOCATION_BASES = [
  "active_learners",
  "completed_sessions",
  "equal_share",
  "declared_share",
] as const;
export type ServiceCostAllocationBasis = (typeof SERVICE_COST_ALLOCATION_BASES)[number];
export const SERVICE_COST_REVENUE_KINDS = ["gross", "discount", "refund", "credit", "fee"] as const;

export function isValidServiceCostExportDigest(value: string) {
  return /^[A-Za-z0-9:_-]{8,80}$/.test(value);
}

const ERROR_MESSAGE_KEYS: Record<string, string> = {
  FORBIDDEN: "forbidden",
  STALE_VERSION: "stale",
  PERIOD_INCOMPLETE: "periodIncomplete",
  VALIDATION: "validationFailed",
  POLICY_VERSION_EXISTS: "policyVersionExists",
  ILLEGAL_TRANSITION: "illegalTransition",
  NOT_FOUND: "notFound",
  UNAVAILABLE: "unavailable",
};

export function serviceCostErrorMessage(code: string | undefined, t: (key: string) => string) {
  const key = code ? ERROR_MESSAGE_KEYS[code] : undefined;
  return key ? t(`errors.${key}`) : t("mutationFailed");
}

export interface ServiceCostDenominator {
  definition: string;
  version: string;
  value: number | null;
  asOf: string | null;
  reason?: string;
}

export interface ServiceCostPeriod {
  id: string;
  period: string;
  subjectKind: ServiceCostSubjectKind;
  subjectKey: string;
  status: ServiceCostPeriodStatus;
  currency: string;
  denominators: {
    activeLearner: ServiceCostDenominator;
    completedValidSession: ServiceCostDenominator;
    fx?: Record<string, { rate: number; source: string; asOf: string }>;
    [key: string]: unknown;
  };
  allocationPolicyId: string | null;
  version: number;
  createdAt?: string;
  updatedAt?: string;
  closedBy?: string | null;
  closedAt?: string | null;
}

export interface ServiceCostFxProvenance {
  rate: number;
  from: string;
  to: string;
  source: string;
  asOf: string;
}

export interface ServiceCostComponent {
  id?: string;
  periodId?: string;
  category: string;
  componentKey: string;
  source: string;
  valueStatus: ServiceCostValueStatus;
  valueMinor: number | null;
  currency: string;
  fxProvenance: ServiceCostFxProvenance | null;
  quantity: Record<string, unknown>;
  provenance: Record<string, unknown>;
  allocationPolicyVersion: number | null;
  drivers?: { p95Minor?: number | null; topDrivers?: { key: string; shareBps: number }[] };
  asOf: string;
}

export interface ServiceCostRevenue {
  id?: string;
  periodId?: string;
  kind: (typeof SERVICE_COST_REVENUE_KINDS)[number];
  componentKey: string;
  valueStatus: ServiceCostValueStatus;
  valueMinor: number | null;
  currency: string;
  fxProvenance: ServiceCostFxProvenance | null;
  provenance: Record<string, unknown>;
  asOf: string;
}

export interface ServiceCostReconciliationLine {
  provider: string;
  recordedMinor: number;
  ledgerMinor: number | null;
  varianceMinor: number | null;
  varianceBps: number | null;
  status: "matched" | "variance" | "ledger_unavailable";
  reason?: string;
  exportDigest?: string;
}

export interface ServiceCostReconciliation {
  runNo: number;
  status: "matched" | "variance" | "incomplete";
  lines: ServiceCostReconciliationLine[];
  toleranceBps: number;
  sources: string[];
  pendingComponents?: string[];
}

export interface ServiceCostReadModel {
  totals: {
    byCategory: Array<{
      category: string;
      valueMinor: number | null;
      valueStatus: ServiceCostValueStatus;
      coverage: "complete" | "partial";
      components: number;
    }>;
    costMinor: number;
    costStatus: ServiceCostValueStatus;
    costCoverage: "complete" | "partial";
    revenueMinor: number | null;
    revenueCoverage: "complete" | "partial";
    contributionMarginMinor: number | null;
    marginReason: string | null;
    completeness: Record<ServiceCostValueStatus, number>;
    revenueCompleteness: Record<ServiceCostValueStatus, number>;
  };
  perActiveLearner: ServiceCostPerDenominator;
  perCompletedValidSession: ServiceCostPerDenominator;
  tail: { p95Minor: number | null; topDrivers: { key: string; shareBps: number }[] };
  currency: string;
  asOf: string;
  source: { service: "billing-svc"; contract: "product-success/v1" };
  period?: Pick<ServiceCostPeriod, "id" | "period" | "subjectKind" | "subjectKey" | "status" | "version">;
}

export interface ServiceCostPerDenominator {
  definition: string;
  version: string;
  denominator: number | null;
  valueMinor: number | null;
  status: ServiceCostValueStatus;
  coverage: "complete" | "partial";
  reason: string | null;
}

export interface ServiceCostPeriodListResponse {
  periods: ServiceCostPeriod[];
  asOf: string;
  source: { service: "billing-svc"; contract: "product-success/v1" };
}

export interface ServiceCostDetailResponse {
  period: ServiceCostPeriod;
  components: ServiceCostComponent[];
  revenue: ServiceCostRevenue[];
  reconciliation: ServiceCostReconciliation | null;
  asOf: string;
  source: { service: "billing-svc"; contract: "product-success/v1" };
}

export interface ServiceCostAllocationPolicyInput {
  policyKey: string;
  version: number;
  rule: { basis: ServiceCostAllocationBasis; shares?: Record<string, number>; note?: string };
  categories: ServiceCostCategory[];
  effectiveFrom: string;
  effectiveUntil?: string | null;
}

export interface ServiceCostProviderRecordInput {
  provider: string;
  period: string;
  currency: string;
  totalMinor: number;
  lines: Record<string, unknown>[];
  exportDigest: string;
}

export interface ServiceCostCreatePeriodInput {
  period: string;
  subjectKind: ServiceCostSubjectKind;
  subjectKey: string;
  currency?: string;
  allocationPolicyId?: string | null;
  denominators?: {
    activeLearner?: { definition: string; version: string };
    completedValidSession?: { definition: string; version: string };
  };
}

const BASE = "billing/api/billing/admin/service-cost";
const source = { service: "billing-svc", contract: "product-success/v1" } as const;
const emptyPeriod: ServiceCostPeriod = {
  id: "",
  period: "",
  subjectKind: "platform",
  subjectKey: "platform",
  status: "open",
  currency: "USD",
  denominators: {
    activeLearner: { definition: "", version: "", value: null, asOf: null },
    completedValidSession: { definition: "", version: "", value: null, asOf: null },
  },
  allocationPolicyId: null,
  version: 1,
};

export const listServiceCostPeriods = (
  filters: { period?: string; subjectKind?: string; subjectKey?: string } = {},
): Promise<Result<ServiceCostPeriodListResponse>> => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  const suffix = query.size ? `?${query.toString()}` : "";
  return bffGet(
    `${BASE}/periods${suffix}`,
    () => ({ periods: [], asOf: new Date(0).toISOString(), source }),
  );
};

export const getServiceCostPeriod = (id: string): Promise<Result<ServiceCostDetailResponse>> =>
  bffGet(`${BASE}/periods/${encodeURIComponent(id)}`, () => ({
    period: { ...emptyPeriod, id },
    components: [],
    revenue: [],
    reconciliation: null,
    asOf: new Date(0).toISOString(),
    source,
  }));

export const getServiceCostReadModel = (id: string): Promise<Result<ServiceCostReadModel>> =>
  bffGet(`${BASE}/periods/${encodeURIComponent(id)}/read-model`, () => ({
    totals: {
      byCategory: [],
      costMinor: 0,
      costStatus: "unavailable",
      costCoverage: "partial",
      revenueMinor: null,
      revenueCoverage: "partial",
      contributionMarginMinor: null,
      marginReason: "fixture_has_no_components",
      completeness: { actual: 0, estimated: 0, allocated: 0, pending: 0, unavailable: 0 },
      revenueCompleteness: { actual: 0, estimated: 0, allocated: 0, pending: 0, unavailable: 0 },
    },
    perActiveLearner: { definition: "", version: "", denominator: null, valueMinor: null, status: "unavailable", coverage: "partial", reason: null },
    perCompletedValidSession: { definition: "", version: "", denominator: null, valueMinor: null, status: "unavailable", coverage: "partial", reason: null },
    tail: { p95Minor: null, topDrivers: [] },
    currency: "USD",
    asOf: new Date(0).toISOString(),
    source,
  }));

export const createServiceCostPeriod = (input: ServiceCostCreatePeriodInput) =>
  bffMutate<{ period: ServiceCostPeriod; replayed: boolean; source: typeof source }>("POST", `${BASE}/periods`, input);

export const declareServiceCostAllocationPolicy = (input: ServiceCostAllocationPolicyInput) =>
  bffMutate<{ policy: Record<string, unknown>; replayed: boolean; source: typeof source }>("POST", `${BASE}/allocation-policies`, input);

export const importServiceCostProviderRecord = (input: ServiceCostProviderRecordInput) =>
  bffMutate<{ record: Record<string, unknown>; replayed: boolean; source: typeof source }>("POST", `${BASE}/provider-records`, input);

export const collectServiceCost = (id: string, expectedVersion: number) =>
  bffMutate<{ period: ServiceCostPeriod; components: ServiceCostComponent[]; sources: unknown[]; asOf: string }>(
    "POST", `${BASE}/periods/${encodeURIComponent(id)}/collect`, { expectedVersion },
  );

export const addServiceCostComponents = (
  id: string,
  input: { expectedVersion: number; components: Record<string, unknown>[] },
) => bffMutate<{ recorded: number; replaced: number; period: ServiceCostPeriod }>(
  "POST", `${BASE}/periods/${encodeURIComponent(id)}/components`, input,
);

export const collectServiceCostRevenue = (id: string, expectedVersion: number) =>
  bffMutate<{ period: ServiceCostPeriod; revenue: ServiceCostRevenue[]; sources: unknown[]; asOf: string }>(
    "POST", `${BASE}/periods/${encodeURIComponent(id)}/revenue`, { expectedVersion },
  );

export const reconcileServiceCost = (id: string, expectedVersion: number, toleranceBps: number) =>
  bffMutate<{ period: ServiceCostPeriod; reconciliation: ServiceCostReconciliation }>(
    "POST", `${BASE}/periods/${encodeURIComponent(id)}/reconcile`, { expectedVersion, toleranceBps },
  );

export const closeServiceCostPeriod = (id: string, expectedVersion: number) =>
  bffMutate<{ period: ServiceCostPeriod }>("POST", `${BASE}/periods/${encodeURIComponent(id)}/close`, { expectedVersion });

export const getServiceCostAlerts = (period: string, tenantId?: string) => {
  const query = new URLSearchParams({ period });
  if (tenantId) query.set("tenantId", tenantId);
  return bffGet<{ alerts: Record<string, unknown>[]; asOf: string; source: typeof source }>(
    `${BASE}/alerts?${query.toString()}`,
    () => ({ alerts: [], asOf: new Date(0).toISOString(), source }),
  );
};
