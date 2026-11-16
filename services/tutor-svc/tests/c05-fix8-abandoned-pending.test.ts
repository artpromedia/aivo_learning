/**
 * C05 fix round 8 (verify-7 F1) — an ABANDONED `pending` external effect row
 * reserves the session's proposal slot at the commit-time cap fence.
 *
 * A `pending` row of an EXTERNAL effect (a proposal POST) whose decision was
 * since decided — or failed and never retried — without re-taking it is the
 * completion-lost shape: the POST may have LANDED (the writer returned 201
 * and the fenced ledger completion was lost to the same pod kill that
 * skipped the finalize), and a receipt-bound identity is never re-taken by
 * a later decision. Fix round 5 already reserves the sibling shape (a
 * `failed` row whose POST THREW, `transport: true`) "whatever its age and
 * whether its decision was since decided"; before fix round 8 the fence
 * skipped the pending sibling once its decision was decided (verify-7 F1,
 * probe R1: two durable proposals past a cap of one, counter 1).
 *
 * The rule now (Postgres `capCountLocked` and the in-memory mirror): every
 * OLDER pending external row of the same session/tool is a reservation,
 * whatever its decision's status and its age — a live competitor (ledger
 * order picks exactly one of two simultaneous callers) or an abandoned row.
 * "Older" is the row's FIRST minting: a re-take no longer resets
 * `created_at` (the in-memory `ordinal` never did), so a re-taken —
 * possibly landed — identity keeps its priority over a competitor minted
 * after it, and the competitor is the one refused.
 *
 *  (13a) Postgres store: a pending proposal row abandoned under a DECIDED
 *        decision (the recovered holder finalized without re-taking it)
 *        refuses a later decision's proposal at the fence (`cap_reached`,
 *        the writer never runs, the refused row is settled `failed` with the
 *        refusal, the abandoned row stays `pending`).
 *  (13b) Postgres store: a pending row of a FAILED decision that was never
 *        retried, older than the lease, reserves the slot too (before: the
 *        lease-window rule dropped it after 30 s).
 *  (13c) Postgres store: first-minting priority under an interleaved
 *        re-take — D1's row minted, D1 crashed; D2's row minted (younger);
 *        D1 recovered and re-took its row (`retakenFrom: "pending"`,
 *        `created_at` unchanged): D2's proposal is refused, D1's re-send
 *        proceeds (the younger competitor never counts against the older).
 *  (13d) in-memory adapter: the same contract for (13a) and (13c).
 *
 * Real Postgres at the store layer (the mounted-route shape is the
 * verifier's probe `c05-probe-verify11-abandoned-pending.test.ts` R1).
 * Skipped without DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

let ctx: {
  db: any;
  tables: any;
  teardown: () => Promise<void>;
  tenantId: string;
  learnerId: string;
  lessonRunId: string;
} | null = null;

const PROPOSAL_CAP = 1;
const PROPOSAL_REFUSAL = `proposal cap reached (${PROPOSAL_CAP}/session)`;
const TOOL = "propose_recommendation";

/** The orchestrator's countsAsWrite rule for proposals, restated. */
const countsProposal = (tool: string, result: Record<string, unknown>): boolean =>
  !result.error && tool === TOOL && result.proposed === true;
const proposalCap = { counter: "proposals" as const, limit: PROPOSAL_CAP, refusal: PROPOSAL_REFUSAL, counts: countsProposal };

