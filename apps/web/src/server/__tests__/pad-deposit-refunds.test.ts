/**
 * B05 — AIVO Pad deposit refund truth.
 *
 * Drives the real refund operation, migrations and route handlers against an
 * isolated PGlite store. The payment provider is a deterministic fake that
 * keeps a refund ledger keyed like Stripe (idempotency key → one refund), so
 * "paid once" is asserted against the provider's own record:
 *
 *   - provider rejection / timeout never set refunded;
 *   - duplicate and concurrent parent + operator requests pay once;
 *   - a missing/invalid payment reference blocks before any state change;
 *   - PSP success followed by a lost DB write reconciles exactly once;
 *   - a request that never reached the PSP is re-sent under the SAME key;
 *   - a late payment webhook cannot overwrite a refund in flight;
 *   - canceled / pending / in-flight / unknown states survive the reads;
 *   - the internal operator route only answers admin-svc;
 *   - the historical audit never refunds and records only confirmed evidence.
 *
 * Mocks here certify the operation's state machine, not a real provider.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { and, eq, sql } from "drizzle-orm";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => ({ get: () => null }),
}));

type Db = Awaited<ReturnType<typeof import("../db/client")["getDb"]>>;
type Schema = typeof import("../db/schema");
type Refunds = typeof import("../services/marketing/pad-deposit-refunds");
type RefundResult = import("../services/billing/gateways").RefundResult;
type RefundLookupResult = import("../services/billing/gateways").RefundLookupResult;

let db: Db;
let s: Schema;
let refunds: Refunds;
let tenantId: string;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-pad-refunds-test-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  db = await getDb();
  s = await import("../db/schema");
  refunds = await import("../services/marketing/pad-deposit-refunds");
  tenantId = (await import("../services/blog/service")).publicContentTenantId();
}, 120_000);

/* ------------------------------------------------------------ fixtures */

let seq = 0;
async function seedReservation(over: Partial<import("../db/schema").PadReservationRow> = {}) {
  const n = ++seq;
  const email = `depositor${n}@example.com`;
  const [row] = await db
    .insert(s.padReservations)
    .values({
      tenantId,
      code: `RSV-B05T${String(n).padStart(4, "0")}`,
      email,
      emailNorm: email,
      color: "aivo-violet",
      colorName: "AIVO Violet",
      amountCents: 10_000,
      currency: "USD",
      gateway: "stripe",
      gatewayRef: `pi_b05_${n}`,
      status: "held",
      ...over,
    })
    .returning();
  return row;
}

/** Stripe-like fake: one refund per idempotency key; lookups read the ledger. */
function fakeProvider(behaviour: {
  refund?: (input: { idempotencyKey: string }) => RefundResult | "timeout-after-create" | "throw";
  lookup?: (ledgerHit: { id: string; status: string } | undefined) => RefundLookupResult;
  delayMs?: number;
} = {}) {
  const ledger = new Map<string, { id: string; ref: string; amountCents: number; status: string }>();
  const calls = { refund: 0, lookup: 0 };
  /** Provider refund calls per idempotency key (sweeps also touch other tests' rows). */
  const refundCallsByKey = new Map<string, number>();
  const gateway = {
    async refund(input: { gatewayRef: string; amountCents: number; currency: string; idempotencyKey: string }): Promise<RefundResult> {
      calls.refund += 1;
      refundCallsByKey.set(input.idempotencyKey, (refundCallsByKey.get(input.idempotencyKey) ?? 0) + 1);
      if (behaviour.delayMs) await new Promise((r) => setTimeout(r, behaviour.delayMs));
      const decided = behaviour.refund?.(input) ?? { status: "succeeded", sandbox: false };
      if (decided === "throw") throw new Error("socket hang up");
      const createsRefund = decided === "timeout-after-create" || decided.status === "succeeded" || decided.status === "pending";
      if (createsRefund && !ledger.has(input.idempotencyKey)) {
        ledger.set(input.idempotencyKey, {
          id: `re_${ledger.size + 1}`,
          ref: input.gatewayRef,
          amountCents: input.amountCents,
          status: decided === "timeout-after-create" ? "succeeded" : decided.status,
        });
      }
      if (decided === "timeout-after-create") return { status: "unknown", sandbox: false, failureReason: "provider_outcome_unknown" };
      const hit = ledger.get(input.idempotencyKey);
      return { ...decided, providerRefundId: hit?.id };
    },
    async lookupRefund(input: { gatewayRef: string; idempotencyKey: string }): Promise<RefundLookupResult> {
      calls.lookup += 1;
      const hit = [...ledger.entries()].find(([k, v]) => v.ref === input.gatewayRef && k === input.idempotencyKey)?.[1];
      if (behaviour.lookup) return behaviour.lookup(hit);
      if (!hit) return { status: "not_found", sandbox: false };
      return { status: hit.status as "succeeded" | "pending", providerRefundId: hit.id, sandbox: false };
    },
  };
  return { deps: { gatewayByName: () => gateway }, ledger, calls, refundCallsByKey };
}

