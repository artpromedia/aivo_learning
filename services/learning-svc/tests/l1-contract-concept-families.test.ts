/**
 * L-1 (staging evidence 2026-12-11): a correct lesson for ccss-math.4.NF.C.5
 * was refused as objective drift.
 *
 * Deploy - Staging run 48708540036, fixture lane, Focus strict lock: the
 * retry got 503 `lesson_gate_failed objective_drift` with
 * `contract:decimals / lesson:fractions role=target`. The skill is titled
 * "Tenths meet hundredths", which the lexicon reads as decimals only, while
 * both of its evidence statements are about fractions with denominator 10
 * and 100. This file pins:
 *   - the contract side reads the skill's own curriculum texts, and a family
 *     counts when two of them name it (contractConceptFamilies);
 *   - legitimate rewordings for 4.NF.C.5 and its neighbours pass;
 *   - real drift is still refused, including a whole-number lesson for a
 *     fraction skill whose texts mention whole numbers only once;
 *   - an unreadable contract objective stays unchecked (one-way widening);
 *   - the sweep over every serving skill widens exactly the pinned skills;
 *   - generation applies the same check before a script is stored.
 *
 * LABEL: ci-local-synthetic, against the real serving skill graphs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLessonInstructionContract, type LessonInstructionContract } from "@aivo/pedagogy";
import { SERVING_GRAPHS } from "@aivo/skill-graphs";
import { makeFakeGenerator } from "../evals/fake-generator.js";
import {
  OBJECTIVE_ALIGNMENT_GATE_KEY,
  SKILL_FAMILY_MIN_STATEMENTS,
  conceptFamiliesIn,
  contractConceptFamilies,
  corroboratedSkillFamilies,
  objectiveDriftAgainstContract,
  objectiveDriftOf,
  runObjectiveAlignmentGate,
} from "../src/services/objective-alignment-gate.js";
import { servedObjectiveContextOf } from "../src/services/served-objective-context.js";
import {
  objectiveReferenceFor,
  resolveLeveledTemplate,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";

process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";

const TENTHS = { id: "ccss-math.4.NF.C.5", title: "Tenths meet hundredths", standardCode: "CCSS.MATH.4.NF.C.5" };
const sorted = (xs: readonly string[]) => [...xs].sort();

function skill(id: string) {
  const found = SERVING_GRAPHS.flatMap((g) => g.skills).find((s) => s.id === id);
  assert.ok(found, `${id} is a serving skill`);
  return found;
}

/* ------------------------------- the defect ------------------------------- */

test("L-1 reproduction: the title alone reads decimals, so the skill's own evidence reads as drift", () => {
  const evidence = skill(TENTHS.id).evidenceStatements ?? [];
  assert.equal(skill(TENTHS.id).title, TENTHS.title);
  assert.deepEqual(conceptFamiliesIn(TENTHS.title), ["decimals"]);
  assert.deepEqual(conceptFamiliesIn(evidence[0]!), ["fractions"]);
  // The raw lexical check is unchanged: text against text still says drift.
  assert.equal(objectiveDriftOf(evidence[0]!, TENTHS.title), true);
});

test("L-1: 4.NF.C.5's contract families are fractions and decimals; its own evidence is not drift", () => {
  assert.deepEqual(sorted(contractConceptFamilies(TENTHS.title, TENTHS.id)), ["decimals", "fractions"]);
  for (const statement of skill(TENTHS.id).evidenceStatements ?? []) {
    assert.equal(objectiveDriftAgainstContract(statement, TENTHS.title, TENTHS.id), false, statement);
  }
});

/* ---------------- legitimate rewordings, 4.NF.C.5 and neighbours ---------------- */

const LEGITIMATE: ReadonlyArray<readonly [string, string]> = [
  ["ccss-math.4.NF.C.5", "Add fractions with denominators 10 and 100"],
  ["ccss-math.4.NF.C.5", "Write a fraction with denominator 10 as an equivalent fraction with denominator 100"],
  ["ccss-math.4.NF.C.5", "Add a tenths fraction and a hundredths fraction by renaming first"],
  ["ccss-math.4.NF.C.5", "Rename tenths as hundredths to add them"],
  ["ccss-math.4.NF.C.6", "Write tenths and hundredths as decimals"],
  ["ccss-math.4.NF.C.6", "Write a fraction with denominator 100 as a decimal"],
  ["ccss-math.4.NF.C.6", "Place decimals on a number line"],
  ["ccss-math.4.NF.C.7", "Compare two decimals to hundredths using place value"],
  ["ccss-math.4.NF.C.7", "Decide which of two decimals is greater"],
  ["ccss-math.4.NF.B.3b", "Decompose a fraction into a sum of fractions with the same denominator"],
  ["ccss-math.4.NF.B.3b", "Write 5/8 as a sum of unit fractions in two ways"],
];

