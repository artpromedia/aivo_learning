import { describe, it, expect, beforeAll } from "vitest";
import { eq, and } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { createIep, getLivingIep, listAuthorableLearners, listGoalBank, agreeProposal } from "../services/iep/service";
import { scopeActorToLearner } from "../core/scope";
import { registerIepEngine } from "../services/iep/engine";
import { publish, _resetSubscribers } from "../events/bus";
import { EVENTS } from "../events/types";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const parentSarah: Actor = { id: "sarah", role: "parent", tenantId: T };
const stranger: Actor = { id: "other-parent", role: "parent", tenantId: T };

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); _resetSubscribers(); registerIepEngine(); });

describe("getLivingIep (computed assembly)", () => {
  it("assembles the LivingIEP contract with computed fields", async () => {
    const iep = await getLivingIep(db, teacher, "liam");
    expect(iep).toBeTruthy();
    expect(iep!.learnerName).toBe("Liam Hill");
    expect(iep!.goals.length).toBe(3);
    expect(iep!.proposal).toBeTruthy();
    // ADR 0010: staff approval + parent consent (the seeded rec is material).
    expect(iep!.proposal!.needed).toBe(2);
    expect(iep!.proposal!.agreed).toBe(1); // one seeded staff approval
    // service delivery % is computed from delivery rows, not echoed
    expect(iep!.serviceSummary.minutesPerWeek).toBe(420);
    expect(iep!.services.every((x) => x.deliveredPct >= 0 && x.deliveredPct <= 100)).toBe(true);
    expect(iep!.signers.filter((g) => g.signed).length).toBe(2);
    expect(iep!.completeness.total).toBe(9);
  });

  it("writes an audit entry on every read", async () => {
    await getLivingIep(db, teacher, "liam");
    const rows = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "view_iep")));
    expect(rows.length).toBeGreaterThan(0);
  });

  it("scopes parents to learners they guard", async () => {
    expect(await getLivingIep(db, parentSarah, "liam")).toBeTruthy(); // sarah guards liam
    expect(await getLivingIep(db, stranger, "liam")).toBeNull();      // not a guardian → denied
  });

  it("lists + searches the goal bank", async () => {
    expect((await listGoalBank(db, teacher)).length).toBe(5);
    expect((await listGoalBank(db, teacher, "math")).length).toBe(1);
  });
});

describe("cross-tenant teacher IEP access", () => {
  const familyTenant = "tenant-cross-family";
  const schoolTenant = "tenant-cross-school";

  async function addLearnerLink(
    learnerId: string,
    teacherId: string,
    status: string,
  ): Promise<Actor> {
    await db.insert(s.learners).values({
      id: learnerId,
      tenantId: familyTenant,
      firstName: "Cross",
      lastName: "Learner",
      grade: "4",
    });
    await db.insert(s.learnerTeachers).values({
      tenantId: familyTenant,
      learnerId,
      teacherId,
      status,
      source: "parent_invite",
    });
    return { id: teacherId, role: "teacher", tenantId: schoolTenant };
  }

  it("lists, re-scopes, creates, and reads an IEP for an accepted cross-tenant relationship", async () => {
    const learnerId = "iep-cross-tenant-accepted";
    const actor = await addLearnerLink(learnerId, "teacher-cross-accepted", "ACCEPTED");
    await db.insert(s.iepProfiles).values({
      id: "iep-cross-wrong-tenant-profile",
      tenantId: schoolTenant,
      learnerId,
      status: "draft",
      reviewDate: new Date(),
    });

    const listed = await listAuthorableLearners(db, actor);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({
      id: learnerId,
      hasIep: false,
      hasDraft: false,
      hasActive: false,
    });

    const scopedActor = await scopeActorToLearner(db, actor, learnerId);
    expect(scopedActor.tenantId).toBe(familyTenant);
    const created = await createIep(db, scopedActor, {
      learnerId,
      eligibilityPrimary: "Autism",
    });
    const [profile] = await db
      .select()
      .from(s.iepProfiles)
      .where(eq(s.iepProfiles.id, created.profileId));
    expect(profile.tenantId).toBe(familyTenant);
    expect(await getLivingIep(db, scopedActor, learnerId)).toBeTruthy();
  });

  it("keeps revoked and unrelated teachers unlisted, unscoped, and forbidden from authoring", async () => {
    const learnerId = "iep-cross-tenant-revoked";
    const revokedTeacher = await addLearnerLink(learnerId, "teacher-cross-revoked", "REVOKED");
    const unrelatedTeacher: Actor = {
      id: "teacher-cross-unrelated",
      role: "teacher",
      tenantId: schoolTenant,
    };

    expect(await listAuthorableLearners(db, revokedTeacher)).toEqual([]);
    expect(await scopeActorToLearner(db, revokedTeacher, learnerId)).toEqual(revokedTeacher);
    await expect(
      createIep(db, revokedTeacher, { learnerId, eligibilityPrimary: "Autism" }),
    ).rejects.toThrow("forbidden");

    expect(await listAuthorableLearners(db, unrelatedTeacher)).toEqual([]);
    expect(await scopeActorToLearner(db, unrelatedTeacher, learnerId)).toEqual(unrelatedTeacher);
    await expect(
      createIep(db, unrelatedTeacher, { learnerId, eligibilityPrimary: "Autism" }),
    ).rejects.toThrow("forbidden");
  });

  it("preserves same-tenant teacher listing and actor scope", async () => {
    expect((await listAuthorableLearners(db, teacher)).some((learner) => learner.id === "liam")).toBe(true);
    expect(await scopeActorToLearner(db, teacher, "liam")).toEqual(teacher);
  });
});