const parent = (reservation: { id: string; emailNorm: string }) => ({
  reservationId: reservation.id,
  actor: { id: "parent-1", role: "parent" },
  via: "parent" as const,
  ownerEmailNorm: reservation.emailNorm,
});
const operator = (reservation: { id: string }) => ({
  reservationId: reservation.id,
  actor: { id: "operator:ops-1", role: "platform_admin" },
  via: "operator" as const,
  ownerEmailNorm: null,
  reason: "SUP-1 customer requested refund",
});

async function reservationStatus(id: string) {
  const [r] = await db.select().from(s.padReservations).where(eq(s.padReservations.id, id));
  return r.status;
}
async function auditCount(reservationId: string, action: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)` })
    .from(s.auditEvents)
    .where(and(eq(s.auditEvents.resource, `pad-reservation:${reservationId}`), eq(s.auditEvents.action, action)));
  return Number(row?.n ?? 0);
}

/* ------------------------------------------------------------ provider truth */

describe("provider truth gates refunded", () => {
  it("provider rejection leaves the deposit held with a visible failed refund, and a retry uses a new attempt key", async () => {
    const r = await seedReservation();
    let reject = true;
    const p = fakeProvider({
      refund: () => (reject ? { status: "failed", sandbox: false, failureReason: "provider_rejected:charge_disputed" } : { status: "succeeded", sandbox: false }),
    });

    const first = await refunds.requestPadDepositRefund(db, operator(r), p.deps);
    expect(first.outcome).toBe("refund_failed");
    expect(first.receipt?.state).toBe("refund_failed");
    expect(first.receipt?.failureReason).toBe("provider_rejected:charge_disputed");
    expect(await reservationStatus(r.id)).toBe("held");
    expect(await auditCount(r.id, "pad_deposit_refund")).toBe(0);
    expect(await auditCount(r.id, "pad_deposit_refund_failed")).toBe(1);

    reject = false;
    const retry = await refunds.requestPadDepositRefund(db, parent(r), p.deps);
    expect(retry.outcome).toBe("refunded");
    expect(retry.receipt?.attempt).toBe(2);
    expect(retry.receipt?.refundId).toBe(first.receipt?.refundId);
    expect([...p.ledger.keys()]).toEqual([`pad-refund:${r.code}:a2`]);
    expect(await reservationStatus(r.id)).toBe("refunded");
  });

  it("a provider timeout is reconciling, never failed or refunded, and reconciliation confirms it once", async () => {
    const r = await seedReservation();
    const p = fakeProvider({ refund: () => "timeout-after-create" });

    const res = await refunds.requestPadDepositRefund(db, parent(r), p.deps);
    expect(res.outcome).toBe("refund_reconciling");
    expect(res.receipt?.state).toBe("refund_reconciling");
    expect(await reservationStatus(r.id)).toBe("refund_pending");
    // A second request while reconciling does not call the provider again.
    const again = await refunds.requestPadDepositRefund(db, operator(r), p.deps);
    expect(again.outcome).toBe("refund_reconciling");
    expect(p.calls.refund).toBe(1);

    const rec = await refunds.reconcilePadDepositRefund(db, r.id, { id: "ops", role: "system" }, p.deps);
    expect(rec.outcome).toBe("refunded");
    expect(rec.receipt?.providerRefundId).toBe("re_1");
    expect(p.calls.refund).toBe(1);
    expect(p.ledger.size).toBe(1);
    expect(await auditCount(r.id, "pad_deposit_refund")).toBe(1);

    const after = await refunds.reconcilePadDepositRefund(db, r.id, { id: "ops", role: "system" }, p.deps);
    expect(after.outcome).toBe("not_in_flight");
  });

  it("an adapter that throws is treated as unknown, not failed", async () => {
    const r = await seedReservation();
    const p = fakeProvider({ refund: () => "throw" });
    const res = await refunds.requestPadDepositRefund(db, parent(r), p.deps);
    expect(res.outcome).toBe("refund_reconciling");
    expect(await reservationStatus(r.id)).toBe("refund_pending");
  });

  it("provider pending stays pending until the provider settles", async () => {
    const r = await seedReservation();
    const p = fakeProvider({ refund: () => ({ status: "pending", sandbox: false }) });
    const res = await refunds.requestPadDepositRefund(db, parent(r), p.deps);
    expect(res.outcome).toBe("refund_pending");
    expect(res.receipt?.operationStatus).toBe("pending");

    // Still pending at the provider: no change, no second refund.
    let rec = await refunds.reconcilePadDepositRefund(db, r.id, { id: "ops", role: "system" }, p.deps);
    expect(rec.outcome).toBe("refund_pending");
    p.ledger.get(`pad-refund:${r.code}`)!.status = "succeeded";
    rec = await refunds.reconcilePadDepositRefund(db, r.id, { id: "ops", role: "system" }, p.deps);
    expect(rec.outcome).toBe("refunded");
    expect(p.calls.refund).toBe(1);
  });

  it("an unavailable or unsupported lookup keeps the refund reconciling", async () => {
    const r = await seedReservation();
    const p = fakeProvider({
      refund: () => ({ status: "unknown", sandbox: false }),
      lookup: () => ({ status: "unsupported", sandbox: false, failureReason: "provider_lookup_unsupported" }),
    });
    await refunds.requestPadDepositRefund(db, parent(r), p.deps);
    const rec = await refunds.reconcilePadDepositRefund(db, r.id, { id: "ops", role: "system" }, p.deps);
    expect(rec.outcome).toBe("refund_reconciling");
    expect(rec.receipt?.failureReason).toBe("provider_lookup_unsupported");
    expect(p.calls.refund).toBe(1);
    expect(await reservationStatus(r.id)).toBe("refund_pending");
  });
});

/* ------------------------------------------------------------ identity + concurrency */

describe("one refund identity", () => {
  it("concurrent parent and operator requests pay once and share the refund id", async () => {
    const r = await seedReservation();
    const p = fakeProvider({ delayMs: 30 });
    const [a, b, c] = await Promise.all([
      refunds.requestPadDepositRefund(db, parent(r), p.deps),
      refunds.requestPadDepositRefund(db, operator(r), p.deps),
      refunds.requestPadDepositRefund(db, operator(r), p.deps),
    ]);
    expect(p.calls.refund).toBe(1);
    expect(p.ledger.size).toBe(1);
    const ids = new Set([a, b, c].map((x) => x.receipt?.refundId));
    expect(ids.size).toBe(1);
    expect([a, b, c].filter((x) => x.outcome === "refunded").length).toBeGreaterThanOrEqual(1);
    for (const x of [a, b, c]) expect(["refunded", "refund_pending", "not_refundable"]).toContain(x.outcome);
    expect(await reservationStatus(r.id)).toBe("refunded");
  });

  it("a parent cannot refund someone else's deposit and gets the same answer as a missing one", async () => {
    const r = await seedReservation();
    const p = fakeProvider();
    const foreign = await refunds.requestPadDepositRefund(db, { ...parent(r), ownerEmailNorm: "intruder@example.com" }, p.deps);
    const missing = await refunds.requestPadDepositRefund(db, { ...parent(r), reservationId: "does-not-exist" }, p.deps);
    expect(foreign).toEqual({ outcome: "not_found", receipt: null });
    expect(missing).toEqual(foreign);
    expect(p.calls.refund).toBe(0);
    expect(await reservationStatus(r.id)).toBe("held");
  });

  it("refund amount and currency come from the stored deposit", async () => {
    const r = await seedReservation({ amountCents: 12_345, currency: "USD" });
    const seen: number[] = [];
    const p = fakeProvider();
    const wrapped = {
      gatewayByName: () => ({
        refund: async (i: Parameters<ReturnType<typeof p.deps.gatewayByName>["refund"]>[0]) => {
          seen.push(i.amountCents);
          return p.deps.gatewayByName().refund(i);
        },
        lookupRefund: p.deps.gatewayByName().lookupRefund,
      }),
    };
    const res = await refunds.requestPadDepositRefund(db, operator(r), wrapped);
    expect(seen).toEqual([12_345]);
    expect(res.receipt?.amountCents).toBe(12_345);
  });
});

/* ------------------------------------------------------------ blocked refunds */

describe("missing or invalid payment reference", () => {
  it.each<[string, { gatewayRef?: string; gateway?: string }]>([
    ["empty reference", { gatewayRef: "" }],
    ["failed charge reference", { gatewayRef: "failed_abc123" }],
    ["unknown gateway", { gateway: "nonexistent" }],
  ])("blocks truthfully: %s", async (_label, over) => {
    const r = await seedReservation(over);
    const p = fakeProvider();
    const deps = over.gateway ? { gatewayByName: () => null } : p.deps;
    const res = await refunds.requestPadDepositRefund(db, operator(r), deps);
    expect(res.outcome).toBe("payment_reference_missing");
    expect(res.receipt?.state).toBe("held");
    expect(res.receipt?.refundId).toBeNull();
    expect(p.calls.refund).toBe(0);
    expect(await reservationStatus(r.id)).toBe("held");
    expect(await auditCount(r.id, "pad_deposit_refund_blocked")).toBe(1);
  });

  it("only held deposits are refundable", async () => {
    for (const status of ["created", "canceled", "refunded"]) {
      const r = await seedReservation({ status });
      const p = fakeProvider();
      const res = await refunds.requestPadDepositRefund(db, operator(r), p.deps);
      expect(res.outcome).toBe("not_refundable");
      expect(p.calls.refund).toBe(0);
    }
  });
});

/* ------------------------------------------------------------ crash windows */

describe("crash windows", () => {
  it("PSP success followed by a lost DB write reconciles once, from provider evidence", async () => {
    const r = await seedReservation();
    const p = fakeProvider();
    const claim = await refunds.claimPadDepositRefund(db, operator(r), p.deps);
    expect(claim.kind).toBe("claimed");
    if (claim.kind !== "claimed") return;
    // The provider refunds, then the process dies before applyPadRefundResult.
    await p.deps.gatewayByName().refund({
      gatewayRef: claim.refund.paymentRef,
      amountCents: claim.refund.amountCents,
      currency: claim.refund.currency,
      idempotencyKey: claim.refund.idempotencyKey,
    });
    expect(await reservationStatus(r.id)).toBe("refund_pending");
    expect((await refunds.requestPadDepositRefund(db, parent(r), p.deps)).outcome).toBe("refund_pending");

    const key = `pad-refund:${r.code}`;
    const sweep = await refunds.reconcileStalePadDepositRefunds(db, { minAgeMs: 0, limit: 200 }, p.deps);
    expect(sweep.refunded).toBeGreaterThanOrEqual(1);
    expect(await reservationStatus(r.id)).toBe("refunded");
    // Only the pre-crash call: reconciliation found the refund instead of re-sending.
    expect(p.refundCallsByKey.get(key)).toBe(1);
    expect([...p.ledger.values()].filter((e) => e.ref === r.gatewayRef)).toHaveLength(1);
    expect(await auditCount(r.id, "pad_deposit_refund")).toBe(1);

    // A second sweep leaves this reservation alone.
    await refunds.reconcileStalePadDepositRefunds(db, { minAgeMs: 0, limit: 200 }, p.deps);
    expect(p.refundCallsByKey.get(key)).toBe(1);
    expect(await auditCount(r.id, "pad_deposit_refund")).toBe(1);
  });

  it("a claim whose refund never reached the PSP is re-sent under the same key", async () => {
    const r = await seedReservation();
    const p = fakeProvider();
    const claim = await refunds.claimPadDepositRefund(db, parent(r), p.deps);
    expect(claim.kind).toBe("claimed");
    const rec = await refunds.reconcilePadDepositRefund(db, r.id, { id: "ops", role: "system" }, p.deps);
    expect(rec.outcome).toBe("refunded");
    expect([...p.ledger.keys()]).toEqual([`pad-refund:${r.code}`]);
    expect(p.calls.refund).toBe(1);
  });

  it("the sweep leaves fresh requests alone and duplicate reconcilers are leased out", async () => {
    const r = await seedReservation();
    const p = fakeProvider({ delayMs: 30 });
    const claim = await refunds.claimPadDepositRefund(db, parent(r), p.deps);
    expect(claim.kind).toBe("claimed");
    const fresh = await refunds.reconcileStalePadDepositRefunds(db, { minAgeMs: 60_000 }, p.deps);
    expect(fresh.examined).toBe(0);

    const [x, y] = await Promise.all([
      refunds.reconcilePadDepositRefund(db, r.id, { id: "pod-a", role: "system" }, p.deps),
      refunds.reconcilePadDepositRefund(db, r.id, { id: "pod-b", role: "system" }, p.deps),
    ]);
    expect([x.outcome, y.outcome].sort()).toEqual(["busy", "refunded"].sort());
    expect(p.calls.refund).toBe(1);
  });
});

/* ------------------------------------------------------------ webhook + reads */

describe("state parity", () => {
  it("a late payment webhook cannot overwrite a refund in flight", async () => {
    const r = await seedReservation();
    const p = fakeProvider({ refund: () => ({ status: "pending", sandbox: false }) });
    await refunds.requestPadDepositRefund(db, parent(r), p.deps);
    const { handlePadDepositWebhook } = await import("../services/marketing/pad-waitlist");
    const res = await handlePadDepositWebhook(db, "stripe", JSON.stringify({ gatewayRef: r.gatewayRef, status: "failed" }), "");
    expect(res.ok).toBe(true);
    expect(await reservationStatus(r.id)).toBe("refund_pending");
  });

  it("canceled, payment-pending, in-flight and unknown deposits survive the parent and admin reads", async () => {
    const owner = "parity-owner@example.com";
    const statuses = ["canceled", "created", "refund_pending", "mystery_state"];
    for (const status of statuses) await seedReservation({ status, email: owner, emailNorm: owner });
    const { listOwnPadDeposits } = await import("../services/marketing/pad-waitlist");
    const mine = await listOwnPadDeposits(db, owner);
    const states = mine.map((d) => d.state).sort();
    expect(states).toEqual(["canceled", "payment_pending", "refund_pending", "unknown"].sort());
    expect(mine.every((d) => d.refundable === false)).toBe(true);
  });
});

/* ------------------------------------------------------------ internal route */

describe("POST /api/internal/pad-deposits/:id/refund", () => {
  const call = (id: string, headers: Record<string, string>, body: unknown) =>
    new Request(`http://localhost/api/internal/pad-deposits/${id}/refund`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  // Built exactly as admin-svc's default transport builds them.
  let adminSvc: Record<string, string>;
  beforeAll(async () => {
    const { internalServiceHeaders } = await import("@aivo/security");
    adminSvc = internalServiceHeaders({ serviceName: "admin-svc", audience: "web-bff" });
  });
  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  it("answers only admin-svc with the right audience, and hides itself from everyone else", async () => {
    const r = await seedReservation({ gatewayRef: "sbx_stripe_internal" });
    const { POST } = await import("../../app/api/internal/pad-deposits/[id]/refund/route");
    const body = { actorId: "ops-1", actorRole: "platform_admin", reason: "SUP-2 duplicate deposit" };
    const rejected: Array<Record<string, string>> = [
      {},
      { ...adminSvc, "x-service-token": "wrong" },
      { ...adminSvc, "x-internal-service": "web-bff" },
      { ...adminSvc, "x-aivo-audience": "billing-svc" },
      { "x-service-token": adminSvc["x-service-token"], "x-internal-service": "admin-svc" },
    ];
    for (const headers of rejected) {
      const res = await POST(call(r.id, headers, body), params(r.id));
      expect(res.status).toBe(404);
    }
    expect(await reservationStatus(r.id)).toBe("held");

    const noReason = await POST(call(r.id, adminSvc, { ...body, reason: "" }), params(r.id));
    expect(noReason.status).toBe(400);

    // Real sandbox gateway seam (non-production, no PSP key).
    const ok = await POST(call(r.id, adminSvc, body), params(r.id));
    expect(ok.status).toBe(200);
    const json = (await ok.json()) as { outcome: string; receipt: { state: string; sandbox: boolean } };
    expect(json.outcome).toBe("refunded");
    expect(json.receipt.state).toBe("refunded");
    expect(json.receipt.sandbox).toBe(true);
    expect(ok.headers.get("cache-control")).toBe("no-store");

    const missing = await POST(call("nope", adminSvc, body), params("nope"));
    expect(missing.status).toBe(404);
  });

  it("keeps reconciliation behind the same service-token, caller and audience guard", async () => {
    const r = await seedReservation({ gatewayRef: "sbx_stripe_reconcile_auth" });
    const { POST } = await import("../../app/api/internal/pad-deposits/[id]/reconcile/route");
    const body = { actorId: "ops-1", actorRole: "platform_admin" };
    const rejected: Array<Record<string, string>> = [
      {},
      { ...adminSvc, "x-service-token": "wrong" },
      { ...adminSvc, "x-internal-service": "web-bff" },
      { ...adminSvc, "x-aivo-audience": "billing-svc" },
      { "x-service-token": adminSvc["x-service-token"], "x-internal-service": "admin-svc" },
    ];
    for (const headers of rejected) {
      const res = await POST(call(r.id, headers, body), params(r.id));
      expect(res.status).toBe(404);
    }
    expect(await reservationStatus(r.id)).toBe("held");
    const res = await POST(call(r.id, adminSvc, body), params(r.id));
    expect(res.status).toBe(200);
    expect((await res.json()).outcome).toBe("not_in_flight");
    expect(await reservationStatus(r.id)).toBe("held");
  });
});

