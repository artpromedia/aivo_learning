/**
 * Cross-role shared assessment — the SAME instrument is served to whichever role
 * is signed in (parent / teacher / caregiver / therapist), each stored as its own
 * role-tagged row for the same learner. Verifies the multi-rater store + access
 * (relationship-scoped, F-15) and the draft key scheme end-to-end (save a section,
 * reload, rehydrate).
 */
import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { learnerAssessments } from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { assessmentAccess, canAssess, getOrCreateAssessment, saveSection } from "../services/assessment/store";
import { applyGuardianRoster, resetGuardianScopeSyncTtl } from "../services/family/guardian-scope-sync";
import {
  ASSESSMENT_SECTIONS,
  answerKey,
  readAnswer,
  isQuestionAnswered,
  type AssessmentAnswers,
} from "../../lib/assessment/instrument";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

// Seed relationships: Sarah (parent) + Grandma Lee (caregiver) guard Liam;
// Ms. Alvarez (ppl-alvarez) has ACCEPTED learner_teachers links to liam/maya/ava/zoe
// (NOT noah); D. Reyes (ppl-reyes) delivers an IEP service for liam (caseload).
const parent = { id: "sarah", role: "parent" as const, tenantId: T };
const caregiver = { id: "grandma-lee", role: "caregiver" as const, tenantId: T };
const teacher = { id: "ppl-alvarez", role: "teacher" as const, tenantId: T };
const unlinkedTeacher = { id: "ms-johnson", role: "teacher" as const, tenantId: T };
const therapist = { id: "ppl-reyes", role: "therapist" as const, tenantId: T };
const offCaseloadTherapist = { id: "david-reyes", role: "therapist" as const, tenantId: T };
const stranger = { id: "stranger", role: "parent" as const, tenantId: T };
const learner = { id: "liam", role: "learner" as const, tenantId: T };

describe("cross-role assessment access (relationship-scoped, fail closed)", () => {
  it("parent and caregiver with an accepted relationship (guardianIds) may assess; a stranger may not", async () => {
    expect(await canAssess(db, parent, "liam")).toBe(true);
    expect(await canAssess(db, caregiver, "liam")).toBe(true);
    expect(await canAssess(db, stranger, "liam")).toBe(false);
  });

  it("a teacher may assess ONLY learners with an ACCEPTED learner_teachers link", async () => {
    expect(await canAssess(db, teacher, "liam")).toBe(true);
    // Same tenant, no relationship row → fail closed (was tenant-wide before).
    expect(await canAssess(db, unlinkedTeacher, "liam")).toBe(false);
    // The relationship is per-learner: noah is not on Ms. Alvarez's caseload.
    expect(await canAssess(db, teacher, "noah")).toBe(false);
  });

  it("a therapist may assess ONLY learners on their IEP-service caseload", async () => {
    expect(await canAssess(db, therapist, "liam")).toBe(true);
    // Same tenant, no caseload row → fail closed (was tenant-wide before).
    expect(await canAssess(db, offCaseloadTherapist, "liam")).toBe(false);
  });

  it("a learner may not provide an assessment", async () => {
    expect(await canAssess(db, learner, "liam")).toBe(false);
  });

  it("a parent holding a live co-parent seat may provide their own assessment, from their own tenant", async () => {
    resetGuardianScopeSyncTtl();
    const coParent = { id: "co-parent", role: "parent" as const, tenantId: "co-parent-home" };
    expect(await assessmentAccess(db, coParent, "liam")).toBeNull();
    await applyGuardianRoster(db, coParent, [{ id: "liam", name: "Liam", relationship: "co_parent", permissions: [] }]);
    expect(await assessmentAccess(db, coParent, "liam")).toBe("co_parent");
    // The seat is per learner, and it is a parent seat: no other role gains it.
    expect(await assessmentAccess(db, coParent, "noah")).toBeNull();
    expect(await assessmentAccess(db, { ...coParent, role: "caregiver" as const }, "liam")).toBeNull();
    // A full guardian keeps the relationship path.
    expect(await assessmentAccess(db, parent, "liam")).toBe("relationship");
    // A later roster without the seat closes it again.
    await applyGuardianRoster(db, coParent, [{ id: "noah", name: "Noah", relationship: "co_parent", permissions: [] }]);
    expect(await assessmentAccess(db, coParent, "liam")).toBeNull();
    resetGuardianScopeSyncTtl();
  });
});

