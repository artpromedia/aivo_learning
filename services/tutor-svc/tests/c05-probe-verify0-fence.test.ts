/**
 * C05 verify-0 probe — the effect ledger's `beginEffect` does NOT fence a
 * fresh mint on the claim token. Isolated at the makePgAgentStore layer on
 * REAL Postgres so the mechanism behind the mounted-route refutation
 * (c05-probe-verify2-fencing.test.ts, W1) is unambiguous.
 *
 * Sequence: worker A claims receipt R (claimToken TA). Its lease elapses and
 * worker B recovers the SAME decision record (claimToken TB) and finalizes
 * it (status = decided) WITHOUT any effect. A then wakes with a lost claim
 * and, before its finalize is refused, asks to file an effect: it calls
 * `beginEffect` with its now-STALE claim token TA for a brand-new effect key.
 *
 * A fenced store would refuse the mint (the decision no longer belongs to
 * TA); the current store returns `{ status: "new" }`, so A's writer runs and
 * a durable effect is filed for a decision that never served it. This probe
 * asserts the FENCED behaviour and therefore fails against the current
 * source — kept as the regression test for the fix.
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

describe("C05 verify-0 probe — beginEffect is not fenced on the claim token (real Postgres)", { skip: SKIP }, () => {
  before(async () => {
    const tables = await import("@aivo/db");
    const { db, teardown } = await tables.provisionTestDatabase();
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const [t] = await db.insert(tables.tenants).values({ name: `c05v0-${stamp}`, type: "B2C_FAMILY" } as any).returning();
    const [parent] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "P", role: "PARENT", email: `c05v0-p-${stamp}@test.local` } as any)
      .returning();
    const [kid] = await db
      .insert(tables.users)
      .values({ tenantId: t.id, name: "K", role: "LEARNER", email: `c05v0-k-${stamp}@test.local` } as any)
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

  it("a worker whose claim was recovered by another worker must NOT be allowed to mint a fresh effect", async () => {
    const { db, tables } = ctx!;
    const { makePgAgentStore, effectIdentityKey } = await import("../src/agent/decision-store.js");
    const store = makePgAgentStore(db);

    const attemptId = randomUUID();
    const receiptEventId = randomUUID();
    const staleToken = randomUUID(); // worker A's original claim
    const liveToken = randomUUID(); // worker B's recovered claim

    // The decision record as it stands AFTER B recovered and DECIDED it:
    // it belongs to B (liveToken) and is already `decided` with seq 1.
    const [rec] = await db
      .insert(tables.tutorAgentDecisions)
      .values({
        tenantId: ctx!.tenantId,
        learnerId: ctx!.learnerId,
        sessionId: ctx!.sessionId,
        attemptId,
        receiptSource: "lesson_shell_step",
        receiptEventId,
        status: "decided",
        claimToken: liveToken,
        leaseExpiresAt: new Date(Date.now() + 30_000),
        attempts: 2,
        seq: 1,
        decision: { kind: "deterministic", action: null, effect: null, reason: "x", rung: "full", seq: 1, latencyMs: 0 },
      } as any)
      .returning();
    const decisionId = rec.id as string;

    // Worker A, holding the STALE token, tries to file its first effect.
    const identity = {
      tenantId: ctx!.tenantId,
      learnerId: ctx!.learnerId,
      sessionId: ctx!.sessionId,
      attemptId,
      receiptEventId,
      decisionId,
      claimToken: staleToken,
      position: 0,
      tool: "file_evidence",
    };
    const key = effectIdentityKey(identity);
    const begun = await store.beginEffect(identity, key, 30_000);

    // The effect row that the mint may have created.
    const effects = await db
      .select()
      .from(tables.tutorAgentEffects)
      .where(eq(tables.tutorAgentEffects.decisionId, decisionId));

    assert.notEqual(
      begun.status,
      "new",
      `beginEffect let a STALE-claim worker mint a fresh effect (status="${begun.status}"); ` +
        `${effects.length} durable effect row(s) now exist for a decision that never served them ` +
        `(claimToken on the row = ${effects[0]?.claimToken === staleToken ? "the stale token" : String(effects[0]?.claimToken)}). ` +
        `The served decision (${decisionId}, seq 1, claim ${"B"}) counted none of them — a side effect from a request whose finalize is refused.`,
    );
  });
});
