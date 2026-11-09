/**
 * WS-LEARNER new-learner lifecycle (F-06 · F-08 · F-09).
 *
 * A brand-new learner (no seed rows) must be able to: record verifiable COPPA consent so the tutor
 * teach gate opens (F-06), get a CBM series created on baseline-finalize / first probe so progress
 * surfaces instead of null/throw (F-08), and receive grade-differentiated work surfaces rather than one
 * global hardcoded problem (F-09). Uses createTestDb() so every assertion is against real persistence.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { hasActiveConsent, recordConsent } from "../services/compliance/consent";
import { ensureCbmSeries, recordProbe, getLearnerProgress } from "../services/progress/service";
import { getSurfaces, captureSurface, resolveMathProblem } from "../services/surfaces/service";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };

/** Insert a fresh, unseeded learner (guardian = the given ids) with a chosen grade. */
async function newLearner(db: Db, id: string, grade: string, guardianIds: string[] = ["g-parent"]) {
  await db.insert(s.learners).values({ id, tenantId: T, firstName: "New", lastName: "Learner", grade, guardianIds });
  // F-15: progress/surface reads go through assertCanReadLearner, which now requires a real
  // relationship. The teacher who monitors this learner gets an ACCEPTED caseload link
  // (mirrors district enrollment); the admin reader is tenant-scoped and needs no link.
  await db.insert(s.learnerTeachers).values({ tenantId: T, learnerId: id, teacherId: teacher.id, status: "ACCEPTED" });
}

let db: Db;
beforeEach(async () => { db = await createTestDb(); }); // NOTE: no seed — a truly new learner

describe("F-06 — new learner records COPPA consent → teach gate opens", () => {
  it("a new learner has NO active consent until recordConsent, then it is true and persisted", async () => {
    await newLearner(db, "nl-consent", "Grade 3");
    expect(await hasActiveConsent(db, T, "nl-consent")).toBe(false);

    const res = await recordConsent(db, admin, { learnerId: "nl-consent", guardianId: "g-parent", method: "signed_form" });
    expect(res.status).toBe("active");
    expect(await hasActiveConsent(db, T, "nl-consent")).toBe(true);

    // A real consent row + append-only ledger event exist.
    const rows = await db.select().from(s.consents).where(and(eq(s.consents.tenantId, T), eq(s.consents.learnerId, "nl-consent")));
    expect(rows.length).toBe(1);
    expect(rows[0].guardianId).toBe("g-parent");
    const events = await db.select().from(s.consentEvents).where(and(eq(s.consentEvents.tenantId, T), eq(s.consentEvents.learnerId, "nl-consent")));
    expect(events.some((e) => e.event === "granted")).toBe(true);
  });
});

describe("F-08 — a CBM series is created for a new learner (progress surfaces, no throw)", () => {
  it("ensureCbmSeries is idempotent per learner+subject and backfills baseline/goal", async () => {
    await newLearner(db, "nl-series", "Grade 3");
    const a = await ensureCbmSeries(db, teacher, "nl-series", { subject: "Math" });
    const b = await ensureCbmSeries(db, teacher, "nl-series", { subject: "Math", baseline: 4, goal: 9 });
    expect(a.id).toBe(b.id); // same series reused
    expect(b.baseline).toBe(4);
    expect(b.goal).toBe(9);
    const all = await db.select().from(s.cbmSeries).where(and(eq(s.cbmSeries.tenantId, T), eq(s.cbmSeries.learnerId, "nl-series")));
    expect(all.length).toBe(1);
  });

  it("recordProbe creates a series on first probe (no series_not_found) and reads back via getLearnerProgress", async () => {
    await newLearner(db, "nl-probe", "Grade 3");
    // No series yet → recordProbe must self-heal by creating one.
    const before = await db.select().from(s.cbmSeries).where(eq(s.cbmSeries.learnerId, "nl-probe"));
    expect(before.length).toBe(0);

    const r = await recordProbe(db, teacher, "nl-probe", { subject: "Reading", score: 30 });
    expect(r.week).toBe(1);
    expect(r.seriesId).toBeTruthy();

    const after = await db.select().from(s.cbmSeries).where(eq(s.cbmSeries.learnerId, "nl-probe"));
    expect(after.length).toBe(1);
    expect(after[0].subject).toBe("Reading");

    // A second probe advances the week on the SAME series (not a new one).
    const r2 = await recordProbe(db, teacher, "nl-probe", { subject: "Reading", score: 33 });
    expect(r2.week).toBe(2);
    expect(r2.seriesId).toBe(r.seriesId);
    expect((await db.select().from(s.cbmSeries).where(eq(s.cbmSeries.learnerId, "nl-probe"))).length).toBe(1);

    // getLearnerProgress now returns a real block instead of null.
    const p = await getLearnerProgress(db, teacher, "nl-probe");
    expect(p).toBeTruthy();
    expect(p!.monitoring.probesCollected).toBe(2);
    expect(p!.monitoring.scores).toEqual([30, 33]);
  });

  it("getLearnerProgress is null before any series but populated after one is ensured", async () => {
    await newLearner(db, "nl-null", "Grade 3");
    expect(await getLearnerProgress(db, teacher, "nl-null")).toBeNull();
    await ensureCbmSeries(db, teacher, "nl-null", { subject: "Math", baseline: 2, goal: 8 });
    const p = await getLearnerProgress(db, teacher, "nl-null");
    expect(p).toBeTruthy();
    expect(p!.subject).toBe("Math");
  });
});

describe("F-09 — surfaces are differentiated per learner (not one global problem)", () => {
  it("resolveMathProblem varies by grade band", () => {
    expect(resolveMathProblem("Grade 1").answer).toBe("7");   // K-2 whole-number add
    expect(resolveMathProblem("Grade 3").answer).toBe("1/2"); // 3-5 fractions (original)
    expect(resolveMathProblem("Grade 7").answer).toBe("2");   // 6-8 integers
    expect(resolveMathProblem("Grade 10").answer).toBe("3");  // 9-12 linear eq
    expect(resolveMathProblem("K").answer).toBe("7");
  });

  it("getSurfaces returns a different problem for a Grade-2 vs a Grade-4 learner", async () => {
    await newLearner(db, "nl-g2", "Grade 2");
    await newLearner(db, "nl-g4", "Grade 4");
    const g2 = await getSurfaces(db, teacher, "nl-g2");
    const g4 = await getSurfaces(db, teacher, "nl-g4");
    expect(g2).toBeTruthy();
    expect(g4).toBeTruthy();
    expect(g2!.problem).not.toBe(g4!.problem);
    expect(g2!.taskId).not.toBe(g4!.taskId);
    // Grade-2 gets the whole-number problem; Grade-4 keeps the fraction problem.
    expect(g2!.problem).toBe("What is 3 + 4?");
    expect(g4!.problem).toBe("What is 2/3 − 1/6?");
    // The displayed task is the scored task: each learner's own answer grades correct.
    expect((await captureSurface(db, teacher, "nl-g2", { surface: "math", payload: { tickLabel: "7", taskId: g2!.taskId } }))!.correct).toBe(1);
    expect((await captureSurface(db, teacher, "nl-g4", { surface: "math", payload: { tickLabel: "1/2", taskId: g4!.taskId } }))!.correct).toBe(1);
    expect(g2).not.toHaveProperty("answerLabel");
    // Input-parity bar is unchanged (5 methods) for both.
    expect(g2!.inputMethods.length).toBe(5);
  });
});
