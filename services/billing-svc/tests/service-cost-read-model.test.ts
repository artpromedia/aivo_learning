/**
 * F6 — pure read-model / derivation cases (no database).
 *
 *   F6-B1  seeded month: retries + fallback in the route chain, a shared
 *          allocation, refunds unavailable, a missing provider record and a
 *          currency conversion — totals by status are right, margin is null
 *          with the reason while anything is pending/unavailable, becomes a
 *          number once every component is actual/allocated/estimated, and
 *          estimated components keep their label.
 *   F6-B3  partial: one source unavailable ⇒ completeness shows it and
 *          nothing is converted to zero.
 *   F6-B4  determinism: same inputs (any order) ⇒ identical output.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveUsageComponents, deriveProviderBillingComponents, type ReceiptRow } from "../src/lib/service-cost/collect.js";
import { computeAllocation, sharedInfrastructureTotal } from "../src/lib/service-cost/allocate.js";
import { revenueInPeriodCurrency } from "../src/lib/service-cost/revenue.js";
import { reconcileComponents, asReconcileComponent } from "../src/lib/service-cost/reconcile.js";
import { buildReadModel, closeBlockers, weakestStatus } from "../src/lib/service-cost/read-model.js";
import type { ComponentDraft, PeriodRow, PolicyRow, ProviderRecordRow, RevenueDraft } from "../src/lib/service-cost/types.js";

const AS_OF = "2026-10-01T00:00:00.000Z";
const TENANT = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

const period: PeriodRow = {
  id: "33333333-3333-4333-8333-333333333333",
  period: "2026-09",
  subjectKind: "tenant",
  subjectKey: TENANT,
  status: "open",
  currency: "USD",
  denominators: {
    activeLearner: { definition: "distinct learners with ≥ 1 completed lesson session in the period", version: "active-learner/1", value: 4, asOf: AS_OF },
    completedValidSession: { definition: "lesson sessions completed with server-verified evidence", version: "completed-valid-session/1", value: 10, asOf: AS_OF },
  },
  allocationPolicyId: "44444444-4444-4444-8444-444444444444",
  version: 1,
};

function receipt(partial: Partial<ReceiptRow> & { receipt_id: string; served_model: string }): ReceiptRow {
  return {
    requested_model: null,
    route: [{ model: partial.served_model, outcome: "served" }],
    served_pool: null,
    cost_cents: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    cache_hit: false,
    ...partial,
  };
}

const receipts: ReceiptRow[] = [
  // a provider error then served on the second model: 1 fallback (costed)
  receipt({
    receipt_id: "r1",
    served_model: "gpt-4o",
    route: [
      { model: "claude-3-5", outcome: "error", error: "Timeout", costCents: 3 },
      { model: "gpt-4o", outcome: "served" },
    ],
    cost_cents: 120,
    prompt_tokens: 1000,
    completion_tokens: 500,
  }),
  // malformed output retried on the same model: 1 retry (costed)
  receipt({
    receipt_id: "r2",
    served_model: "gpt-4o",
    route: [
      { model: "gpt-4o", outcome: "dual_model_malformed_output", costCents: 5 },
      { model: "gpt-4o", outcome: "dual_model_served" },
    ],
    cost_cents: 80,
    prompt_tokens: 600,
    completion_tokens: 300,
  }),
  // breaker skip costs nothing
  receipt({
    receipt_id: "r3",
    served_model: "gpt-4o-mini",
    route: [
      { model: "llama-3-70b", outcome: "skipped_breaker" },
      { model: "gpt-4o-mini", outcome: "served" },
    ],
    cost_cents: 10,
    cache_hit: true,
  }),
  // speech (ASR) through the media gateway
  receipt({
    receipt_id: "r4",
    requested_model: "whisper-1",
    served_model: "whisper-1",
    route: [{ model: "whisper-1", outcome: "served", modality: "transcription", provider: "openai" }],
    cost_cents: 6,
  }),
];

function seededMonth(opts: { fxDeclared: boolean; providerRecord: boolean; refundsKnown: boolean; fallbackCosted: boolean }) {
  const rows = opts.fallbackCosted
    ? receipts
    : receipts.map((r) => ({ ...r, route: (r.route ?? []).map((e) => ({ ...e, costCents: undefined })) }));
  const usage = deriveUsageComponents(rows, "USD", AS_OF, { table: "ai_routing_receipts", rows: rows.length });

  const records: ProviderRecordRow[] = [];
  if (opts.providerRecord) {
    records.push({
      id: "p1",
      provider: "aws",
      period: "2026-09",
      exportDigest: "sha256:aws-sept",
      currency: "USD",
      totalMinor: 1500,
      lines: [
        { category: "storage", amountMinor: 1200, tenantRef: TENANT },
        { category: "other_variable", amountMinor: 300, tenantRef: TENANT },
      ],
      importedAt: "2026-10-01T00:00:00.000Z",
    });
  }
  records.push({
    id: "p2",
    provider: "runpod",
    period: "2026-09",
    exportDigest: "sha256:runpod-sept",
    currency: "USD",
    totalMinor: 10_000,
    lines: [{ category: "shared_infrastructure", amountMinor: 10_000 }],
    importedAt: "2026-10-01T00:00:00.000Z",
  });
  if (opts.fxDeclared) {
    records.push({
      id: "p3",
      provider: "fx",
      period: "2026-09",
      exportDigest: "sha256:ecb-sept",
      currency: "USD",
      totalMinor: 0,
      lines: [{ kind: "fx_rate", from: "EUR", to: "USD", rate: 1.1, source: "ecb-2026-09-30", asOf: "2026-09-30T00:00:00.000Z" }],
      importedAt: "2026-10-01T00:00:00.000Z",
    });
  }

  const storage = deriveProviderBillingComponents("storage", period, records, AS_OF);
  const other = deriveProviderBillingComponents("other_variable", period, records, AS_OF);

  const policy: PolicyRow = { id: period.allocationPolicyId as string, policyKey: "shared-infra", version: 2, rule: { basis: "active_learners" }, categories: ["shared_infrastructure"] };
  const shared = computeAllocation({
    period,
    policy,
    total: sharedInfrastructureTotal(records),
    siblings: [
      { subjectKey: TENANT, denominators: period.denominators },
      { subjectKey: OTHER, denominators: { ...period.denominators, activeLearner: { ...period.denominators.activeLearner, value: 6 } } },
    ],
    providerRecords: records,
    asOf: AS_OF,
  });

  const manual: ComponentDraft[] = (["onboarding", "support", "content_review"] as const).map((category, i) => ({
    category,
    componentKey: `${category}:manual_record:finance-sept`,
    source: "manual_record",
    valueStatus: "actual",
    valueMinor: (i + 1) * 100,
    currency: "USD",
    fxProvenance: null,
    quantity: {},
    provenance: { recordedBy: "finance-1" },
    allocationPolicyVersion: null,
    drivers: {},
    asOf: AS_OF,
  }));

  const components: ComponentDraft[] = [...usage, ...storage, ...other, shared, ...manual];

  const revenue: RevenueDraft[] = [
    revenueInPeriodCurrency("gross", "gross:invoices:USD", 5000, "USD", period, records, { invoiceIds: ["inv-1"] }, AS_OF),
    revenueInPeriodCurrency("gross", "gross:invoices:EUR", 2000, "EUR", period, records, { invoiceIds: ["inv-2"] }, AS_OF),
    { kind: "discount", componentKey: "discount:coupons:none", valueStatus: "actual", valueMinor: 0, currency: "USD", fxProvenance: null, provenance: {}, asOf: AS_OF },
    opts.refundsKnown
      ? { kind: "refund", componentKey: "refund:manual:finance-sept", valueStatus: "actual", valueMinor: 150, currency: "USD", fxProvenance: null, provenance: {}, asOf: AS_OF }
      : { kind: "refund", componentKey: "refund:stripe_events:none", valueStatus: "unavailable", valueMinor: null, currency: "USD", fxProvenance: null, provenance: { reason: "no_refund_ledger" }, asOf: AS_OF },
  ];
  return { components, revenue, records };
}

test("F6-B1 seeded month: labelled totals, null margin while incomplete, numeric once every component is known", () => {
  const incomplete = seededMonth({ fxDeclared: false, providerRecord: false, refundsKnown: false, fallbackCosted: false });
  const rm = buildReadModel({ components: incomplete.components, revenue: incomplete.revenue, denominators: period.denominators, currency: "USD", asOf: AS_OF });

  const byCat = Object.fromEntries(rm.totals.byCategory.map((c) => [c.category, c]));
  // inference: rate-card figure ⇒ estimated, never actual
  assert.equal(byCat.inference.valueStatus, "estimated");
  assert.equal(byCat.inference.valueMinor, 210);
  // retries/fallback counted but un-costed in the ledger ⇒ unavailable with the counts, not zero
  const fr = incomplete.components.find((c) => c.category === "fallback_retry")!;
  assert.equal(fr.valueStatus, "unavailable");
  assert.equal(fr.valueMinor, null);
  assert.equal(fr.quantity.retries, 1);
  assert.equal(fr.quantity.fallbacks, 1);
  assert.equal(fr.quantity.skipped, 1);
  assert.equal(fr.provenance.reason, "attempt_cost_not_in_ledger");
  assert.equal(byCat.fallback_retry.valueMinor, null);
  // speech attributed, vision not
  assert.equal(byCat.speech.valueStatus, "estimated");
  assert.equal(byCat.speech.valueMinor, 6);
  assert.equal(byCat.vision.valueStatus, "unavailable");
  assert.equal(byCat.vision.valueMinor, null);
  // missing provider data ⇒ unavailable, not zero
  assert.equal(byCat.storage.valueStatus, "unavailable");
  assert.equal(byCat.storage.valueMinor, null);
  assert.equal(byCat.other_variable.valueMinor, null);
  // shared allocation by active learners: 4 / (4 + 6) of 10 000 = 4 000, labelled allocated with the policy version
  assert.equal(byCat.shared_infrastructure.valueStatus, "allocated");
  assert.equal(byCat.shared_infrastructure.valueMinor, 4000);
  const shared = incomplete.components.find((c) => c.category === "shared_infrastructure")!;
  assert.equal(shared.allocationPolicyVersion, 2);
  assert.equal(shared.quantity.shareBps, 4000);
  // manual records are actual
  assert.equal(byCat.onboarding.valueStatus, "actual");

  assert.deepEqual(rm.totals.completeness, { actual: 3, estimated: 2, allocated: 1, pending: 0, unavailable: 4 });
  assert.equal(rm.totals.costCoverage, "partial");
  assert.equal(rm.totals.costMinor, 210 + 6 + 4000 + 100 + 200 + 300);
  // revenue: EUR invoice without a declared rate is pending — not converted, not zero
  const eur = incomplete.revenue.find((r) => r.componentKey === "gross:invoices:EUR")!;
  assert.equal(eur.valueStatus, "pending");
  assert.equal(eur.valueMinor, null);
  assert.equal(eur.fxProvenance, null);
  assert.equal(eur.provenance.reason, "fx_rate_not_declared");
  assert.equal(rm.totals.revenueCoverage, "partial");
  // margin: null with the reason naming every blocking component
  assert.equal(rm.totals.contributionMarginMinor, null);
  assert.match(rm.totals.marginReason ?? "", /incomplete_components/);
  assert.match(rm.totals.marginReason ?? "", /fallback_retry:provider_usage:ai_routing_receipts=unavailable/);
  assert.match(rm.totals.marginReason ?? "", /gross:invoices:EUR=pending/);
  assert.match(rm.totals.marginReason ?? "", /refund:stripe_events:none=unavailable/);
  // per-denominator values: denominators known, cost partial ⇒ flagged
  assert.equal(rm.perActiveLearner.denominator, 4);
  assert.equal(rm.perActiveLearner.coverage, "partial");
  assert.equal(rm.perActiveLearner.reason, "cost_incomplete");
  assert.equal(rm.perCompletedValidSession.denominator, 10);
  assert.equal(rm.perActiveLearner.version, "active-learner/1");
  assert.equal(rm.tail.p95Minor, 120);

  // now every source is known: provider record imported, FX declared, refunds recorded, attempts costed, vision receipted
  const complete = seededMonth({ fxDeclared: true, providerRecord: true, refundsKnown: true, fallbackCosted: true });
  const vision = deriveUsageComponents(
    [receipt({ receipt_id: "r5", served_model: "dall-e-3", route: [{ model: "dall-e-3", outcome: "served", modality: "image_generation", provider: "openai" }], cost_cents: 40 })],
    "USD",
    AS_OF,
    { table: "ai_routing_receipts", rows: 1 },
  ).find((c) => c.category === "vision")!;
  const components = complete.components.map((c) => (c.category === "vision" ? vision : c));
  const rm2 = buildReadModel({ components, revenue: complete.revenue, denominators: period.denominators, currency: "USD", asOf: AS_OF });
  assert.deepEqual(rm2.totals.completeness, { actual: 5, estimated: 4, allocated: 1, pending: 0, unavailable: 0 });
  assert.equal(rm2.totals.costCoverage, "complete");
  const cost = 210 + 8 + 6 + 40 + 1200 + 300 + 4000 + 100 + 200 + 300;
  assert.equal(rm2.totals.costMinor, cost);
  const eur2 = complete.revenue.find((r) => r.componentKey === "gross:invoices:EUR")!;
  assert.equal(eur2.valueStatus, "actual");
  assert.equal(eur2.valueMinor, 2200);
  assert.deepEqual(eur2.fxProvenance, { rate: 1.1, from: "EUR", to: "USD", source: "ecb-2026-09-30", asOf: "2026-09-30T00:00:00.000Z" });
  assert.equal(rm2.totals.revenueMinor, 5000 + 2200 - 0 - 150);
  assert.equal(rm2.totals.contributionMarginMinor, 7050 - cost);
  assert.equal(rm2.totals.marginReason, null);
  // estimated components stay labelled even in the complete model
  assert.equal(rm2.totals.costStatus, "estimated");
  const byCat2 = Object.fromEntries(rm2.totals.byCategory.map((c) => [c.category, c]));
  assert.equal(byCat2.inference.valueStatus, "estimated");
  assert.equal(byCat2.fallback_retry.valueStatus, "estimated");
  assert.equal(byCat2.fallback_retry.valueMinor, 8);
  assert.equal(rm2.perActiveLearner.valueMinor, Math.round(cost / 4));
  assert.equal(rm2.perActiveLearner.status, "estimated");
  assert.equal(rm2.perCompletedValidSession.valueMinor, Math.round(cost / 10));
  assert.ok(rm2.tail.topDrivers.length > 0);
  assert.equal(rm2.tail.topDrivers[0].key, "shared_infrastructure:shared_infrastructure:allocation:shared-infra@2");

  // reconciliation on the complete month: aws record matches itself; openai has no record ⇒ ledger_unavailable
  const recon = reconcileComponents(period, components.map(asReconcileComponent), complete.records, 100);
  assert.equal(recon.status, "matched");
  assert.deepEqual(
    recon.lines.map((l) => [l.provider, l.status]),
    [
      ["anthropic", "ledger_unavailable"], // the costed fallback attempt on claude-3-5 (3 minor)
      ["aws", "matched"],
      ["openai", "ledger_unavailable"],
    ],
  );
  const withOpenAi: ProviderRecordRow[] = [
    ...complete.records,
    { id: "p9", provider: "openai", period: "2026-09", exportDigest: "sha256:openai-sept", currency: "USD", totalMinor: 400, lines: [{ sku: "usage", amountMinor: 400, tenantRef: TENANT }], importedAt: "2026-10-02T00:00:00.000Z" },
  ];
  const varied = reconcileComponents(period, components.map(asReconcileComponent), withOpenAi, 100);
  assert.equal(varied.status, "variance");
  const line = varied.lines.find((l) => l.provider === "openai")!;
  assert.equal(line.recordedMinor, 261); // 210 inference + 6 speech + 40 vision + 5 retried gpt-4o attempt
  assert.equal(line.ledgerMinor, 400);
  assert.equal(line.varianceMinor, 139);
  assert.equal(line.status, "variance");
  assert.deepEqual(closeBlockers(components, { status: "variance" }), ["reconciliation is variance"]);
  assert.deepEqual(closeBlockers(components, { status: "matched" }), []);
});

test("F6-B3 partial: one source unavailable shows in completeness and is never turned into zero", () => {
  const m = seededMonth({ fxDeclared: true, providerRecord: true, refundsKnown: true, fallbackCosted: true });
  const components = m.components.map((c) =>
    c.category === "inference"
      ? { ...c, valueStatus: "unavailable" as const, valueMinor: null, provenance: { reason: "ledger_table_missing:ai_routing_receipts" } }
      : c,
  );
  const rm = buildReadModel({ components, revenue: m.revenue, denominators: period.denominators, currency: "USD", asOf: AS_OF });
  assert.equal(rm.totals.completeness.unavailable, 2); // inference + vision (no image receipt in this seed)
  const inference = rm.totals.byCategory.find((c) => c.category === "inference")!;
  assert.equal(inference.valueMinor, null);
  assert.equal(inference.valueStatus, "unavailable");
  assert.equal(inference.coverage, "partial");
  assert.equal(rm.totals.costCoverage, "partial");
  assert.equal(rm.totals.contributionMarginMinor, null);
  assert.match(rm.totals.marginReason ?? "", /inference:provider_usage:ai_routing_receipts=unavailable/);
  // the known part still sums (storage etc.), so costMinor is a partial figure, flagged as such
  assert.equal(rm.totals.costMinor, 8 + 6 + 1200 + 300 + 4000 + 100 + 200 + 300);
  assert.equal(rm.perActiveLearner.reason, "cost_incomplete");
  assert.ok(closeBlockers(components, { status: "matched" }).some((b) => b.includes("inference:provider_usage:ai_routing_receipts is unavailable")));

  // a zero denominator never divides
  const rm0 = buildReadModel({
    components,
    revenue: m.revenue,
    denominators: { ...period.denominators, activeLearner: { ...period.denominators.activeLearner, value: 0 } },
    currency: "USD",
    asOf: AS_OF,
  });
  assert.equal(rm0.perActiveLearner.valueMinor, null);
  assert.equal(rm0.perActiveLearner.reason, "denominator_zero");
  const rmNull = buildReadModel({ components, revenue: m.revenue, denominators: { ...period.denominators, activeLearner: { ...period.denominators.activeLearner, value: null, reason: "cohort_membership_not_declared" } }, currency: "USD", asOf: AS_OF });
  assert.equal(rmNull.perActiveLearner.valueMinor, null);
  assert.equal(rmNull.perActiveLearner.reason, "cohort_membership_not_declared");

  assert.equal(weakestStatus(["actual", "allocated", "estimated"]), "estimated");
  assert.equal(weakestStatus(["actual", "pending", "unavailable"]), "pending");
});

test("F6-B4 determinism: identical inputs in any order give byte-identical read models", () => {
  const m = seededMonth({ fxDeclared: true, providerRecord: true, refundsKnown: false, fallbackCosted: false });
  const a = buildReadModel({ components: m.components, revenue: m.revenue, denominators: period.denominators, currency: "USD", asOf: AS_OF });
  const shuffled = [...m.components].reverse();
  const shuffledRevenue = [...m.revenue].sort(() => -1);
  const b = buildReadModel({ components: shuffled, revenue: shuffledRevenue, denominators: period.denominators, currency: "USD", asOf: AS_OF });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = buildReadModel({ components: m.components, revenue: m.revenue, denominators: period.denominators, currency: "USD", asOf: AS_OF });
  assert.deepEqual(a, c);
  // the derivation itself is deterministic too
  const u1 = deriveUsageComponents(receipts, "USD", AS_OF, { table: "ai_routing_receipts", rows: receipts.length });
  const u2 = deriveUsageComponents([...receipts].reverse(), "USD", AS_OF, { table: "ai_routing_receipts", rows: receipts.length });
  assert.deepEqual(u1, u2);
});
