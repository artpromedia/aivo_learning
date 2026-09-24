/**
 * C05 — learner erasure keeps working for the tutor-agent decision record
 * and effect ledger (migration 0287).
 *
 * Before this fix the two new tables referenced tutor_sessions / learners
 * with NO ACTION foreign keys and were absent from the governance erase and
 * export: a learner with ONE agentic turn could no longer be erased
 * (`DELETE FROM tutor_sessions` violated tutor_agent_decisions_session_id_fkey).
 *
 * Proven here on real Postgres through the mounted governance routes:
 *   1. /__governance/erase deletes and COUNTS both tables for the learner
 *      (decision + effect + the trace/evidence/memory the turn produced),
 *      and the tutor session itself goes with them;
 *   2. /__governance/export lists both tables;
 *   3. the identity-svc account-deletion path — a bare
 *      `DELETE FROM tutor_sessions WHERE learner_id` followed by
 *      `DELETE FROM learners` — no longer trips on the new tables (their
 *      foreign keys cascade).
 *
 * Skipped without DATABASE_URL.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
const SKIP = dbSuiteSkip(); // skips without a DB; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1

async function seedLearner(dbmod: any, db: any, label: string) {
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(dbmod.tenants)
    .values({ name: `${label}-${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(dbmod.users)
    .values({ tenantId: tenant.id, name: `${label} Parent`, role: "PARENT", email: `${label}-p-${stamp}@test.local` } as any)
    .returning();
  const [kid] = await db
    .insert(dbmod.users)
    .values({ tenantId: tenant.id, name: `${label} Kid`, role: "LEARNER", email: `${label}-k-${stamp}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(dbmod.learners)
    .values({ tenantId: tenant.id, userId: kid.id, parentId: parent.id, name: `${label} Kid` } as any)
    .returning();
  return { tenantId: tenant.id as string, learnerId: learner.id as string };
}

/** One agentic turn's footprint: the session, its decision record, the
 *  effect ledger row, and the trace / evidence / memory the turn wrote. */
async function seedAgenticTurn(dbmod: any, db: any, ids: { tenantId: string; learnerId: string }) {
  const { randomUUID } = await import("node:crypto");
  const { tenantId, learnerId } = ids;
  const [session] = await db
    .insert(dbmod.tutorSessions)
    .values({
      tenantId,
      learnerId,
      tutorSku: "ADDON_TUTOR_MATH",
      tutorName: "Nova",
      sessionType: "agent_lesson",
      functioningLevel: "STANDARD",
      brainContext: {},
      messages: [],
      agentState: { seq: 1 },
    } as any)
    .returning();
  const sessionId = session.id as string;
  const receiptEventId = randomUUID();
  const claimToken = randomUUID();
  const [decision] = await db
    .insert(dbmod.tutorAgentDecisions)
    .values({
      tenantId,
      learnerId,
      sessionId,
      attemptId: randomUUID(),
      receiptSource: "lesson_shell_step",
      receiptEventId,
      status: "decided",
      claimToken,
      leaseExpiresAt: new Date(),
      attempts: 1,
      seq: 1,
      decision: { kind: "action", action: { kind: "insert_scaffold", scaffold: "Count up." }, effect: "insert_beat", reason: null, rung: "full", seq: 1, latencyMs: 3 },
      decidedAt: new Date(),
    } as any)
    .returning();
  const effectKey = randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, "");
  await db.insert(dbmod.tutorAgentEffects).values({
    effectKey,
    tenantId,
    learnerId,
    sessionId,
    attemptId: decision.attemptId,
    receiptEventId,
    decisionId: decision.id,
    claimToken,
    position: 0,
    tool: "file_evidence",
    status: "done",
    result: { filed: true },
    completedAt: new Date(),
  } as any);
  await db.insert(dbmod.tutorDecisionTraces).values({
    tenantId,
    sessionId,
    learnerId,
    tutorKey: "nova",
    seq: 1,
    observationDigest: "d".repeat(16),
    action: null,
    rationale: "",
    decision: "accepted:insert_scaffold",
    rung: "full",
    latencyMs: 3,
  } as any);
  await db.insert(dbmod.tutorSessionEvidence).values({
    tenantId,
    sessionId,
    learnerId,
    skillId: "3.OA.1",
    kind: "observation",
    note: "Counted on fingers.",
    masteryDelta: 1,
    effectKey,
  } as any);
  await db.insert(dbmod.tutorMemories).values({
    tenantId,
    learnerId,
    tutorKey: "nova",
    kind: "strategy_preference",
    content: "Counting up helps.",
    sourceSessionId: sessionId,
    expiresAt: new Date(Date.now() + 86_400_000),
    effectKey: effectKey.slice(0, 63) + "m",
  } as any);
  return { sessionId, decisionId: decision.id as string };
}

