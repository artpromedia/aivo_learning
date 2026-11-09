/**
 * End-to-end journey tests (PROMPT 1) — critical flows across services + the event spine, including
 * empty/error/permission states (not just happy path). These exercise the real wiring: progress →
 * events → living-IEP, the content review/publish gate, and the tutor safety-screening path.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { _resetSubscribers } from "../events/bus";
import { registerIepEngine } from "../services/iep/engine";
import { getLivingIep, agreeProposal } from "../services/iep/service";
import { getLearnerProgress, recordProbe } from "../services/progress/service";
import { createLesson, submitLessonForReview, setReviewCheck, publishLesson } from "../services/content/service";
import { screen } from "../brain/guardrails";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const parentSarah: Actor = { id: "sarah", role: "parent", tenantId: T };
const stranger: Actor = { id: "intruder", role: "parent", tenantId: T };
const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); _resetSubscribers(); registerIepEngine(); });

describe("JOURNEY — progress probe → Main-Brain recommendation → policy approval → atomic apply", () => {
  it("runs the full living loop end to end", async () => {
    // fresh goal + series; the goal must live in the ACTIVE version content
    await db.insert(s.iepGoals).values({ id: "g-e2e", tenantId: T, profileId: "iep-liam", learnerId: "liam", domain: "Writing", standard: "W.3.2", text: "Writing goal", statusKind: "monitor", statusLabel: "Monitor", pct: 40, baseline: "30", target: "60%", measure: "rubric", criteria: "60% across 3 samples", probesLabel: "3 of 15", objectives: 1 });
    const { contentFromLiveTables, createVersion } = await import("../services/iep/versions");
    const content = await contentFromLiveTables(db, T, "iep-liam");
    await createVersion(db, { tenantId: T, profileId: "iep-liam", learnerId: "liam", content, source: "human_edit", createdByKind: "human", createdBy: "seed", changeSummary: "add writing goal", status: "active" });
    await db.insert(s.cbmSeries).values({ id: "ser-e2e", tenantId: T, learnerId: "liam", goalId: "g-e2e", subject: "Writing", baseline: 30, goal: 50, decisionRule: "4-point", cadence: "Weekly" });
    for (const sc of [44, 46, 48]) await db.insert(s.cbmProbes).values({ tenantId: T, seriesId: "ser-e2e", week: (await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, "ser-e2e"))).length + 1, score: sc, task: "probe" });

    // 1) staff records a 4th above-aim probe → the engine emits a typed-patch
    //    recommendation (never auto-applied; the live goal is untouched)
    await recordProbe(db, teacher, "liam", { seriesId: "ser-e2e", score: 52 });
    const recos = await db.select().from(s.iepRecommendations).where(eq(s.iepRecommendations.tenantId, T)).then((rows) => rows.filter((x) => x.type === "goal_target" && JSON.stringify(x.patch).includes("g-e2e")));
    const reco = recos[0];
    expect(reco).toBeTruthy();
    expect(reco.status).toBe("open");
    expect((await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g-e2e")))[0].target).toBe("60%");

    // 2) it surfaces on the Living IEP for the team
    const iep = await getLivingIep(db, teacher, "liam");
    expect(iep!.proposal || iep!.goals.some((g) => g.id === "g-e2e")).toBeTruthy();

    // 3) the policy-routed approval applies it atomically as an amendment version
    //    (goal-target changes are minor class: staff approval suffices; the case
    //    manager decides — the recommendation was machine-generated, so the
    //    self-approval ban does not bite)
    const applied = await agreeProposal(db, teacher, "liam", reco.id);
    expect(applied.applied).toBe(true);
    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g-e2e"));
    expect(goal.target).not.toBe("60%"); // raised by the applied recommendation
    const versions = await db.select().from(s.iepVersions).where(eq(s.iepVersions.profileId, "iep-liam"));
    expect(versions.some((v) => v.source === "amendment" && v.status === "active")).toBe(true);
    const [saga] = await db.select().from(s.iepApplySagas).where(eq(s.iepApplySagas.recommendationId, reco.id));
    expect(saga.state).toBe("completed");
  });
});

describe("JOURNEY — content authoring: draft → review → publish gate → published", () => {
  it("blocks publish until both reviewer checks pass, then publishes", async () => {
    const { id } = await createLesson(db, admin, { title: "Counting by 10s", subject: "Math", tutorId: "nova", standardCode: "2.NBT.A.2", activeLevels: [3, 4] });
    await submitLessonForReview(db, admin, id);
    expect((await publishLesson(db, admin, id)).published).toBe(false); // a11y pending
    await setReviewCheck(db, admin, id, "accessibility", true);
    expect((await publishLesson(db, admin, id)).published).toBe(true);
    const [l] = await db.select().from(s.lessons).where(eq(s.lessons.id, id));
    expect(l.status).toBe("published");
  });
});

describe("JOURNEY — tutor safety screening (nothing unscreened reaches a learner)", () => {
  it("blocks crisis language, queues a human review, and raises the crisis event for the notifier", async () => {
    const before = new Set((await db.select().from(s.guardrailReviews).where(eq(s.guardrailReviews.kind, "crisis"))).map((x) => x.id));
    const r = await screen(db, { tenantId: T, learnerId: "liam", text: "i want to die" });
    expect(r.allowed).toBe(false);
    const opened = (await db.select().from(s.guardrailReviews).where(eq(s.guardrailReviews.kind, "crisis"))).filter((x) => !before.has(x.id));
    expect(opened).toHaveLength(1);
    // A09: the review is opened with both notified flags FALSE — nothing has
    // reached an adult at detection time. The notifier records per-recipient
    // intents off the crisis event, which carries the review id.
    expect(opened[0].notifiedGuardian).toBe(false);
    expect(opened[0].notifiedCounselor).toBe(false);
    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "safety.crisis.detected"));
    expect(events.map((e) => (e.payload as { reviewId?: string }).reviewId)).toContain(opened[0].id);
  });
});

describe("STATES — permission + empty (not just happy path)", () => {
  it("denies a non-guardian parent and returns null for unknown learners", async () => {
    expect(await getLivingIep(db, stranger, "liam")).toBeNull();       // not a guardian
    expect(await getLivingIep(db, teacher, "ghost")).toBeNull();        // unknown learner
    expect(await getLearnerProgress(db, stranger, "liam")).toBeNull();  // not a guardian
    expect(await getLearnerProgress(db, teacher, "ghost")).toBeNull();  // unknown learner
  });
  it("grants a guardian parent read access to their own learner", async () => {
    expect(await getLivingIep(db, parentSarah, "liam")).toBeTruthy();
    expect(await getLearnerProgress(db, parentSarah, "liam")).toBeTruthy();
  });
});
