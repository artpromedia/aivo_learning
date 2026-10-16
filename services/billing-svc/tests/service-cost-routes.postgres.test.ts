/**
 * F6 — service-cost routes against real Postgres (gated on DATABASE_URL).
 *
 *   F6-B1  period → collect (components labelled from ai_routing_receipts +
 *          lesson_sessions) → revenue (FX pending) → reconcile (variance vs
 *          matched with a provider record) → read model → close refused
 *          while anything is pending/unavailable → close after declaring FX
 *          and importing provider records.
 *   F6-B2  refusals: SUPPORT 403, DISTRICT_ADMIN 403, unauthenticated 401,
 *          FINANCE GET ok but SALES GET 403.
 *   F6-B5  stale expectedVersion ⇒ 409 STALE_VERSION.
 *   F6-B6  no learner-level field in any response body.
 *
 * `ai_routing_receipts` / `ai_tenant_budget_ledger` are SQL-only tables
 * (ai-svc writer), seeded here with raw inserts.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { sql, eq, inArray } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
if (process.env.AIVO_REQUIRE_REAL_DB === "1" && SKIP) throw new Error("F6 route tests require real Postgres");

let app: any;
let db: any;
let tenantId: string;
let otherTenantId: string;
let PERIOD: string;
let inPeriod: string;
let beforePeriod: string;
const bodies: unknown[] = [];
const createdPolicyKeys: string[] = [];

const FORBIDDEN_KEYS = new Set(["learnerid", "learner_id", "diagnoses", "conversation", "conversations", "learnerids"]);

function walkKeys(v: unknown, path: string, out: string[]) {
  if (Array.isArray(v)) v.forEach((x, i) => walkKeys(x, `${path}[${i}]`, out));
  else if (v && typeof v === "object") {
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k.toLowerCase())) out.push(`${path}.${k}`);
      walkKeys(x, `${path}.${k}`, out);
    }
  }
}

async function token(role: string, forTenant?: string | null) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub: "00000000-0000-4000-8000-0000000000f6",
    role,
    email: `${role.toLowerCase()}@f6.test.local`,
    tenantId: forTenant === undefined ? null : forTenant,
    name: `${role} user`,
  } as any);
}

async function call(method: string, url: string, role: string | null, payload?: unknown) {
  const headers: Record<string, string> = {};
  if (role) headers.authorization = `Bearer ${await token(role)}`;
  const res = await app.inject({ method, url: `/api/billing/admin/service-cost${url}`, headers, payload });
  let body: any = null;
  try {
    body = res.json();
  } catch {
    body = null;
  }
  if (body) bodies.push(body);
  return { status: res.statusCode, body };
}

function sha(s: string) {
  return `sha256:${createHash("sha256").update(s).digest("hex").slice(0, 40)}`;
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, lessonSessions, invoices } = await import("@aivo/db");
  const { registerServiceCostRoutes } = await import("../src/routes/service-cost.js");
  db = createDb(process.env.DATABASE_URL!);

  // A month nobody else uses, so provider records / sibling periods from
  // other runs cannot leak into allocation or reconciliation.
  const year = 2031 + Math.floor(Math.random() * 60);
  const month = 1 + Math.floor(Math.random() * 12);
  PERIOD = `${year}-${String(month).padStart(2, "0")}`;
  inPeriod = `${PERIOD}-10T12:00:00.000Z`;
  beforePeriod = new Date(Date.UTC(year, month - 1, 1) - 86_400_000).toISOString();

  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t1] = await db.insert(tenants).values({ name: `f6-${stamp}-a`, type: "B2C_FAMILY" } as any).returning();
  const [t2] = await db.insert(tenants).values({ name: `f6-${stamp}-b`, type: "B2C_FAMILY" } as any).returning();
  tenantId = t1.id;
  otherTenantId = t2.id;

  const [parent] = await db.insert(users).values({ tenantId, name: "F6 parent", email: `parent-${stamp}@f6.test`, role: "PARENT" }).returning();
  const learnerRows: any[] = [];
  for (const n of ["a", "b"]) {
    const [u] = await db.insert(users).values({ tenantId, name: `F6 learner ${n}`, email: `learner-${n}-${stamp}@f6.test`, role: "LEARNER" }).returning();
    const [l] = await db.insert(learners).values({ tenantId, userId: u.id, parentId: parent.id, name: `F6 learner ${n}` }).returning();
    learnerRows.push(l);
  }
  const session = (learnerId: string, status: string, completedAt: string | null, masteryDerived: boolean | null) => ({
    tenantId,
    learnerId,
    tutorSku: "math-k5",
    subject: "math",
    status,
    startedAt: new Date(completedAt ?? inPeriod),
    completedAt: completedAt ? new Date(completedAt) : null,
    sessionData: masteryDerived === null ? {} : { completionObservation: { masteryDerived: masteryDerived ? "true" : "false" } },
  });
  await db.insert(lessonSessions).values([
    session(learnerRows[0].id, "COMPLETED", inPeriod, true),
    session(learnerRows[0].id, "COMPLETED", inPeriod, false),
    session(learnerRows[1].id, "COMPLETED", inPeriod, true),
    session(learnerRows[1].id, "IN_PROGRESS", null, null),
    session(learnerRows[1].id, "COMPLETED", beforePeriod, true),
  ] as any);

  // invoices: USD + EUR paid in the period; an open one and an out-of-period one are ignored
  await db.insert(invoices).values([
    { tenantId, stripeInvoiceId: `in_${stamp}_usd`, status: "paid", amountDue: 5000, amountPaid: 5000, currency: "usd", paidAt: new Date(inPeriod) },
    { tenantId, stripeInvoiceId: `in_${stamp}_eur`, status: "paid", amountDue: 2000, amountPaid: 2000, currency: "eur", paidAt: new Date(inPeriod) },
    { tenantId, stripeInvoiceId: `in_${stamp}_open`, status: "open", amountDue: 9000, amountPaid: 0, currency: "usd" },
    { tenantId, stripeInvoiceId: `in_${stamp}_old`, status: "paid", amountDue: 7000, amountPaid: 7000, currency: "usd", paidAt: new Date(beforePeriod) },
  ] as any);

  // routing receipts (SQL-only ledger)
  const h = (s: string) => createHash("sha256").update(s).digest("hex");
  const receipt = (tenant: string, at: string, requested: string | null, served: string, route: unknown[], cost: number, pt = 0, ct = 0, cache = false) =>
    sql`INSERT INTO ai_routing_receipts (receipt_id, occurred_at, tenant_id, requested_model, served_model, route, prompt_sha256, response_sha256, prompt_tokens, completion_tokens, cost_cents, cache_hit)
        VALUES (${randomUUID()}, ${at}::timestamp, ${tenant}, ${requested}, ${served}, ${JSON.stringify(route)}::jsonb, ${h("p")}, ${h(randomUUID())}, ${pt}, ${ct}, ${cost}, ${cache})`;
  await db.execute(receipt(tenantId, inPeriod, "gpt-4o", "gpt-4o", [{ model: "claude-3-5", outcome: "error", error: "Timeout", costCents: 3 }, { model: "gpt-4o", outcome: "served" }], 120, 1000, 500));
  await db.execute(receipt(tenantId, inPeriod, "gpt-4o", "gpt-4o", [{ model: "gpt-4o", outcome: "dual_model_malformed_output", costCents: 5 }, { model: "gpt-4o", outcome: "dual_model_served" }], 80, 600, 300));
  await db.execute(receipt(tenantId, inPeriod, null, "gpt-4o-mini", [{ model: "llama-3-70b", outcome: "skipped_breaker" }, { model: "gpt-4o-mini", outcome: "served" }], 10, 100, 50, true));
  await db.execute(receipt(tenantId, inPeriod, "whisper-1", "whisper-1", [{ model: "whisper-1", outcome: "served", modality: "transcription", provider: "openai" }], 6));
  await db.execute(receipt(tenantId, inPeriod, "dall-e-3", "dall-e-3", [{ model: "dall-e-3", outcome: "served", modality: "image_generation", provider: "openai" }], 40));
  await db.execute(receipt(otherTenantId, inPeriod, "gpt-4o", "gpt-4o", [{ model: "gpt-4o", outcome: "served" }], 999));
  await db.execute(receipt(tenantId, beforePeriod, "gpt-4o", "gpt-4o", [{ model: "gpt-4o", outcome: "served" }], 777));

  // budget ledger: one warned day, one blocked day
  await db.execute(
    sql`INSERT INTO ai_tenant_budget_ledger (day, tenant_id, spend_cents, completion_count, blocked_count, warned)
        VALUES (${`${PERIOD}-05`}::date, ${tenantId}, 150, 3, 0, true), (${`${PERIOD}-06`}::date, ${tenantId}, 210, 2, 2, true), (${`${PERIOD}-07`}::date, ${otherTenantId}, 20, 1, 0, false)`,
  );

  app = Fastify({ logger: false });
  registerServiceCostRoutes(app, db);
  await app.ready();
});

after(async () => {
  if (SKIP) return;
  await app?.close();
  if (db) {
    const { closeDb, providerBillingRecords, serviceCostPeriods, serviceCostAllocationPolicies } = await import("@aivo/db");
    await db.delete(serviceCostPeriods).where(eq(serviceCostPeriods.period, PERIOD));
    await db.delete(providerBillingRecords).where(eq(providerBillingRecords.period, PERIOD));
    if (createdPolicyKeys.length > 0) await db.delete(serviceCostAllocationPolicies).where(inArray(serviceCostAllocationPolicies.policyKey, createdPolicyKeys));
    await db.execute(sql`DELETE FROM ai_routing_receipts WHERE tenant_id IN (${tenantId}, ${otherTenantId})`);
    await db.execute(sql`DELETE FROM ai_tenant_budget_ledger WHERE tenant_id IN (${tenantId}, ${otherTenantId})`);
    await closeDb(db);
  }
});

let periodId: string;
let version: number;
let policyId: string;

test("F6-B1 period → collect → revenue → reconcile → read model → close gate", { skip: SKIP }, async () => {
  const policyKey = `shared-infra-${PERIOD}-${Math.random().toString(16).slice(2, 6)}`;
  createdPolicyKeys.push(policyKey);
  const policyBody = {
    policyKey,
    version: 1,
    rule: { basis: "declared_share", shares: { [tenantId]: 10_000 }, note: "single pilot tenant carries the pool" },
    categories: ["shared_infrastructure"],
    effectiveFrom: `${PERIOD}-01T00:00:00.000Z`,
  };
  const pol = await call("POST", "/allocation-policies", "PLATFORM_ADMIN", policyBody);
  assert.equal(pol.status, 201, JSON.stringify(pol.body));
  policyId = pol.body.policy.id;
  const polReplay = await call("POST", "/allocation-policies", "PLATFORM_ADMIN", policyBody);
  assert.equal(polReplay.status, 200);
  assert.equal(polReplay.body.replayed, true);
  const polConflict = await call("POST", "/allocation-policies", "FINANCE", { ...policyBody, rule: { basis: "equal_share" } });
  assert.equal(polConflict.status, 409);
  assert.equal(polConflict.body.error.code, "POLICY_VERSION_EXISTS");

  const created = await call("POST", "/periods", "FINANCE", { period: PERIOD, subjectKind: "tenant", subjectKey: tenantId, currency: "USD", allocationPolicyId: policyId });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  periodId = created.body.period.id;
  version = created.body.period.version;
  assert.equal(version, 1);
  assert.equal(created.body.period.denominators.activeLearner.version, "active-learner/1");
  assert.equal(created.body.period.denominators.activeLearner.value, null);
  assert.equal(created.body.source.contract, "product-success/v1");
  const replay = await call("POST", "/periods", "FINANCE", { period: PERIOD, subjectKind: "tenant", subjectKey: tenantId });
  assert.equal(replay.status, 200);
  assert.equal(replay.body.replayed, true);
  assert.equal(replay.body.period.id, periodId);

  // ── collect ───────────────────────────────────────────────────────────
  const collected = await call("POST", `/periods/${periodId}/collect`, "FINANCE", { expectedVersion: version });
  assert.equal(collected.status, 200, JSON.stringify(collected.body));
  version = collected.body.period.version;
  assert.equal(version, 2);
  assert.equal(collected.body.sources.ai_routing_receipts.status, "read");
  assert.equal(collected.body.sources.ai_routing_receipts.rows, 5);
  const byKey = (list: any[]) => Object.fromEntries(list.map((c) => [c.componentKey, c]));
  let comps = byKey(collected.body.components);
  const inference = comps["inference:provider_usage:ai_routing_receipts"];
  assert.equal(inference.valueStatus, "estimated");
  assert.equal(inference.valueMinor, 210);
  assert.equal(inference.quantity.receiptCount, 3);
  assert.equal(inference.quantity.promptTokens, 1700);
  assert.equal(inference.quantity.cacheHits, 1);
  assert.deepEqual(inference.quantity.byProvider, { openai: 210 });
  assert.equal(inference.drivers.p95Minor, 120);
  assert.equal(inference.drivers.topDrivers[0].key, "gpt-4o");
  const fr = comps["fallback_retry:provider_usage:ai_routing_receipts"];
  assert.equal(fr.valueStatus, "estimated");
  assert.equal(fr.valueMinor, 8);
  assert.equal(fr.quantity.retries, 1);
  assert.equal(fr.quantity.fallbacks, 1);
  assert.equal(fr.quantity.skipped, 1);
  assert.equal(comps["speech:provider_usage:ai_routing_receipts"].valueMinor, 6);
  assert.equal(comps["vision:provider_usage:ai_routing_receipts"].valueMinor, 40);
  assert.equal(comps["storage:provider_billing:none"].valueStatus, "unavailable");
  assert.equal(comps["storage:provider_billing:none"].valueMinor, null);
  assert.equal(comps["storage:provider_billing:none"].provenance.reason, "no_provider_record");
  assert.equal(comps["other_variable:provider_billing:none"].valueStatus, "unavailable");
  for (const c of ["onboarding", "support", "content_review"]) {
    assert.equal(comps[`${c}:manual_record:required`].valueStatus, "unavailable");
    assert.equal(comps[`${c}:manual_record:required`].provenance.reason, "manual_record_required");
  }
  const shared = comps[`shared_infrastructure:allocation:${policyKey}@1`];
  assert.equal(shared.valueStatus, "unavailable");
  assert.equal(shared.provenance.reason, "no_provider_record");
  // denominators computed server-side from lesson_sessions: 2 active learners, 2 valid of 3 completed
  const den = collected.body.period.denominators;
  assert.equal(den.activeLearner.value, 2);
  assert.equal(den.completedValidSession.value, 2);
  assert.equal(den.completedValidSession.completedSessions, 3);
  assert.ok(den.activeLearner.asOf);

  // ── revenue ───────────────────────────────────────────────────────────
  const rev = await call("POST", `/periods/${periodId}/revenue`, "FINANCE", { expectedVersion: version });
  assert.equal(rev.status, 200, JSON.stringify(rev.body));
  version = rev.body.period.version;
  let revenue = byKey(rev.body.revenue);
  assert.equal(revenue["gross:invoices:USD"].valueStatus, "actual");
  assert.equal(revenue["gross:invoices:USD"].valueMinor, 5000);
  assert.equal(revenue["gross:invoices:EUR"].valueStatus, "pending");
  assert.equal(revenue["gross:invoices:EUR"].valueMinor, null);
  assert.equal(revenue["gross:invoices:EUR"].fxProvenance, null);
  assert.equal(revenue["gross:invoices:EUR"].provenance.reason, "fx_rate_not_declared");
  assert.equal(revenue["refund:stripe_events:none"].valueStatus, "unavailable");
  assert.equal(revenue["refund:stripe_events:none"].provenance.reason, "no_refund_ledger");

  // ── read model while incomplete ───────────────────────────────────────
  const rm1 = await call("GET", `/periods/${periodId}/read-model`, "FINANCE");
  assert.equal(rm1.status, 200);
  assert.equal(rm1.body.totals.contributionMarginMinor, null);
  assert.match(rm1.body.totals.marginReason, /incomplete_components/);
  assert.equal(rm1.body.totals.completeness.unavailable, 6);
  assert.equal(rm1.body.totals.completeness.estimated, 4);
  assert.equal(rm1.body.totals.costCoverage, "partial");
  assert.equal(rm1.body.perActiveLearner.denominator, 2);
  assert.equal(rm1.body.perActiveLearner.reason, "cost_incomplete");
  assert.equal(rm1.body.perCompletedValidSession.denominator, 2);
  assert.equal(rm1.body.tail.p95Minor, 120);
  assert.equal(rm1.body.source.service, "billing-svc");

  // ── reconcile: no provider record ⇒ ledger_unavailable; wrong record ⇒ variance; right record ⇒ matched
  const rec1 = await call("POST", `/periods/${periodId}/reconcile`, "FINANCE", { expectedVersion: version });
  assert.equal(rec1.status, 200, JSON.stringify(rec1.body));
  version = rec1.body.period.version;
  assert.equal(rec1.body.reconciliation.runNo, 1);
  assert.deepEqual(rec1.body.reconciliation.lines.map((l: any) => [l.provider, l.status]), [
    ["anthropic", "ledger_unavailable"],
    ["openai", "ledger_unavailable"],
  ]);

  const wrong = await call("POST", "/provider-records", "FINANCE", {
    provider: "openai",
    period: PERIOD,
    currency: "USD",
    totalMinor: 500,
    lines: [{ sku: "usage", amountMinor: 500, tenantRef: tenantId }],
    exportDigest: sha(`openai-wrong-${PERIOD}`),
  });
  assert.equal(wrong.status, 201, JSON.stringify(wrong.body));
  const rec2 = await call("POST", `/periods/${periodId}/reconcile`, "FINANCE", { expectedVersion: version });
  assert.equal(rec2.status, 200);
  version = rec2.body.period.version;
  assert.equal(rec2.body.reconciliation.status, "variance");
  const vline = rec2.body.reconciliation.lines.find((l: any) => l.provider === "openai");
  assert.equal(vline.recordedMinor, 261); // 210 inference + 6 speech + 40 vision + 5 retried gpt-4o attempt
  assert.equal(vline.ledgerMinor, 500);
  assert.equal(vline.varianceMinor, 239);
  assert.equal(rec2.body.period.status, "open");

  // close is refused while components are unavailable / reconciliation varies
  const closeRefused = await call("POST", `/periods/${periodId}/close`, "FINANCE", { expectedVersion: version });
  assert.equal(closeRefused.status, 409);
  assert.equal(closeRefused.body.error.code, "PERIOD_INCOMPLETE");
  assert.ok(closeRefused.body.error.fields.some((f: string) => f.includes("storage:provider_billing:none is unavailable")));
  assert.ok(closeRefused.body.error.fields.some((f: string) => f.includes("reconciliation is variance")));

  // ── fill every source: corrected provider record, storage/other lines, shared pool, FX, manual records
  const right = await call("POST", "/provider-records", "FINANCE", {
    provider: "openai",
    period: PERIOD,
    currency: "USD",
    totalMinor: 262,
    lines: [{ sku: "usage", amountMinor: 262, tenantRef: tenantId }],
    exportDigest: sha(`openai-right-${PERIOD}`),
  });
  assert.equal(right.status, 201);
  const rightReplay = await call("POST", "/provider-records", "FINANCE", { ...{ provider: "openai", period: PERIOD, currency: "USD", totalMinor: 262, lines: [{ sku: "usage", amountMinor: 262, tenantRef: tenantId }], exportDigest: sha(`openai-right-${PERIOD}`) } });
  assert.equal(rightReplay.status, 200);
  assert.equal(rightReplay.body.replayed, true);
  const aws = await call("POST", "/provider-records", "FINANCE", {
    provider: "aws",
    period: PERIOD,
    currency: "USD",
    totalMinor: 1500,
    lines: [
      { category: "storage", amountMinor: 1200, tenantRef: tenantId },
      { category: "other_variable", amountMinor: 300, tenantRef: tenantId },
    ],
    exportDigest: sha(`aws-${PERIOD}`),
  });
  assert.equal(aws.status, 201);
  const runpod = await call("POST", "/provider-records", "FINANCE", {
    provider: "runpod",
    period: PERIOD,
    currency: "USD",
    totalMinor: 10_000,
    lines: [{ category: "shared_infrastructure", sku: "gpu-pool", amountMinor: 10_000 }],
    exportDigest: sha(`runpod-${PERIOD}`),
  });
  assert.equal(runpod.status, 201);
  const fx = await call("POST", "/provider-records", "FINANCE", {
    provider: "fx",
    period: PERIOD,
    currency: "USD",
    totalMinor: 0,
    lines: [{ kind: "fx_rate", from: "EUR", to: "USD", rate: 1.1, source: "ecb-month-end" }],
    exportDigest: sha(`fx-${PERIOD}`),
  });
  assert.equal(fx.status, 201);

  const manual = await call("POST", `/periods/${periodId}/components`, "FINANCE", {
    expectedVersion: version,
    components: [
      { category: "onboarding", componentKey: "onboarding:manual_record:finance", valueStatus: "actual", valueMinor: 100, currency: "USD", provenance: { ticket: "FIN-1" } },
      { category: "support", componentKey: "support:manual_record:finance", valueStatus: "actual", valueMinor: 200, currency: "USD", provenance: { ticket: "FIN-2" } },
      { category: "content_review", componentKey: "content_review:manual_record:finance", valueStatus: "actual", valueMinor: 50, currency: "EUR", fxProvenance: { rate: 1.1, source: "ecb-month-end" }, provenance: { ticket: "FIN-3" } },
    ],
  });
  assert.equal(manual.status, 200, JSON.stringify(manual.body));
  version = manual.body.period.version;
  assert.equal(manual.body.recorded, 3);
  // a foreign-currency manual record without a rate is refused, never converted silently
  const badFx = await call("POST", `/periods/${periodId}/components`, "FINANCE", {
    expectedVersion: version,
    components: [{ category: "support", componentKey: "support:manual_record:other", valueStatus: "actual", valueMinor: 10, currency: "GBP", provenance: {} }],
  });
  assert.equal(badFx.status, 400);
  assert.ok(badFx.body.error.fields.includes("components[0].fxProvenance"));

  const collected2 = await call("POST", `/periods/${periodId}/collect`, "FINANCE", { expectedVersion: version });
  assert.equal(collected2.status, 200, JSON.stringify(collected2.body));
  version = collected2.body.period.version;
  comps = byKey(collected2.body.components);
  assert.equal(comps["storage:provider_billing:aws"].valueStatus, "actual");
  assert.equal(comps["storage:provider_billing:aws"].valueMinor, 1200);
  assert.equal(comps["storage:provider_billing:none"], undefined);
  assert.equal(comps["onboarding:manual_record:required"], undefined);
  assert.equal(comps["onboarding:manual_record:finance"].valueMinor, 100);
  assert.equal(comps["content_review:manual_record:finance"].valueMinor, 55);
  assert.equal(comps["content_review:manual_record:finance"].fxProvenance.rate, 1.1);
  const shared2 = comps[`shared_infrastructure:allocation:${policyKey}@1`];
  assert.equal(shared2.valueStatus, "allocated");
  assert.equal(shared2.valueMinor, 10_000);
  assert.equal(shared2.allocationPolicyVersion, 1);
  assert.equal(shared2.quantity.shareBps, 10_000);

  const rev2 = await call("POST", `/periods/${periodId}/revenue`, "FINANCE", { expectedVersion: version });
  assert.equal(rev2.status, 200);
  version = rev2.body.period.version;
  revenue = byKey(rev2.body.revenue);
  assert.equal(revenue["gross:invoices:EUR"].valueStatus, "actual");
  assert.equal(revenue["gross:invoices:EUR"].valueMinor, 2200);
  assert.equal(revenue["gross:invoices:EUR"].fxProvenance.rate, 1.1);
  assert.equal(revenue["gross:invoices:EUR"].fxProvenance.source, "ecb-month-end");

  const rec3 = await call("POST", `/periods/${periodId}/reconcile`, "FINANCE", { expectedVersion: version, toleranceBps: 100 });
  assert.equal(rec3.status, 200, JSON.stringify(rec3.body));
  version = rec3.body.period.version;
  assert.equal(rec3.body.reconciliation.status, "matched");
  assert.deepEqual(rec3.body.reconciliation.lines.map((l: any) => [l.provider, l.status]), [
    ["anthropic", "ledger_unavailable"],
    ["aws", "matched"],
    ["openai", "matched"],
  ]);
  assert.equal(rec3.body.reconciliation.lines[2].varianceMinor, 1);
  assert.equal(rec3.body.period.status, "reconciled");

  const rm2 = await call("GET", `/periods/${periodId}/read-model`, "PLATFORM_ADMIN");
  assert.equal(rm2.status, 200);
  assert.deepEqual(rm2.body.totals.completeness, { actual: 5, estimated: 4, allocated: 1, pending: 0, unavailable: 0 });
  assert.equal(rm2.body.totals.costCoverage, "complete");
  const cost = 210 + 8 + 6 + 40 + 1200 + 300 + 10_000 + 100 + 200 + 55;
  assert.equal(rm2.body.totals.costMinor, cost);
  assert.equal(rm2.body.totals.costStatus, "estimated");
  assert.equal(rm2.body.perActiveLearner.valueMinor, Math.round(cost / 2));
  assert.equal(rm2.body.perCompletedValidSession.valueMinor, Math.round(cost / 2));
  assert.equal(rm2.body.totals.revenueMinor, 7200);
  // refunds have no ledger ⇒ margin stays null and says so (never a number built on a guess)
  assert.equal(rm2.body.totals.contributionMarginMinor, null);
  assert.match(rm2.body.totals.marginReason, /refund:stripe_events:none=unavailable/);

  // ── close: cost components all known + matched ⇒ closes; afterwards immutable
  const closed = await call("POST", `/periods/${periodId}/close`, "FINANCE", { expectedVersion: version });
  assert.equal(closed.status, 200, JSON.stringify(closed.body));
  version = closed.body.period.version;
  assert.equal(closed.body.period.status, "closed");
  assert.ok(closed.body.period.closedAt);
  const again = await call("POST", `/periods/${periodId}/collect`, "FINANCE", { expectedVersion: version });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.code, "ILLEGAL_TRANSITION");
  const detail = await call("GET", `/periods/${periodId}`, "FINANCE");
  assert.equal(detail.status, 200);
  assert.equal(detail.body.reconciliation.runNo, 3);
  // 4 usage + 2 provider-billing (storage, other_variable) + 3 manual + 1 allocation; no placeholders remain
  assert.equal(detail.body.components.length, 10);
  assert.ok(detail.body.components.every((c: any) => c.valueStatus !== "unavailable" && c.valueStatus !== "pending"));

  // ── alerts: derived from the budget ledger, read-only
  const alerts = await call("GET", `/alerts?period=${PERIOD}&tenantId=${tenantId}`, "FINANCE");
  assert.equal(alerts.status, 200, JSON.stringify(alerts.body));
  assert.equal(alerts.body.ledger.status, "read");
  assert.equal(alerts.body.alerts.length, 1);
  const alert = alerts.body.alerts[0];
  assert.equal(alert.tenantId, tenantId);
  assert.equal(alert.kind, "budget_blocked");
  assert.equal(alert.warnedDays, 2);
  assert.equal(alert.blockedDays, 1);
  assert.equal(alert.blockedCount, 2);
  assert.equal(alert.spendCents, 360);
  assert.match(alerts.body.controls, /never removes access support or substitutes a model/);
  const allAlerts = await call("GET", `/alerts?period=${PERIOD}`, "FINANCE");
  assert.ok(allAlerts.body.alerts.every((a: any) => a.tenantId !== otherTenantId), "a tenant with no warned/blocked day raises no alert");
});

test("F6-B2 refusals: SUPPORT / DISTRICT_ADMIN / SALES 403, unauthenticated 401, FINANCE ok", { skip: SKIP }, async () => {
  const url = `/periods/${periodId}/read-model`;
  const support = await call("GET", url, "SUPPORT");
  assert.equal(support.status, 403);
  assert.equal(support.body.error.code, "FORBIDDEN");
  const district = await call("GET", url, "DISTRICT_ADMIN");
  assert.equal(district.status, 403);
  const anon = await call("GET", url, null);
  assert.equal(anon.status, 401);
  assert.equal(anon.body.error.code, "UNAUTHENTICATED");
  const sales = await call("GET", url, "SALES");
  assert.equal(sales.status, 403, "SALES holds billing:read in the registry but is refused by role here");
  const finance = await call("GET", url, "FINANCE");
  assert.equal(finance.status, 200);
  const supportWrite = await call("POST", `/periods/${periodId}/collect`, "SUPPORT", { expectedVersion: version });
  assert.equal(supportWrite.status, 403);
  const salesWrite = await call("POST", "/periods", "SALES", { period: PERIOD, subjectKind: "platform", subjectKey: "platform" });
  assert.equal(salesWrite.status, 403);
  const districtAlerts = await call("GET", `/alerts?period=${PERIOD}`, "DISTRICT_ADMIN");
  assert.equal(districtAlerts.status, 403);
  const garbage = await app.inject({ method: "GET", url: `/api/billing/admin/service-cost${url}`, headers: { authorization: "Bearer not-a-jwt" } });
  assert.equal(garbage.statusCode, 401);
});

test("F6-B5 stale expectedVersion ⇒ 409 STALE_VERSION on every mutation", { skip: SKIP }, async () => {
  const fresh = await call("POST", "/periods", "FINANCE", { period: PERIOD, subjectKind: "platform", subjectKey: "platform" });
  assert.equal(fresh.status, 201);
  const id = fresh.body.period.id;
  const ok = await call("POST", `/periods/${id}/collect`, "FINANCE", { expectedVersion: 1 });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.period.version, 2);
  for (const route of ["collect", "revenue", "reconcile", "close"]) {
    const stale = await call("POST", `/periods/${id}/${route}`, "FINANCE", { expectedVersion: 1 });
    assert.equal(stale.status, 409, route);
    assert.equal(stale.body.error.code, "STALE_VERSION");
    assert.equal(stale.body.error.currentVersion, 2);
  }
  const staleManual = await call("POST", `/periods/${id}/components`, "FINANCE", {
    expectedVersion: 1,
    components: [{ category: "support", componentKey: "support:manual_record:x", valueStatus: "actual", valueMinor: 1, currency: "USD", provenance: {} }],
  });
  assert.equal(staleManual.status, 409);
  const missing = await call("POST", `/periods/${id}/collect`, "FINANCE", {});
  assert.equal(missing.status, 400);
  assert.deepEqual(missing.body.error.fields, ["expectedVersion"]);
  const notFound = await call("POST", `/periods/${randomUUID()}/collect`, "FINANCE", { expectedVersion: 1 });
  assert.equal(notFound.status, 404);
});

test("F6-B6 no learner-level field appears in any response body", { skip: SKIP }, async () => {
  assert.ok(bodies.length > 20, "responses were captured");
  const hits: string[] = [];
  bodies.forEach((b, i) => walkKeys(b, `body[${i}]`, hits));
  assert.deepEqual(hits, []);
  // the read model reports counts only
  const rm = await call("GET", `/periods/${periodId}/read-model`, "FINANCE");
  const text = JSON.stringify(rm.body);
  assert.ok(!/learnerId|diagnos|conversation/i.test(text), text);
});