/* ------------------------------------------------------------ historical audit */

describe("historical refunded rows", () => {
  it("are backfilled as unverified, audited read-only, and only confirmed evidence is recorded", async () => {
    const confirmed = await seedReservation({ status: "refunded", gatewayRef: "pi_hist_confirmed" });
    const missing = await seedReservation({ status: "refunded", gatewayRef: "pi_hist_missing" });
    const sandbox = await seedReservation({ status: "refunded", gatewayRef: "sbx_stripe_hist" });

    // Re-run the 0067 backfill statement (idempotent) against these rows.
    const migration = fs.readFileSync(
      path.join(process.cwd(), "src/server/db/migrations/0067_pad_deposit_refund_operations.sql"),
      "utf8",
    );
    const backfill = migration.split("--> statement-breakpoint").at(-1)!;
    await db.execute(sql.raw(backfill));
    await db.execute(sql.raw(backfill));

    const { listOwnPadDeposits } = await import("../services/marketing/pad-waitlist");
    const [view] = await listOwnPadDeposits(db, confirmed.email);
    expect(view.state).toBe("refund_unverified");

    const p = fakeProvider({
      lookup: () => ({ status: "not_found", sandbox: false }),
    });
    const lookupByRef = {
      gatewayByName: () => ({
        refund: p.deps.gatewayByName().refund,
        lookupRefund: async (i: { gatewayRef: string; idempotencyKey: string }): Promise<RefundLookupResult> =>
          i.gatewayRef === "pi_hist_confirmed"
            ? { status: "succeeded", providerRefundId: "re_hist_1", sandbox: false }
            : { status: "not_found", sandbox: false },
      }),
    };

    const report = await refunds.auditHistoricalPadRefunds(db, {}, lookupByRef);
    const byId = new Map(report.map((row) => [row.reservationId, row]));
    expect(byId.get(confirmed.id)?.finding).toBe("provider_confirmed");
    expect(byId.get(missing.id)?.finding).toBe("no_provider_refund");
    expect(byId.get(sandbox.id)?.finding).toBe("sandbox_reference");
    expect(report.every((row) => !row.evidenceRecorded)).toBe(true);

    const applied = await refunds.auditHistoricalPadRefunds(db, { apply: true }, lookupByRef);
    expect(applied.find((row) => row.reservationId === confirmed.id)?.evidenceRecorded).toBe(true);
    expect(applied.find((row) => row.reservationId === missing.id)?.evidenceRecorded).toBe(false);
    expect(p.calls.refund).toBe(0);

    const [after] = await listOwnPadDeposits(db, confirmed.email);
    expect(after.state).toBe("refunded");
    expect(after.refund?.providerRefundId).toBe("re_hist_1");
    const [stillMissing] = await listOwnPadDeposits(db, missing.email);
    expect(stillMissing.state).toBe("refund_unverified");
  });
});

