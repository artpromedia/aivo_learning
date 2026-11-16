/**
 * C05 fix round 9 (verify-8 F1 + F2) — the commit-time proposal cap fence
 * reserves by the CALLER's own origin, not by `created_at` alone.
 *
 * Fix round 8 made "the older pending row wins" the rule for two outbound
 * rows of one session/tool, "older" being the row's first minting. Verify-8
 * showed two ways a second proposal still got out past a cap of one:
 *   F1 a re-take from a NON-ambiguous `failed` row (a validation error, a
 *      definitive 4xx, a cap refusal — nothing ever went out under it)
 *      inherited first-minting priority over a younger competitor that had
 *      rightly passed the fence while the row was failed;
 *   F2 `created_at DEFAULT now()` is the minting transaction's START, so a
 *      worker stalled inside `beginEffect` before its INSERT committed a row
 *      OLDER than a competitor whose fence had already run and seen nothing.
 *
 * The rule now (Postgres `capCountLocked` and the in-memory mirror), for an
 * external effect's `pending` rows of the same session/tool:
 *   - a caller whose own row provably sent nothing yet — freshly minted, or
 *     re-taken from a definitive failure (`possibly_landed = false`, decided
 *     at the re-take under the decision row lock, migration 0294) — counts
 *     EVERY other pending row whatever its `created_at`. Cap transactions
 *     serialize on the session row lock and a refused caller settles its own
 *     row under that lock, so of two simultaneous fresh callers the first
 *     fence to run is refused and the second passes — never both, never
 *     neither, whatever the timestamps say;
 *   - a caller re-taking a `pending` row or an ambiguous transport failure
 *     (`possibly_landed = true`: its earlier attempt may have landed) keeps
 *     the fix-8 first-minting priority over YOUNGER pending rows (which can
 *     only be pre-fence competitors, refused by this row when their turn
 *     comes), so its re-send goes out once and resolves by key replay.
 *   - a possibly-landed re-take the fence DOES refuse never sent (its earlier
 *     holder died before its own fence); it is settled with the plain
 *     refusal — marking it ambiguous would make it and the older reservation
 *     that refused it refuse each other for the session's lifetime.
 *
 *  (14a) Postgres: two fresh callers, both minted before either fence —
 *        exactly one passes in EITHER fence order (older first: the older is
 *        refused; younger first: the younger is refused), the counter ends
 *        at exactly the cap.
 *  (14b) Postgres: `possibly_landed` is recorded at the re-take: fresh false,
 *        from pending true, from an ambiguous failure true, from a definitive
 *        failure false, from a cap refusal false.
 *  (14c) Postgres: a possibly-landed re-take (landed, completion lost) whose
 *        fence runs BEFORE the younger pre-fence competitor's passes (the
 *        origin flag is load-bearing here — a "count everything" rule would
 *        refuse both), the competitor is then refused, counter 1.
 *  (14d) Postgres: a refused possibly-landed re-take (its holder died before
 *        its fence; refused by an older landed-abandoned row) is settled
 *        plainly and does not wedge the older row's re-send: the older
 *        identity is re-taken and re-sent exactly once, counter 1.
 *  (14e) in-memory adapter: (14a) both orders, (14c) and (14d).
 *
 * The verifier's own acceptance probe (R2a/R2b/R2c/R3, kept verbatim) is
 * `c05-probe-verify12-fence-order.test.ts`. Skipped without DATABASE_URL.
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
const DEFINITIVE_FAILURE = { error: 'type "nope" is not tutor-proposable; allowed: tutor_strategy_change, preferred_surface_change' };
const AMBIGUOUS_FAILURE = { error: "This operation was aborted", transport: true };
const LANDED = (id: string) => ({ proposed: true, recommendation_id: id, status: "PENDING" });
const REPLAYED = (id: string) => ({ ...LANDED(id), idempotent_replay: true });

const countsProposal = (tool: string, result: Record<string, unknown>): boolean =>
  !result.error && tool === TOOL && result.proposed === true;
const proposalCap = { counter: "proposals" as const, limit: PROPOSAL_CAP, refusal: PROPOSAL_REFUSAL, counts: countsProposal };

type Claim = { decisionId: string; claimToken: string };

describe("C05 fix round 9 — the cap fence reserves by the caller's origin: a fresh (or definitively-failed) row counts every other pending row; only a possibly-landed re-take keeps first-minting priority", { skip: SKIP }, () => {
  before(async () => {
    const tables = await import("@aivo/db");
    const { db, teardown } = await tables.provisionTestDatabase();
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tables.tenants).values({ name: `c05f9-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "P", role: "PARENT", email: `c05f9-p-${stamp}@test.local` } as any)
      .returning();
    const [kid] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "K", role: "LEARNER", email: `c05f9-k-${stamp}@test.local` } as any)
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

  function identityFor(sessionId: string, claim: Claim, receiptEventId: string, position = 0) {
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

  async function claim(store: any, sessionId: string, receipt: string): Promise<Claim & { recovered: boolean }> {
    const c = await store.claimDecision(claimInput(sessionId, receipt));
    assert.equal(c.status, "claimed", JSON.stringify(c));
    if (c.status !== "claimed") throw new Error("unreachable");
    return c;
  }

  async function finalizeWith(store: any, sessionId: string, c: Claim, proposals: number) {
    const { initialAgentState } = await import("../src/agent/orchestrator.js");
    return store.finalizeDecision({
      sessionId,
      decisionId: c.decisionId,
      claimToken: c.claimToken,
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
        const decision = { kind: "deterministic" as const, action: null, effect: null, reason: "fix9", rung: "full" as const, seq, latencyMs: 0 };
        return {
          state,
          decision,
          trace: {
            tenantId: ctx!.tenantId,
            sessionId,
            learnerId: ctx!.learnerId,
            tutorKey: "nova",
            seq,
            observationDigest: "fix9",
            action: null,
            rationale: "",
            decision: "fix9",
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
  async function writes(sessionId: string): Promise<{ proposals: number }> {
    const [s] = await ctx!.db.select().from(ctx!.tables.tutorSessions).where(eq(ctx!.tables.tutorSessions.id, sessionId));
    return (s.agentState as { writes: { proposals: number } }).writes;
  }
  async function durableProposals(sessionId: string): Promise<number> {
    const rows = (await ctx!.db
      .select()
      .from(ctx!.tables.tutorAgentEffects)
      .where(and(eq(ctx!.tables.tutorAgentEffects.sessionId, sessionId), eq(ctx!.tables.tutorAgentEffects.tool, TOOL)))) as Array<Record<string, unknown>>;
    return rows.filter((r) => r.status === "done" && countsProposal(TOOL, (r.result as Record<string, unknown>) ?? {})).length;
  }
  const counting = (runs: { n: number }, result: Record<string, unknown>) => async () => {
    runs.n += 1;
    return result;
  };

  /** Two fresh identities of different receipts, both minted before either
   *  fence runs; `firstFence` says whose cap check goes first. Exactly one
   *  writer may run, whichever the order. */
  async function twoFreshCallers(store: any, effectIdentityKey: any, firstFence: "older" | "younger") {
    const sessionId = await openSession();
    const RA = randomUUID();
    const RB = randomUUID();
    const a = await claim(store, sessionId, RA);
    const idA = identityFor(sessionId, a, RA);
    const keyA = effectIdentityKey(idA);
    assert.deepEqual(await store.beginEffect(idA, keyA, 30_000), { status: "new", retaken: false });
    await new Promise((r) => setTimeout(r, 5));
    const b = await claim(store, sessionId, RB);
    const idB = identityFor(sessionId, b, RB);
    const keyB = effectIdentityKey(idB);
    assert.deepEqual(await store.beginEffect(idB, keyB, 30_000), { status: "new", retaken: false });
    const rowA = await effectRow(keyA);
    const rowB = await effectRow(keyB);
    assert.ok((rowA.createdAt as Date).getTime() < (rowB.createdAt as Date).getTime(), "A is the older row by created_at");
    assert.equal(rowA.possiblyLanded, false);
    assert.equal(rowB.possiblyLanded, false);

    const runsA = { n: 0 };
    const runsB = { n: 0 };
    const applyA = () => store.applyEffect(idA, keyA, counting(runsA, LANDED("rec-a")), { external: true, cap: proposalCap });
    const applyB = () => store.applyEffect(idB, keyB, counting(runsB, LANDED("rec-b")), { external: true, cap: proposalCap });
    const [first, second] = firstFence === "older" ? [await applyA(), await applyB()] : [await applyB(), await applyA()];
    assert.deepEqual(first, { status: "cap_reached", count: 1 }, `the first fence to run sees the other's pending row and is refused (${firstFence} first)`);
    assert.equal(second.status, "done", JSON.stringify(second));
    assert.equal(runsA.n + runsB.n, 1, "exactly one writer ran");
    const refusedKey = firstFence === "older" ? keyA : keyB;
    const passedKey = firstFence === "older" ? keyB : keyA;
    const refused = await effectRow(refusedKey);
    assert.equal(refused.status, "failed");
    assert.deepEqual(refused.result, { error: PROPOSAL_REFUSAL }, "the plain refusal (nothing went out)");
    assert.equal((await effectRow(passedKey)).status, "done");
    const passedClaim = firstFence === "older" ? b : a;
    const refusedClaim = firstFence === "older" ? a : b;
    assert.equal((await finalizeWith(store, sessionId, passedClaim, 1)).ok, true);
    assert.equal((await finalizeWith(store, sessionId, refusedClaim, 0)).ok, true);
    assert.equal((await writes(sessionId)).proposals, PROPOSAL_CAP, "the merged counter is exactly the cap");
    assert.equal(await durableProposals(sessionId), PROPOSAL_CAP);
  }

  it("(14a) Postgres: two fresh callers minted before either fence — exactly one passes whichever fence runs first (the older is refused when it checks first; the younger when it does)", async () => {
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(ctx!.db);
    await twoFreshCallers(store, effectIdentityKey, "older");
    await twoFreshCallers(store, effectIdentityKey, "younger");
  });

  it("(14b) Postgres: possibly_landed is decided at the re-take — fresh false; from pending true; from an ambiguous failure true; from a definitive failure false; from a cap refusal false", async () => {
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(ctx!.db);
    const sessionId = await openSession();

    // From pending (the earlier holder was handed it and never settled it).
    const R1 = randomUUID();
    const d1 = await claim(store, sessionId, R1);
    const id1 = identityFor(sessionId, d1, R1);
    const key1 = effectIdentityKey(id1);
    assert.deepEqual(await store.beginEffect(id1, key1, 30_000), { status: "new", retaken: false });
    assert.equal((await effectRow(key1)).possiblyLanded, false, "fresh minting");
    await store.failDecision({ decisionId: d1.decisionId, claimToken: d1.claimToken, error: "synthetic crash" });
    const d1b = await claim(store, sessionId, R1);
    assert.equal(d1b.recovered, true);
    const id1b = identityFor(sessionId, d1b, R1);
    assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
    assert.equal((await effectRow(key1)).possiblyLanded, true, "re-taken from pending: the earlier holder may have sent");

    // From an ambiguous (transport) failure — the same identity, re-taken
    // by the same holder after the fix-5 rewind.
    const applied = await store.applyEffect(id1b, key1, async () => AMBIGUOUS_FAILURE, { external: true, cap: proposalCap });
    assert.deepEqual(applied, { status: "done", result: AMBIGUOUS_FAILURE });
    assert.equal((await effectRow(key1)).status, "failed");
    assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "failed" });
    assert.equal((await effectRow(key1)).possiblyLanded, true, "re-taken from an ambiguous failure: the POST may have landed");

    // From a definitive failure (the re-send was answered 400): false.
    const definitive = await store.applyEffect(id1b, key1, async () => DEFINITIVE_FAILURE, { external: true, cap: proposalCap });
    assert.deepEqual(definitive, { status: "done", result: DEFINITIVE_FAILURE });
    assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "failed" });
    assert.equal((await effectRow(key1)).possiblyLanded, false, "re-taken from a definitive failure: nothing went out");
    // Settle it so the session is clean for the cap-refusal shape below.
    assert.equal(await store.completeEffect(key1, DEFINITIVE_FAILURE, false, d1b.claimToken), true);

    // From a cap refusal: false. A landed-abandoned row of another receipt
    // takes the slot; a fresh identity is refused, then re-taken.
    const R2 = randomUUID();
    const d2 = await claim(store, sessionId, R2);
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    let lost = false;
    const lossy = makePgAgentStore(ctx!.db, {
      beforeEffectComplete: (k) => {
        if (k === key2 && lost) throw new Error("synthetic: ledger completion lost after the 201");
      },
    });
    assert.deepEqual(await lossy.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
    lost = true;
    assert.deepEqual(await lossy.applyEffect(id2, key2, async () => LANDED("rec-2"), { external: true, cap: proposalCap }), { status: "done", result: LANDED("rec-2") });
    assert.equal((await effectRow(key2)).status, "pending", "landed, completion lost");
    const R3 = randomUUID();
    const d3 = await claim(store, sessionId, R3);
    const id3 = identityFor(sessionId, d3, R3);
    const key3 = effectIdentityKey(id3);
    assert.deepEqual(await store.beginEffect(id3, key3, 30_000), { status: "new", retaken: false });
    assert.deepEqual(await store.applyEffect(id3, key3, async () => LANDED("rec-3"), { external: true, cap: proposalCap }), { status: "cap_reached", count: 1 });
    assert.deepEqual((await effectRow(key3)).result, { error: PROPOSAL_REFUSAL });
    assert.deepEqual(await store.beginEffect(id3, key3, 30_000), { status: "new", retaken: true, retakenFrom: "failed" });
    assert.equal((await effectRow(key3)).possiblyLanded, false, "re-taken from a cap refusal: nothing went out");
  });

  it("(14c) Postgres: a possibly-landed re-take whose fence runs BEFORE the younger pre-fence competitor's passes (its re-send resolves by key replay), the competitor is then refused — counter 1, durable 1", async () => {
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const sessionId = await openSession();
    const R1 = randomUUID();
    let lostKey: string | null = null;
    const store = makePgAgentStore(ctx!.db, {
      beforeEffectComplete: (k) => {
        if (k === lostKey) throw new Error("synthetic: ledger completion lost after the 201");
      },
    });
    // D1 lands its proposal, the completion is lost, D1 dies before the finalize.
    const d1 = await claim(store, sessionId, R1);
    const id1 = identityFor(sessionId, d1, R1);
    const key1 = effectIdentityKey(id1);
    assert.deepEqual(await store.beginEffect(id1, key1, 30_000), { status: "new", retaken: false });
    lostKey = key1;
    assert.deepEqual(await store.applyEffect(id1, key1, async () => LANDED("rec-1"), { external: true, cap: proposalCap }), { status: "done", result: LANDED("rec-1") });
    lostKey = null;
    assert.equal((await effectRow(key1)).status, "pending");
    await store.failDecision({ decisionId: d1.decisionId, claimToken: d1.claimToken, error: "synthetic crash" });

    // D2 (another receipt) mints its identity — younger — and has NOT run
    // its fence yet when D1's retry re-takes and fences.
    await new Promise((r) => setTimeout(r, 5));
    const R2 = randomUUID();
    const d2 = await claim(store, sessionId, R2);
    const id2 = identityFor(sessionId, d2, R2);
    const key2 = effectIdentityKey(id2);
    assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });

    const d1b = await claim(store, sessionId, R1);
    assert.equal(d1b.recovered, true);
    const id1b = identityFor(sessionId, d1b, R1);
    assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
    assert.equal((await effectRow(key1)).possiblyLanded, true);
    const runs1 = { n: 0 };
    const applied1 = await store.applyEffect(id1b, key1, counting(runs1, REPLAYED("rec-1")), { external: true, cap: proposalCap });
    assert.equal(applied1.status, "done", `the possibly-landed re-take ignores the younger pre-fence row and re-sends: ${JSON.stringify(applied1)}`);
    assert.equal(runs1.n, 1, "re-sent exactly once (the service replays rec-1)");

    // D2's fence now sees D1's done-but-unmerged row and is refused.
    const runs2 = { n: 0 };
    assert.deepEqual(await store.applyEffect(id2, key2, counting(runs2, LANDED("rec-2")), { external: true, cap: proposalCap }), { status: "cap_reached", count: 1 });
    assert.equal(runs2.n, 0, "no second POST");
    assert.equal((await finalizeWith(store, sessionId, d1b, 1)).ok, true);
    assert.equal((await finalizeWith(store, sessionId, d2, 0)).ok, true);
    assert.equal((await writes(sessionId)).proposals, 1);
    assert.equal(await durableProposals(sessionId), 1);
  });

  it("(14d) Postgres: a refused possibly-landed re-take (its holder died before its own fence; refused by an older landed-abandoned row) is settled plainly and does not wedge the older row's re-send — the older identity is re-taken and re-sent exactly once", async () => {
    const { makePgAgentStore, effectIdentityKey, isAmbiguousExternalResult } = await import("../src/agent/decision-store.js");
    const sessionId = await openSession();
    const RO = randomUUID();
    let lostKey: string | null = null;
    const store = makePgAgentStore(ctx!.db, {
      beforeEffectComplete: (k) => {
        if (k === lostKey) throw new Error("synthetic: ledger completion lost after the 201");
      },
    });
    // O: landed, completion lost, holder died before the finalize (the
    // (13b) shape — its decision is failed, not yet retried).
    const o = await claim(store, sessionId, RO);
    const idO = identityFor(sessionId, o, RO);
    const keyO = effectIdentityKey(idO);
    assert.deepEqual(await store.beginEffect(idO, keyO, 30_000), { status: "new", retaken: false });
    lostKey = keyO;
    assert.deepEqual(await store.applyEffect(idO, keyO, async () => LANDED("rec-o"), { external: true, cap: proposalCap }), { status: "done", result: LANDED("rec-o") });
    lostKey = null;
    assert.equal((await effectRow(keyO)).status, "pending");
    await store.failDecision({ decisionId: o.decisionId, claimToken: o.claimToken, error: "synthetic crash after the POST" });

    // R (a later receipt): minted, holder died BEFORE its fence (nothing
    // went out), recovered — the re-take reads as possibly landed because
    // the store cannot tell this shape from an in-flight one.
    await new Promise((r) => setTimeout(r, 5));
    const RR = randomUUID();
    const r = await claim(store, sessionId, RR);
    const idR = identityFor(sessionId, r, RR);
    const keyR = effectIdentityKey(idR);
    assert.deepEqual(await store.beginEffect(idR, keyR, 30_000), { status: "new", retaken: false });
    await store.failDecision({ decisionId: r.decisionId, claimToken: r.claimToken, error: "synthetic crash before the fence" });
    const rb = await claim(store, sessionId, RR);
    assert.equal(rb.recovered, true);
    const idRb = identityFor(sessionId, rb, RR);
    assert.deepEqual(await store.beginEffect(idRb, keyR, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
    assert.equal((await effectRow(keyR)).possiblyLanded, true);
    const runsR = { n: 0 };
    assert.deepEqual(
      await store.applyEffect(idRb, keyR, counting(runsR, LANDED("rec-r")), { external: true, cap: proposalCap }),
      { status: "cap_reached", count: 1 },
      "the older landed-abandoned row reserves the slot",
    );
    assert.equal(runsR.n, 0);
    const rowR = await effectRow(keyR);
    assert.equal(rowR.status, "failed");
    assert.deepEqual(rowR.result, { error: PROPOSAL_REFUSAL }, "settled with the PLAIN refusal");
    assert.equal(isAmbiguousExternalResult(rowR.result as Record<string, unknown>), false, "not a reservation: nothing went out under it");
    assert.equal((await finalizeWith(store, sessionId, rb, 0)).ok, true);

    // O's retry recovers, re-takes its landed identity and re-sends it
    // once — R's plain refusal does not stand in its way.
    const ob = await claim(store, sessionId, RO);
    assert.equal(ob.recovered, true);
    const idOb = identityFor(sessionId, ob, RO);
    assert.deepEqual(await store.beginEffect(idOb, keyO, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
    const runsO = { n: 0 };
    const appliedO = await store.applyEffect(idOb, keyO, counting(runsO, REPLAYED("rec-o")), { external: true, cap: proposalCap });
    assert.equal(appliedO.status, "done", `O's re-send must go out (a wedge would refuse it): ${JSON.stringify(appliedO)}`);
    assert.equal(runsO.n, 1, "re-sent exactly once; the service replays rec-o");
    assert.equal((await finalizeWith(store, sessionId, ob, 1)).ok, true);
    assert.equal((await writes(sessionId)).proposals, 1);
    assert.equal(await durableProposals(sessionId), 1);
  });

  it("(14e) in-memory adapter: the same contract — exactly one of two fresh callers in either fence order; a possibly-landed re-take passes before the younger pre-fence competitor; a refused possibly-landed re-take does not wedge the older reservation", async () => {
    const { memoryDecisionStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const { initialAgentState } = await import("../src/agent/orchestrator.js");
    const sessions = new Map<string, any>();
    const newSession = (): string => {
      const id = randomUUID();
      sessions.set(id, {
        id,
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
      return id;
    };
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
    const finalize = (sessionId: string, c: Claim, proposals: number) =>
      store.finalizeDecision({
        sessionId,
        decisionId: c.decisionId,
        claimToken: c.claimToken,
        merge: (current: any) => {
          const seq = (current?.seq ?? 0) + 1;
          const state = { ...current, seq, writes: { ...current.writes, proposals: current.writes.proposals + proposals } };
          const decision = { kind: "deterministic" as const, action: null, effect: null, reason: "fix9", rung: "full" as const, seq, latencyMs: 0 };
          return {
            state,
            decision,
            trace: {
              tenantId: ctx!.tenantId,
              sessionId,
              learnerId: ctx!.learnerId,
              tutorKey: "nova",
              seq,
              observationDigest: "fix9",
              action: null,
              rationale: "",
              decision: "fix9",
              rung: "full",
              latencyMs: 0,
            },
          };
        },
      });
    const proposalsOf = (sessionId: string): number => sessions.get(sessionId).agentState.writes.proposals;

    // (14a) shape, both orders.
    for (const firstFence of ["older", "younger"] as const) {
      const sessionId = newSession();
      const RA = randomUUID();
      const RB = randomUUID();
      const a = await claim(store, sessionId, RA);
      const idA = identityFor(sessionId, a, RA);
      const keyA = effectIdentityKey(idA);
      assert.deepEqual(await store.beginEffect(idA, keyA, 30_000), { status: "new", retaken: false });
      clock.now += 5;
      const b = await claim(store, sessionId, RB);
      const idB = identityFor(sessionId, b, RB);
      const keyB = effectIdentityKey(idB);
      assert.deepEqual(await store.beginEffect(idB, keyB, 30_000), { status: "new", retaken: false });
      const runsA = { n: 0 };
      const runsB = { n: 0 };
      const applyA = () => store.applyEffect(idA, keyA, counting(runsA, LANDED("rec-a")), { external: true, cap: proposalCap });
      const applyB = () => store.applyEffect(idB, keyB, counting(runsB, LANDED("rec-b")), { external: true, cap: proposalCap });
      const [first, second] = firstFence === "older" ? [await applyA(), await applyB()] : [await applyB(), await applyA()];
      assert.deepEqual(first, { status: "cap_reached", count: 1 }, `${firstFence} first: the first fence is refused`);
      assert.equal(second.status, "done", JSON.stringify(second));
      assert.equal(runsA.n + runsB.n, 1, "exactly one writer ran");
      const passed = firstFence === "older" ? b : a;
      const refused = firstFence === "older" ? a : b;
      assert.equal((await finalize(sessionId, passed, 1)).ok, true);
      assert.equal((await finalize(sessionId, refused, 0)).ok, true);
      assert.equal(proposalsOf(sessionId), 1);
    }

    // (14c) shape: D1 minted and (by the store's reckoning) possibly landed
    // — its holder died; D2 minted younger, pre-fence; D1's re-take fences
    // FIRST and passes; D2 is refused.
    {
      const sessionId = newSession();
      const R1 = randomUUID();
      const d1 = await claim(store, sessionId, R1);
      const id1 = identityFor(sessionId, d1, R1);
      const key1 = effectIdentityKey(id1);
      assert.deepEqual(await store.beginEffect(id1, key1, 30_000), { status: "new", retaken: false });
      await store.failDecision({ decisionId: d1.decisionId, claimToken: d1.claimToken, error: "synthetic crash after the POST" });
      clock.now += 5;
      const R2 = randomUUID();
      const d2 = await claim(store, sessionId, R2);
      const id2 = identityFor(sessionId, d2, R2);
      const key2 = effectIdentityKey(id2);
      assert.deepEqual(await store.beginEffect(id2, key2, 30_000), { status: "new", retaken: false });
      const d1b = await claim(store, sessionId, R1);
      const id1b = identityFor(sessionId, d1b, R1);
      assert.deepEqual(await store.beginEffect(id1b, key1, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
      const runs1 = { n: 0 };
      const applied1 = await store.applyEffect(id1b, key1, counting(runs1, REPLAYED("rec-1")), { external: true, cap: proposalCap });
      assert.equal(applied1.status, "done", JSON.stringify(applied1));
      assert.equal(runs1.n, 1, "the possibly-landed re-take re-sends once, ignoring the younger pre-fence row");
      const runs2 = { n: 0 };
      assert.deepEqual(await store.applyEffect(id2, key2, counting(runs2, LANDED("rec-2")), { external: true, cap: proposalCap }), { status: "cap_reached", count: 1 });
      assert.equal(runs2.n, 0);
      assert.equal((await finalize(sessionId, d1b, 1)).ok, true);
      assert.equal((await finalize(sessionId, d2, 0)).ok, true);
      assert.equal(proposalsOf(sessionId), 1);
    }

    // (14d) shape: O possibly landed (abandoned pending); R minted younger,
    // holder died pre-fence, re-taken and refused — plainly; O's re-take
    // then re-sends once.
    {
      const sessionId = newSession();
      const RO = randomUUID();
      const o = await claim(store, sessionId, RO);
      const idO = identityFor(sessionId, o, RO);
      const keyO = effectIdentityKey(idO);
      assert.deepEqual(await store.beginEffect(idO, keyO, 30_000), { status: "new", retaken: false });
      await store.failDecision({ decisionId: o.decisionId, claimToken: o.claimToken, error: "synthetic crash after the POST" });
      clock.now += 5;
      const RR = randomUUID();
      const r = await claim(store, sessionId, RR);
      const idR = identityFor(sessionId, r, RR);
      const keyR = effectIdentityKey(idR);
      assert.deepEqual(await store.beginEffect(idR, keyR, 30_000), { status: "new", retaken: false });
      await store.failDecision({ decisionId: r.decisionId, claimToken: r.claimToken, error: "synthetic crash before the fence" });
      const rb = await claim(store, sessionId, RR);
      const idRb = identityFor(sessionId, rb, RR);
      assert.deepEqual(await store.beginEffect(idRb, keyR, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
      const runsR = { n: 0 };
      assert.deepEqual(await store.applyEffect(idRb, keyR, counting(runsR, LANDED("rec-r")), { external: true, cap: proposalCap }), { status: "cap_reached", count: 1 });
      assert.equal(runsR.n, 0);
      assert.equal((await finalize(sessionId, rb, 0)).ok, true);
      const ob = await claim(store, sessionId, RO);
      const idOb = identityFor(sessionId, ob, RO);
      assert.deepEqual(await store.beginEffect(idOb, keyO, 30_000), { status: "new", retaken: true, retakenFrom: "pending" });
      const runsO = { n: 0 };
      const appliedO = await store.applyEffect(idOb, keyO, counting(runsO, REPLAYED("rec-o")), { external: true, cap: proposalCap });
      assert.equal(appliedO.status, "done", `O's re-send must go out: ${JSON.stringify(appliedO)}`);
      assert.equal(runsO.n, 1);
      assert.equal((await finalize(sessionId, ob, 1)).ok, true);
      assert.equal(proposalsOf(sessionId), 1);
    }
  });
});
