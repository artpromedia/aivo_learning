import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import { seed } from "../../../db/seed";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../../../core/rbac";
import { _resetSubscribers } from "../../../events/bus";
import {
  addGoal, addAccommodation, toggleAccommodation, logGoalProgress, editPlaafp,
  amendIep, scheduleMeeting, captureSignature, promoteToActive, createIep,
  getLivingIep, listGoalBank, exportIep, renderIepExport, listAuthorableLearners, listIepPeople,
} from "../service";
import { driveToActive } from "./lifecycle-helpers";

const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
const stranger: Actor = { id: "other-parent", role: "parent", tenantId: T };

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  // F-15: read-scope now requires a real relationship. The case manager is seeded onto
  // liam's caseload; the from-scratch authoring tests target "eli" (a seeded learner with
  // no IEP), so give the same teacher an ACCEPTED caseload link to eli — mirroring how a
  // district assigns a learner to a case manager before they author the IEP.
  await db.insert(s.learnerTeachers).values({ tenantId: T, learnerId: "eli", teacherId: teacher.id, status: "ACCEPTED" });
  _resetSubscribers();
});

describe("F-03 add-goal persists", () => {
  it("writes a real goal row that survives re-read", async () => {
    const before = (await getLivingIep(db, teacher, "liam"))!.goals.length;
    const res = await addGoal(db, teacher, "liam", { domain: "Writing", standard: "CCSS.W.3.1", text: "By May 2027, Liam will write a paragraph with a topic sentence in 4/5 samples." });
    expect(res.goal.id).toBeTruthy();
    // re-read from DB
    const rows = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, res.goal.id));
    expect(rows.length).toBe(1);
    expect(rows[0].domain).toBe("Writing");
    const after = (await getLivingIep(db, teacher, "liam"))!.goals.length;
    expect(after).toBe(before + 1);
    // a revision was appended
    const revs = await db.select().from(s.iepRevisions).where(eq(s.iepRevisions.profileId, "iep-liam"));
    expect(revs.some((r) => r.section === "goals")).toBe(true);
  });

  it("add-from-bank links the template domain/standard", async () => {
    const [tpl] = await db.select().from(s.goalBank).where(eq(s.goalBank.tenantId, T)).limit(1);
    const res = await addGoal(db, teacher, "liam", { domain: "General", text: tpl.text, goalBankId: tpl.id });
    const [row] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, res.goal.id));
    expect(row.domain).toBe(tpl.domain);
    expect(row.standard).toBe(tpl.standard);
  });

  it("rejects a stranger and empty text", async () => {
    await expect(addGoal(db, stranger, "liam", { domain: "X", text: "y" })).rejects.toThrow("forbidden");
    await expect(addGoal(db, teacher, "liam", { domain: "X", text: "  " })).rejects.toThrow("goal_text_required");
  });
});

describe("F-03 add + toggle accommodation persists", () => {
  it("adds a real accommodation and toggles it, both reflected on re-read", async () => {
    const add = await addAccommodation(db, teacher, "liam", { name: "Noise-cancelling headphones", detail: "During tests" });
    const [row] = await db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.id, add.accommodation.id));
    expect(row.name).toBe("Noise-cancelling headphones");
    expect(row.enabled).toBe(true);

    await toggleAccommodation(db, teacher, "liam", add.accommodation.id, false, "Team agreed to trial without headphones");
    const [after] = await db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.id, add.accommodation.id));
    expect(after.enabled).toBe(false);

    const iep = await getLivingIep(db, teacher, "liam");
    expect(iep!.accommodations.find((a) => a.id === add.accommodation.id)!.enabled).toBe(false);
  });
});