describe("the same instrument, stored per role", () => {
  it("serves each role its own row and persists section answers", async () => {
    const p = await getOrCreateAssessment(db, parent, "liam");
    expect(p).toMatchObject({ learnerId: "liam", submitted: false });
    expect(p.completedSections).toEqual([]);

    await saveSection(db, parent, "liam", "focus", { subjects: ["math", "reading"] });
    await saveSection(db, teacher, "liam", "focus", { subjects: ["writing"] });

    const pAfter = await getOrCreateAssessment(db, parent, "liam");
    const tAfter = await getOrCreateAssessment(db, teacher, "liam");
    expect(pAfter.answers["focus.subjects"]).toEqual(["math", "reading"]);
    expect(tAfter.answers["focus.subjects"]).toEqual(["writing"]);
    expect(pAfter.completedSections).toContain("focus");

    // Two distinct rows for the same learner, discriminated by respondent role.
    const rows = await db
      .select()
      .from(learnerAssessments)
      .where(eq(learnerAssessments.learnerId, "liam"));
    const roles = rows.map((r) => r.respondentRole).sort();
    expect(roles).toEqual(["parent", "teacher"]);
  });

  it("get-or-create is idempotent per respondent (no duplicate rows)", async () => {
    await getOrCreateAssessment(db, caregiver, "liam");
    await getOrCreateAssessment(db, caregiver, "liam");
    const rows = await db
      .select()
      .from(learnerAssessments)
      .where(and(eq(learnerAssessments.learnerId, "liam"), eq(learnerAssessments.respondentId, "grandma-lee")));
    expect(rows.length).toBe(1);
  });
});

describe("draft save → reload → rehydrate (key scheme end-to-end)", () => {
  it("a saved section draft rehydrates: every question of the section resolves on reload", async () => {
    // The runner PATCHes bare field ids; the server persists them namespaced.
    await saveSection(db, parent, "maya", "sensory", {
      sensory: ["loudNoises", "crowds"],
      change: "calm",
    });

    // Reload — what GET /api/assessments/:learnerId hands back to the runner.
    const dto = await getOrCreateAssessment(db, parent, "maya");
    const answers = dto.answers as AssessmentAnswers;
    expect(answers["sensory.sensory"]).toEqual(["loudNoises", "crowds"]);
    expect(answers["sensory.change"]).toBe("calm");

    // The runner reads each question via readAnswer(section, question): every
    // question of the saved section must resolve and count as answered.
    const section = ASSESSMENT_SECTIONS.find((s) => s.key === "sensory")!;
    const sectionBag: AssessmentAnswers = {};
    for (const q of section.questions) {
      const v = readAnswer(answers, section.key, q.id);
      expect(v).toBeDefined();
      sectionBag[q.id] = v!;
    }
    expect(section.questions.every((q) => isQuestionAnswered(q, sectionBag))).toBe(true);
  });

  it("bare ids that collide across sections stay distinct when namespaced", async () => {
    // `mode` exists in BOTH communicationMode and deviceInteraction — the
    // namespaced scheme is what keeps them apart.
    await saveSection(db, parent, "maya", "communicationMode", { mode: "verbal" });
    await saveSection(db, parent, "maya", "deviceInteraction", { mode: "guided" });

    const dto = await getOrCreateAssessment(db, parent, "maya");
    const answers = dto.answers as AssessmentAnswers;
    expect(readAnswer(answers, "communicationMode", "mode")).toBe("verbal");
    expect(readAnswer(answers, "deviceInteraction", "mode")).toBe("guided");
  });

  it("legacy bare-id answers still rehydrate via the fallback", () => {
    expect(answerKey("goals", "goals")).toBe("goals.goals");
    expect(readAnswer({ goals: ["independence"] }, "goals", "goals")).toEqual(["independence"]);
    // Namespaced wins over a stale bare key.
    expect(readAnswer({ "goals.goals": ["makingFriends"], goals: ["independence"] }, "goals", "goals"))
      .toEqual(["makingFriends"]);
  });
});
