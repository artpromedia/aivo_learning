/**
 * C05 verify-4 probe — the effect LEDGER is not fenced on the decision
 * claim token: `completeEffect` updates `WHERE effect_key = $key` only, so a
 * worker whose claim was recovered by another worker can overwrite the
 * live holder's settled ledger row. Isolated at the makePgAgentStore layer
 * on REAL Postgres (same root cause as the mounted-route probe W1 in
 * c05-probe-verify2-fencing.test.ts — the fence must cover `completeEffect`
 * too, not only `beginEffect` and the row writers).
 *
 * Sequence: worker A claims receipt R and starts `file_evidence`@0 (ledger
 * row pending under A's token); its writer hangs past the lease. Retry B
 * recovers the decision (fresh token TB), re-takes the pending effect as the
 * claim's current holder, files the row and records it `done` with the
 * writer's result; B's finalize will count it. A's writer then fails and A
 * records that failure under the SAME effect key with its STALE token.
 *
 * A fenced ledger refuses A's late completion (the row belongs to the claim
 * TB holds). The current store flips B's `done` row to `failed`, so:
 *   - `listDecisionEffects` no longer reports the durable, counted effect —
 *     a later recovery of this decision neither seeds nor replays it;
 *   - `beginEffect` on a `failed` row re-takes it for ANY caller, so the
 *     same identity is handed to a writer again (idempotent for evidence /
 *     memory rows; a second outbound proposal POST for the recommendation).
 * This probe asserts the FENCED behaviour and therefore fails against the
 * current source — kept as the regression test for the fix.
 *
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
  sessionId: string;
} | null = null;

describe("C05 verify-4 probe — completeEffect is not fenced on the claim token (real Postgres)", { skip: SKIP }, () => {
  before(async () => {
    const tables = await import("@aivo/db");
    const { db, teardown } = await tables.provisionTestDatabase();
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tables.tenants).values({ name: `c05v4-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "P", role: "PARENT", email: `c05v4-p-${stamp}@test.local` } as any)
      .returning();
    const [kid] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "K", role: "LEARNER", email: `c05v4-k-${stamp}@test.local` } as any)
      .returning();
    const [l] = await db
      .insert(tables.learners)
      .values({ tenantId: t.id, userId: kid.id, parentId: parent.id, name: "K" } as any)
      .returning();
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
        agentState: { seq: 0 },
      } as any)
      .returning();
    ctx = { db, tables, teardown, tenantId: t.id, learnerId: l.id, sessionId: s.id };
  });
  after(async () => {
    if (ctx) await ctx.teardown();
    ctx = null;
  });

  it("a worker whose claim was recovered must NOT be able to overwrite the live holder's settled ledger row", async () => {
    const { db, tables } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);

    const attemptId = randomUUID();
    const receiptEventId = randomUUID();
    const staleToken = randomUUID(); // worker A's original claim (lease elapsed)
    const liveToken = randomUUID(); // worker B's recovered claim (current holder)

    // The decision record AFTER B recovered it: in_progress, held by B.
    const [rec] = await db
      .insert(tables.tutorAgentDecisions)
      .values({
        tenantId: ctx!.tenantId,
        learnerId: ctx!.learnerId,
        sessionId: ctx!.sessionId,
        attemptId,
        receiptSource: "lesson_shell_step",
        receiptEventId,
        status: "in_progress",
        claimToken: liveToken,
        leaseExpiresAt: new Date(Date.now() + 30_000),
        attempts: 2,
      } as any)
      .returning();
    const decisionId = rec.id as string;

    const base = {
      tenantId: ctx!.tenantId,
      learnerId: ctx!.learnerId,
      sessionId: ctx!.sessionId,
      attemptId,
      receiptEventId,
      decisionId,
      position: 0,
      tool: "file_evidence",
    };
    const identityA = { ...base, claimToken: staleToken };
    const identityB = { ...base, claimToken: liveToken };
    const key = effectIdentityKey(identityB);
    assert.equal(effectIdentityKey(identityA), key, "the claim token is not part of the identity");

    // A started the effect before its lease ran out (row pending under TA).
    // Fix round 3: `beginEffect` is now fenced on the CURRENT claim, so a
    // stale token can no longer mint through the store — the row A left
    // behind is seeded directly, exactly as A's earlier (then valid) mint
    // wrote it; the fence under test is the completion below.
    await db.insert(tables.tutorAgentEffects).values({
      effectKey: key,
      tenantId: ctx!.tenantId,
      learnerId: ctx!.learnerId,
      sessionId: ctx!.sessionId,
      attemptId,
      receiptEventId,
      decisionId,
      claimToken: staleToken,
      position: 0,
      tool: "file_evidence",
      status: "pending",
    } as any);
    const begunA = await store.beginEffect(identityA, key, 30_000);
    assert.equal(begunA.status, "claim_lost", "a stale holder may not re-take its own interrupted effect either");
    // B, the CURRENT holder of the recovered claim, re-takes it, files the
    // row and settles the ledger with the writer's result.
    const begunB = await store.beginEffect(identityB, key, 30_000);
    assert.equal(begunB.status, "new", "the current claim holder re-takes its decision's pending effect");
    const resultB = { filed: true, evidence_id: "row-filed-by-B" };
    await store.completeEffect(key, resultB, true);
    const [settled] = await db.select().from(tables.tutorAgentEffects).where(eq(tables.tutorAgentEffects.effectKey, key));
    assert.equal(settled.status, "done");
    assert.equal(settled.claimToken, liveToken);

    // A's hung writer now fails; A records that under the SAME key with its
    // STALE token (what orchestrator.runEffect does in its catch).
    await store.completeEffect(key, { error: "writer failed after the lease was lost" }, false);

    const [row] = await db.select().from(tables.tutorAgentEffects).where(eq(tables.tutorAgentEffects.effectKey, key));
    const listed = await store.listDecisionEffects(decisionId);
    assert.equal(
      row.status,
      "done",
      `a STALE-claim worker's completeEffect overwrote the live holder's ledger row (status is now "${row.status}", ` +
        `result ${JSON.stringify(row.result)}); the durable, counted evidence effect is no longer known to the ledger — ` +
        `listDecisionEffects now reports ${listed.length} row(s) for the decision, so a later recovery neither seeds nor replays it, ` +
        `and beginEffect will hand the same identity to a writer again.`,
    );
    assert.deepEqual(row.result, resultB, "the live holder's stored result must survive a stale completion");
    assert.equal(listed.length, 1);
    assert.equal(listed[0]?.status, "done");
  });
});