describe("F-03 log goal progress persists + recomputes", () => {
  it("appends a timeline row and updates blended pct", async () => {
    const before = await db.select().from(s.iepGoalProgress).where(and(eq(s.iepGoalProgress.tenantId, T), eq(s.iepGoalProgress.goalId, "g2")));
    const res = await logGoalProgress(db, teacher, "liam", "g2", 90, "great session");
    expect(res.goal.id).toBe("g2");
    const after = await db.select().from(s.iepGoalProgress).where(and(eq(s.iepGoalProgress.tenantId, T), eq(s.iepGoalProgress.goalId, "g2")));
    expect(after.length).toBe(before.length + 1);
    expect(after.some((e) => e.source === "manual" && e.value === 90 && e.note === "great session")).toBe(true);
    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.id, "g2"));
    expect(goal.pct).toBeGreaterThan(0);
  });
});

describe("F-03 edit PLAAFP + schedule meeting + amend persist", () => {
  it("edits a present-levels narrative", async () => {
    const res = await editPlaafp(db, teacher, "liam", "p1", "Updated reading narrative for the meeting.");
    expect(res.plaafp.text).toContain("Updated reading");
    const [row] = await db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.id, "p1"));
    expect(row.text).toBe("Updated reading narrative for the meeting.");
  });
  it("schedules a real meeting", async () => {
    const before = (await getLivingIep(db, teacher, "liam"))!.meetings.length;
    const res = await scheduleMeeting(db, teacher, "liam", { title: "Transition planning", scheduledFor: new Date(Date.now() + 10 * 86_400_000).toISOString() });
    const [row] = await db.select().from(s.iepMeetings).where(eq(s.iepMeetings.id, res.meeting.id));
    expect(row.title).toBe("Transition planning");
    expect(row.tagKind).toBe("upcoming");
    const after = (await getLivingIep(db, teacher, "liam"))!.meetings.length;
    expect(after).toBe(before + 1);
  });
  it("records an amendment revision + a REAL retrievable PWN artifact", async () => {
    const res = await amendIep(db, teacher, "liam", "Add 30 min/wk OT per parent request.");
    // The PWN is a real, resolvable download route now — not a `pwn://` stub.
    expect(res.pwnUrl).toMatch(/^\/api\/iep\/liam\/pwn\/[^/]+$/);
    const revs = await db.select().from(s.iepRevisions).where(and(eq(s.iepRevisions.profileId, "iep-liam"), eq(s.iepRevisions.section, "amendment")));
    expect(revs.length).toBe(1);
  });
});

describe("F-24 e-signature capture (ADR 0010: own signature, version-bound)", () => {
  it("stores a version-bound signature record and flips the signer's state", async () => {
    // ppl-reyes is a seeded unsigned signer; signatures are personal legal acts,
    // so the SIGNER signs — nobody signs for someone else.
    const [signer] = await db.select().from(s.iepSigners).where(and(eq(s.iepSigners.profileId, "iep-liam"), eq(s.iepSigners.personId, "ppl-reyes")));
    const reyes: Actor = { id: "ppl-reyes", role: "therapist", tenantId: T };
    const res = await captureSignature(db, reyes, "liam", { signerId: signer.id, typedName: "D. Reyes" });
    expect(res.signed).toBe(true);
    const records = await db.select().from(s.iepSignatures).where(eq(s.iepSignatures.signerId, signer.id));
    expect(records.length).toBe(1);
    expect(records[0].typedName).toBe("D. Reyes");
    expect(records[0].signedByActorId).toBe("ppl-reyes");
    // Bound to the EXACT current immutable version (id + content hash).
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, "iep-liam"));
    expect(records[0].versionId).toBe(profile.currentVersionId);
    expect(records[0].versionHash.length).toBeGreaterThan(0);
    expect(records[0].validity).toBe("valid");
    const [updated] = await db.select().from(s.iepSigners).where(eq(s.iepSigners.id, signer.id));
    expect(updated.signed).toBe(true);
    // reflected on re-read
    const iep = await getLivingIep(db, teacher, "liam");
    expect(iep!.signers.find((x) => x.id === signer.id)!.signed).toBe(true);
  });
  it("rejects signing for someone else and requires a typed name", async () => {
    const [signer] = await db.select().from(s.iepSigners).where(and(eq(s.iepSigners.profileId, "iep-liam"), eq(s.iepSigners.personId, "ppl-reyes")));
    await expect(captureSignature(db, teacher, "liam", { signerId: signer.id, typedName: "Forged" })).rejects.toThrow("signature_must_be_own");
    const reyes: Actor = { id: "ppl-reyes", role: "therapist", tenantId: T };
    await expect(captureSignature(db, reyes, "liam", { signerId: signer.id, typedName: "  " })).rejects.toThrow("typed_name_required");
  });
});

