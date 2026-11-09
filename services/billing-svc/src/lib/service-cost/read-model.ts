/**
 * F6 — the labelled read model. Pure: components + revenue + denominators
 * in, the contract's `read-model` body out. No database, no clock other
 * than the `asOf` the caller passes, so the same inputs always give the
 * same output (F6-B4).
 *
 * Truth rules enforced here:
 *   * a null value is never a zero — `costMinor` sums only the numbers
 *     that exist and says so through `coverage`;
 *   * contribution margin is `null`, with the reason, while ANY cost or
 *     revenue component is `pending` or `unavailable`;
 *   * `estimated` / `allocated` values keep their label in every rollup;
 *   * per-active-learner / per-session figures are `null` when the
 *     denominator is null or 0 (never a division by a guessed count).
 */
import {
  CATEGORIES,
  CONTRACT,
  SERVICE,
  type Category,
  type Denominators,
  type RevenueKind,
  type ValueStatus,
} from "./types.js";

export interface ReadModelComponent {
  category: Category | string;
  componentKey: string;
  valueStatus: ValueStatus | string;
  valueMinor: number | null;
  provenance?: Record<string, unknown> | null;
  drivers?: { p95Minor?: number | null; topDrivers?: { key: string; shareBps: number }[] } | null;
}

export interface ReadModelRevenue {
  kind: RevenueKind | string;
  componentKey: string;
  valueStatus: ValueStatus | string;
  valueMinor: number | null;
  provenance?: Record<string, unknown> | null;
}

export interface ReadModelInput {
  components: ReadModelComponent[];
  revenue: ReadModelRevenue[];
  denominators: Denominators | null | undefined;
  currency: string;
  asOf: string;
  period?: { id: string; period: string; subjectKind: string; subjectKey: string; status: string; version: number };
}

export type Coverage = "complete" | "partial";

export interface Completeness {
  actual: number;
  estimated: number;
  allocated: number;
  pending: number;
  unavailable: number;
}

export interface ByCategory {
  category: string;
  valueMinor: number | null;
  valueStatus: ValueStatus;
  coverage: Coverage;
  components: number;
}

export interface PerDenominator {
  definition: string;
  version: string;
  denominator: number | null;
  valueMinor: number | null;
  status: ValueStatus;
  coverage: Coverage;
  reason: string | null;
}

export interface ReadModel {
  totals: {
    byCategory: ByCategory[];
    costMinor: number;
    costStatus: ValueStatus;
    costCoverage: Coverage;
    revenueMinor: number | null;
    revenueCoverage: Coverage;
    contributionMarginMinor: number | null;
    marginReason: string | null;
    completeness: Completeness;
    revenueCompleteness: Completeness;
  };
  perActiveLearner: PerDenominator;
  perCompletedValidSession: PerDenominator;
  tail: { p95Minor: number | null; topDrivers: { key: string; shareBps: number }[] };
  currency: string;
  asOf: string;
  source: { service: typeof SERVICE; contract: typeof CONTRACT };
  period?: ReadModelInput["period"];
}

/** Value statuses from strongest to weakest label. */
const STATUS_ORDER: readonly ValueStatus[] = ["actual", "allocated", "estimated", "unavailable", "pending"];

function asStatus(s: string): ValueStatus {
  return (STATUS_ORDER as readonly string[]).includes(s) ? (s as ValueStatus) : "unavailable";
}

/** The weakest label among a set of statuses (pending > unavailable > estimated > allocated > actual). */
export function weakestStatus(statuses: string[]): ValueStatus {
  let best: ValueStatus = "actual";
  for (const s of statuses) {
    const st = asStatus(s);
    if (STATUS_ORDER.indexOf(st) > STATUS_ORDER.indexOf(best)) best = st;
  }
  return best;
}

function emptyCompleteness(): Completeness {
  return { actual: 0, estimated: 0, allocated: 0, pending: 0, unavailable: 0 };
}

function countStatuses(rows: { valueStatus: string }[]): Completeness {
  const c = emptyCompleteness();
  for (const r of rows) c[asStatus(r.valueStatus)] += 1;
  return c;
}

function isKnown(r: { valueStatus: string; valueMinor: number | null }): boolean {
  const st = asStatus(r.valueStatus);
  return st !== "pending" && st !== "unavailable" && typeof r.valueMinor === "number" && Number.isFinite(r.valueMinor);
}

function sortByKey<T extends { componentKey: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (a.componentKey < b.componentKey ? -1 : a.componentKey > b.componentKey ? 1 : 0));
}

function perDenominator(
  d: { definition?: string; version?: string; value?: number | null; reason?: string } | undefined,
  fallbackDefinition: string,
  fallbackVersion: string,
  costMinor: number,
  costStatus: ValueStatus,
  coverage: Coverage,
): PerDenominator {
  const denominator = typeof d?.value === "number" && Number.isFinite(d.value) ? d.value : null;
  let reason: string | null = null;
  if (denominator === null) reason = d?.reason ?? "denominator_not_computed";
  else if (denominator === 0) reason = "denominator_zero";
  else if (coverage === "partial") reason = "cost_incomplete";
  const valueMinor = denominator === null || denominator === 0 ? null : Math.round(costMinor / denominator);
  return {
    definition: d?.definition ?? fallbackDefinition,
    version: d?.version ?? fallbackVersion,
    denominator,
    valueMinor,
    status: costStatus,
    coverage,
    reason,
  };
}