describe("policy-routed recommendation approval (ADR 0010 — replaces N-of-M auto-apply)", () => {
  it("applies the recommendation via the atomic saga once the parent's approval completes the chain", async () => {
    // The seed records the staff (case manager) approval; the parent's approval
    // completes the required chain (staff + consent-holder) and the saga applies
    // the typed patch as a NEW immutable amendment version — never in place.
    const r2 = await agreeProposal(db, parentSarah, "liam", "prop-1");
    expect(r2.applied).toBe(true);
    expect(r2.status).toBe("applied");

    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g1"));
    expect(goal.target).toBe("85%"); // typed patch projected to the live tables
    // An immutable amendment version exists with the change.
    const versions = await db.select().from(s.iepVersions).where(eq(s.iepVersions.profileId, "iep-liam"));
    const amendment = versions.find((v) => v.source === "amendment");
    expect(amendment).toBeTruthy();
    const content = amendment!.content as { goals: Array<{ id?: string; target: string }> };
    expect(content.goals.find((g) => g.id === "g1")!.target).toBe("85%");
    // The saga completed and the recommendation is marked applied.
    const [saga] = await db.select().from(s.iepApplySagas).where(eq(s.iepApplySagas.recommendationId, "prop-1"));
    expect(saga.state).toBe("completed");
    const [reco] = await db.select().from(s.iepRecommendations).where(eq(s.iepRecommendations.id, "prop-1"));
    expect(reco.status).toBe("applied");
  });

  it("a decided recommendation cannot be re-decided", async () => {
    await expect(agreeProposal(db, parentSarah, "liam", "prop-1")).rejects.toThrow("recommendation_not_decidable");
  });
});

describe("Main Brain recommendation engine (the living loop)", () => {
  it("generates a typed-patch recommendation from 4 probes above the aim line — never auto-applying", async () => {
    // a fresh math goal + series; the goal must live in the ACTIVE version content
    await db.insert(s.iepGoals).values({ id: "g-math", tenantId: T, profileId: "iep-liam", learnerId: "liam", domain: "Math", standard: "CCSS.3.OA", text: "Subtraction with regrouping", statusKind: "monitor", statusLabel: "Monitor", pct: 45, baseline: "20%", target: "40%", measure: "Work samples", criteria: "40% across 3 probes", probesLabel: "4 of 12", objectives: 2 });
    const { contentFromLiveTables, createVersion } = await import("../services/iep/versions");
    const content = await contentFromLiveTables(db, T, "iep-liam");
    await createVersion(db, { tenantId: T, profileId: "iep-liam", learnerId: "liam", content, source: "human_edit", createdByKind: "human", createdBy: "ppl-alvarez", changeSummary: "add math goal", status: "active" });
    await db.insert(s.cbmSeries).values({ id: "s-math", tenantId: T, learnerId: "liam", goalId: "g-math", subject: "Math", baseline: 20, goal: 40, instrument: "CBM-M", cadence: "Weekly", decisionRule: "4-point" });
    const above = [30, 35, 38, 42];
    await db.insert(s.cbmProbes).values(above.map((score, i) => ({ tenantId: T, seriesId: "s-math", week: i + 1, task: "math probe", score })));

    await publish(db, { type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "liam", source: "test", payload: { learnerId: "liam", seriesId: "s-math", subject: "Math", score: 42, week: 4 } });

    const recos = await db.select().from(s.iepRecommendations).where(eq(s.iepRecommendations.learnerId, "liam"));
    const created = recos.find((r) => r.type === "goal_target" && JSON.stringify(r.patch).includes("g-math"));
    expect(created).toBeTruthy();
    expect(created!.status).toBe("open"); // proposed, NOT auto-applied
    // The live goal is untouched until the approval chain completes.
    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g-math"));
    expect(goal.target).toBe("40%");
    // Evidence references + worded sufficiency travel with the recommendation.
    expect((created!.evidenceRefs as unknown[]).length).toBeGreaterThan(0);
    expect(created!.sufficiencyText.length).toBeGreaterThan(10);
  });
});
