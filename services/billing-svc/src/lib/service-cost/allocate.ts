/**
 * F6 — shared-infrastructure allocation under a DECLARED, VERSIONED policy.
 *
 * The platform-level total comes from imported `provider_billing_records`
 * lines with `category: "shared_infrastructure"` (latest import per
 * provider). It is split across the tenant periods of the same month by the
 * policy's basis:
 *   active_learners    share = subject.activeLearner / Σ activeLearner
 *   completed_sessions share = subject.completedValidSession / Σ …
 *   equal_share        share = 1 / (number of tenant periods in the month)
 *   declared_share     share = rule.shares[subjectKey] (bps)
 * The written component is `allocated` and names `allocationPolicyVersion`.
 * A platform-subject period gets the whole total as `actual`.
 *
 * Missing total ⇒ `unavailable` (`no_provider_record`); a sibling period
 * whose denominator is not yet computed ⇒ `pending`
 * (`denominators_incomplete`); a foreign-currency total without a declared
 * rate ⇒ `pending` (`fx_rate_not_declared`).
 */
import { and, eq } from "drizzle-orm";
import { serviceCostAllocationPolicies, serviceCostPeriods } from "@aivo/db";
import {
  ALLOCATION_BASES,
  convertMinor,
  isoNow,
  normalizeCurrency,
  resolveDeclaredFx,
  type AllocationBasis,
  type ComponentDraft,
  type Denominators,
  type PeriodRow,
  type PolicyRow,
  type ProviderRecordRow,
} from "./types.js";
import { latestPerProvider } from "./collect.js";

export interface SiblingPeriod {
  subjectKey: string;
  denominators: Denominators | null | undefined;
}

export interface SharedTotal {
  nativeMinor: number;
  nativeCurrency: string;
  providers: { provider: string; exportDigest: string; lines: number; amountMinor: number }[];
}

export function sharedInfrastructureTotal(records: ProviderRecordRow[]): SharedTotal | null {
  const providers: SharedTotal["providers"] = [];
  let nativeCurrency: string | null = null;
  let mixedCurrency = false;
  let total = 0;
  for (const [provider, rec] of latestPerProvider(records)) {
    const lines = (rec.lines ?? []).filter((l) => l.category === "shared_infrastructure" && typeof l.amountMinor === "number");
    if (lines.length === 0) continue;
    const amount = lines.reduce((s, l) => s + (l.amountMinor as number), 0);
    const cur = normalizeCurrency(rec.currency);
    if (nativeCurrency === null) nativeCurrency = cur;
    else if (nativeCurrency !== cur) mixedCurrency = true;
    total += amount;
    providers.push({ provider, exportDigest: rec.exportDigest, lines: lines.length, amountMinor: amount });
  }
  if (providers.length === 0 || nativeCurrency === null) return null;
  if (mixedCurrency) {
    // Keep it honest: a mixed-currency shared total is not summable without
    // per-record conversion; report the first currency and let the caller
    // see the providers list. Conversion per record is a follow-up.
    return { nativeMinor: total, nativeCurrency: "MIX", providers };
  }
  return { nativeMinor: total, nativeCurrency, providers };
}

export interface AllocationInput {
  period: PeriodRow;
  policy: PolicyRow;
  total: SharedTotal | null;
  siblings: SiblingPeriod[];
  providerRecords: ProviderRecordRow[];
  asOf: string;
}