describe("F-04 from-scratch creation wizard persists a draft", () => {
  it("creates a draft profile with all child sections that survive re-read", async () => {
    // eli has no IEP in the seed
    const res = await createIep(db, teacher, {
      learnerId: "eli",
      eligibilityPrimary: "Specific Learning Disability (SLD)",
      reviewDate: new Date(Date.now() + 365 * 86_400_000).toISOString(),
      presentLevels: [{ area: "Reading", text: "Decodes CVC words; comprehension emerging." }],
      goals: [{ domain: "Reading", standard: "CCSS.RF.4.3", text: "By June 2027, Eli will decode multisyllabic words with 80% accuracy." }],
      accommodations: [{ name: "Extended time", detail: "1.5x" }, { name: "Reduced items", kind: "modification" }],
      services: [{ name: "Resource support", minutesPerWeek: 120 }],
      signers: [{ personId: "ppl-alvarez", role: "Case manager" }],
    });
    expect(res.status).toBe("draft");
    const [profile] = await db.select().from(s.iepProfiles).where(eq(s.iepProfiles.id, res.profileId));
    expect(profile.status).toBe("draft");
    expect(profile.eligibilityPrimary).toBe("Specific Learning Disability (SLD)");
    expect((await db.select().from(s.iepPlaafp).where(eq(s.iepPlaafp.profileId, res.profileId))).length).toBe(1);
    expect((await db.select().from(s.iepGoals).where(eq(s.iepGoals.profileId, res.profileId))).length).toBe(1);
    expect((await db.select().from(s.iepAccommodations).where(eq(s.iepAccommodations.profileId, res.profileId))).length).toBe(2);
    expect((await db.select().from(s.iepServices).where(eq(s.iepServices.profileId, res.profileId))).length).toBe(1);
    // The explicit signer plus the policy-derived roster (parents, case manager, school admin).
    const signerRows = await db.select().from(s.iepSigners).where(eq(s.iepSigners.profileId, res.profileId));
    expect(signerRows.some((sg) => sg.personId === "ppl-alvarez")).toBe(true);
    expect(signerRows.length).toBeGreaterThanOrEqual(1);
    // getLivingIep now finds the freshly-authored draft
    const iep = await getLivingIep(db, teacher, "eli");
    expect(iep).toBeTruthy();
    expect(iep!.status).toBe("draft");
    expect(iep!.goals.length).toBe(1);
  });

  it("requires eligibility primary", async () => {
    await expect(createIep(db, teacher, { learnerId: "eli", eligibilityPrimary: "  " })).rejects.toThrow("eligibility_primary_required");
  });

  it("lists authorable learners and people for the wizard", async () => {
    const learners = await listAuthorableLearners(db, teacher);
    const liam = learners.find((l) => l.id === "liam");
    expect(liam!.hasActive).toBe(true);
    const eli = learners.find((l) => l.id === "eli");
    expect(eli!.hasIep).toBe(false);
    const people = await listIepPeople(db, teacher);
    expect(people.length).toBeGreaterThan(0);
  });
});

