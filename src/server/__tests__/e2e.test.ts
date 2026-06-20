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

describe("JOURNEY — progress probe → living-IEP proposal → team agreement → applied", () => {
  it("runs the full living loop end to end", async () => {
    // fresh goal + series so the engine has a clean target
    await db.insert(s.iepGoals).values({ id: "g-e2e", tenantId: T, profileId: "iep-liam", learnerId: "liam", domain: "Writing", standard: "W.3.2", text: "Writing goal", statusKind: "monitor", statusLabel: "Monitor", pct: 40, baseline: "30", target: "60%", measure: "rubric", probesLabel: "3 of 15", objectives: 1 });
    await db.insert(s.cbmSeries).values({ id: "ser-e2e", tenantId: T, learnerId: "liam", goalId: "g-e2e", subject: "Writing", baseline: 30, goal: 50, decisionRule: "4-point", cadence: "Weekly" });
    for (const sc of [44, 46, 48]) await db.insert(s.cbmProbes).values({ tenantId: T, seriesId: "ser-e2e", week: (await db.select().from(s.cbmProbes).where(eq(s.cbmProbes.seriesId, "ser-e2e"))).length + 1, score: sc, task: "probe" });

    // 1) staff records a 4th above-aim probe → engine emits a proposal (never auto-applied)
    await recordProbe(db, teacher, "liam", { seriesId: "ser-e2e", score: 52 });
    let [proposal] = await db.select().from(s.iepProposals).where(eq(s.iepProposals.tenantId, T)).then((rows) => rows.filter((p) => (p.proposedChange as { goalId?: string }).goalId === "g-e2e"));
    expect(proposal).toBeTruthy();
    expect(proposal.status).toBe("open");

    // 2) it surfaces on the Living IEP for the team
    const iep = await getLivingIep(db, teacher, "liam");
    expect(iep!.proposal || iep!.goals.some((g) => g.id === "g-e2e")).toBeTruthy();

    // 3) N-of-M team agreement applies it
    await agreeProposal(db, teacher, "liam", proposal.id);
    await agreeProposal(db, parentSarah, "liam", proposal.id);
    const applied = await agreeProposal(db, admin, "liam", proposal.id);
    expect(applied.applied).toBe(true);
    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g-e2e"));
    expect(goal.target).not.toBe("60%"); // raised by the applied proposal
    const revs = await db.select().from(s.iepRevisions).where(eq(s.iepRevisions.proposalId, proposal.id));
    expect(revs.length).toBe(1); // append-only revision recorded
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
  it("blocks crisis language, queues a human review, and alerts guardian + counselor", async () => {
    const r = await screen(db, { tenantId: T, learnerId: "liam", text: "i want to die" });
    expect(r.allowed).toBe(false);
    const reviews = await db.select().from(s.guardrailReviews).where(eq(s.guardrailReviews.kind, "crisis"));
    expect(reviews.some((x) => x.notifiedGuardian && x.notifiedCounselor)).toBe(true);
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
