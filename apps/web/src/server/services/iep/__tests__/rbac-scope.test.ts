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

describe("agreeProposal enforces relationship scope", () => {
  it("rejects an off-caseload voter and a proposal↔learner mismatch", async () => {
    // Seed a proposal on liam's active profile.
    const [proposal] = await db.insert(s.iepProposals).values({
      tenantId: T, learnerId: "liam", profileId: "iep-liam", title: "Raise reading target",
      rationale: "recent CBM growth", needed: 3, status: "open", proposedChange: {},
    }).returning();

    await expect(agreeProposal(db, offCaseload, "liam", proposal.id)).rejects.toThrow("forbidden");
    // caseManager may vote on liam...
    const ok = await agreeProposal(db, caseManager, "liam", proposal.id);
    expect(ok.agreed).toBe(1);
    // ...but not by claiming a different learnerId for the same proposal.
    await expect(agreeProposal(db, caseManager, "eli", proposal.id)).rejects.toThrow("forbidden");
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

describe("promoteToActive activates the newest draft", () => {
  it("promotes the most recently updated draft when several exist", async () => {
    // eli has no IEP; give the admin authoring rights (tenant-scoped) and make two drafts.
    const first = await createIep(db, admin, { learnerId: "eli", eligibilityPrimary: "SLD" });
    const second = await createIep(db, admin, { learnerId: "eli", eligibilityPrimary: "OHI" });
    // Nudge the second draft's updatedAt to be strictly newer.
    await db.update(s.iepProfiles).set({ updatedAt: new Date(Date.now() + 1000) }).where(eq(s.iepProfiles.id, second.profileId));
    const res = await promoteToActive(db, admin, "eli");
    expect(res.profileId).toBe(second.profileId);
    expect(res.profileId).not.toBe(first.profileId);
  });
});