function denominatorValue(d: Denominators | null | undefined, basis: AllocationBasis): number | null {
  const node = basis === "active_learners" ? d?.activeLearner : d?.completedValidSession;
  const v = node?.value;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Pure allocation of one subject's share (exported for tests). */
export function computeAllocation(input: AllocationInput): ComponentDraft {
  const { period, policy, total, siblings, providerRecords, asOf } = input;
  const key = `shared_infrastructure:allocation:${policy.policyKey}@${policy.version}`;
  const base: ComponentDraft = {
    category: "shared_infrastructure",
    componentKey: key,
    source: "allocation",
    valueStatus: "pending",
    valueMinor: null,
    currency: period.currency,
    fxProvenance: null,
    quantity: {},
    provenance: { policyKey: policy.policyKey, policyVersion: policy.version, basis: policy.rule?.basis ?? null },
    allocationPolicyVersion: policy.version,
    drivers: {},
    asOf,
  };
  const basis = policy.rule?.basis;
  if (!basis || !(ALLOCATION_BASES as readonly string[]).includes(basis)) {
    return { ...base, valueStatus: "unavailable", provenance: { ...base.provenance, reason: "allocation_basis_invalid" } };
  }
  if (!total) {
    return {
      ...base,
      valueStatus: "unavailable",
      provenance: { ...base.provenance, reason: "no_provider_record", note: "no imported provider record for the period carries a 'shared_infrastructure' line" },
    };
  }
  if (total.nativeCurrency === "MIX") {
    return { ...base, valueStatus: "pending", provenance: { ...base.provenance, reason: "mixed_currency_provider_records", providers: total.providers } };
  }
  const fx = resolveDeclaredFx(total.nativeCurrency, period.currency, period.denominators, providerRecords);
  if (total.nativeCurrency !== normalizeCurrency(period.currency) && !fx) {
    return {
      ...base,
      valueStatus: "pending",
      quantity: { nativeMinor: total.nativeMinor, nativeCurrency: total.nativeCurrency },
      provenance: { ...base.provenance, reason: "fx_rate_not_declared", providers: total.providers },
    };
  }
  const totalMinor = convertMinor(total.nativeMinor, fx);
  const provenance = { ...base.provenance, providers: total.providers, totalMinor };

  if (period.subjectKind === "platform") {
    return { ...base, valueStatus: "actual", source: "provider_billing", valueMinor: totalMinor, fxProvenance: fx, quantity: { shareBps: 10_000 }, provenance };
  }

  let shareBps: number | null = null;
  let detail: Record<string, unknown> = {};
  if (basis === "declared_share") {
    const declared = policy.rule?.shares?.[period.subjectKey];
    if (typeof declared !== "number" || declared < 0 || declared > 10_000) {
      return { ...base, valueStatus: "unavailable", provenance: { ...provenance, reason: "declared_share_missing" } };
    }
    shareBps = Math.round(declared);
    detail = { declaredBps: shareBps };
  } else if (basis === "equal_share") {
    const n = siblings.length;
    if (n === 0) return { ...base, valueStatus: "pending", provenance: { ...provenance, reason: "no_tenant_periods" } };
    shareBps = Math.round(10_000 / n);
    detail = { tenantPeriods: n };
  } else {
    let sum = 0;
    let own: number | null = null;
    let incomplete = 0;
    for (const s of siblings) {
      const v = denominatorValue(s.denominators, basis);
      if (v === null) {
        incomplete += 1;
        continue;
      }
      sum += v;
      if (s.subjectKey === period.subjectKey) own = v;
    }
    if (own === null) own = denominatorValue(period.denominators, basis);
    if (own === null || incomplete > 0) {
      return {
        ...base,
        valueStatus: "pending",
        provenance: { ...provenance, reason: "denominators_incomplete", incompleteSiblings: incomplete, ownComputed: own !== null },
      };
    }
    if (sum === 0) return { ...base, valueStatus: "pending", provenance: { ...provenance, reason: "denominator_sum_zero" } };
    shareBps = Math.round((own / sum) * 10_000);
    detail = { own, sum, tenantPeriods: siblings.length };
  }
  return {
    ...base,
    valueStatus: "allocated",
    valueMinor: Math.round((totalMinor * (shareBps as number)) / 10_000),
    fxProvenance: fx,
    quantity: { shareBps, ...detail },
    provenance,
  };
}

export async function loadPolicy(db: any, policyId: string): Promise<PolicyRow | null> {
  const [row] = await db.select().from(serviceCostAllocationPolicies).where(eq(serviceCostAllocationPolicies.id, policyId));
  return (row as PolicyRow) ?? null;
}

export async function loadTenantSiblings(db: any, period: string): Promise<SiblingPeriod[]> {
  const rows = await db
    .select({ subjectKey: serviceCostPeriods.subjectKey, denominators: serviceCostPeriods.denominators })
    .from(serviceCostPeriods)
    .where(and(eq(serviceCostPeriods.period, period), eq(serviceCostPeriods.subjectKind, "tenant")));
  return rows as SiblingPeriod[];
}

/**
 * Allocation for one period. Returns the `shared_infrastructure` component
 * to upsert: allocated / actual when computable, otherwise pending or
 * unavailable with the reason (never absent, so the read model and the
 * close gate see it).
 */
export async function allocateSharedInfrastructure(
  db: any,
  period: PeriodRow,
  providerRecords: ProviderRecordRow[],
  opts: { now?: Date; selfDenominators?: Denominators } = {},
): Promise<ComponentDraft> {
  const asOf = isoNow(opts.now);
  const effective: PeriodRow = opts.selfDenominators ? { ...period, denominators: opts.selfDenominators } : period;
  if (!period.allocationPolicyId) {
    return {
      category: "shared_infrastructure",
      componentKey: "shared_infrastructure:allocation:none",
      source: "allocation",
      valueStatus: "unavailable",
      valueMinor: null,
      currency: period.currency,
      fxProvenance: null,
      quantity: {},
      provenance: { reason: "allocation_policy_not_declared" },
      allocationPolicyVersion: null,
      drivers: {},
      asOf,
    };
  }
  const policy = await loadPolicy(db, period.allocationPolicyId);
  if (!policy) {
    return {
      category: "shared_infrastructure",
      componentKey: "shared_infrastructure:allocation:missing",
      source: "allocation",
      valueStatus: "unavailable",
      valueMinor: null,
      currency: period.currency,
      fxProvenance: null,
      quantity: {},
      provenance: { reason: "allocation_policy_missing", allocationPolicyId: period.allocationPolicyId },
      allocationPolicyVersion: null,
      drivers: {},
      asOf,
    };
  }
  const siblings = (await loadTenantSiblings(db, period.period)).map((s) =>
    s.subjectKey === period.subjectKey && opts.selfDenominators ? { ...s, denominators: opts.selfDenominators } : s,
  );
  return computeAllocation({
    period: effective,
    policy,
    total: sharedInfrastructureTotal(providerRecords),
    siblings,
    providerRecords,
    asOf,
  });
}
