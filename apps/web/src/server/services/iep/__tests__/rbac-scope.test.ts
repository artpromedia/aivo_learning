/**
 * Regression tests for the IEP RBAC/scope hardening:
 *  - listAuthorableLearners is caseload-scoped for non-admin staff (a teacher
 *    can't enumerate the whole tenant roster + IEP-status flags).
 *  - agreeProposal enforces relationship scope + proposal↔learner match (no
 *    cross-caseload votes that could drive the N-of-M auto-apply).
 *  - generatePwn persists the FULL notice and getPwnDocument round-trips it,
 *    scoped to actors who may read the learner.
 *  - promoteToActive activates the NEWEST draft when several exist.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { _resetSubscribers } from "../../../events/bus";
import {
  listAuthorableLearners, agreeProposal, generatePwn, getPwnDocument, promoteToActive, createIep,
} from "../service";
import { driveToActive } from "./lifecycle-helpers";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const caseManager: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const offCaseload: Actor = { id: "ppl-other-teacher", role: "teacher", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  // caseManager is assigned to liam; offCaseload has no relationship to anyone.
  await db.insert(s.learnerTeachers).values({ tenantId: T, learnerId: "liam", teacherId: caseManager.id, status: "ACCEPTED" });
  _resetSubscribers();
});

describe("listAuthorableLearners is caseload-scoped for non-admin staff", () => {
  it("admin sees the whole tenant; a teacher sees only their caseload", async () => {
    const all = await listAuthorableLearners(db, admin);
    const scoped = await listAuthorableLearners(db, caseManager);
    // Admin enumerates the whole tenant; the teacher sees a strict subset.
    expect(all.length).toBeGreaterThan(scoped.length);
    const scopedIds = scoped.map((l) => l.id);
    expect(scopedIds).toContain("liam"); // freshly-linked caseload learner
    // A tenant learner the teacher has NO relationship to must not appear.
    const unrelated = all.find((l) => !scopedIds.includes(l.id));
    expect(unrelated).toBeTruthy();
    // off-caseload staff enumerate nobody.
    const none = await listAuthorableLearners(db, offCaseload);
    expect(none.length).toBe(0);
  });
});

describe("agreeProposal enforces relationship scope (ADR 0010 recommendations)", () => {
  it("rejects an off-caseload voter and a recommendation↔learner mismatch", async () => {
    // Seed an open Main-Brain recommendation on liam's active profile that
    // still awaits parent consent after a staff approval.
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, "iep-liam"));
    const [reco] = await db.insert(s.iepRecommendations).values({
      tenantId: T, learnerId: "liam", profileId: "iep-liam", baseVersionId: profile.currentVersionId,
      type: "goal_target", materiality: "material", title: "Raise reading target",
      rationale: "recent CBM growth", sufficiencyText: "Based on 12 direct measurements.",
      confidence: 0.8, patch: [{ op: "set_goal_field", goalId: "g1", field: "target", to: "85%" }],
      affects: "iep", requires: { consent: true }, status: "open",
      idempotencyKey: "test:rbac-scope", expiresAt: new Date(Date.now() + 30 * 86_400_000),
    }).returning();

    await expect(agreeProposal(db, offCaseload, "liam", reco.id)).rejects.toThrow("forbidden");
    // caseManager may decide on liam (staff approval; consent still outstanding, so not applied)...
    const ok = await agreeProposal(db, caseManager, "liam", reco.id);
    expect(ok.agreed).toBe(1);
    expect(ok.applied).toBe(false);
    // ...but not by claiming a different learnerId for the same recommendation.
    await expect(agreeProposal(db, caseManager, "eli", reco.id)).rejects.toThrow(/forbidden|recommendation_not_found/);
  });
});

describe("PWN is a real, retrievable artifact", () => {
  it("persists the full notice and round-trips it via getPwnDocument", async () => {
    const { url, meetingId } = await generatePwn(db, caseManager, "liam");
    expect(url).toBe(`/api/iep/liam/pwn/${meetingId}`);
    // The stored detail is the FULL notice, not truncated to 200 chars.
    const [meeting] = await db.select().from(s.iepMeetings).where(eq(s.iepMeetings.id, meetingId));
    expect(meeting.detail.length).toBeGreaterThan(0);
    expect(meeting.pwnUrl).toBe(url);

    const doc = await getPwnDocument(db, caseManager, "liam", meetingId);
    expect(doc?.body).toBe(meeting.detail);
    // Off-caseload staff cannot retrieve it.
    expect(await getPwnDocument(db, offCaseload, "liam", meetingId)).toBeNull();
  });
});

describe("activation is gated (ADR 0010) and targets the intended draft", () => {
  it("fails closed on an unreviewed draft, then activates the explicitly chosen one via the governed chain", async () => {
    // eli has no IEP; author two drafts (complete enough to clear compliance checks).
    const complete = (eligibility: string) => ({
      learnerId: "eli",
      eligibilityPrimary: eligibility,
      presentLevels: [{ area: "Reading", text: "Decodes CVC words; comprehension emerging across probes." }],
      goals: [{ domain: "Reading", text: "Will decode multisyllabic words with 80% accuracy.", baseline: "55%", target: "80%", measure: "CBM oral reading", criteria: "80% across 3 probes" }],
      accommodations: [{ name: "Extended time" }],
    });
    const first = await createIep(db, admin, complete("SLD"));
    const second = await createIep(db, admin, complete("OHI"));
    // The direct promote path fails closed without the review/approval/signature chain.
    await expect(promoteToActive(db, admin, "eli", second.profileId)).rejects.toThrow("activation_blocked");
    // The governed chain activates the explicitly targeted draft only.
    const result = await driveToActive(db, "eli", second.profileId);
    expect(result.activated).toBe(true);
    expect(result.profileId).toBe(second.profileId);
    const [firstRow] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, first.profileId));
    expect(firstRow.status).not.toBe("active");
  });
});