describe("ADR 0010 activation gate + F-25 one-active guard", () => {
  const completeDraft = (learnerId: string, eligibility: string) => ({
    learnerId,
    eligibilityPrimary: eligibility,
    presentLevels: [{ area: "Reading", text: "Decodes CVC words; comprehension emerging across 8 probes." }],
    goals: [{ domain: "Reading", text: "By June 2027, will decode multisyllabic words with 80% accuracy.", baseline: "55%", target: "80%", measure: "CBM oral reading", criteria: "80% across 3 consecutive probes" }],
    accommodations: [{ name: "Extended time", detail: "1.5x" }],
  });

  it("blocks the direct promote path until the full chain completes, then activates", async () => {
    const created = await createIep(db, teacher, completeDraft("eli", "SLD"));
    let iep = await getLivingIep(db, teacher, "eli");
    expect(iep!.status).toBe("draft");
    // The ungated promote is gone: without reviews/approvals/consent/signatures it fails closed.
    await expect(promoteToActive(db, teacher, "eli", created.profileId)).rejects.toThrow("activation_blocked");
    // Walking the governed chain activates.
    const result = await driveToActive(db, "eli", created.profileId);
    expect(result.activated).toBe(true);
    iep = await getLivingIep(db, teacher, "eli");
    expect(iep!.status).toBe("active");
    // The activated version carries a downloadable signed artifact.
    const [version] = await db.select().from(s.iepVersions).where(eq(s.iepVersions.id, result.versionId!));
    expect(version.status).toBe("active");
    expect(version.signedArtifact).toContain("<!doctype html>");
    // The tutor access plan was rebuilt from the activated version.
    const [plan] = await db.select().from(s.iepAccessPlans).where(and(eq(s.iepAccessPlans.tenantId, T), eq(s.iepAccessPlans.learnerId, "eli")));
    expect(plan).toBeTruthy();
    expect(plan.activeVersionId).toBe(result.versionId);
  });

  it("supersedes the existing active profile on activation of a replacement (no duplicate actives)", async () => {
    // liam already has an active seeded profile; author a replacement and drive it through the chain
    const draft = await createIep(db, teacher, completeDraft("liam", "AUT"));
    const result = await driveToActive(db, "liam", draft.profileId);
    expect(result.activated).toBe(true);
    expect(result.supersededProfileId).toBe("iep-liam");
    const rows = await db.select().from(s.iepProfiles).where(and(eq(s.iepProfiles.tenantId, T), eq(s.iepProfiles.learnerId, "liam")));
    const actives = rows.filter((p) => p.status === "active");
    expect(actives.length).toBe(1);
    expect(actives[0].id).toBe(draft.profileId);
    // The superseded profile keeps its history in the canonical lifecycle column.
    expect(rows.find((p) => p.id === "iep-liam")!.lifecycleState).toBe("superseded");
  });

  it("getLivingIep selects deterministically: active over draft", async () => {
    // liam has an active seeded profile + we add a draft; read must return the active one
    await createIep(db, teacher, { learnerId: "liam", eligibilityPrimary: "AUT", goals: [{ domain: "Reading", text: "draft goal" }] });
    const iep = await getLivingIep(db, teacher, "liam");
    expect(iep!.status).toBe("active");
    expect(iep!.eligibility.primary).toBe("Autism (AUT)"); // the seeded active profile
  });
});

describe("F-12 real export", () => {
  it("returns a same-origin download URL and renders real HTML with the learner's data", async () => {
    const res = await exportIep(db, teacher, "liam");
    expect(res.url).toBe("/api/iep/liam/export");
    expect(res.filename).toContain("Liam-Hill");
    const doc = await renderIepExport(db, teacher, "liam");
    expect(doc).toBeTruthy();
    expect(doc!.html).toContain("Liam Hill");
    expect(doc!.html).toContain("Annual Goals");
    expect(doc!.html.startsWith("<!doctype html>")).toBe(true);
    expect(doc!.html).not.toContain("export://");
  });
});

describe("goal bank still lists", () => {
  it("returns seeded bank items", async () => {
    expect((await listGoalBank(db, teacher)).length).toBeGreaterThan(0);
  });
});