describe("C05 fix round 8 — an abandoned pending external row reserves the proposal slot; reservation priority is the row's first minting (real Postgres, store layer)", { skip: SKIP }, () => {
  before(async () => {
    const tables = await import("@aivo/db");
    const { db, teardown } = await tables.provisionTestDatabase();
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tables.tenants).values({ name: `c05f8-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "P", role: "PARENT", email: `c05f8-p-${stamp}@test.local` } as any)
      .returning();
    const [kid] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "K", role: "LEARNER", email: `c05f8-k-${stamp}@test.local` } as any)
      .returning();
    const [l] = await db
      .insert(tables.learners)
      .values({ tenantId: t.id, userId: kid.id, parentId: parent.id, name: "K" } as any)
      .returning();
    ctx = { db, tables, teardown, tenantId: t.id, learnerId: l.id, lessonRunId: randomUUID() };
  });
  after(async () => {
    if (ctx) await ctx.teardown();
    ctx = null;
  });

  /** A fresh agent session at proposals = 0 (one slot). */
  async function openSession(): Promise<string> {
    const { initialAgentState } = await import("../src/agent/orchestrator.js");
    const initial = initialAgentState({
      tutorKey: "nova",
      negotiatedLevel: "STANDARD",
      deliveryLevel: "3",
      lessonRunId: ctx!.lessonRunId,
      aiPersonalizationConsent: true,
    });
    const [s] = await ctx!.db
      .insert(ctx!.tables.tutorSessions)
      .values({
        tenantId: ctx!.tenantId,
        learnerId: ctx!.learnerId,
        tutorSku: "ADDON_TUTOR_MATH",
        tutorName: "Nova",
        sessionType: "agent_lesson",
        functioningLevel: "STANDARD",
        brainContext: {},
        messages: [],
        agentState: { ...initial, writes: { evidence: 0, proposals: 0, memories: 0 } },
      } as any)
      .returning();
    return s.id as string;
  }

  function claimInput(sessionId: string, receiptEventId: string) {
    return {
      tenantId: ctx!.tenantId,
      learnerId: ctx!.learnerId,
      sessionId,
      attemptId: ctx!.lessonRunId,
      receiptSource: "lesson_shell_step" as const,
      receiptEventId,
      leaseMs: 30_000,
    };
  }

  function identityFor(sessionId: string, claim: { decisionId: string; claimToken: string }, receiptEventId: string, position = 0) {
    return {
      tenantId: ctx!.tenantId,
      learnerId: ctx!.learnerId,
      sessionId,
      attemptId: ctx!.lessonRunId,
      receiptEventId,
      decisionId: claim.decisionId,
      claimToken: claim.claimToken,
      position,
      tool: TOOL,
    };
  }

  /** A finalize whose merge adds the given proposal delta (what the
   *  orchestrator's delta merge does) — the recovered holder deciding
   *  WITHOUT re-taking the interrupted row merges 0. */
  async function finalizeWith(store: any, sessionId: string, claim: { decisionId: string; claimToken: string }, proposals: number) {
    const { initialAgentState } = await import("../src/agent/orchestrator.js");
    return store.finalizeDecision({
      sessionId,
      decisionId: claim.decisionId,
      claimToken: claim.claimToken,
      merge: (current: any) => {
        const seq = (current?.seq ?? 0) + 1;
        const base = {
          ...initialAgentState({
            tutorKey: "nova",
            negotiatedLevel: "STANDARD",
            deliveryLevel: "3",
            lessonRunId: ctx!.lessonRunId,
            aiPersonalizationConsent: true,
          }),
          ...(current ?? {}),
        };
        const state = {
          ...base,
          seq,
          writes: {
            evidence: base.writes?.evidence ?? 0,
            proposals: (base.writes?.proposals ?? 0) + proposals,
            memories: base.writes?.memories ?? 0,
          },
        };
        const decision = { kind: "deterministic" as const, action: null, effect: null, reason: "fix8", rung: "full" as const, seq, latencyMs: 0 };
        return {
          state,
          decision,
          trace: {
            tenantId: ctx!.tenantId,
            sessionId,
            learnerId: ctx!.learnerId,
            tutorKey: "nova",
            seq,
            observationDigest: "fix8",
            action: null,
            rationale: "",
            decision: "fix8",
            rung: "full",
            latencyMs: 0,
          },
        };
      },
    });
  }

  async function effectRow(key: string): Promise<Record<string, unknown>> {
    const [row] = await ctx!.db.select().from(ctx!.tables.tutorAgentEffects).where(eq(ctx!.tables.tutorAgentEffects.effectKey, key));
    return row;
  }
  async function decisionStatus(decisionId: string): Promise<string> {
    const [row] = await ctx!.db.select().from(ctx!.tables.tutorAgentDecisions).where(eq(ctx!.tables.tutorAgentDecisions.id, decisionId));
    return String(row.status);
  }
  async function writes(sessionId: string): Promise<{ proposals: number }> {
    const [row] = await ctx!.db.select().from(ctx!.tables.tutorSessions).where(eq(ctx!.tables.tutorSessions.id, sessionId));
    return (row.agentState as any).writes;
  }

  /** The abandoned-row shape at the store layer: D1 minted its proposal
   *  identity, the POST landed, the completion was lost and the worker
   *  died (`failDecision` — the row stays `pending`). */
  async function abandonAfterLanding(store: any, effectIdentityKey: any, sessionId: string, receipt: string) {
    const d1 = await store.claimDecision(claimInput(sessionId, receipt));
    assert.equal(d1.status, "claimed");
    if (d1.status !== "claimed") throw new Error("unreachable");
    const id1 = identityFor(sessionId, d1, receipt);
    const key1 = effectIdentityKey(id1);
    assert.deepEqual(await store.beginEffect(id1, key1, 30_000), { status: "new", retaken: false });
    // The POST landed (rec-1 exists at the service); the ledger never learned.
    await store.failDecision({ decisionId: d1.decisionId, claimToken: d1.claimToken, error: "synthetic crash after the POST" });
    assert.equal((await effectRow(key1)).status, "pending", "the row is pending under the crashed claim");
    assert.equal(await decisionStatus(d1.decisionId), "failed");
    return { d1, id1, key1 };
  }

  it("(13a) Postgres store: a pending proposal row abandoned under a DECIDED decision (recovered holder finalized without re-taking it) refuses a later decision's proposal at the fence — no writer run, no second durable proposal", async () => {
    const { db } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);
    const sessionId = await openSession();
    const R1 = randomUUID();
    const { d1, key1 } = await abandonAfterLanding(store, effectIdentityKey, sessionId, R1);

    // The retry recovers the claim, reads the interrupted row, and decides
    // WITHOUT re-requesting it (merges 0 — nothing was confirmed to it).
    const retry = await store.claimDecision(claimInput(sessionId, R1));
    assert.equal(retry.status, "claimed");
    if (retry.status !== "claimed") return;
    assert.equal(retry.decisionId, d1.decisionId, "same decision id");
    assert.equal(retry.recovered, true);
    assert.deepEqual(
      (await store.listDecisionEffects(retry.decisionId)).map((e: any) => [e.position, e.status]),
      [[0, "pending"]],
      "the retry is handed the interrupted row",
    );
    const fin = await finalizeWith(store, sessionId, retry, 0);
    assert.equal(fin.ok, true, JSON.stringify(fin));
    assert.equal(await decisionStatus(d1.decisionId), "decided");
    assert.equal((await effectRow(key1)).status, "pending", "abandoned: pending under a decided decision");
    assert.equal((await writes(sessionId)).proposals, 0, "under-shoot: nothing counted for the unconfirmed proposal");

    // A later decision of the same session proposes ANOTHER type: the
    // commit-time fence must reserve the abandoned row (it may have landed).
    const R2 = randomUUID();
    const d2 = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d2.status, "claimed");
    if (d2.status !== "claimed") return;
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
    let writerRuns = 0;
    const applied = await store.applyEffect(
      id2,
      key2,
      async () => {
        writerRuns += 1;
        return { proposed: true, recommendation_id: "rec-2", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    assert.deepEqual(applied, { status: "cap_reached", count: 1 }, "the abandoned row is the one reservation the cap of one allows");
    assert.equal(writerRuns, 0, "the writer never ran — no POST, no second durable proposal");
    const refused = await effectRow(key2);
    assert.equal(refused.status, "failed");
    assert.deepEqual(refused.result, { error: PROPOSAL_REFUSAL }, "the refused row carries the refusal");
    assert.equal((await effectRow(key1)).status, "pending", "the abandoned row is untouched");

    // Deciding d2 with nothing filed keeps the counter at 0 — never a phantom.
    const fin2 = await finalizeWith(store, sessionId, d2, 0);
    assert.equal(fin2.ok, true);
    assert.equal((await writes(sessionId)).proposals, 0);
  });

  it("(13b) Postgres store: a pending row of a FAILED decision that was never retried, older than the lease, reserves the slot too (the lease-window rule no longer drops it)", async () => {
    const { db, tables } = ctx!;
    const { makePgAgentStore, effectIdentityKey, DEFAULT_DECISION_LEASE_MS } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);
    const sessionId = await openSession();
    const R1 = randomUUID();
    const { key1 } = await abandonAfterLanding(store, effectIdentityKey, sessionId, R1);
    // Nobody retried the receipt; well past the lease.
    await db
      .update(tables.tutorAgentEffects)
      .set({ createdAt: new Date(Date.now() - DEFAULT_DECISION_LEASE_MS - 5 * 60_000) })
      .where(eq(tables.tutorAgentEffects.effectKey, key1));

    const R2 = randomUUID();
    const d2 = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d2.status, "claimed");
    if (d2.status !== "claimed") return;
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
    let writerRuns = 0;
    const applied = await store.applyEffect(
      id2,
      key2,
      async () => {
        writerRuns += 1;
        return { proposed: true, recommendation_id: "rec-2", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    assert.deepEqual(applied, { status: "cap_reached", count: 1 });
    assert.equal(writerRuns, 0, "no POST beside a possibly-landed abandoned row, however old");
    assert.equal((await effectRow(key1)).status, "pending");
  });

  it("(13c) Postgres store: reservation priority is the row's FIRST minting — a re-take keeps created_at, so the crashed-and-recovered identity beats a competitor minted after it (the competitor is refused, the re-send proceeds)", async () => {
    const { db } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);
    const sessionId = await openSession();
    const R1 = randomUUID();
    const { d1, key1 } = await abandonAfterLanding(store, effectIdentityKey, sessionId, R1);
    const mintedAt = (await effectRow(key1)).createdAt as Date;

    // A different receipt's decision mints its proposal identity AFTER D1's
    // (the interleaving verify-7 §4 fix (a) alone would have inverted: the
    // re-take below used to reset created_at, making D1's row the younger).
    await new Promise((r) => setTimeout(r, 5));
    const R2 = randomUUID();
    const d2 = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d2.status, "claimed");
    if (d2.status !== "claimed") return;
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });

    // D1 is recovered and its model re-requests the interrupted proposal:
    // the pending row is re-taken under the new claim.
    const retry = await store.claimDecision(claimInput(sessionId, R1));
    assert.equal(retry.status, "claimed");
    if (retry.status !== "claimed") return;
    assert.equal(retry.decisionId, d1.decisionId);
    const id1b = identityFor(sessionId, retry, R1);
    assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
    const afterRetake = await effectRow(key1);
    assert.equal(afterRetake.status, "pending");
    assert.equal(afterRetake.claimToken, retry.claimToken, "re-taken under the recovered claim");
    assert.equal((afterRetake.createdAt as Date).getTime(), mintedAt.getTime(), "created_at is the FIRST minting — a re-take does not reset it");

    // D2's proposal (the younger reservation) is refused at the fence.
    let d2Runs = 0;
    const appliedD2 = await store.applyEffect(
      id2,
      key2,
      async () => {
        d2Runs += 1;
        return { proposed: true, recommendation_id: "rec-2", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    assert.deepEqual(appliedD2, { status: "cap_reached", count: 1 }, "the older (re-taken, possibly landed) identity holds the slot");
    assert.equal(d2Runs, 0);

    // D1's re-send proceeds: the younger competitor never counts against
    // the older, so the same key goes out once and resolves (the service's
    // 200 replay of the record it already holds).
    let d1Runs = 0;
    const appliedD1 = await store.applyEffect(
      id1b,
      key1,
      async () => {
        d1Runs += 1;
        return { proposed: true, recommendation_id: "rec-1", status: "PENDING", idempotent_replay: true };
      },
      { external: true, cap: proposalCap },
    );
    assert.equal(appliedD1.status, "done", JSON.stringify(appliedD1));
    assert.equal(d1Runs, 1, "the re-taken identity was re-sent exactly once");
    assert.equal((await effectRow(key1)).status, "done");
    assert.equal((await effectRow(key2)).status, "failed");

    // Both decide: exactly one proposal counted, exactly one durable.
    const fin1 = await finalizeWith(store, sessionId, retry, 1);
    assert.equal(fin1.ok, true, JSON.stringify(fin1));
    const fin2 = await finalizeWith(store, sessionId, d2, 0);
    assert.equal(fin2.ok, true, JSON.stringify(fin2));
    assert.equal((await writes(sessionId)).proposals, 1);
  });

  it("(13d) in-memory adapter: the same contract — an abandoned pending row under a decided decision reserves the slot, and the first-minted identity keeps its priority over a later competitor across a re-take", async () => {
    const { memoryDecisionStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const { initialAgentState } = await import("../src/agent/orchestrator.js");
    const sessionId = randomUUID();
    const sessions = new Map<string, any>();
    sessions.set(sessionId, {
      id: sessionId,
      tenantId: ctx!.tenantId,
      learnerId: ctx!.learnerId,
      tutorSku: "ADDON_TUTOR_MATH",
      sessionType: "agent_lesson",
      functioningLevel: "STANDARD",
      brainContext: {},
      agentState: {
        ...initialAgentState({ tutorKey: "nova", negotiatedLevel: "STANDARD", deliveryLevel: "3", lessonRunId: ctx!.lessonRunId }),
        writes: { evidence: 0, proposals: 0, memories: 0 },
      },
      completedAt: null,
    });
    const clock = { now: 1_000_000_000 };
    const store = memoryDecisionStore(
      {
        async loadSession(id: string) {
          const row = sessions.get(id);
          return row ? { ...row, agentState: structuredClone(row.agentState) } : null;
        },
        async saveAgentState(id: string, state: any) {
          const row = sessions.get(id);
          if (row) row.agentState = structuredClone(state);
        },
        async insertTrace() {},
      } as any,
      { now: () => clock.now },
    );
    const finalize = (claim: { decisionId: string; claimToken: string }, proposals: number) =>
      store.finalizeDecision({
        sessionId,
        decisionId: claim.decisionId,
        claimToken: claim.claimToken,
        merge: (current: any) => {
          const seq = (current?.seq ?? 0) + 1;
          const state = { ...current, seq, writes: { ...current.writes, proposals: current.writes.proposals + proposals } };
          const decision = { kind: "deterministic" as const, action: null, effect: null, reason: "fix8", rung: "full" as const, seq, latencyMs: 0 };
          return {
            state,
            decision,
            trace: {
              tenantId: ctx!.tenantId,
              sessionId,
              learnerId: ctx!.learnerId,
              tutorKey: "nova",
              seq,
              observationDigest: "fix8",
              action: null,
              rationale: "",
              decision: "fix8",
              rung: "full",
              latencyMs: 0,
            },
          };
        },
      });
    const runCounting = (runs: { n: number }, result: Record<string, unknown>) => async () => {
      runs.n += 1;
      return result;
    };

    // (13a) shape: abandoned under a decided decision.
    const R1 = randomUUID();
    const d1 = await store.claimDecision(claimInput(sessionId, R1));
    assert.equal(d1.status, "claimed");
    if (d1.status !== "claimed") return;
    const id1 = identityFor(sessionId, d1, R1);
    const key1 = effectIdentityKey(id1);
    assert.deepEqual(await store.beginEffect(id1, key1, 30_000), { status: "new", retaken: false });
    await store.failDecision({ decisionId: d1.decisionId, claimToken: d1.claimToken, error: "synthetic crash after the POST" });
    const retry = await store.claimDecision(claimInput(sessionId, R1));
    assert.equal(retry.status, "claimed");
    if (retry.status !== "claimed") return;
    assert.equal((await finalize(retry, 0)).ok, true);
    assert.deepEqual((await store.listDecisionEffects(d1.decisionId)).map((e: any) => [e.position, e.status]), [[0, "pending"]]);

    const R2 = randomUUID();
    const d2 = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d2.status, "claimed");
    if (d2.status !== "claimed") return;
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
    const runs2 = { n: 0 };
    assert.deepEqual(
      await store.applyEffect(id2, key2, runCounting(runs2, { proposed: true, recommendation_id: "rec-2", status: "PENDING" }), { external: true, cap: proposalCap }),
      { status: "cap_reached", count: 1 },
    );
    assert.equal(runs2.n, 0, "no writer run beside the abandoned row");
    assert.equal((await finalize(d2, 0)).ok, true);

    // (13c) shape on a fresh session: first-minted identity wins across a re-take.
    const sessionB = randomUUID();
    sessions.set(sessionB, { ...sessions.get(sessionId), id: sessionB, agentState: { ...sessions.get(sessionId).agentState, seq: 0, writes: { evidence: 0, proposals: 0, memories: 0 } } });
    const RB1 = randomUUID();
    const b1 = await store.claimDecision({ ...claimInput(sessionB, RB1), sessionId: sessionB });
    assert.equal(b1.status, "claimed");
    if (b1.status !== "claimed") return;
    const idB1 = { ...identityFor(sessionB, b1, RB1), sessionId: sessionB };
    const keyB1 = effectIdentityKey(idB1);
    assert.deepEqual(await store.beginEffect(idB1, keyB1, 30_000), { status: "new", retaken: false });
    await store.failDecision({ decisionId: b1.decisionId, claimToken: b1.claimToken, error: "synthetic crash after the POST" });
    const RB2 = randomUUID();
    const b2 = await store.claimDecision({ ...claimInput(sessionB, RB2), sessionId: sessionB });
    assert.equal(b2.status, "claimed");
    if (b2.status !== "claimed") return;
    const idB2 = { ...identityFor(sessionB, b2, RB2), sessionId: sessionB };
    const keyB2 = effectIdentityKey(idB2);
    assert.deepEqual(await store.beginEffect(idB2, keyB2, 30_000), { status: "new", retaken: false });
    clock.now += 1_000;
    const b1Retry = await store.claimDecision({ ...claimInput(sessionB, RB1), sessionId: sessionB });
    assert.equal(b1Retry.status, "claimed");
    if (b1Retry.status !== "claimed") return;
    const idB1b = { ...identityFor(sessionB, b1Retry, RB1), sessionId: sessionB };
    assert.deepEqual(await store.beginEffect(idB1b, keyB1, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
    const runsB2 = { n: 0 };
    assert.deepEqual(
      await store.applyEffect(idB2, keyB2, runCounting(runsB2, { proposed: true, recommendation_id: "rec-x", status: "PENDING" }), { external: true, cap: proposalCap }),
      { status: "cap_reached", count: 1 },
      "the younger competitor is refused",
    );
    assert.equal(runsB2.n, 0);
    const runsB1 = { n: 0 };
    const appliedB1 = await store.applyEffect(
      idB1b,
      keyB1,
      runCounting(runsB1, { proposed: true, recommendation_id: "rec-1", status: "PENDING", idempotent_replay: true }),
      { external: true, cap: proposalCap },
    );
    assert.equal(appliedB1.status, "done", JSON.stringify(appliedB1));
    assert.equal(runsB1.n, 1, "the first-minted identity's re-send proceeds once");
  });
});
