/**
 * C05 verify-7 probe — the commit-time write-cap fence (fix round 4) judged
 * against DURABLE rows whose decision never finalized, at the store layer on
 * REAL Postgres.
 *
 * The overlap cases the implementer and the verify-6 probe pin (Z1, (10a),
 * (10b)) both have the competing turn's decision still `in_progress`. This
 * probe attacks the two other states a landed-but-unmerged row can be in:
 *
 *   V7a  a decision that FAILED after its evidence row committed (crash
 *        before the finalize, not yet recovered): a DIFFERENT receipt's turn
 *        on the same session at cap − 1 must be refused — the row is durable
 *        and the cap is per session, whatever the record's status is —
 *        and after the failed decision is recovered and merged the count
 *        must be exactly the cap (never the row counted twice: once as
 *        unmerged, once as merged);
 *   V7b  the EXTERNAL path (proposals, cap 1): a `done` proposal row of a
 *        decision still in progress counts for a competing turn's outbound
 *        proposal, and after that decision merges the count is still exactly
 *        the cap. Refused effects run NO writer and settle their own ledger
 *        row `failed` with the refusal payload.
 *
 * Expected GREEN against the fix-4 source; skipped without DATABASE_URL.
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
  sessionId: string;
  lessonRunId: string;
} | null = null;

const EVIDENCE_CAP = 5;
const PROPOSAL_CAP = 1;
const EVIDENCE_REFUSAL = `evidence cap reached (${EVIDENCE_CAP}/session) — decide without filing more`;
const PROPOSAL_REFUSAL = `proposal cap reached (${PROPOSAL_CAP}/session)`;

/** The orchestrator's countsAsWrite rule, restated for the probe. */
function countsAs(counter: "evidence" | "proposals" | "memories") {
  return (tool: string, result: Record<string, unknown>): boolean => {
    if (result.error) return false;
    if (tool === "file_evidence") return counter === "evidence";
    if (tool === "propose_recommendation" && result.proposed === true) return counter === "proposals";
    if (tool === "remember" && result.remembered === true) return counter === "memories";
    return false;
  };
}