test("L-1: legitimate lesson objectives for 4.NF.C.5 and its neighbours are not drift", () => {
  for (const [id, lessonObjective] of LEGITIMATE) {
    const title = skill(id).title;
    // Each entry must be readable, or it would pass without being judged.
    assert.ok(conceptFamiliesIn(lessonObjective).length > 0, `unreadable corpus entry: ${lessonObjective}`);
    assert.ok(contractConceptFamilies(title, id).length > 0, `unreadable contract: ${title}`);
    assert.equal(objectiveDriftAgainstContract(lessonObjective, title, id), false, `${id} "${title}" vs "${lessonObjective}"`);
  }
});

/* ----------------------- real drift is still refused ----------------------- */

const DRIFT: ReadonlyArray<readonly [string, string]> = [
  // fractions contract, geometry lesson
  ["ccss-math.4.NF.B.3b", "Measure angles with a protractor"],
  // decimals contract, whole-number lesson
  ["ccss-math.4.NF.C.7", "Add two-digit whole numbers"],
  // the widened skill still refuses concepts its texts do not state
  ["ccss-math.4.NF.C.5", "Measure angles with a protractor"],
  ["ccss-math.4.NF.C.5", "Add whole numbers to find a total"],
  // one passing mention of whole numbers does not widen a fraction skill
  ["ccss-math.4.NF.B.3b", "Solve multistep word problems posed with whole numbers using the four operations"],
];

test("L-1: real drift is still refused against the widened contract", () => {
  for (const [id, lessonObjective] of DRIFT) {
    assert.equal(objectiveDriftAgainstContract(lessonObjective, skill(id).title, id), true, `${id} vs "${lessonObjective}"`);
  }
  assert.deepEqual(corroboratedSkillFamilies("ccss-math.4.NF.B.3b"), ["fractions"]);
  assert.equal(SKILL_FAMILY_MIN_STATEMENTS, 2);
});

test("L-1: widening is one-way; an unreadable objective stays unchecked and an unknown skill adds nothing", () => {
  assert.deepEqual(contractConceptFamilies("Follow a two-step classroom routine", TENTHS.id), []);
  assert.equal(objectiveDriftAgainstContract("Measure angles with a protractor", "Follow a two-step classroom routine", TENTHS.id), false);
  assert.deepEqual(contractConceptFamilies(TENTHS.title, "ccss-math.no-such-skill"), ["decimals"]);
  assert.deepEqual(contractConceptFamilies(TENTHS.title, null), ["decimals"]);
  assert.equal(objectiveDriftAgainstContract("Add fractions with denominators 10 and 100", TENTHS.title, null), true);
});

/* ------------------------------- the sweep ------------------------------- */

/**
 * Every serving skill whose title the lexicon reads, where the skill's own
 * texts add a family. Title only vs title + description + evidence, with a
 * family counted when two texts name it. A change to this table is a change
 * to what the drift check accepts: review it, then update it.
 */
const WIDENED: Record<string, string[]> = {
  "ccss-math.4.MD.A.2": ["decimals"],
  "ccss-math.4.NF.C.5": ["fractions"],
  "ccss-math.5.NBT.A.3a": ["whole_number_operations"],
  "ccss-math.5.NF.B.7a": ["whole_number_operations"],
  "ccss-math.6.NS.B.3": ["whole_number_operations"],
  "ccss-math.HSG.C.B.5": ["fractions"],
};

test("L-1 sweep: across every serving graph, exactly the pinned skills are widened", () => {
  const widened: Record<string, string[]> = {};
  const seen = new Set<string>();
  let unreadableTitles = 0;
  for (const graph of SERVING_GRAPHS) {
    for (const s of graph.skills) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      const byTitle = conceptFamiliesIn(s.title);
      const contract = contractConceptFamilies(s.title, s.id);
      if (byTitle.length === 0) {
        unreadableTitles += 1;
        assert.deepEqual(contract, [], `${s.id}: an unreadable title must stay unchecked`);
        continue;
      }
      assert.ok(byTitle.every((f) => contract.includes(f)), `${s.id}: widening never drops a title family`);
      const added = contract.filter((f) => !byTitle.includes(f));
      if (added.length > 0) widened[s.id] = sorted(added);
    }
  }
  assert.ok(seen.size > 1000 && unreadableTitles > 0, "the sweep covered the serving graphs");
  assert.deepEqual(widened, WIDENED);
});

/* ------------------------ the same check at generation ------------------------ */

/**
 * The staging shape: a validated graph target with no class objective, so the
 * contract objective text is the skill title and usesContractTopic is false.
 */
