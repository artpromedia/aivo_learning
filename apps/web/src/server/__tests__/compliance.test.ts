/**
 * Compliance tests (PROMPT 3) — COPPA verifiable consent (recorded, revocable, GATES the tutor),
 * FERPA data-subject rights (export / correction / erasure, all audited), and the retention sweep
 * (purges the transient spine, retains the audit chain).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { hasActiveConsent, recordConsent, revokeConsent } from "../services/compliance/consent";
import { exportLearnerData, correctLearnerField, eraseLearnerData } from "../services/compliance/dataRights";
import { retentionSweep } from "../services/compliance/retention";
import { runTutorTurn } from "../brain/orchestrator";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const goal = { skillId: "rf.3.3", subject: "reading", targetMastery: 0.8 };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

describe("COPPA — verifiable parental consent gates child-facing AI", () => {
  it("a seeded learner has active consent and can be taught", async () => {
    expect(await hasActiveConsent(db, T, "liam")).toBe(true);
    const d = await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 10, frustration: false } });
    expect(d.traceId).toBeTruthy();
  });

  it("revoking consent immediately closes the teach gate; re-granting reopens it", async () => {
    await db.insert(s.brainStates).values({ tenantId: T, learnerId: "coppa-kid", approvalStatus: "approved", masteryLevels: {} });
    // approved but NO consent → blocked
    await expect(runTutorTurn(db, { tenantId: T, learnerId: "coppa-kid", learnerName: "K", goal, observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 5, frustration: false } }))
      .rejects.toThrow(/coppa_consent_required/);
    // grant → allowed
    await recordConsent(db, admin, { learnerId: "coppa-kid", guardianId: "g1", method: "signed_form" });
    const d = await runTutorTurn(db, { tenantId: T, learnerId: "coppa-kid", learnerName: "K", goal, observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 5, frustration: false } });
    expect(d.traceId).toBeTruthy();
    // revoke → blocked again
    await revokeConsent(db, admin, "coppa-kid");
    expect(await hasActiveConsent(db, T, "coppa-kid")).toBe(false);
    await expect(runTutorTurn(db, { tenantId: T, learnerId: "coppa-kid", learnerName: "K", goal, observation: { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 5, frustration: false } }))
      .rejects.toThrow(/coppa_consent_required/);
  });
});

describe("FERPA — data-subject rights (export / correction / erasure)", () => {
  it("exports the full education record and logs the request + audit", async () => {
    const bundle = await exportLearnerData(db, teacher, "liam");
    expect(bundle).toBeTruthy();
    expect((bundle!.iep as { goals: unknown[] }).goals.length).toBeGreaterThan(0);
    const dsr = await db.select().from(s.dataSubjectRequests).where(and(eq(s.dataSubjectRequests.learnerId, "liam"), eq(s.dataSubjectRequests.kind, "export")));
    expect(dsr.length).toBe(1);
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "ferpa_export")));
    expect(audit.length).toBeGreaterThan(0);
  });
  it("corrects a directory field and rejects non-correctable fields", async () => {
    await correctLearnerField(db, teacher, "liam", "grade", "Grade 4");
    const [l] = await db.select().from(s.learners).where(eq(s.learners.id, "liam"));
    expect(l.grade).toBe("Grade 4");
    await expect(correctLearnerField(db, teacher, "liam", "ssn", "x")).rejects.toThrow(/not_correctable/);
  });
  it("erases a learner's record across every table (cascade)", async () => {
    await db.insert(s.learners).values({ id: "erase-me", tenantId: T, firstName: "Temp", lastName: "Gone", grade: "1", guardianIds: [] });
    await db.insert(s.brainStates).values({ tenantId: T, learnerId: "erase-me", approvalStatus: "approved", masteryLevels: {} });
    await db.insert(s.cbmSeries).values({ id: "erase-series", tenantId: T, learnerId: "erase-me", subject: "Math", baseline: 0, goal: 10 });
    await recordConsent(db, admin, { learnerId: "erase-me", guardianId: "g", method: "gov_id" });

    const r = await eraseLearnerData(db, admin, "erase-me");
    expect(r.erased).toBe(true);
    expect((await db.select().from(s.learners).where(eq(s.learners.id, "erase-me"))).length).toBe(0);
    expect((await db.select().from(s.brainStates).where(eq(s.brainStates.learnerId, "erase-me"))).length).toBe(0);
    expect(await hasActiveConsent(db, T, "erase-me")).toBe(false);
    // the erasure itself is recorded in the (retained) audit chain
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "ferpa_erasure")));
    expect(audit.length).toBe(1);
  });
});

describe("SOC 2 — data retention sweep", () => {
  it("purges transient event-log rows past the window but retains the audit chain", async () => {
    await db.insert(s.eventLog).values([
      { tenantId: T, type: "decision.traced", occurredAt: new Date(Date.now() - 200 * 86_400_000) }, // old
      { tenantId: T, type: "decision.traced", occurredAt: new Date() }, // recent
    ]);
    const auditBefore = (await db.select().from(s.auditEvents).where(eq(s.auditEvents.tenantId, T))).length;
    const r = await retentionSweep(db);
    expect(r.eventLogPurged).toBeGreaterThanOrEqual(1);
    expect(r.auditRetained).toBe(true);
    const auditAfter = (await db.select().from(s.auditEvents).where(eq(s.auditEvents.tenantId, T))).length;
    expect(auditAfter).toBe(auditBefore); // audit untouched
  });
});