/* ------------------------------------------------------------ parent route */

describe("POST /api/waitlist/reservations/:id/refund", () => {
  it("answers 202 with an unconfirmed receipt while the refund is in flight", async () => {
    const owner = "route-owner@example.com";
    const r = await seedReservation({ email: owner, emailNorm: owner });
    // Put the refund in flight first (provider pending), then call the route.
    const p = fakeProvider({ refund: () => ({ status: "pending", sandbox: false }) });
    await refunds.requestPadDepositRefund(db, parent(r), p.deps);

    const http = await import("../core/http");
    vi.spyOn(http, "authorize").mockResolvedValue({ actor: { id: "parent-9", role: "parent" } } as never);
    const session = await import("@/lib/auth/session");
    vi.spyOn(session, "getSession").mockResolvedValue({ email: owner } as never);
    const { POST } = await import("../../app/api/waitlist/reservations/[id]/refund/route");
    const res = await POST(new Request("http://localhost/x", { method: "POST" }), { params: Promise.resolve({ id: r.id }) });
    expect(res.status).toBe(202);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const body = (await res.json()) as { status: string; data: { refunded: boolean; receipt: { state: string } } };
    expect(body.status).toBe("success");
    expect(body.data.refunded).toBe(false);
    expect(body.data.receipt.state).toBe("refund_pending");
  });
});
