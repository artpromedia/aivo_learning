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
import { getSurfaces, type CanonicalTaskFetch } from "../services/surfaces/service";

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

describe("F-09 / B12 — surfaces are differentiated per learner by the CANONICAL per-subject resolver, never a web-local bank", () => {
  /** learning-svc resolves the band from the learner's instructional level; the web only renders what it serves. */
  const canonical = (band: "K-2" | "3-5", problem: string, ticks: string[]): CanonicalTaskFetch => async () => ({
    kind: "ok",
    body: {
      task: { taskId: band === "K-2" ? "math.k2.add-within-10" : "math.35.fraction-line", version: 1, band, title: "t", problem, ticks, line: { min: 0, max: 1, step: "1" }, responseModes: ["tick", "expression"], acceptedForms: ["integer"], hint: "" },
      taskVersion: 1,
      attemptId: "11111111-2222-4333-8444-555555555555",
      instructionalLevel: { subject: "math", band: band === "K-2" ? "2" : "4", source: "enrolled_grade", presentationGrade: band === "K-2" ? "2" : "4", presentationRegister: band === "K-2" ? "early" : "elementary", governance: "governed", measurementState: "not_assessed" },
    },
  });

  it("getSurfaces renders the canonical task per learner (Grade-2 whole numbers, Grade-4 fractions) with no key", async () => {
    await newLearner(db, "nl-g2", "Grade 2");
    await newLearner(db, "nl-g4", "Grade 4");
    const r2 = await getSurfaces(db, teacher, "nl-g2", { fetchTask: canonical("K-2", "What is 3 + 4?", ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]) });
    const r4 = await getSurfaces(db, teacher, "nl-g4", { fetchTask: canonical("3-5", "What is 2/3 − 1/6?", ["0", "1/6", "1/3", "1/2", "2/3", "5/6", "1"]) });
    if (!r2 || r2.state !== "ready" || !r4 || r4.state !== "ready") throw new Error("expected two ready surfaces");
    const g2 = r2;
    const g4 = r4;
    expect(g2.problem).not.toBe(g4.problem);
    expect(g2.task.band).toBe("K-2");
    expect(g4.task.band).toBe("3-5");
    expect(g4.ticks).toContain("1/2");
    expect(JSON.stringify(g2)).not.toMatch(/answerLabel|"answer"/);
    expect(JSON.stringify(g4)).not.toMatch(/answerLabel|"answer"/);
    // Input-parity bar is unchanged (5 methods) for both.
    expect(g2.inputMethods.length).toBe(5);
  });

  it("without learning-svc the web fallback is an explicit `unavailable` state — it never resolves a grade task or holds a key", async () => {
    await newLearner(db, "nl-g2b", "Grade 2");
    const d = await getSurfaces(db, teacher, "nl-g2b", { fetchTask: async () => ({ kind: "unconfigured" }) });
    expect(d).toEqual(expect.objectContaining({ state: "unavailable", reason: "learning_svc_unconfigured" }));
    expect(JSON.stringify(d)).not.toMatch(/3 \+ 4|2\/3|answer|ticks/);
  });
});
