/**
 * C05 verification probe (round 12, verify-8) — the commit-time proposal cap
 * fence's "older pending row wins" ordering after fix round 8.
 *
 * Fix round 8 made EVERY older `pending` external row of the session/tool a
 * reservation and made "older" the row's FIRST minting (`created_at` is no
 * longer reset by a re-take). Two consequences the fence does not survive:
 *
 *  R2 a re-take from a NON-ambiguous `failed` row keeps first-minting
 *     priority although nothing ever went out under it. D1's proposal was
 *     settled `failed` with a definitive result (a validation error, a
 *     400/401/404/405, or a cap refusal — not `transport: true`), D1 crashed
 *     before its finalize; D2 (another receipt, same session) minted its
 *     proposal identity later and passed the fence (a non-ambiguous failed
 *     row never counts) — its POST is in flight (R2a) or landed with its
 *     completion lost (R2b). D1's retry re-requests: `beginEffect` re-takes
 *     the failed row (`retakenFrom: "failed"`), `created_at` stays the
 *     first minting, D2's pending row is the YOUNGER one and never counts —
 *     D1's POST goes out beside D2's: TWO durable proposals past a cap of
 *     one. Before fix round 8 the re-take reset `created_at`, so D2's row
 *     was the older reservation and D1 was refused. (R2c: the in-memory
 *     adapter's `ordinal` has had the same hole since fix round 4.)
 *
 *  R3 "older" is `created_at DEFAULT now()` = the minting transaction's
 *     START time, not the order in which rows become visible. `beginEffect`
 *     runs three statements (select, decision row FOR UPDATE, insert) in
 *     one transaction; a worker that stalls between them (a GC pause, a
 *     slow connection) commits a row whose `created_at` is EARLIER than a
 *     competitor's although the competitor's cap check already ran and saw
 *     nothing. The competitor passed (nothing visible); the stalled worker's
 *     fence then sees the competitor as the YOUNGER row and passes too.
 *     "Exactly one of two simultaneous callers is the older one" is true of
 *     the timestamps and false of what each fence saw. Real Postgres, the
 *     minting statement sequence in a held-open transaction.
 *
 * Assertions are policy-neutral: with the session at proposals = 0 and a
 * cap of 1, at most ONE proposal writer may run across the two identities.
 * Skipped without DATABASE_URL.
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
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
/** A definitive (non-ambiguous) failure the writer settles a row with. */
const DEFINITIVE_FAILURE = { error: 'type "nope" is not tutor-proposable; allowed: tutor_strategy_change, preferred_surface_change' };

const countsProposal = (tool: string, result: Record<string, unknown>): boolean =>
  !result.error && tool === TOOL && result.proposed === true;
