/**
 * ADR 0010 integration chain — the mission-critical verifications:
 *   1. assessment completion → readiness → snapshot → automatic generation →
 *      immutable v0 → team_review, with tasks + notifications fanned out;
 *   2. the same completion event can NEVER generate a duplicate IEP;
 *   3. content changes VOID version-bound signatures (an old signature never
 *      satisfies a newer version);
 *   4. the apply saga COMPENSATES on failure — the learning profile is never
 *      left updated while the IEP amendment is unapplied;
 *   5. cross-tenant and revoked-relationship access is denied.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { publish, _resetSubscribers } from "../../../events/bus";
import { EVENTS } from "../../../events/types";
import { registerIepEngine } from "../engine";
import { evaluateReadiness } from "../readiness";
import { recordDecision } from "../approvals";
import { decideRecommendation, createRecommendation } from "../recommendations";
import { captureSignature, createIep } from "../service";
import { createVersion, contentFromLiveTables } from "../versions";
import { getReadinessReport } from "../readiness";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  _resetSubscribers();
  registerIepEngine();
});

/** Give eli a submitted parent assessment + a completed baseline (the required set with no other assignments). */
async function completeEvidenceForEli(): Promise<void> {
  await db.insert(s.learnerAssessments).values({
    id: "assess-eli-parent",
    tenantId: T,
    learnerId: "eli",
    respondentId: "ppl-sarah",
    respondentRole: "parent",
    respondentRelationship: "mother",
    responses: { "str-1": ["visual learner"], "attention.span": "short", "reading.level": "below grade" },
    completedSections: ["str", "attention"],
    submitted: true,
    submittedAt: new Date(),
    submissionVersion: 1,
  });
  // eli's guardians include a caregiver (ppl-lee), so the policy requires a
  // caregiver assessment too — the care team completes their role instruments.
  await db.insert(s.learnerAssessments).values({
    id: "assess-eli-caregiver",
    tenantId: T,
    learnerId: "eli",
    respondentId: "ppl-lee",
    respondentRole: "caregiver",
    respondentRelationship: "grandparent",
    responses: { "routine.evening": "restless", "homework.support": "daily" },
    completedSections: ["routine"],
    submitted: true,
    submittedAt: new Date(),
    submissionVersion: 1,
  });
  await db.insert(s.learnerBaselines).values({
    id: "baseline-eli",
    tenantId: T,
    learnerId: "eli",
    score: 3,
    total: 6,
    responses: [
      { subject: "math", correct: true },
      { subject: "math", correct: false },
      { subject: "ela", correct: false },
      { subject: "ela", correct: false },
      { subject: "science", correct: true },
      { subject: "science", correct: true },
    ],
  });
}