export function buildReadModel(input: ReadModelInput): ReadModel {
  const components = sortByKey(input.components);
  const revenue = sortByKey(input.revenue);

  // ── cost by category ──────────────────────────────────────────────────
  const byCategory: ByCategory[] = [];
  for (const category of CATEGORIES) {
    const rows = components.filter((c) => c.category === category);
    if (rows.length === 0) continue;
    const known = rows.filter(isKnown);
    const valueMinor = known.length === 0 ? null : known.reduce((s, r) => s + (r.valueMinor as number), 0);
    byCategory.push({
      category,
      valueMinor,
      valueStatus: weakestStatus(rows.map((r) => r.valueStatus)),
      coverage: known.length === rows.length ? "complete" : "partial",
      components: rows.length,
    });
  }
  // Unknown categories (defensive: a manual record with a foreign category) stay visible, last.
  for (const c of components) {
    if ((CATEGORIES as readonly string[]).includes(c.category)) continue;
    if (byCategory.some((b) => b.category === c.category)) continue;
    const rows = components.filter((x) => x.category === c.category);
    const known = rows.filter(isKnown);
    byCategory.push({
      category: c.category,
      valueMinor: known.length === 0 ? null : known.reduce((s, r) => s + (r.valueMinor as number), 0),
      valueStatus: weakestStatus(rows.map((r) => r.valueStatus)),
      coverage: known.length === rows.length ? "complete" : "partial",
      components: rows.length,
    });
  }

  const completeness = countStatuses(components);
  const knownCost = components.filter(isKnown);
  const costMinor = knownCost.reduce((s, r) => s + (r.valueMinor as number), 0);
  const costCoverage: Coverage = components.length > 0 && knownCost.length === components.length ? "complete" : "partial";
  const costStatus = components.length === 0 ? "unavailable" : weakestStatus(components.map((c) => c.valueStatus));

  // ── revenue ───────────────────────────────────────────────────────────
  const revenueCompleteness = countStatuses(revenue);
  const knownRevenue = revenue.filter(isKnown);
  const revenueCoverage: Coverage = revenue.length > 0 && knownRevenue.length === revenue.length ? "complete" : "partial";
  let revenueMinor: number | null = null;
  if (revenue.length > 0) {
    revenueMinor = 0;
    for (const r of knownRevenue) {
      const v = r.valueMinor as number;
      // gross adds; discount / refund / credit / fee reduce authorized revenue.
      revenueMinor += r.kind === "gross" ? v : -Math.abs(v);
    }
  }

  // ── margin ────────────────────────────────────────────────────────────
  const blocking = [
    ...components.filter((c) => !isKnown(c)).map((c) => `cost:${c.componentKey}=${asStatus(c.valueStatus)}`),
    ...revenue.filter((r) => !isKnown(r)).map((r) => `revenue:${r.componentKey}=${asStatus(r.valueStatus)}`),
  ];
  let contributionMarginMinor: number | null = null;
  let marginReason: string | null = null;
  if (components.length === 0) marginReason = "no_cost_components";
  else if (revenue.length === 0) marginReason = "no_revenue_components";
  else if (blocking.length > 0) marginReason = `incomplete_components: ${blocking.join(", ")}`;
  else contributionMarginMinor = (revenueMinor as number) - costMinor;

  // ── denominators ──────────────────────────────────────────────────────
  const d = input.denominators ?? ({} as Denominators);
  const perActiveLearner = perDenominator(
    d.activeLearner,
    "distinct learners with ≥ 1 completed lesson session in the period",
    "active-learner/1",
    costMinor,
    costStatus,
    costCoverage,
  );
  const perCompletedValidSession = perDenominator(
    d.completedValidSession,
    "lesson sessions completed with server-verified evidence",
    "completed-valid-session/1",
    costMinor,
    costStatus,
    costCoverage,
  );

  // ── tail / drivers ────────────────────────────────────────────────────
  const p95s = components
    .map((c) => c.drivers?.p95Minor)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const p95Minor = p95s.length === 0 ? null : Math.max(...p95s);
  const driverShares = new Map<string, number>();
  if (costMinor > 0) {
    for (const c of knownCost) {
      const own = Math.round(((c.valueMinor as number) / costMinor) * 10_000);
      const key = `${c.category}:${c.componentKey}`;
      driverShares.set(key, (driverShares.get(key) ?? 0) + own);
    }
  }
  const topDrivers = [...driverShares.entries()]
    .map(([key, shareBps]) => ({ key, shareBps }))
    .sort((a, b) => b.shareBps - a.shareBps || (a.key < b.key ? -1 : 1))
    .slice(0, 10);

  return {
    totals: {
      byCategory,
      costMinor,
      costStatus,
      costCoverage,
      revenueMinor,
      revenueCoverage,
      contributionMarginMinor,
      marginReason,
      completeness,
      revenueCompleteness,
    },
    perActiveLearner,
    perCompletedValidSession,
    tail: { p95Minor, topDrivers },
    currency: input.currency,
    asOf: input.asOf,
    source: { service: SERVICE, contract: CONTRACT },
    ...(input.period ? { period: input.period } : {}),
  };
}

/** The close gate: every cost component known AND the latest reconciliation matched. */
export function closeBlockers(
  components: { componentKey: string; valueStatus: string }[],
  reconciliation: { status: string } | null,
): string[] {
  const blockers: string[] = [];
  for (const c of sortByKey(components)) {
    const st = asStatus(c.valueStatus);
    if (st === "pending" || st === "unavailable") blockers.push(`component ${c.componentKey} is ${st}`);
  }
  if (components.length === 0) blockers.push("no components collected");
  if (!reconciliation) blockers.push("no reconciliation run");
  else if (reconciliation.status !== "matched") blockers.push(`reconciliation is ${reconciliation.status}`);
  return blockers;
}