const proposalCap = { counter: "proposals" as const, limit: PROPOSAL_CAP, refusal: PROPOSAL_REFUSAL, counts: countsProposal };

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe("C05 verify-12 probe — fence ordering: a re-take from a non-ambiguous failed row, and created_at (tx start) vs visibility", { skip: SKIP }, () => {
  before(async () => {
    const tables = await import("@aivo/db");
    const { db, teardown } = await tables.provisionTestDatabase();
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tables.tenants).values({ name: `c05v12-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "P", role: "PARENT", email: `c05v12-p-${stamp}@test.local` } as any)
      .returning();
    const [kid] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "K", role: "LEARNER", email: `c05v12-k-${stamp}@test.local` } as any)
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
        const decision = { kind: "deterministic" as const, action: null, effect: null, reason: "v12", rung: "full" as const, seq, latencyMs: 0 };
        return {
          state,
          decision,
          trace: {
            tenantId: ctx!.tenantId,
            sessionId,
            learnerId: ctx!.learnerId,
            tutorKey: "nova",
            seq,
            observationDigest: "v12",
            action: null,
            rationale: "",
            decision: "v12",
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
  async function durableProposals(sessionId: string): Promise<number> {
    const rows = (await ctx!.db
      .select()
      .from(ctx!.tables.tutorAgentEffects)
      .where(and(eq(ctx!.tables.tutorAgentEffects.sessionId, sessionId), eq(ctx!.tables.tutorAgentEffects.tool, TOOL)))) as Array<Record<string, unknown>>;
    // A `pending` row whose writer returned (completion lost) is durable at the service too.
    return rows.filter((r) => r.status === "done" && countsProposal(TOOL, (r.result as Record<string, unknown>) ?? {})).length;
  }

  /** D1 minted its proposal identity, the writer settled it with a
   *  DEFINITIVE failure (nothing went out), and D1 died before its finalize. */
  async function failDefinitivelyAndCrash(store: any, effectIdentityKey: any, sessionId: string, receipt: string) {
    const d1 = await store.claimDecision(claimInput(sessionId, receipt));
    assert.equal(d1.status, "claimed");
    if (d1.status !== "claimed") throw new Error("unreachable");
    const id1 = identityFor(sessionId, d1, receipt);
    const key1 = effectIdentityKey(id1);
    assert.deepEqual(await store.beginEffect(id1, key1, 30_000), { status: "new", retaken: false });
    const applied = await store.applyEffect(id1, key1, async () => DEFINITIVE_FAILURE, { external: true, cap: proposalCap });
    assert.deepEqual(applied, { status: "done", result: DEFINITIVE_FAILURE });
    const row = await effectRow(key1);
    assert.equal(row.status, "failed", "a definitive failure settles the row failed");
    assert.deepEqual(row.result, DEFINITIVE_FAILURE, "not ambiguous: no transport flag");
    await store.failDecision({ decisionId: d1.decisionId, claimToken: d1.claimToken, error: "synthetic crash before the finalize" });
    return { d1, id1, key1 };
  }

  it("R2a Postgres store: a re-take from a NON-ambiguous failed row keeps first-minting priority — D1's re-send goes out beside D2's in-flight proposal (two writers run past a cap of one)", async () => {
    const { db } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);
    const sessionId = await openSession();
    const R1 = randomUUID();
    const { d1, key1 } = await failDefinitivelyAndCrash(store, effectIdentityKey, sessionId, R1);

    // D2 (another receipt, same session) mints AFTER D1 and passes the
    // fence: a non-ambiguous failed row is not a reservation. Its POST is
    // in flight (the writer is parked on a gate).
    await new Promise((r) => setTimeout(r, 5));
    const R2 = randomUUID();
    const d2 = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d2.status, "claimed");
    if (d2.status !== "claimed") return;
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
    const d2Started = deferred();
    const d2Gate = deferred();
    let writerRuns = 0;
    const d2Apply = store.applyEffect(
      id2,
      key2,
      async () => {
        writerRuns += 1;
        d2Started.resolve();
        await d2Gate.promise;
        return { proposed: true, recommendation_id: "rec-2", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    await d2Started.promise;
    assert.equal((await effectRow(key2)).status, "pending", "D2's POST is in flight");

    // D1's retry recovers the claim and its model re-requests the proposal
    // (position 0 → the same identity): the failed row is re-taken.
    const retry = await store.claimDecision(claimInput(sessionId, R1));
    assert.equal(retry.status, "claimed");
    if (retry.status !== "claimed") return;
    assert.equal(retry.decisionId, d1.decisionId);
    assert.equal(retry.recovered, true);
    const id1b = identityFor(sessionId, retry, R1);
    assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "failed" });
    const d1Apply = await store.applyEffect(
      id1b,
      key1,
      async () => {
        writerRuns += 1;
        return { proposed: true, recommendation_id: "rec-1", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    d2Gate.resolve();
    const d2Result = await d2Apply;

    const shape = { d1Apply, d2Result, writerRuns, rows: [[0, (await effectRow(key1)).status], [0, (await effectRow(key2)).status]] };
    assert.ok(
      writerRuns <= PROPOSAL_CAP,
      `two proposal writers ran for one session with cap ${PROPOSAL_CAP} (D1's re-take of a row nothing ever went out under out-ranked D2's in-flight proposal): ${JSON.stringify(shape)}`,
    );
    assert.ok((await durableProposals(sessionId)) <= PROPOSAL_CAP, JSON.stringify(shape));
  });

  it("R2b Postgres store: the same with D2's proposal ABANDONED (landed, completion lost, decided without re-taking) — no timing window at all", async () => {
    const { db } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const sessionId = await openSession();
    const R1 = randomUUID();
    const R2 = randomUUID();
    let lostKey: string | null = null;
    const store = makePgAgentStore(db, {
      beforeEffectComplete: (k) => {
        if (k === lostKey) throw new Error("synthetic: ledger completion lost after the service answered 201");
      },
    });
    const { d1, key1 } = await failDefinitivelyAndCrash(store, effectIdentityKey, sessionId, R1);

    await new Promise((r) => setTimeout(r, 5));
    const d2 = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d2.status, "claimed");
    if (d2.status !== "claimed") return;
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
    lostKey = key2;
    let writerRuns = 0;
    const d2Result = await store.applyEffect(
      id2,
      key2,
      async () => {
        writerRuns += 1;
        return { proposed: true, recommendation_id: "rec-2", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    assert.equal(d2Result.status, "done", "the POST landed (rec-2 exists at the service)");
    assert.equal((await effectRow(key2)).status, "pending", "…and the ledger never learned");
    // D2's recovered holder decides without re-requesting (fix-8 (13a) shape).
    await store.failDecision({ decisionId: d2.decisionId, claimToken: d2.claimToken, error: "synthetic crash" });
    const d2Retry = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d2Retry.status, "claimed");
    if (d2Retry.status !== "claimed") return;
    assert.equal((await finalizeWith(store, sessionId, d2Retry, 0)).ok, true);

    // D1's retry re-requests: the failed row is re-taken with its FIRST
    // minting time, which is older than D2's abandoned (landed) row.
    const retry = await store.claimDecision(claimInput(sessionId, R1));
    assert.equal(retry.status, "claimed");
    if (retry.status !== "claimed") return;
    assert.equal(retry.decisionId, d1.decisionId);
    const id1b = identityFor(sessionId, retry, R1);
    assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "failed" });
    const d1Apply = await store.applyEffect(
      id1b,
      key1,
      async () => {
        writerRuns += 1;
        return { proposed: true, recommendation_id: "rec-1", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    const shape = { d1Apply, writerRuns, rows: [[0, (await effectRow(key1)).status], [0, (await effectRow(key2)).status]] };
    assert.ok(
      writerRuns <= PROPOSAL_CAP,
      `a second proposal went out beside D2's landed-but-abandoned one (cap ${PROPOSAL_CAP}): ${JSON.stringify(shape)}`,
    );
  });

  it("R2c in-memory adapter: the same hole (ordinal is never reset by a re-take from a non-ambiguous failed row)", async () => {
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
    const R1 = randomUUID();
    const d1 = await store.claimDecision(claimInput(sessionId, R1));
    assert.equal(d1.status, "claimed");
    if (d1.status !== "claimed") return;
    const id1 = identityFor(sessionId, d1, R1);
    const key1 = effectIdentityKey(id1);
    assert.deepEqual(await store.beginEffect(id1, key1, 30_000), { status: "new", retaken: false });
    assert.deepEqual(await store.applyEffect(id1, key1, async () => DEFINITIVE_FAILURE, { external: true, cap: proposalCap }), { status: "done", result: DEFINITIVE_FAILURE });
    await store.failDecision({ decisionId: d1.decisionId, claimToken: d1.claimToken, error: "synthetic crash" });

    const R2 = randomUUID();
    const d2 = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d2.status, "claimed");
    if (d2.status !== "claimed") return;
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
    const d2Started = deferred();
    const d2Gate = deferred();
    let writerRuns = 0;
    const d2Apply = store.applyEffect(
      id2,
      key2,
      async () => {
        writerRuns += 1;
        d2Started.resolve();
        await d2Gate.promise;
        return { proposed: true, recommendation_id: "rec-2", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    await d2Started.promise;

    clock.now += 1_000;
    const retry = await store.claimDecision(claimInput(sessionId, R1));
    assert.equal(retry.status, "claimed");
    if (retry.status !== "claimed") return;
    const id1b = identityFor(sessionId, retry, R1);
    assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "failed" });
    const d1Apply = await store.applyEffect(
      id1b,
      key1,
      async () => {
        writerRuns += 1;
        return { proposed: true, recommendation_id: "rec-1", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    d2Gate.resolve();
    await d2Apply;
    assert.ok(writerRuns <= PROPOSAL_CAP, `two proposal writers ran (cap ${PROPOSAL_CAP}): ${JSON.stringify({ d1Apply, writerRuns })}`);
  });

  it("R3 Postgres store: created_at is the minting transaction's START, not its visibility — a row committed AFTER the competitor's cap check but minted BEFORE it lets both proposals out", async () => {
    const { db, tables } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);
    const sessionId = await openSession();
    const R1 = randomUUID();
    const R2 = randomUUID();
    const d1 = await store.claimDecision(claimInput(sessionId, R1));
    const d2 = await store.claimDecision(claimInput(sessionId, R2));
    assert.equal(d1.status, "claimed");
    assert.equal(d2.status, "claimed");
    if (d1.status !== "claimed" || d2.status !== "claimed") return;
    const id1 = identityFor(sessionId, d1, R1);
    const key1 = effectIdentityKey(id1);
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);

    // D1's `beginEffect` — the same three statements the store runs, in one
    // transaction — stalls between its decision-row FOR UPDATE and its
    // INSERT (an event-loop pause between two round trips): created_at is
    // the transaction's START (`now()`), so the row it will insert is OLDER
    // than anything minted meanwhile, yet nothing of it is visible — and no
    // lock is held on the session row yet (the INSERT's FK check takes the
    // FOR KEY SHARE that would make a competitor's session FOR UPDATE wait;
    // a stall AFTER the INSERT is therefore covered, a stall BEFORE it is not).
    const stalled = deferred();
    const resumeGate = deferred();
    const d1Mint = db.transaction(async (tx: any) => {
      await tx.select().from(tables.tutorAgentEffects).where(eq(tables.tutorAgentEffects.effectKey, key1)).limit(1);
      const held = await tx
        .select({ id: tables.tutorAgentDecisions.id })
        .from(tables.tutorAgentDecisions)
        .where(
          and(
            eq(tables.tutorAgentDecisions.id, d1.decisionId),
            eq(tables.tutorAgentDecisions.claimToken, d1.claimToken),
            eq(tables.tutorAgentDecisions.status, "in_progress"),
          ),
        )
        .for("update");
      assert.equal(held.length, 1);
      stalled.resolve();
      await resumeGate.promise;
      const rows = await tx
        .insert(tables.tutorAgentEffects)
        .values({
          effectKey: key1,
          tenantId: ctx!.tenantId,
          learnerId: ctx!.learnerId,
          sessionId,
          attemptId: ctx!.lessonRunId,
          receiptEventId: R1,
          decisionId: d1.decisionId,
          claimToken: d1.claimToken,
          position: 0,
          tool: TOOL,
          status: "pending",
        })
        .onConflictDoNothing({ target: tables.tutorAgentEffects.effectKey })
        .returning({ id: tables.tutorAgentEffects.id });
      assert.equal(rows.length, 1);
    });
    await stalled.promise;

    // D2 mints later (younger created_at) and runs its fence: D1's row is
    // not visible → nothing counts → D2's POST goes out (parked in flight).
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
    const d2Started = deferred();
    const d2Gate = deferred();
    let writerRuns = 0;
    const d2Apply = store.applyEffect(
      id2,
      key2,
      async () => {
        writerRuns += 1;
        d2Started.resolve();
        await d2Gate.promise;
        return { proposed: true, recommendation_id: "rec-2", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    await d2Started.promise;

    // D1 resumes: INSERT and COMMIT — its row is now visible with the OLDER
    // created_at (the transaction's start, before D2's minting).
    resumeGate.resolve();
    await d1Mint;
    const row1 = await effectRow(key1);
    const row2 = await effectRow(key2);
    assert.equal(row1.status, "pending");
    assert.ok((row1.createdAt as Date).getTime() < (row2.createdAt as Date).getTime(), "D1's row is the older one by created_at");

    // D1's fence (the real store): D2's in-flight row is the YOUNGER one and
    // never counts against the older — D1's POST goes out too.
    const d1Apply = await store.applyEffect(
      id1,
      key1,
      async () => {
        writerRuns += 1;
        return { proposed: true, recommendation_id: "rec-1", status: "PENDING" };
      },
      { external: true, cap: proposalCap },
    );
    d2Gate.resolve();
    const d2Result = await d2Apply;
    const shape = { d1Apply, d2Result, writerRuns, createdAt: [row1.createdAt, row2.createdAt] };
    assert.ok(
      writerRuns <= PROPOSAL_CAP,
      `both simultaneous proposals went out past a cap of ${PROPOSAL_CAP} — each fence judged the other the younger row or saw nothing: ${JSON.stringify(shape)}`,
    );
  });
});
