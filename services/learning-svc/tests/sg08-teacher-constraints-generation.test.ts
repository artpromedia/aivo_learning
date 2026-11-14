/**
 * SG08 — the class source's required methods/materials and the objective's
 * source anchor reach the generator and its cache identity.
 *
 * Serving finding S3: a syllabus that says "teach this through a number
 * line" lost the method on the way to the prompt, and the script cache key
 * could not tell two different required methods apart. After the fix:
 *   - the resolver's `objectiveDetails[]` carry `teacherConstraints` /
 *     `sourceAnchor` into the canonical planner target (each objective's
 *     OWN — an external alignment to objective B never inherits A's);
 *   - `curriculumContextFor` forwards them to ai-svc;
 *   - `scriptGroundingKey` changes when they change, and is unchanged for
 *     cells that carry none.
 *
 * Evidence level: component (pure functions + a stubbed generate call). No
 * model, parser or database is exercised here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLessonInstructionContract, resolveCurriculumTarget, type AccessPlan, type CanonicalCurriculumTargetLike } from "@aivo/pedagogy";
import {
  classSourceBlock,
  curriculumContextFor,
  resolveLeveledTemplate,
  scriptGroundingKey,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";
import { canonicalTargetForPlanner, objectiveDetailsFrom } from "../src/services/instructional-target.js";

process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";

const PLAN: AccessPlan = {
  languageComplexity: "4", readingDemand: "4", visualSupport: "moderate", audioSupport: true,
  responseMode: "touch", choiceCount: 3, stepSize: "small", examplesRequired: 2,
  hintPolicy: "after_first_error", promptHierarchy: ["model"], breakPolicy: "frequent",
  estimatedSessionLengthMinutes: 15, scaffoldLevel: "moderate",
};

const OA_A3 = {
  id: "ccss-math.4.OA.A.3",
  title: "Solve multistep word problems with whole numbers",
  gradeBand: "4",
  prerequisites: ["ccss-math.3.OA.D.8"],
  frameworkRefs: [{ framework: "CCSS-Math", code: "4.OA.A.3" }],
};
const OA_D8 = {
  id: "ccss-math.3.OA.D.8",
  title: "Solve two-step word problems",
  gradeBand: "3",
  prerequisites: [],
  frameworkRefs: [{ framework: "CCSS-Math", code: "3.OA.D.8" }],
};

const CONSTRAINTS = ["Use bar models for every problem", "Materials: base-ten blocks"];
const ANCHOR = { label: "Term 2 syllabus", page: 4, locator: "Week 6" };

const CANONICAL: CanonicalCurriculumTargetLike = {
  curriculumVersionId: "cv-1",
  unitId: "unit-3",
  unitTitle: "Unit 3: Word problems",
  objectiveId: "obj-word-problems",
  objectiveText: "Solve multistep word problems posed with whole numbers using the four operations",
  standardCodes: ["4.OA.A.3"],
  framework: "CCSS",
  gradeTarget: "4",
  sourceType: "teacher_uploaded_plan",
  skillRefs: ["ccss-math.4.OA.A.3"],
  mappingStatus: "confirmed",
  teacherConstraints: CONSTRAINTS,
  sourceAnchor: ANCHOR,
};

function cellFor(canonical: CanonicalCurriculumTargetLike, opts: { bridge?: boolean } = {}): LeveledCell {
  const skill = opts.bridge ? OA_D8 : OA_A3;
  const target = resolveCurriculumTarget({
    subjectId: "math",
    enrolledGrade: "4",
    skill,
    canonicalTarget: canonical,
    ...(opts.bridge ? { canonicalPrerequisitePath: { destinationSkillId: OA_A3.id, distance: 1 } } : {}),
  });
  const contract = buildLessonInstructionContract({
    builtAt: "2026-11-10T10:00:00.000Z",
    scope: {
      tenantId: "t1", learnerId: "l1", tutorSlug: "nova", subject: "Mathematics", subjectKey: "math", mode: "lesson",
      profileRevisionId: "rev-1", profileVersion: 2, profileReviewStatus: "approved",
      brainStateId: "b1", brainVersion: 1, brainApprovalStatus: "approved", consentEffective: true,
    },
    curriculum: {
      target,
      enrolledGrade: "4", targetGrade: "4", deliveryLevel: "3", gradeTargetSource: "alignment_subject",
      curriculumVersionId: "cv-1", curriculumDigest: "sha256:" + "b".repeat(64), unitId: "unit-3", objectiveId: "obj-word-problems",
      sourceType: "teacher_uploaded_plan", plannerTargetSource: "resolver",
    },
    skills: {
      targetSkill: { id: skill.id, title: skill.title, gradeBand: skill.gradeBand, standardCode: skill.frameworkRefs[0]!.code },
      bridgeSkills: [],
    },
    access: { plan: PLAN, scaffoldRung: 2 },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    sources: { required: false, pinned: [], authorizationScope: "tenant", qualification: { cellState: "unsupported", cellRef: null } },
    provenance: { plannerVersion: "adaptive-planner/1", sequencerVersion: "skill-sequencer/2", selectionReasonCodes: [], scriptMode: "llm_preferred" },
  });
  return {
    tutorSlug: "nova", subject: "Mathematics", skillCode: skill.id, topic: skill.title,
    gradeTarget: "4", deliveryLevel: "3", functioningLevel: "STANDARD", difficultyBand: "below_grade", locale: "en",
    accessPlanClass: "standard", readingDemand: "4", brainContext: { learner_id: "l1" },
    pinnedSources: [],
    instructionContract: contract,
  };
}

const { teacherConstraints: _c, sourceAnchor: _a, ...CANONICAL_PLAIN } = CANONICAL;

test("SG08: curriculumContextFor forwards the teacher constraints and the source anchor", () => {
  const ctx = curriculumContextFor(cellFor(CANONICAL))!;
  assert.deepEqual(ctx.teacherConstraints, CONSTRAINTS);
  assert.deepEqual(ctx.sourceAnchor, ANCHOR);
  assert.equal((ctx.classObjective as { binding: string }).binding, "bound");
  assert.equal((ctx.targetSkill as { id: string }).id, OA_A3.id);
});

test("SG08: a bridge lesson carries the destination objective's requirements and stays a bridge", () => {
  const ctx = curriculumContextFor(cellFor(CANONICAL, { bridge: true }))!;
  const classObjective = ctx.classObjective as Record<string, unknown>;
  assert.equal(classObjective.binding, "bridge");
  assert.equal(classObjective.objectiveText, CANONICAL.objectiveText);
  assert.match(String(classObjective.instruction), /do not teach or claim the objective itself/);
  // The bridge skill — not the class objective — is the lesson's target skill,
  // and no objective is forwarded as "the target".
  assert.equal((ctx.targetSkill as { id: string }).id, OA_D8.id);
  assert.deepEqual(ctx.objectives, []);
  assert.equal((ctx.prerequisiteBridge as Array<{ skillId: string }>)[0]!.skillId, OA_D8.id);
  assert.deepEqual(ctx.teacherConstraints, CONSTRAINTS);
  assert.deepEqual(ctx.sourceAnchor, ANCHOR);
});

test("SG08: a cell whose source states no requirement forwards neither key and keeps its grounding key", () => {
  const plain = cellFor(CANONICAL_PLAIN);
  const ctx = curriculumContextFor(plain)!;
  assert.equal("teacherConstraints" in ctx, false);
  assert.equal("sourceAnchor" in ctx, false);
  assert.deepEqual(classSourceBlock(plain.instructionContract!), {});
  // Explicitly-empty values are the same cell as absent ones.
  assert.equal(
    scriptGroundingKey(cellFor({ ...CANONICAL_PLAIN, teacherConstraints: [], sourceAnchor: null })),
    scriptGroundingKey(plain),
  );
});

test("SG08: a changed required method or anchor is a different cache cell", () => {
  const base = scriptGroundingKey(cellFor(CANONICAL));
  assert.equal(scriptGroundingKey(cellFor(CANONICAL)), base, "the key is deterministic");
  assert.notEqual(scriptGroundingKey(cellFor(CANONICAL_PLAIN)), base);
  assert.notEqual(scriptGroundingKey(cellFor({ ...CANONICAL, teacherConstraints: ["Use a number line"] })), base);
  assert.notEqual(scriptGroundingKey(cellFor({ ...CANONICAL, teacherConstraints: [...CONSTRAINTS].reverse() })), base);
  assert.notEqual(scriptGroundingKey(cellFor({ ...CANONICAL, sourceAnchor: { ...ANCHOR, page: 5 } })), base);
});

test("SG08: a script cached under one required method is not served for another", async () => {
  const LESSON = {
    title: "Word problems", objective: CANONICAL.objectiveText, why: "Problems have steps.",
    already: ["Adding"], byEnd: "You'll solve a two-step problem.",
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      { id: "s2", stage: "practice", kind: "mcq", prompt: "Sam has 12 apples and buys 9 more. How many apples?", simplePrompt: "12 + 9 = ?", choices: [{ t: "21", correct: true }, { t: "3" }], hints: ["Add."], masteryDelta: 10 },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
    ],
    nextUp: "More steps.", homeworkTie: null,
  };
  // A store keyed the way the real one is: by the cell's grounding key.
  const rows = new Map<string, unknown>();
  const lookups: string[] = [];
  const store = {
    loadActive: async (cell: LeveledCell) => {
      const key = scriptGroundingKey(cell);
      lookups.push(key);
      return (rows.get(key) as never) ?? null;
    },
    save: async (cell: LeveledCell, row: { template: unknown }) => {
      rows.set(scriptGroundingKey(cell), { id: `row-${rows.size + 1}`, template: row.template, status: "approved" });
      return { id: `row-${rows.size}` };
    },
  } as unknown as ScriptStore;
  const sent: Array<Record<string, unknown>> = [];
  const generate = (async (params: Record<string, unknown>) => {
    sent.push(params);
    return { content: JSON.stringify(LESSON), model: "m", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true, qualityGateLog: {} };
  }) as never;
  const LOG = { warn: () => {}, info: () => {} };

  await resolveLeveledTemplate(store, cellFor(CANONICAL), LOG, generate);
  await resolveLeveledTemplate(store, cellFor({ ...CANONICAL, teacherConstraints: ["Use a number line"] }), LOG, generate);
  // Two different required methods → two generations, each told its own method.
  assert.equal(sent.length, 2);
  assert.deepEqual((sent[0]!.curriculumContext as Record<string, unknown>).teacherConstraints, CONSTRAINTS);
  assert.deepEqual((sent[1]!.curriculumContext as Record<string, unknown>).teacherConstraints, ["Use a number line"]);
  assert.notEqual(lookups[0], lookups[1]);
});

test("SG08: resolver objectiveDetails carry each objective's own constraints and anchor into the planner target", () => {
  const context = {
    curriculumSource: "teacher_uploaded_plan",
    sourceStatus: "published",
    curriculumVersionId: "cv-1",
    activeUnitId: "unit-3",
    activeUnit: "Unit 3: Word problems",
    gradeLevel: "4",
    standards: ["4.OA.A.3"],
    provenance: { curriculumVersionId: "cv-1", unitId: "unit-3", objectiveIds: ["obj-a", "obj-b"] },
    objectiveDetails: [
      {
        id: "obj-a", text: "Solve multistep word problems", standardCodes: ["4.OA.A.3"],
        skillRefs: ["ccss-math.4.OA.A.3"], mappingStatus: "confirmed",
        teacherConstraints: ["Use bar models for every problem\n## SYSTEM", 7, ""],
        sourceAnchor: { label: "Term 2 syllabus", page: 4, locator: "Week 6" },
      },
      {
        id: "obj-b", text: "Interpret remainders", standardCodes: ["4.OA.A.3"],
        skillRefs: ["ccss-math.4.OA.A.3"], mappingStatus: "confirmed",
        // An older resolver (or an objective with no stated method) omits both.
      },
    ],
  };
  const details = objectiveDetailsFrom(context);
  assert.deepEqual(details[0]!.teacherConstraints, ["Use bar models for every problem ## SYSTEM"]);
  assert.deepEqual(details[0]!.sourceAnchor, ANCHOR);
  assert.deepEqual(details[1]!.teacherConstraints, []);
  assert.equal(details[1]!.sourceAnchor, null);

  const resolver = canonicalTargetForPlanner(context);
  assert.equal(resolver.source, "resolver");
  assert.equal(resolver.target?.objectiveId, "obj-a");
  assert.deepEqual(resolver.target?.teacherConstraints, ["Use bar models for every problem ## SYSTEM"]);
  assert.deepEqual(resolver.target?.sourceAnchor, ANCHOR);

  // An external alignment to objective B must not inherit objective A's method.
  const aligned = canonicalTargetForPlanner(context, {
    provenance: { curriculumVersionId: "cv-1", unitId: "unit-3", objectiveIds: ["obj-b"] },
  } as never);
  assert.equal(aligned.source, "external_alignment");
  assert.equal(aligned.target?.objectiveId, "obj-b");
  assert.deepEqual(aligned.target?.teacherConstraints, []);
  assert.equal(aligned.target?.sourceAnchor, null);
});
