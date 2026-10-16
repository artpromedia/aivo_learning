/**
 * R04 reproduction (red-team review Oct 2026): the generated-script cache
 * lookup keyed on tutor, skill, grade target, delivery level, reading
 * demand, a coarse access class, locale and the prompt/model versions — not
 * on the canonical objective, curriculum version/digest or the complete
 * effective access constraints. A curriculum reference was STORED but was
 * not part of the lookup, so a same-cell hit could re-serve content after
 * a curriculum change or across materially different access needs.
 *
 * Contract after the fix: ONE grounding key (scriptGroundingKey) over the
 * immutable curriculum/objective/source bundle, the content-relevant access
 * fingerprint, the language pair, the schema/evaluator versions and the
 * authorization scope — and the DB lookup queries by it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Column, SQL } from "drizzle-orm";
import { buildLessonInstructionContract, type AccessPlan, type LessonInstructionContract } from "@aivo/pedagogy";
import { dbScriptStore, scriptGroundingKey, type LeveledCell } from "../src/services/lesson-script-generator.js";

const PLAN: AccessPlan = {
  languageComplexity: "4", readingDemand: "4", visualSupport: "moderate", audioSupport: true,
  responseMode: "touch", choiceCount: 3, stepSize: "small", examplesRequired: 2,
  hintPolicy: "after_first_error", promptHierarchy: ["model"], breakPolicy: "frequent",
  estimatedSessionLengthMinutes: 15, scaffoldLevel: "moderate",
};

function contract(mut: (c: Parameters<typeof buildLessonInstructionContract>[0]) => void = () => {}): LessonInstructionContract {
  const input: Parameters<typeof buildLessonInstructionContract>[0] = {
    builtAt: "2026-10-15T10:00:00.000Z",
    scope: {
      tenantId: "t1", learnerId: "l1", tutorSlug: "nova", subject: "Mathematics", subjectKey: "math", mode: "lesson",
      profileRevisionId: "rev-1", profileVersion: 2, profileReviewStatus: "approved",
      brainStateId: "b1", brainVersion: 1, brainApprovalStatus: "approved", consentEffective: true,
    },
    curriculum: {
      target: {
        subjectId: "Mathematics", targetGrade: "6", framework: "CCSS", standardCode: "6.RP.A.2",
        standardDescription: "d", unit: "Ratios", lessonObjective: "Use ratio reasoning to solve unit-rate problems.",
        prerequisiteSkills: [], targetSkillId: "ccss-math.6.RP.A.2", curriculumSource: "teacher_plan",
        objectiveGradeBand: "6", targetStatus: "validated", creditsTargetGrade: true, remediation: null,
      },
      enrolledGrade: "6", targetGrade: "6", deliveryLevel: "4", gradeTargetSource: "alignment",
      curriculumVersionId: "cv-1", curriculumDigest: "sha256:" + "1".repeat(64), objectiveId: "obj-1",
    },
    skills: { targetSkill: { id: "ccss-math.6.RP.A.2", title: "t", gradeBand: "6", standardCode: "6.RP.A.2" }, bridgeSkills: [] },
    access: { plan: PLAN, requiredAccommodations: [], scaffoldRung: 1 },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    sources: { required: false, pinned: [], authorizationScope: "global", qualification: { cellState: "unsupported", cellRef: null } },
    provenance: { plannerVersion: "p", sequencerVersion: "s", selectionReasonCodes: [], scriptMode: "llm_preferred" },
  };
  mut(input);
  return buildLessonInstructionContract(input);
}

function cellWith(c: LessonInstructionContract): LeveledCell {
  return {
    tutorSlug: "nova", subject: "Mathematics", skillCode: "ccss-math.6.RP.A.2", topic: "t", gradeTarget: "6",
    deliveryLevel: "4", functioningLevel: "STANDARD", difficultyBand: "below_grade", locale: "en",
    accessPlanClass: "standard", readingDemand: "4", brainContext: {}, instructionContract: c,
  };
}

test("R04: the grounding key changes with curriculum version, objective, source digest, access needs and language pair", () => {
  const base = scriptGroundingKey(cellWith(contract()));
  assert.match(base, /^sha256:[0-9a-f]{64}$/);
  const changedVersion = scriptGroundingKey(cellWith(contract((i) => { i.curriculum.curriculumVersionId = "cv-2"; })));
  const changedObjective = scriptGroundingKey(cellWith(contract((i) => { i.curriculum.target!.lessonObjective = "A different teacher objective"; })));
  const changedDigest = scriptGroundingKey(cellWith(contract((i) => { i.curriculum.curriculumDigest = "sha256:" + "2".repeat(64); })));
  const changedAccess = scriptGroundingKey(cellWith(contract((i) => { i.access.plan = { ...PLAN, responseMode: "aac", choiceCount: 2 }; })));
  const changedLanguage = scriptGroundingKey(cellWith(contract((i) => { i.language.targetLanguage = "es"; })));
  const changedScope = scriptGroundingKey(cellWith(contract((i) => { i.sources = { required: true, pinned: [{ sourceId: "c1", contentHash: "sha256:" + "a".repeat(64) }], authorizationScope: "tenant", qualification: { cellState: "unsupported", cellRef: null } }; })));
  for (const k of [changedVersion, changedObjective, changedDigest, changedAccess, changedLanguage, changedScope]) {
    assert.notEqual(k, base);
  }
});

test("R04: the key carries NO learner identity — two learners with the same contract bundle share it", () => {
  const a = scriptGroundingKey(cellWith(contract()));
  const b = scriptGroundingKey(cellWith(contract((i) => { i.scope.learnerId = "l2"; i.scope.profileRevisionId = "rev-9"; i.access.scaffoldRung = 3; })));
  assert.equal(a, b);
});

test("R04: a tenant-scoped source bundle never shares across tenants", () => {
  const scoped = (tenantId: string) =>
    scriptGroundingKey(cellWith(contract((i) => {
      i.scope.tenantId = tenantId;
      i.sources = { required: true, pinned: [{ sourceId: "c1", contentHash: "sha256:" + "a".repeat(64) }], authorizationScope: "tenant", qualification: { cellState: "unsupported", cellRef: null } };
    })));
  assert.notEqual(scoped("t1"), scoped("t2"));
});

/** Column names referenced by a drizzle condition tree. */
function columnsIn(node: unknown, out = new Set<string>()): Set<string> {
  if (node instanceof Column) out.add(node.name);
  else if (node instanceof SQL) for (const c of node.queryChunks) columnsIn(c, out);
  else if (Array.isArray(node)) for (const c of node) columnsIn(c, out);
  return out;
}

test("R04: dbScriptStore.loadActive queries by the grounding key (the stored curriculum reference is part of the lookup)", async () => {
  let where: unknown = null;
  const fakeDb = {
    select: () => ({
      from: () => ({
        where: (cond: unknown) => {
          where = cond;
          return { orderBy: () => ({ limit: async () => [] }) };
        },
      }),
    }),
  };
  await dbScriptStore(fakeDb).loadActive(cellWith(contract()));
  const cols = columnsIn(where);
  assert.ok(cols.has("grounding_key"), `lookup must bind the grounding key; saw ${[...cols].join(", ")}`);
});
