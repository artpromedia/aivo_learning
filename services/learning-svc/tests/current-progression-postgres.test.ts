/** Real LOCAL PostgreSQL durability, synthetic/test-only learner/items (not learning efficacy). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import * as tables from "@aivo/db";
import { progressionReadiness, type CurrentSkillEvidence } from "@aivo/scoring";
import { scoreAnswer, getTutorShell, type Step } from "@aivo/lesson-shell";
import { recordResponseEvidence } from "../src/services/response-evidence.js";

test("PostgreSQL: concurrent replay, rollback, disconnect/retry, ordered projection, novelty and tenant/session ownership", { skip: !process.env.DATABASE_URL }, async () => {
  let db = tables.createDb(process.env.DATABASE_URL!);
  const stamp = randomUUID();
  try {
    const [tenant] = await db.insert(tables.tenants).values({ name: `SYNTHETIC progression ${stamp}`, type: "B2C_FAMILY" }).returning();
    const [user] = await db.insert(tables.users).values({ tenantId: tenant.id, name: "SYNTHETIC parent", role: "PARENT", email: `${stamp}@test.invalid` }).returning();
    const [learner] = await db.insert(tables.learners).values({ tenantId: tenant.id, userId: user.id, parentId: user.id, name: "SYNTHETIC learner", gradeLevel: "K" }).returning();
    const sessions = await db.insert(tables.lessonSessions).values(Array.from({ length: 5 }, () => ({ tenantId: tenant.id, learnerId: learner.id, tutorSku: "TUTOR_NOVA", subject: "math" }))).returning();
    const step: Step = { id: "item", kind: "mcq", stage: "show", prompt: "Twelve books in three equal bags. How many books per bag?",
      choices: [{ t: "Four", correct: true }, { t: "Three" }], hints: [], isCheck: true, instruction: { role: "target", skillId: "unit-rate", objectiveId: "SYNTHETIC-objective" } };
    const common = { tenantId: tenant.id, learnerId: learner.id, sessionId: sessions[0]!.id, eventKey: "event-1", subjectKey: "math", step,
      outcome: scoreAnswer({ step, shell: getTutorShell("nova")!, answer: { choiceIndex: 0 }, priorAttempts: 0, hintsUsed: 0 }),
      guided: false, hints: 0, revealed: false, attempts: 1, curriculumVersionId: "SYNTHETIC-version", profileRevisionId: "SYNTHETIC-profile",
      formId: "SYNTHETIC-form-1", language: "en", sourceSurface: "lesson_shell", inputMode: "aac", latencyMs: 1200,
      observedAt: new Date(Date.now() - 8 * 86_400_000), provenance: { fixture: "SYNTHETIC-TEST-ONLY", requiredAccommodations: ["aac", "sensory_breaks"], inputDigest: "same-submission" } };
    const record = (change: Partial<typeof common> = {}) => db.transaction((tx) => recordResponseEvidence(tx, { ...common, ...change }));
    const replay = await Promise.all([record(), record()]);
    assert.equal(replay.filter((r) => r.inserted).length, 1);
    const counts = async () => {
      const evidence = await db.select().from(tables.learningResponseEvidence).where(eq(tables.learningResponseEvidence.sessionId, common.sessionId));
      const outbox = await db.select().from(tables.adaptiveEventOutbox).where(and(eq(tables.adaptiveEventOutbox.aggregateId, common.sessionId), eq(tables.adaptiveEventOutbox.eventType, "learning.response_evidence.recorded")));
      return { evidence, outbox };
    };
    const first = await counts(); assert.equal(first.evidence.length, 1); assert.equal(first.outbox.length, 1);
    assert.equal(first.evidence[0]!.independent, true, "AAC is an access modality, not academic dependence");
    assert.equal(first.evidence[0]!.latencyMs, 1200);
    assert.deepEqual((first.evidence[0]!.provenance as any).requiredAccommodations, ["aac", "sensory_breaks"]);
    // Simulate a committed caller response being lost: close the connection,
    // reconnect and resend the exact event, never a second scored update.
    await tables.closeDb(db); db = tables.createDb(process.env.DATABASE_URL!);
    assert.equal((await record()).inserted, false);
    assert.deepEqual((await counts()).evidence, first.evidence);
    assert.equal((await counts()).outbox.length, 1);
    await assert.rejects(db.transaction(async (tx) => {
      await recordResponseEvidence(tx, { ...common, eventKey: "abort-after-enqueue" });
      throw new Error("SYNTHETIC disconnect before commit");
    }), /disconnect/);
    assert.equal((await counts()).evidence.length, 1); assert.equal((await counts()).outbox.length, 1);
    // Same content, changed item/session/form ids cannot qualify novelty.
    await record({ sessionId: sessions[1]!.id, eventKey: "repeated", step: { ...step, id: "renamed" }, formId: "form2", observedAt: new Date(Date.now() - 5 * 86_400_000) });
    let current = await tables.readCurrentSkillEvidence(db, tenant.id, learner.id) as unknown as CurrentSkillEvidence[];
    assert.equal(current[0]!.independentCount, 1); assert.equal(current[0]!.exposure, 2);
    assert.equal(progressionReadiness(current[0]!).sufficient, false);
    // Newer credible regression first; late old high cannot overwrite it.
    const regression = { ...step, id: "regression", prompt: "Twenty books in five equal bags. How many books per bag?" };
    await record({ sessionId: sessions[2]!.id, eventKey: "regression", step: regression, observedAt: new Date(Date.now() - 86_400_000),
      outcome: scoreAnswer({ step: regression, shell: getTutorShell("nova")!, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 0 }) });
    await record({ sessionId: sessions[3]!.id, eventKey: "late-old-high", step: { ...step, id: "old", prompt: "Eight books in two bags. How many per bag?" },
      observedAt: new Date(Date.now() - 6 * 86_400_000), formId: "old-form" });
    current = await tables.readCurrentSkillEvidence(db, tenant.id, learner.id) as unknown as CurrentSkillEvidence[];
    assert.equal(current[0]!.currentScore, 0); assert.equal(current[0]!.latestSessionId, sessions[2]!.id);
    assert.equal(progressionReadiness(current[0]!).regression, true);
    // Repeated material CAN reveal regression; novelty only restricts positive qualification.
    await record({ sessionId: sessions[4]!.id, eventKey: "repeat-miss", observedAt: new Date(), outcome: scoreAnswer({ step, shell: getTutorShell("nova")!, answer: { choiceIndex: 1 }, priorAttempts: 0, hintsUsed: 0 }) });
    current = await tables.readCurrentSkillEvidence(db, tenant.id, learner.id) as unknown as CurrentSkillEvidence[];
    assert.equal(current[0]!.currentScore, 0); assert.equal(current[0]!.latestSessionId, sessions[4]!.id);
    // A barrier is retained but never becomes an independent academic miss.
    await record({ sessionId: sessions[4]!.id, eventKey: "fatigue", nonAcademicReason: "fatigue" } as any);
    const barrier = await db.select().from(tables.learningResponseEvidence).where(eq(tables.learningResponseEvidence.eventKey, "fatigue"));
    assert.equal(barrier[0]!.independent, false); assert.equal(barrier[0]!.barrier, "fatigue");
    const causeMatches = (text: string) => (error: any) => String(error.cause?.message ?? error.message).includes(text);
    await assert.rejects(record({ tenantId: randomUUID(), eventKey: "other-tenant" }), causeMatches("ownership mismatch"));
    await assert.rejects(record({ learnerId: randomUUID(), eventKey: "other-learner" }), causeMatches("ownership mismatch"));
    await assert.rejects(db.update(tables.learningResponseEvidence).set({ correct: false }).where(eq(tables.learningResponseEvidence.id, first.evidence[0]!.id)), causeMatches("append only"));
    await assert.rejects(db.delete(tables.learningResponseEvidence).where(eq(tables.learningResponseEvidence.id, first.evidence[0]!.id)), causeMatches("append only"));
    const [erasureSession] = await db.insert(tables.lessonSessions).values({ tenantId: tenant.id, learnerId: learner.id, tutorSku: "TUTOR_NOVA", subject: "math" }).returning();
    await record({ sessionId: erasureSession!.id, eventKey: "SYNTHETIC-erasure" });
    await db.delete(tables.lessonSessions).where(eq(tables.lessonSessions.id, erasureSession!.id));
    assert.deepEqual(await db.select().from(tables.learningResponseEvidence).where(eq(tables.learningResponseEvidence.sessionId, erasureSession!.id)), [], "owner lifecycle erasure still cascades");
    assert.deepEqual(await tables.readCurrentSkillEvidence(db, randomUUID(), learner.id), []);
  } finally { await tables.closeDb(db); }
});