describe("C05 verify-7 probe — commit-time cap fence vs durable rows of failed / unfinalized decisions (real Postgres)", { skip: SKIP }, () => {
  before(async () => {
    const tables = await import("@aivo/db");
    const { db, teardown } = await tables.provisionTestDatabase();
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tables.tenants).values({ name: `c05v7-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "P", role: "PARENT", email: `c05v7-p-${stamp}@test.local` } as any)
      .returning();
    const [kid] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "K", role: "LEARNER", email: `c05v7-k-${stamp}@test.local` } as any)
      .returning();
    const [l] = await db
      .insert(tables.learners)
      .values({ tenantId: t.id, userId: kid.id, parentId: parent.id, name: "K" } as any)
      .returning();
    const { initialAgentState } = await import("../src/agent/orchestrator.js");
    const lessonRunId = randomUUID();
    const initial = initialAgentState({
      tutorKey: "nova",
      negotiatedLevel: "STANDARD",
      deliveryLevel: "3",
      lessonRunId,
      aiPersonalizationConsent: true,
    });
    const [s] = await db
      .insert(tables.tutorSessions)
      .values({
        tenantId: t.id,
        learnerId: l.id,
        tutorSku: "ADDON_TUTOR_MATH",
        tutorName: "Nova",
        sessionType: "agent_lesson",
        functioningLevel: "STANDARD",
        brainContext: {},
        messages: [],
        // One evidence short of the cap; no proposals yet.
        agentState: { ...initial, writes: { evidence: EVIDENCE_CAP - 1, proposals: 0, memories: 0 } },
      } as any)
      .returning();
    ctx = { db, tables, teardown, tenantId: t.id, learnerId: l.id, sessionId: s.id, lessonRunId };
  });
  after(async () => {
    if (ctx) await ctx.teardown();
    ctx = null;
  });

  function claimInput(receiptEventId: string) {
    return {
      tenantId: ctx!.tenantId,
      learnerId: ctx!.learnerId,
      sessionId: ctx!.sessionId,
      attemptId: ctx!.lessonRunId,
      receiptSource: "lesson_shell_step" as const,
      receiptEventId,
      leaseMs: 30_000,
    };
  }

  function identityFor(claim: { decisionId: string; claimToken: string }, receiptEventId: string, tool: string, position: number) {
    return {
      tenantId: ctx!.tenantId,
      learnerId: ctx!.learnerId,
      sessionId: ctx!.sessionId,
      attemptId: ctx!.lessonRunId,
      receiptEventId,
      decisionId: claim.decisionId,
      claimToken: claim.claimToken,
      position,
      tool,
    };
  }

  async function writes(): Promise<{ evidence: number; proposals: number; memories: number }> {
    const [row] = await ctx!.db.select().from(ctx!.tables.tutorSessions).where(eq(ctx!.tables.tutorSessions.id, ctx!.sessionId));
    return (row.agentState as any).writes;
  }

  async function evidenceRows(): Promise<number> {
    const rows = await ctx!.db
      .select()
      .from(ctx!.tables.tutorSessionEvidence)
      .where(eq(ctx!.tables.tutorSessionEvidence.sessionId, ctx!.sessionId));
    return rows.length;
  }

  /** A finalize whose merge adds the given write deltas (what the
   *  orchestrator's delta merge does for a turn / a recovered seed). */
  async function finalizeWith(
    store: any,
    claim: { decisionId: string; claimToken: string },
    delta: { evidence?: number; proposals?: number; memories?: number },
  ) {
    const { initialAgentState } = await import("../src/agent/orchestrator.js");
    return store.finalizeDecision({
      sessionId: ctx!.sessionId,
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
            evidence: (base.writes?.evidence ?? 0) + (delta.evidence ?? 0),
            proposals: (base.writes?.proposals ?? 0) + (delta.proposals ?? 0),
            memories: (base.writes?.memories ?? 0) + (delta.memories ?? 0),
          },
        };
        const decision = { kind: "deterministic" as const, action: null, effect: null, reason: "probe", rung: "full" as const, seq, latencyMs: 0 };
        return {
          state,
          decision,
          trace: {
            tenantId: ctx!.tenantId,
            sessionId: ctx!.sessionId,
            learnerId: ctx!.learnerId,
            tutorKey: "nova",
            seq,
            observationDigest: "probe",
            action: null,
            rationale: "",
            decision: "probe",
            rung: "full",
            latencyMs: 0,
          },
        };
      },
    });
  }

  it("V7a evidence cap: a FAILED decision's durable evidence row counts for a different receipt's turn, and exactly once after that decision is recovered and merged", async () => {
    const { db, tables } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);
    const evidenceCap = { counter: "evidence" as const, limit: EVIDENCE_CAP, refusal: EVIDENCE_REFUSAL, counts: countsAs("evidence") };

    // Turn A (receipt RA) files its evidence row (4 → the 5th and last
    // allowed), then crashes before the finalize: the record is FAILED,
    // the row is durable, nothing merged.
    const RA = randomUUID();
    const a = await store.claimDecision(claimInput(RA));
    assert.equal(a.status, "claimed");
    if (a.status !== "claimed") return;
    const idA0 = identityFor(a, RA, "file_evidence", 0);
    const keyA0 = effectIdentityKey(idA0);
    assert.deepEqual(await store.beginEffect(idA0, keyA0, 30_000), { status: "new", retaken: false });
    const appliedA = await store.applyEffect(
      idA0,
      keyA0,
      async (tx: any) => {
        await tx.insert(tables.tutorSessionEvidence).values({
          tenantId: ctx!.tenantId,
          sessionId: ctx!.sessionId,
          learnerId: ctx!.learnerId,
          skillId: "s7a",
          kind: "observation",
          note: "Counted on fingers.",
          masteryDelta: 0,
          effectKey: keyA0,
        });
        return { filed: true };
      },
      { external: false, cap: evidenceCap },
    );
    assert.deepEqual(appliedA, { status: "done", result: { filed: true } }, "the 5th evidence (4 → 5) is allowed");
    await store.failDecision({ decisionId: a.decisionId, claimToken: a.claimToken, error: "synthetic crash before the finalize" });
    assert.equal(await evidenceRows(), 1);
    assert.equal((await writes()).evidence, EVIDENCE_CAP - 1, "nothing merged: the crashed turn never finalized");

    // Turn B (receipt RB, a later step) on the SAME session: the gate as
    // loaded says 4 < 5, so the orchestrator would let the model call the
    // tool — the commit-time fence must count A's durable row and refuse.
    const RB = randomUUID();
    const b = await store.claimDecision(claimInput(RB));
    assert.equal(b.status, "claimed");
    if (b.status !== "claimed") return;
    assert.equal(b.recovered, false);
    const idB0 = identityFor(b, RB, "file_evidence", 0);
    const keyB0 = effectIdentityKey(idB0);
    assert.deepEqual(await store.beginEffect(idB0, keyB0, 30_000), { status: "new", retaken: false });
    let writerRanB0 = false;
    const appliedB0 = await store.applyEffect(
      idB0,
      keyB0,
      async (tx: any) => {
        writerRanB0 = true;
        await tx.insert(tables.tutorSessionEvidence).values({
          tenantId: ctx!.tenantId,
          sessionId: ctx!.sessionId,
          learnerId: ctx!.learnerId,
          skillId: "s7b",
          kind: "observation",
          note: "Must never land.",
          masteryDelta: 0,
          effectKey: keyB0,
        });
        return { filed: true };
      },
      { external: false, cap: evidenceCap },
    );
    assert.deepEqual(
      appliedB0,
      { status: "cap_reached", count: EVIDENCE_CAP },
      "the fence counts the FAILED decision's durable row: 4 merged + 1 unmerged = 5 = the cap",
    );
    assert.equal(writerRanB0, false, "a refused effect runs no writer");
    assert.equal(await evidenceRows(), 1, "nothing landed for B");
    const [ledgerB0] = await db.select().from(tables.tutorAgentEffects).where(eq(tables.tutorAgentEffects.effectKey, keyB0));
    assert.equal(ledgerB0.status, "failed", "B's own ledger row is settled as refused");
    assert.deepEqual(ledgerB0.result, { error: EVIDENCE_REFUSAL });
    assert.deepEqual(await store.listDecisionEffects(b.decisionId), [], "a refused row is not a seedable effect");

    // A's receipt is re-presented: the failed claim is recovered at once,
    // the durable row is listed for the seed, and the recovered turn merges
    // it (+1 evidence) — the counter becomes exactly the cap.
    const a2 = await store.claimDecision(claimInput(RA));
    assert.equal(a2.status, "claimed");
    if (a2.status !== "claimed") return;
    assert.equal(a2.recovered, true);
    assert.equal(a2.decisionId, a.decisionId);
    assert.deepEqual(
      (await store.listDecisionEffects(a.decisionId)).map((e) => [e.tool, e.position, e.status]),
      [["file_evidence", 0, "done"]],
    );
    const finA = await finalizeWith(store, a2, { evidence: 1 });
    assert.equal(finA.ok, true, JSON.stringify(finA));
    assert.equal((await writes()).evidence, EVIDENCE_CAP, "merged exactly once");

    // B's model asks again (next position): now the row is MERGED and the
    // decision is decided — it must not be counted a second time as
    // unmerged. The count is exactly the cap, still refused.
    const idB1 = identityFor(b, RB, "file_evidence", 1);
    const keyB1 = effectIdentityKey(idB1);
    assert.deepEqual(await store.beginEffect(idB1, keyB1, 30_000), { status: "new", retaken: false });
    const appliedB1 = await store.applyEffect(
      idB1,
      keyB1,
      async () => {
        throw new Error("writer must not run");
      },
      { external: false, cap: evidenceCap },
    );
    assert.deepEqual(appliedB1, { status: "cap_reached", count: EVIDENCE_CAP }, "merged 5 + unmerged 0 — never 6");
    assert.equal(await evidenceRows(), 1);
    // B finalizes with no evidence delta: the counter stays at the cap.
    const finB = await finalizeWith(store, b, {});
    assert.equal(finB.ok, true, JSON.stringify(finB));
    assert.equal((await writes()).evidence, EVIDENCE_CAP);
  });

  it("V7b proposal cap (external path): a done proposal row of an in-progress decision counts for a competing turn; after it merges the count is still exactly the cap", async () => {
    const { db, tables } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);
    const proposalCap = { counter: "proposals" as const, limit: PROPOSAL_CAP, refusal: PROPOSAL_REFUSAL, counts: countsAs("proposals") };
    assert.equal((await writes()).proposals, 0);

    // Turn C proposes (external POST landed: proposed true) and has NOT
    // finalized yet.
    const RC = randomUUID();
    const c = await store.claimDecision(claimInput(RC));
    assert.equal(c.status, "claimed");
    if (c.status !== "claimed") return;
    const idC0 = identityFor(c, RC, "propose_recommendation", 0);
    const keyC0 = effectIdentityKey(idC0);
    assert.deepEqual(await store.beginEffect(idC0, keyC0, 30_000), { status: "new", retaken: false });
    let posts = 0;
    const appliedC0 = await store.applyEffect(
      idC0,
      keyC0,
      async () => {
        posts += 1;
        return { proposed: true, recommendation_id: randomUUID() };
      },
      { external: true, cap: proposalCap },
    );
    assert.equal(appliedC0.status, "done");
    assert.equal(posts, 1);

    // Turn D (another receipt) proposes while C is still in progress: the
    // fence counts C's done row (not merged yet) — refused, no POST.
    const RD = randomUUID();
    const d = await store.claimDecision(claimInput(RD));
    assert.equal(d.status, "claimed");
    if (d.status !== "claimed") return;
    const idD0 = identityFor(d, RD, "propose_recommendation", 0);
    const keyD0 = effectIdentityKey(idD0);
    assert.deepEqual(await store.beginEffect(idD0, keyD0, 30_000), { status: "new", retaken: false });
    const appliedD0 = await store.applyEffect(
      idD0,
      keyD0,
      async () => {
        posts += 1;
        return { proposed: true, recommendation_id: randomUUID() };
      },
      { external: true, cap: proposalCap },
    );
    assert.deepEqual(appliedD0, { status: "cap_reached", count: PROPOSAL_CAP }, "C's unmerged done proposal counts against the cap");
    assert.equal(posts, 1, "no second outbound POST");
    const [ledgerD0] = await db.select().from(tables.tutorAgentEffects).where(eq(tables.tutorAgentEffects.effectKey, keyD0));
    assert.equal(ledgerD0.status, "failed");
    assert.deepEqual(ledgerD0.result, { error: PROPOSAL_REFUSAL });

    // C merges (+1 proposal). D asks again at the next position: merged 1,
    // unmerged 0 (C is decided) — still exactly the cap, still refused.
    const finC = await finalizeWith(store, c, { proposals: 1 });
    assert.equal(finC.ok, true, JSON.stringify(finC));
    assert.equal((await writes()).proposals, PROPOSAL_CAP);
    const idD1 = identityFor(d, RD, "propose_recommendation", 1);
    const keyD1 = effectIdentityKey(idD1);
    assert.deepEqual(await store.beginEffect(idD1, keyD1, 30_000), { status: "new", retaken: false });
    const appliedD1 = await store.applyEffect(
      idD1,
      keyD1,
      async () => {
        posts += 1;
        return { proposed: true, recommendation_id: randomUUID() };
      },
      { external: true, cap: proposalCap },
    );
    assert.deepEqual(appliedD1, { status: "cap_reached", count: PROPOSAL_CAP }, "never counted twice (merged + unmerged)");
    assert.equal(posts, 1);
    const finD = await finalizeWith(store, d, {});
    assert.equal(finD.ok, true, JSON.stringify(finD));
    assert.equal((await writes()).proposals, PROPOSAL_CAP);
    // The session's ledger tells the whole story: one done per counter,
    // every refusal settled — nothing pending, nothing silently dropped.
    const ledger = await db
      .select()
      .from(tables.tutorAgentEffects)
      .where(eq(tables.tutorAgentEffects.sessionId, ctx!.sessionId));
    assert.deepEqual(
      ledger.map((r: any) => [r.tool, r.status]).sort(),
      [
        ["file_evidence", "done"],
        ["file_evidence", "failed"],
        ["file_evidence", "failed"],
        ["propose_recommendation", "done"],
        ["propose_recommendation", "failed"],
        ["propose_recommendation", "failed"],
      ].sort(),
    );
  });
});