describe("assessment completion → automatic draft (the full chain)", () => {
  it("readiness completes, generation runs once, and an immutable v0 enters team_review with tasks + notifications", async () => {
    await completeEvidenceForEli();

    // The durable consumer chain: ASSESSMENT_SUBMITTED → readiness → IEP_EVIDENCE_READY → orchestrator.
    await publish(db, {
      type: EVENTS.ASSESSMENT_SUBMITTED,
      tenantId: T,
      subjectId: "eli",
      source: "test",
      payload: { learnerId: "eli", assessmentId: "assess-eli-parent", respondentId: "ppl-sarah", respondentRole: "parent", respondentRelationship: "mother", submissionVersion: 1, instrumentVersion: null },
    });

    const [profile] = await db
      .select()
      .from(s.iepProfiles)
      .where(and(eq(s.iepProfiles.tenantId, T), eq(s.iepProfiles.learnerId, "eli")));
    expect(profile).toBeTruthy();
    expect(profile.lifecycleState).toBe("team_review");
    expect(profile.currentVersionId.length).toBeGreaterThan(0);

    // Immutable v0: AI-authored, evidence-snapshot-linked, content preserved.
    const versions = await db.select().from(s.iepVersions).where(eq(s.iepVersions.profileId, profile.id));
    expect(versions.length).toBe(1);
    expect(versions[0].versionNumber).toBe(0);
    expect(versions[0].source).toBe("ai_draft");
    expect(versions[0].createdByKind).toBe("ai");
    expect(versions[0].evidenceSnapshotId.length).toBeGreaterThan(0);
    const content = versions[0].content as { goals: Array<{ evidenceRefs: string[] }>; sufficiencyText: string };
    expect(content.goals.length).toBeGreaterThan(0);
    expect(content.goals.every((g) => g.evidenceRefs.length > 0)).toBe(true);
    expect(content.sufficiencyText.length).toBeGreaterThan(10);

    // Live tables were projected for the workspace.
    const goals = await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, profile.id));
    expect(goals.length).toBeGreaterThan(0);

    // The generation record is complete + succeeded.
    const [generation] = await db.select().from(s.iepGenerations).where(eq(s.iepGenerations.learnerId, "eli"));
    expect(generation.status).toBe("succeeded");
    expect(generation.resultVersionId).toBe(versions[0].id);

    // Team derived from relationships; tasks + notifications fanned out.
    const team = await db.select().from(s.iepTeamMembers).where(eq(s.iepTeamMembers.profileId, profile.id));
    expect(team.filter((m) => m.active).length).toBeGreaterThan(0);
    const tasks = await db.select().from(s.iepTasks).where(and(eq(s.iepTasks.tenantId, T), eq(s.iepTasks.learnerId, "eli")));
    expect(tasks.length).toBeGreaterThan(0);
    const notifications = await db
      .select()
      .from(s.iepNotificationOutbox)
      .where(and(eq(s.iepNotificationOutbox.tenantId, T), eq(s.iepNotificationOutbox.learnerId, "eli")));
    expect(notifications.length).toBeGreaterThan(0);

    // The lifecycle log tells the whole story.
    const transitions = await db
      .select()
      .from(s.iepLifecycleTransitions)
      .where(eq(s.iepLifecycleTransitions.profileId, profile.id));
    const path = transitions.map((tr) => tr.toState);
    for (const st of ["ready_for_generation", "generating", "draft", "team_review"]) {
      expect(path).toContain(st);
    }
  });

  it("a replayed completion event can NEVER create a duplicate draft (one snapshot, one generation, one v0)", async () => {
    await completeEvidenceForEli();
    const event = {
      type: EVENTS.ASSESSMENT_SUBMITTED,
      tenantId: T,
      subjectId: "eli",
      source: "test",
      payload: { learnerId: "eli", assessmentId: "assess-eli-parent", respondentId: "ppl-sarah", respondentRole: "parent", respondentRelationship: "mother", submissionVersion: 1, instrumentVersion: null },
    } as const;
    await publish(db, { ...event });
    await publish(db, { ...event }); // replay — distinct event id, same evidence
    // Direct re-evaluation is also a no-op on identical evidence.
    await evaluateReadiness(db, T, "eli", { sourceEvent: "manual-replay" });

    const snapshots = await db.select().from(s.iepEvidenceSnapshots).where(eq(s.iepEvidenceSnapshots.learnerId, "eli"));
    expect(snapshots.length).toBe(1);
    const generations = await db.select().from(s.iepGenerations).where(eq(s.iepGenerations.learnerId, "eli"));
    expect(generations.length).toBe(1);
    const profiles = await db.select().from(s.iepProfiles).where(and(eq(s.iepProfiles.tenantId, T), eq(s.iepProfiles.learnerId, "eli")));
    expect(profiles.length).toBe(1);
    const versions = await db.select().from(s.iepVersions).where(eq(s.iepVersions.profileId, profiles[0].id));
    expect(versions.filter((v) => v.source === "ai_draft").length).toBe(1);
  });
});