function contractFor(target: typeof TENTHS): LessonInstructionContract {
  return buildLessonInstructionContract({
    builtAt: "2026-12-11T10:00:00.000Z",
    scope: {
      tenantId: "t1", learnerId: "l1", tutorSlug: "nova", subject: "Mathematics", subjectKey: "math", mode: "lesson",
      profileRevisionId: "rev-1", profileVersion: 1, profileReviewStatus: "approved",
      brainStateId: "b1", brainVersion: 1, brainApprovalStatus: "approved", consentEffective: true,
    },
    curriculum: {
      target: {
        subjectId: "Mathematics", targetGrade: "4", framework: "CCSS", standardCode: "4.NF.C.5",
        standardDescription: target.title, unit: "Fractions", lessonObjective: target.title, prerequisiteSkills: [],
        targetSkillId: target.id, curriculumSource: "aivo_default", objectiveGradeBand: "4",
        targetStatus: "validated", creditsTargetGrade: true, remediation: null,
      },
      enrolledGrade: "4", targetGrade: "4", deliveryLevel: "3", gradeTargetSource: "alignment",
      curriculumVersionId: "cv-1", curriculumDigest: "sha256:" + "1".repeat(64), objectiveId: "obj-1",
    },
    skills: { targetSkill: { id: target.id, title: target.title, gradeBand: "4", standardCode: "4.NF.C.5" }, bridgeSkills: [] },
    access: {
      plan: {
        languageComplexity: "3", readingDemand: "3", visualSupport: "moderate", audioSupport: true,
        responseMode: "touch", choiceCount: 3, stepSize: "small", examplesRequired: 2,
        hintPolicy: "after_first_error", promptHierarchy: ["model"], breakPolicy: "frequent",
        estimatedSessionLengthMinutes: 15, scaffoldLevel: "moderate",
      },
      requiredAccommodations: [], scaffoldRung: 1,
    },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    sources: { required: false, pinned: [], authorizationScope: "global", qualification: { cellState: "unsupported", cellRef: null } },
    provenance: { plannerVersion: "p", sequencerVersion: "s", selectionReasonCodes: [], scriptMode: "llm_preferred" },
  });
}

function tenthsCell(): LeveledCell {
  return {
    tutorSlug: "nova", subject: "Mathematics", skillCode: TENTHS.id, topic: TENTHS.title,
    gradeTarget: "4", deliveryLevel: "3", functioningLevel: "STANDARD", difficultyBand: "below_grade", locale: "en",
    accessPlanClass: "standard", readingDemand: "3", brainContext: {},
    instructionContract: contractFor(TENTHS),
  } satisfies LeveledCell;
}

test("L-1: generation is judged against the served binding for every bound cell, not only contract-topic cells", () => {
  const cell = tenthsCell();
  const served = servedObjectiveContextOf(cell.instructionContract, { skillCode: cell.skillCode });
  assert.equal(served?.objectiveText, TENTHS.title);
  assert.equal(served?.skillId, TENTHS.id);
  const ref = objectiveReferenceFor(cell);
  assert.equal(ref.boundObjective, TENTHS.title);
  assert.equal(ref.boundSkillId, TENTHS.id);
  // A cell with no contract has nothing to be bound to.
  const unbound = objectiveReferenceFor({ ...cell, instructionContract: null });
  assert.equal(unbound.boundObjective, undefined);
});

test("L-1: the alignment gate reads the bound skill's families", () => {
  // Fractions only, as the staging lesson read (lesson:fractions).
  const lesson = { objective: "Add fractions with denominators 10 and 100", steps: [] as never };
  const run = (boundSkillId: string | null) =>
    runObjectiveAlignmentGate({ lesson, boundObjective: TENTHS.title, boundSkillId, referenceTexts: [TENTHS.title], subject: "Mathematics", locale: "en", version: "t" });
  assert.match(String(run(null).note), /^objective_drift/, "title only: the staging refusal");
  assert.doesNotMatch(String(run(TENTHS.id).note), /^objective_drift/);
  assert.equal(run(TENTHS.id).validatorKey, OBJECTIVE_ALIGNMENT_GATE_KEY);
});

function storeSpy() {
  const saved: unknown[] = [];
  const store: ScriptStore = {
    loadActive: async () => null,
    save: async (_cell, row) => {
      saved.push(row);
      return { id: `row-${saved.length}` };
    },
  };
  return { store, saved };
}
const LOG = { warn: () => {}, info: () => {} };

function generatorWithObjective(objective: string) {
  const fake = makeFakeGenerator();
  return async (params: Parameters<typeof fake>[0]) => {
    const out = await fake(params);
    const lesson = JSON.parse(out.content) as Record<string, unknown>;
    return { ...out, content: JSON.stringify({ ...lesson, objective }) };
  };
}

test("L-1: a drifting script is refused at generation and never stored; the right one is", async () => {
  const drift = storeSpy();
  const refused = await resolveLeveledTemplate(drift.store, tenthsCell(), LOG, generatorWithObjective("Measure angles with a protractor") as never);
  assert.equal(refused.outcome, "failed", JSON.stringify(refused));
  assert.equal((refused as { reason: string }).reason, "grounding_gate_failed");
  assert.deepEqual((refused as { diagnostic?: unknown }).diagnostic, { gates: [OBJECTIVE_ALIGNMENT_GATE_KEY] });
  assert.equal(drift.saved.length, 0, "a drifting script is never cached or stocked");

  const right = storeSpy();
  const served = await resolveLeveledTemplate(
    right.store,
    tenthsCell(),
    LOG,
    generatorWithObjective("Add fractions with denominators 10 and 100") as never,
  );
  assert.equal(served.outcome, "generated", JSON.stringify(served));
  assert.equal(right.saved.length, 1, "the on-objective script is stored");
});