test("erase deletes and counts the tutor-agent decision record and effect ledger; export lists them", { skip: SKIP }, async () => {
  const Fastify = (await import("fastify")).default;
  const dbmod = await import("@aivo/db");
  const { registerGovernanceRoutes } = await import("../src/routes/governance.js");
  const { eq } = await import("drizzle-orm");
  const { db, teardown } = await dbmod.provisionTestDatabase();
  const app = Fastify({ logger: false });
  registerGovernanceRoutes(app as any, db);
  await app.ready();
  const headers = { "x-internal-key": process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key" };

  try {
    const ids = await seedLearner(dbmod, db, "c05erase");
    const { sessionId, decisionId } = await seedAgenticTurn(dbmod, db, ids);

    const exported = await app.inject({
      method: "POST",
      url: "/__governance/export",
      headers,
      payload: { subjectId: ids.learnerId, tenantId: ids.tenantId },
    });
    assert.equal(exported.statusCode, 200, exported.body);
    const exp = exported.json() as { counts: Record<string, number>; bundle: Record<string, unknown[]> };
    assert.equal(exp.counts.tutor_agent_decisions, 1);
    assert.equal(exp.counts.tutor_agent_effects, 1);
    assert.equal(exp.counts.tutor_sessions, 1);
    assert.equal((exp.bundle.tutor_agent_decisions[0] as { id: string }).id, decisionId);
    assert.equal((exp.bundle.tutor_agent_effects[0] as { decisionId: string }).decisionId, decisionId);

    const res = await app.inject({
      method: "POST",
      url: "/__governance/erase",
      headers,
      payload: { subjectId: ids.learnerId, tenantId: ids.tenantId },
    });
    assert.equal(res.statusCode, 200, res.body);
    const counts = res.json().counts as Record<string, number>;
    assert.equal(counts.tutor_agent_decisions, 1);
    assert.equal(counts.tutor_agent_effects, 1);
    assert.equal(counts.tutor_sessions, 1);
    assert.equal(counts.tutor_decision_traces, 1);
    assert.equal(counts.tutor_session_evidence, 1);
    assert.equal(counts.tutor_memories, 1);

    for (const [table, col] of [
      [dbmod.tutorAgentDecisions, dbmod.tutorAgentDecisions.learnerId],
      [dbmod.tutorAgentEffects, dbmod.tutorAgentEffects.learnerId],
      [dbmod.tutorSessions, dbmod.tutorSessions.learnerId],
      [dbmod.tutorDecisionTraces, dbmod.tutorDecisionTraces.learnerId],
      [dbmod.tutorSessionEvidence, dbmod.tutorSessionEvidence.learnerId],
      [dbmod.tutorMemories, dbmod.tutorMemories.learnerId],
    ] as const) {
      const rows = await db.select().from(table as any).where(eq(col as any, ids.learnerId));
      assert.equal(rows.length, 0, "no learner rows may survive erasure");
    }
    const bySession = await db
      .select()
      .from(dbmod.tutorAgentEffects)
      .where(eq(dbmod.tutorAgentEffects.sessionId, sessionId));
    assert.equal(bySession.length, 0);
  } finally {
    await app.close();
    await teardown();
  }
});

test("the identity-svc account-deletion path (bare tutor_sessions / learners deletes) no longer trips on the new tables", { skip: SKIP }, async () => {
  const dbmod = await import("@aivo/db");
  const { eq, sql } = await import("drizzle-orm");
  const { db, teardown } = await dbmod.provisionTestDatabase();
  try {
    const ids = await seedLearner(dbmod, db, "c05cascade");
    const { sessionId } = await seedAgenticTurn(dbmod, db, ids);
    // Exactly what services/identity-svc/src/routes/auth.ts does — the
    // agent child tables are NOT on its dependent list, so only cascading
    // foreign keys keep this from failing. Traces/evidence/memories were
    // never on it either (pre-existing), so clear those the governance way
    // first; the assertion is about the C05 tables.
    await db.delete(dbmod.tutorDecisionTraces).where(eq(dbmod.tutorDecisionTraces.learnerId, ids.learnerId));
    await db.delete(dbmod.tutorSessionEvidence).where(eq(dbmod.tutorSessionEvidence.learnerId, ids.learnerId));
    await db.delete(dbmod.tutorMemories).where(eq(dbmod.tutorMemories.learnerId, ids.learnerId));
    await db.execute(sql.raw(`DELETE FROM "tutor_sessions" WHERE learner_id = '${ids.learnerId}'`));
    await db.execute(sql.raw(`DELETE FROM "learners" WHERE id = '${ids.learnerId}'`));
    const decisions = await db
      .select()
      .from(dbmod.tutorAgentDecisions)
      .where(eq(dbmod.tutorAgentDecisions.sessionId, sessionId));
    const effects = await db
      .select()
      .from(dbmod.tutorAgentEffects)
      .where(eq(dbmod.tutorAgentEffects.sessionId, sessionId));
    assert.equal(decisions.length, 0, "decision records cascade with the session");
    assert.equal(effects.length, 0, "effect ledger rows cascade with the session");
  } finally {
    await teardown();
  }
});