describe("signature version binding", () => {
  it("a new version voids open signatures — an old signature never satisfies a newer version", async () => {
    // Sign liam's current version as the seeded unsigned therapist signer.
    const [signer] = await db
      .select()
      .from(s.iepSigners)
      .where(and(eq(s.iepSigners.profileId, "iep-liam"), eq(s.iepSigners.personId, "ppl-reyes")));
    const reyes: Actor = { id: "ppl-reyes", role: "therapist", tenantId: T };
    const signed = await captureSignature(db, reyes, "liam", { signerId: signer.id, typedName: "D. Reyes" });
    expect(signed.signed).toBe(true);

    // Content changes → new immutable version → the captured signature is VOIDED (record preserved).
    const content = await contentFromLiveTables(db, T, "iep-liam");
    content.summary = "Amended summary for the annual update.";
    await createVersion(db, {
      tenantId: T,
      profileId: "iep-liam",
      learnerId: "liam",
      content,
      source: "human_edit",
      createdByKind: "human",
      createdBy: "ppl-alvarez",
      changeSummary: "summary edit",
    });

    const [record] = await db.select().from(s.iepSignatures).where(eq(s.iepSignatures.id, signed.signatureId));
    expect(record.validity).toBe("voided");
    expect(record.voidedReason).toContain("content changed");
    const [rosterRow] = await db.select().from(s.iepSigners).where(eq(s.iepSigners.id, signer.id));
    expect(rosterRow.signed).toBe(false); // must re-sign the new version
  });
});

describe("atomic apply saga — compensation", () => {
  it("compensates when the patch no longer applies: live tables restored, profile intact, recommendation retryable", async () => {
    // A recommendation with a goal-field patch against the CURRENT version…
    const reco = await createRecommendation(db, {
      tenantId: T,
      learnerId: "liam",
      type: "goal_target",
      title: "Raise g2 target",
      rationale: "trend supports it",
      sufficiencyText: "Based on direct measurements across four weeks.",
      confidence: 0.8,
      patch: [{ op: "set_goal_field", goalId: "g2", field: "target", from: "80%", to: "85%" }],
      evidenceRefs: [{ kind: "tutor_evidence", sourceId: "cbm-liam-reading" }],
      idempotencyKey: "test:saga-compensation",
    });
    expect(reco).toBeTruthy();

    // …then the base version moves on before the decision (staleness → superseded, no mutation).
    const content = await contentFromLiveTables(db, T, "iep-liam");
    await createVersion(db, {
      tenantId: T,
      profileId: "iep-liam",
      learnerId: "liam",
      content,
      source: "human_edit",
      createdByKind: "human",
      createdBy: "ppl-grant",
      changeSummary: "unrelated edit that supersedes the base version",
    });

    const grant: Actor = { id: "ppl-grant", role: "school_admin", tenantId: T };
    const decided = await decideRecommendation(db, grant, "liam", { recommendationId: reco!.id, decision: "approve" });
    expect(decided.applied).toBe(false);

    const [after] = await db.select().from(s.iepRecommendations).where(eq(s.iepRecommendations.id, reco!.id));
    expect(after.status).toBe("superseded"); // never silently applied against a stale base
    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g2"));
    expect(goal.target).toBe("80%"); // live document untouched
    const [saga] = await db.select().from(s.iepApplySagas).where(eq(s.iepApplySagas.recommendationId, reco!.id));
    expect(saga.state).toBe("failed"); // journaled, not silently dropped
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, "iep-liam"));
    expect(profile.lifecycleState).toBe("active"); // lifecycle unharmed
  });
});

describe("tenant + relationship denial", () => {
  it("a cross-tenant actor and a revoked teacher are denied everywhere", async () => {
    const intruder: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: "tenant-other" };
    expect(await getReadinessReport(db, "tenant-other", "liam")).toBeNull();
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, "iep-liam"));
    await expect(
      recordDecision(db, intruder, "liam", { versionId: profile.currentVersionId, authority: "review", decision: "reviewed" }),
    ).rejects.toThrow(/forbidden|version_not_found/);

    // Revoke the teacher's relationship → the same teacher loses access.
    await db
      .update(s.learnerTeachers)
      .set({ status: "REVOKED" })
      .where(and(eq(s.learnerTeachers.tenantId, T), eq(s.learnerTeachers.teacherId, "ppl-alvarez"), eq(s.learnerTeachers.learnerId, "liam")));
    await expect(
      recordDecision(db, teacher, "liam", { versionId: profile.currentVersionId, authority: "review", decision: "reviewed" }),
    ).rejects.toThrow("forbidden");
    await expect(createIep(db, teacher, { learnerId: "liam", eligibilityPrimary: "AUT" })).rejects.toThrow("forbidden");
  });
});
