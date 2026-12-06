/**
 * B23/C4 — band-group content-pack resolution.
 *
 * Packs are authored per band GROUP (K-2 / 3-5 / 6-8 / 9-12), but
 * resolvePlanContentPacks matched the grade STRING exactly: a "K"-labelled
 * K-2 pack never matched a grade-1 learner, a literal "PRE_K" never matched
 * "K", and 11 floor-valid seeded packs were referenced by no tutor at all.
 * Agent path only; nothing here serves while the agent is off.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getSeededPack } from "@aivo/content-pack";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { novaPedagogyPack } from "../src/agent/pedagogy/nova.pedagogy.js";
import { sagePedagogyPack } from "../src/agent/pedagogy/sage.pedagogy.js";
import { composeLearningPlan, graphsForDefinition } from "../src/agent/planner.js";
import { mathTutor } from "../src/modes/mathTutor.js";
import { elaTutor } from "../src/modes/elaTutor.js";
import { harmonyPedagogyPack } from "../src/agent/pedagogy/harmony.pedagogy.js";
import { selTutor } from "../src/modes/selTutor.js";
import { atlasPedagogyPack } from "../src/agent/pedagogy/atlas.pedagogy.js";
import { geographyTutor } from "../src/modes/geographyTutor.js";
import { cadencePedagogyPack } from "../src/agent/pedagogy/cadence.pedagogy.js";
import { musicTutor } from "../src/modes/musicTutor.js";
import { vigorPedagogyPack } from "../src/agent/pedagogy/vigor.pedagogy.js";
import { peHealthTutor } from "../src/modes/peHealthTutor.js";
import { musePedagogyPack } from "../src/agent/pedagogy/muse.pedagogy.js";
import { creativeArtsTutor } from "../src/modes/creativeArtsTutor.js";
import { linguaPedagogyPack } from "../src/agent/pedagogy/lingua.pedagogy.js";
import { worldLanguagesTutor } from "../src/modes/worldLanguagesTutor.js";
import { compassPedagogyPack } from "../src/agent/pedagogy/compass.pedagogy.js";
import { lifeSkillsTutor } from "../src/modes/lifeSkillsTutor.js";
import { sparkPedagogyPack } from "../src/agent/pedagogy/spark.pedagogy.js";
import { scienceTutor } from "../src/modes/scienceTutor.js";
import { pixelPedagogyPack } from "../src/agent/pedagogy/pixel.pedagogy.js";
import { codingTutor } from "../src/modes/codingTutor.js";
import { getSeedGraph, indexGraph } from "@aivo/skill-graphs";
import type { Activity } from "@aivo/content-pack";
import { levelHasServableContent } from "./helpers/honest-levels.js";
import { chronoPedagogyPack } from "../src/agent/pedagogy/chrono.pedagogy.js";
import { historyTutor } from "../src/modes/historyTutor.js";
import { forgePedagogyPack } from "../src/agent/pedagogy/forge.pedagogy.js";
import { stemEngineeringTutor } from "../src/modes/stemEngineeringTutor.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import { packCoversBand, resolvePlanContentPacks } from "../src/routes/learningPlan.js";

const DENY: Record<string, string | undefined> = { AIVO_DRAFT_TUTOR_CONTENT: "deny" };
const NOVA_GRADES = ["3", "4", "5"] as const;
const NOVA_3_5_PACK_IDS = NOVA_GRADES.flatMap((grade) => [
  `math-${grade}-fall-2026`,
  `math-g${grade}-lessons-fall-2026`,
]);

function expectedOrderForGrade(packIds: readonly string[], grade: string): string[] {
  const exact = packIds.filter((id) => getSeededPack(id)?.gradeBand === grade);
  const rest = packIds.filter((id) => getSeededPack(id)?.gradeBand !== grade);
  return [...exact, ...rest];
}

function assertInstructionBeforeAssessment(
  plan: ReturnType<typeof composeLearningPlan>,
  pack: NonNullable<ReturnType<typeof getSeededPack>>,
  skillId: string,
) {
  const targets = plan.segments.filter((segment) => segment.objectiveRole === "target" && segment.skillId === skillId);
  const concept = targets.findIndex((segment) => segment.phase === "concept");
  const assessment = targets.findIndex((segment) =>
    segment.phase === "independent_practice" || segment.phase === "application" || segment.phase === "transfer",
  );
  assert.ok(concept >= 0 && assessment > concept, `${pack.id}/${skillId} must teach before target assessment`);
  const instructionIds = new Set(pack.activities.filter((activity) =>
    activity.skillId === skillId && activity.phase === "instruction",
  ).map((activity) => activity.id));
  assert.ok(targets[concept]!.activityRefs.some((id) => instructionIds.has(id)), `${pack.id}/${skillId} concept must use instruction`);
}

describe("packCoversBand", () => {
  it("covers a learner band in the same band group", () => {
    assert.equal(packCoversBand("K", "1"), true);
    assert.equal(packCoversBand("K", "2"), true);
    assert.equal(packCoversBand("K", "PRE_K"), true);
    assert.equal(packCoversBand("PRE_K", "K"), true);
    assert.equal(packCoversBand("3", "4"), true);
    assert.equal(packCoversBand("3", "5"), true);
    assert.equal(packCoversBand("6", "8"), true);
    assert.equal(packCoversBand("9", "12"), true);
  });

  it("never crosses band groups", () => {
    assert.equal(packCoversBand("K", "3"), false);
    assert.equal(packCoversBand("3", "2"), false);
    assert.equal(packCoversBand("3", "6"), false);
    assert.equal(packCoversBand("6", "9"), false);
  });

  it("covers nothing for unparseable bands", () => {
    assert.equal(packCoversBand(undefined, "3"), false);
    assert.equal(packCoversBand("novice", "3"), false);
    assert.equal(packCoversBand("3", "unknown"), false);
  });
});

describe("resolvePlanContentPacks band groups", () => {
  it("a grade-1 learner resolves nova's packs with the exact math-1 pack FIRST", () => {
    const candidates = resolvePlanContentPacks("nova", undefined, "1", DENY);
    assert.ok(candidates.length >= 2, "grade-1 nova learner must resolve packs");
    assert.equal(candidates[0]!.pack.id, "math-1-fall-2026");
    assert.ok(
      candidates.some((c) => c.pack.id === "math-k-fall-2026"),
      "the K-2 group pack must also be a candidate",
    );
  });

  it("a PRE_K learner resolves K-group packs (the literal string no longer blanks out)", () => {
    const candidates = resolvePlanContentPacks("nova", undefined, "PRE_K", DENY);
    assert.ok(candidates.length >= 1, "PRE_K learner must resolve K-2 group packs");
    assert.ok(candidates.every((c) => packCoversBand(c.pack.gradeBand, "PRE_K")));
  });

  it("a grade-4 learner resolves a 3-5 group pack where one is referenced", () => {
    const candidates = resolvePlanContentPacks("chrono", undefined, "4", DENY);
    assert.ok(
      candidates.some((c) => c.pack.id === "history-3-5-fall-2026"),
      `chrono grade-4 candidates: ${candidates.map((c) => c.pack.id).join(", ")}`,
    );
  });

  for (const grade of NOVA_GRADES) {
    it(`a grade-${grade} learner resolves Nova's exact pack first and the other Grades 3–5 packs next`, () => {
      const candidates = resolvePlanContentPacks("nova", undefined, grade, DENY);
      const ids = candidates.map(({ pack }) => pack.id);
      assert.deepEqual(ids, expectedOrderForGrade(NOVA_3_5_PACK_IDS, grade));
    });
  }

  it("a pinned band with no group-covering pack is still an honest refusal", () => {
    const candidates = resolvePlanContentPacks("nova", undefined, "unknown", DENY);
    assert.deepEqual(
      candidates.map((c) => c.pack.id),
      [],
      "an unknown band must not resolve a pack",
    );
  });
});

describe("Nova Grades 3–5 compose objective-specific lessons", () => {
  for (const grade of NOVA_GRADES) {
    it(`grade ${grade} composes every authored objective across the pack's five levels`, () => {
      const packId = `math-${grade}-fall-2026`;
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skills = new Set(pack.activities.map((activity) => activity.skillId));
      const gradeSkills = new Set(
        graphsForDefinition(mathTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id))
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === "math" && skill.gradeBand === grade)
          .map((skill) => skill.id),
      );
      for (const skillId of skills) {
        assert.ok(gradeSkills.has(skillId), `${skillId} must belong to Grade ${grade} math`);
      }
      // PRE_SYMBOLIC is verified at the pack level. Nova's catalog currently
      // declares the other four levels for session negotiation.
      for (const functioningLevel of new Set([...mathTutor.functioningLevels, "PRE_SYMBOLIC"] as const)) {
        const adaptiveState = buildAdaptiveStateV2({
          brainContext: { grade_band: grade },
          functioningLevel,
          def: mathTutor,
          aiPersonalizationConsent: false,
        });
        for (const skillId of skills) {
          const compose = () => composeLearningPlan({
            tutorKey: "nova",
            def: mathTutor,
            pedagogyPack: novaPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          });
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            assert.throws(compose, { code: "no_usable_content" });
            continue;
          }
          const plan = compose();
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.ok(plan.objective.standardRefs.length, `${skillId} must resolve in Nova's graphs`);
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Sage Grades 3–5", () => {
  const packIds = ["ela-3-5-fall-2026", "writing-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      "ela-3-5-fall-2026",
      "ela-g3-lessons-fall-2026",
      "ela-g4-lessons-fall-2026",
      "ela-g5-lessons-fall-2026",
      "writing-3-5-fall-2026",
      "writing-g3-lessons-fall-2026",
      "writing-g4-lessons-fall-2026",
      "writing-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("sage", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
    assert.deepEqual(resolvePlanContentPacks("sage", undefined, "unknown", DENY), []);
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const gradeBySkill = new Map(
        graphsForDefinition(elaTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill.gradeBand]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => gradeBySkill.get(id)));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const grade = gradeBySkill.get(skillId);
        assert.ok(grade && grades.some((band) => band === grade), `${skillId} must be in band`);
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: elaTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "sage" as const,
            def: elaTutor,
            pedagogyPack: sagePedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (pack.subject === "writing") {
            const first = resolvePlanContentPacks("sage", undefined, grade, DENY)[0]?.pack;
            assert.ok(first && first.subject === "ela");
            assert.throws(
              () => composeLearningPlan({ ...input, contentPack: first }),
              { code: "no_usable_content" },
            );
          }
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.ok(plan.objective.standardRefs.length, `${skillId} must resolve in Sage's graphs`);
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Harmony Grades 3–5", () => {
  const packIds = ["sel-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      ...packIds,
      "sel-3-5-depth-fall-2026",
      "sel-g3-lessons-fall-2026",
      "sel-g4-lessons-fall-2026",
      "sel-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("harmony", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(selTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: selTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "harmony" as const,
            def: selTutor,
            pedagogyPack: harmonyPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Atlas Grades 3–5", () => {
  const packIds = ["geography-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      ...packIds,
      "geography-3-5-depth-fall-2026",
      "geography-g3-lessons-fall-2026",
      "geography-g4-lessons-fall-2026",
      "geography-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("atlas", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(geographyTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: geographyTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "atlas" as const,
            def: geographyTutor,
            pedagogyPack: atlasPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Cadence Grades 3–5", () => {
  const packIds = ["music-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      ...packIds,
      "music-g3-lessons-fall-2026",
      "music-g4-lessons-fall-2026",
      "music-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("cadence", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(musicTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: musicTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "cadence" as const,
            def: musicTutor,
            pedagogyPack: cadencePedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Vigor Grades 3–5", () => {
  const packIds = ["pe-health-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      ...packIds,
      "pe-health-3-5-depth-fall-2026",
      "pe-health-g3-lessons-fall-2026",
      "pe-health-g4-lessons-fall-2026",
      "pe-health-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("vigor", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(peHealthTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: peHealthTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "vigor" as const,
            def: peHealthTutor,
            pedagogyPack: vigorPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Muse Grades 3–5", () => {
  const packIds = ["creative-arts-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      ...packIds,
      "creative-arts-3-5-depth-fall-2026",
      "creative-arts-g3-lessons-fall-2026",
      "creative-arts-g4-lessons-fall-2026",
      "creative-arts-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("muse", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(creativeArtsTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: creativeArtsTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "muse" as const,
            def: creativeArtsTutor,
            pedagogyPack: musePedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Lingua Grades 3–5", () => {
  const packIds = ["world-languages-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      ...packIds,
      "world-languages-g3-lessons-fall-2026",
      "world-languages-g4-lessons-fall-2026",
      "world-languages-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("lingua", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(worldLanguagesTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: worldLanguagesTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "lingua" as const,
            def: worldLanguagesTutor,
            pedagogyPack: linguaPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Compass Grades 3–5", () => {
  const packIds = ["life-skills-3-5-fall-2026", "executive-function-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      "life-skills-3-5-fall-2026",
      "life-skills-g3-lessons-fall-2026",
      "life-skills-g4-lessons-fall-2026",
      "life-skills-g5-lessons-fall-2026",
      "executive-function-3-5-fall-2026",
      "executive-function-g3-lessons-fall-2026",
      "executive-function-g4-lessons-fall-2026",
      "executive-function-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("compass", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(lifeSkillsTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: lifeSkillsTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "compass" as const,
            def: lifeSkillsTutor,
            pedagogyPack: compassPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (pack.subject === "executive_function") {
            const first = resolvePlanContentPacks("compass", undefined, grade, DENY)[0]?.pack;
            assert.ok(first && first.subject === "life_skills");
            assert.throws(
              () => composeLearningPlan({ ...input, contentPack: first }),
              { code: "no_usable_content" },
            );
          }
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Spark Grades 3–5", () => {
  const packIds = ["science-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [
      ...packIds,
      "science-g3-lessons-fall-2026",
      "science-g4-lessons-fall-2026",
      "science-g5-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("spark", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
    assert.deepEqual(resolvePlanContentPacks("spark", undefined, "unknown", DENY), []);
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const gradeBySkill = new Map(
        graphsForDefinition(scienceTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill.gradeBand]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => gradeBySkill.get(id)));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const grade = gradeBySkill.get(skillId);
        assert.ok(grade && grades.some((band) => band === grade), `${skillId} must be in band`);
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: scienceTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "spark" as const,
            def: scienceTutor,
            pedagogyPack: sparkPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.ok(plan.objective.standardRefs.length, `${skillId} must resolve in Spark's graphs`);
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("Pixel Grades 3–5", () => {
  const packIds = ["coding-3-5-fall-2026"] as const;
  const grades = ["3", "4", "5"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for all three grades", () => {
    const registered = [...packIds, "coding-g3-lessons-fall-2026"];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("pixel", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
    assert.deepEqual(resolvePlanContentPacks("pixel", undefined, "unknown", DENY), []);
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const gradeBySkill = new Map(
        graphsForDefinition(codingTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill.gradeBand]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => gradeBySkill.get(id)));
      assert.deepEqual([...taughtGrades].sort(), [...grades]);

      for (const skillId of skillIds) {
        const grade = gradeBySkill.get(skillId);
        assert.ok(grade && grades.some((band) => band === grade), `${skillId} must be in band`);
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: codingTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "pixel" as const,
            def: codingTutor,
            pedagogyPack: pixelPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.ok(plan.objective.standardRefs.length, `${skillId} must resolve in Pixel's graphs`);
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          assert.ok(plan.segments.some((segment) => segment.phase === "transfer"));
          assertInstructionBeforeAssessment(plan, pack, skillId);
        }
      }
    });
  }
});

describe("K12-4 Wave 4 — grade 6-8 learners resolve a reviewed 6-8 pack", () => {
  // One row per Wave 4 pack (docs/curriculum/k12-4/wave-plan.md). Each pack
  // is labelled grade "6" and must serve the whole 6-8 group.
  const WAVE_4_SLICES: Array<[tutor: string, packId: string]> = [
    ["vigor", "pe-health-6-8-fall-2026"],
    ["atlas", "geography-6-8-fall-2026"],
    ["pixel", "coding-6-8-fall-2026"],
    ["chrono", "social-studies-6-8-fall-2026"],
    ["spark", "science-6-8-fall-2026"],
    ["muse", "creative-arts-6-8-fall-2026"],
    ["forge", "stem-engineering-6-8-fall-2026"],
    ["harmony", "sel-6-8-fall-2026"],
    ["nova", "math-6-8-fall-2026"],
    ["sage", "ela-6-8-fall-2026"],
    ["sage", "writing-6-8-fall-2026"],
    ["cadence", "music-6-8-fall-2026"],
    // wave-4-slices-end
  ];

  for (const [tutor, packId] of WAVE_4_SLICES) {
    it(`a grade-7 learner resolves ${tutor}'s ${packId}, and only 6-8 packs`, () => {
      for (const grade of ["6", "7", "8"]) {
        const candidates = resolvePlanContentPacks(tutor, undefined, grade, DENY);
        assert.ok(
          candidates.some((c) => c.pack.id === packId && c.source === `default:${packId}`),
          `${tutor} grade-${grade} candidates: ${candidates.map((c) => c.pack.id).join(", ")}`,
        );
        assert.ok(
          candidates.every((c) => packCoversBand(c.pack.gradeBand, grade)),
          `${tutor} grade-${grade} must not borrow packs from another band group`,
        );
      }
      const pack = getSeededPack(packId);
      assert.ok(pack, `${packId} must resolve from the seed registry`);
      assert.equal(pack!.gradeBand, "6");
      assert.ok(
        pack!.skillGraphRefs.every((ref) => /^k12w[12]-/.test(ref)),
        `${packId} must reference only the reviewed k12w* graphs (got ${pack!.skillGraphRefs.join(", ")})`,
      );
      // Authored TO the band: every activity teaches a skill whose own grade
      // is 6, 7 or 8 (the floor only checks the graph spans the band).
      const skills = new Map(
        pack!.skillGraphRefs.flatMap((ref) => [...indexGraph(getSeedGraph(ref)!)]),
      );
      const offBand = pack!.activities.filter(
        (a) => !["6", "7", "8"].includes(skills.get(a.skillId)?.gradeBand ?? ""),
      );
      assert.deepEqual(
        offBand.map((a) => `${a.id}:${a.skillId}`),
        [],
        `${packId} activities must teach grade 6-8 skills`,
      );
    });
  }
});

describe("Nova Grades 9–12", () => {
  const packIds = ["math-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "math-g9-algebra-lessons-fall-2026",
      "math-g9-functions-lessons-fall-2026",
      "math-g9-geometry-stats-lessons-fall-2026",
      "math-g11-lessons-fall-2026",
      "math-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("nova", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(mathTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: mathTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "nova" as const,
            def: mathTutor,
            pedagogyPack: novaPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Sage Grades 9–12", () => {
  const packIds = ["ela-9-12-fall-2026", "writing-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      "ela-9-12-fall-2026",
      "ela-g9-lessons-fall-2026",
      "ela-g11-lessons-fall-2026",
      "writing-9-12-fall-2026",
      "writing-g9-lessons-fall-2026",
      "writing-g11-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("sage", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(elaTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: elaTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "sage" as const,
            def: elaTutor,
            pedagogyPack: sagePedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (pack.subject === "writing") {
            const first = resolvePlanContentPacks("sage", undefined, grade, DENY)[0]?.pack;
            assert.ok(first && first.subject === "ela");
            assert.throws(
              () => composeLearningPlan({ ...input, contentPack: first }),
              { code: "no_usable_content" },
            );
          }
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Spark Grades 9–12", () => {
  const packIds = ["science-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "science-g9-lessons-fall-2026",
      "stem-engineering-9-12-fall-2026",
      "stem-engineering-g9-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("spark", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(scienceTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: scienceTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "spark" as const,
            def: scienceTutor,
            pedagogyPack: sparkPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Pixel Grades 9–12", () => {
  const packIds = ["coding-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "coding-g9-lessons-fall-2026",
      "coding-g11-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("pixel", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(codingTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: codingTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "pixel" as const,
            def: codingTutor,
            pedagogyPack: pixelPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Harmony Grades 9–12", () => {
  const packIds = ["sel-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "sel-9-12-depth-fall-2026",
      "sel-g9-lessons-fall-2026",
      "sel-g10-lessons-fall-2026",
      "sel-g11-lessons-fall-2026",
      "sel-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("harmony", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(selTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: selTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "harmony" as const,
            def: selTutor,
            pedagogyPack: harmonyPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Atlas Grades 9–12", () => {
  const packIds = ["geography-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "geography-g9-lessons-fall-2026",
      "geography-g10-lessons-fall-2026",
      "geography-g11-lessons-fall-2026",
      "geography-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("atlas", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(geographyTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: geographyTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "atlas" as const,
            def: geographyTutor,
            pedagogyPack: atlasPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Cadence Grades 9–12", () => {
  const packIds = ["music-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "music-g9-lessons-fall-2026",
      "music-g10-lessons-fall-2026",
      "music-g11-lessons-fall-2026",
      "music-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("cadence", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(musicTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: musicTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "cadence" as const,
            def: musicTutor,
            pedagogyPack: cadencePedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Vigor Grades 9–12", () => {
  const packIds = ["pe-health-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "pe-health-g9-lessons-fall-2026",
      "pe-health-g10-lessons-fall-2026",
      "pe-health-g11-lessons-fall-2026",
      "pe-health-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("vigor", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(peHealthTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: peHealthTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "vigor" as const,
            def: peHealthTutor,
            pedagogyPack: vigorPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Muse Grades 9–12", () => {
  const packIds = ["creative-arts-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "creative-arts-9-12-depth-fall-2026",
      "creative-arts-g9-lessons-fall-2026",
      "creative-arts-g10-lessons-fall-2026",
      "creative-arts-g11-lessons-fall-2026",
      "creative-arts-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("muse", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(creativeArtsTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: creativeArtsTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "muse" as const,
            def: creativeArtsTutor,
            pedagogyPack: musePedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Chrono Grades 9–12", () => {
  const packIds = ["social-studies-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "social-studies-g9-lessons-fall-2026",
      "social-studies-g10-lessons-fall-2026",
      "social-studies-g11-lessons-fall-2026",
      "social-studies-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("chrono", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(historyTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: historyTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "chrono" as const,
            def: historyTutor,
            pedagogyPack: chronoPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Forge Grades 9–12", () => {
  const packIds = ["stem-engineering-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "stem-engineering-g9-lessons-fall-2026",
      "stem-engineering-g10-lessons-fall-2026",
      "stem-engineering-g11-lessons-fall-2026",
      "stem-engineering-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("forge", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(stemEngineeringTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: stemEngineeringTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "forge" as const,
            def: stemEngineeringTutor,
            pedagogyPack: forgePedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Lingua Grades 9–12", () => {
  const packIds = ["world-languages-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      ...packIds,
      "world-languages-9-12-depth-fall-2026",
      "world-languages-g9-lessons-fall-2026",
      "world-languages-g10-lessons-fall-2026",
      "world-languages-g11-lessons-fall-2026",
      "world-languages-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("lingua", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(worldLanguagesTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), ([...grades]).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: worldLanguagesTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "lingua" as const,
            def: worldLanguagesTutor,
            pedagogyPack: linguaPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("Compass Grades 9–12", () => {
  const packIds = ["life-skills-9-12-fall-2026", "executive-function-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12", "ADULT"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    const registered = [
      "life-skills-9-12-fall-2026",
      "life-skills-9-12-depth-fall-2026",
      "life-skills-g9-lessons-fall-2026",
      "life-skills-g10-lessons-fall-2026",
      "life-skills-g11-lessons-fall-2026",
      "life-skills-g12-lessons-fall-2026",
      "executive-function-9-12-fall-2026",
      "executive-function-g9-lessons-fall-2026",
      "executive-function-g10-lessons-fall-2026",
      "executive-function-g11-lessons-fall-2026",
      "executive-function-g12-lessons-fall-2026",
    ];
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("compass", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), expectedOrderForGrade(registered, grade));
    }
  });

  for (const packId of packIds) {
    it(`${packId} composes every objective at all five authored levels`, () => {
      const pack = getSeededPack(packId);
      assert.ok(pack);
      const skillsById = new Map(
        graphsForDefinition(lifeSkillsTutor)
          .filter((graph) => pack.skillGraphRefs.includes(graph.id) && graph.subject === pack.subject)
          .flatMap((graph) => graph.skills)
          .filter((skill) => skill.subject === pack.subject)
          .map((skill) => [skill.id, skill]),
      );
      const skillIds = new Set(pack.activities.map((activity) => activity.skillId));
      const taughtGrades = new Set([...skillIds].map((id) => skillsById.get(id)?.gradeBand));
      assert.deepEqual([...taughtGrades].sort(), (pack.subject === "life_skills" ? [...grades] : grades.filter((grade) => grade !== "ADULT")).sort());

      for (const skillId of skillIds) {
        const skill = skillsById.get(skillId);
        assert.ok(skill && grades.some((band) => band === skill.gradeBand), `${skillId} must be in band`);
        const grade = skill.gradeBand;
        for (const functioningLevel of levels) {
          const adaptiveState = buildAdaptiveStateV2({
            brainContext: { grade_band: grade },
            functioningLevel,
            def: lifeSkillsTutor,
            aiPersonalizationConsent: false,
          });
          const input = {
            tutorKey: "compass" as const,
            def: lifeSkillsTutor,
            pedagogyPack: compassPedagogyPack,
            contentPack: pack,
            adaptiveState,
            tenantId: "33333333-3333-4333-8333-333333333333",
            learnerId: "11111111-1111-4111-8111-111111111111",
            tutorProfileVersion: "1.0.0",
            objectiveSkillIds: [skillId],
          };
          if (pack.subject === "executive_function") {
            const first = resolvePlanContentPacks("compass", undefined, grade, DENY)[0]?.pack;
            assert.ok(first && first.subject === "life_skills");
            assert.throws(
              () => composeLearningPlan({ ...input, contentPack: first }),
              { code: "no_usable_content" },
            );
          }
          if (!levelHasServableContent([pack!], skillId, functioningLevel)) {
            // D4: no authored variant at this level yet, so the planner must refuse and name the gap.
            assert.throws(() => composeLearningPlan(input), { code: "no_usable_content" });
            continue;
          }
          const plan = composeLearningPlan(input);
          assert.deepEqual(plan.objective.skillIds, [skillId]);
          assert.deepEqual(
            plan.objective.standardRefs.map(({ framework, code }) => ({ framework, code })),
            skill.frameworkRefs.map(({ framework, code }) => ({ framework, code })),
          );
          assert.equal(plan.provenance.contentPackRefs[0]?.packId, packId);
          const teachingPhases = [
            "concept", "context", "worked_example", "guided_practice",
            "independent_practice", "application", "transfer",
          ] as const;
          const positions = teachingPhases.map((phase) =>
            plan.segments.findIndex((segment) => segment.phase === phase),
          );
          assert.ok(positions.every((position) => position >= 0));
          assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
          const worked = plan.segments.find((segment) => segment.phase === "worked_example")!;
          const guided = plan.segments.find((segment) => segment.phase === "guided_practice")!;
          assert.ok(worked.activityRefs.length > 0);
          for (const ref of worked.activityRefs) {
            const activity: Activity | undefined = pack.activities.find((candidate) => candidate.id === ref);
            assert.equal(activity?.type, "narration", "teach a worked example before the guided question");
            assert.equal(activity?.phase, "guided_practice");
            assert.ok(!guided.activityRefs.includes(ref), "worked teaching and guided practice must be distinct");
          }
        }
      }
    });
  }
});

describe("orphan seeded packs are referenced (B23/C4)", () => {
  const EXPECTED: Array<[tutor: string, packId: string]> = [
    ["compass", "life-skills-9-12-fall-2026"],
    ["compass", "executive-function-9-12-fall-2026"],
    ["lingua", "world-languages-9-12-fall-2026"],
    ["forge", "stem-engineering-9-12-fall-2026"],
    ["chrono", "social-studies-9-12-fall-2026"],
    ["muse", "creative-arts-9-12-fall-2026"],
    ["vigor", "pe-health-9-12-fall-2026"],
    ["cadence", "music-9-12-fall-2026"],
    ["atlas", "geography-9-12-fall-2026"],
    ["harmony", "sel-9-12-fall-2026"],
    ["pixel", "coding-9-12-fall-2026"],
    ["spark", "science-9-12-fall-2026"],
    ["sage", "ela-9-12-fall-2026"],
    ["sage", "writing-9-12-fall-2026"],
    ["nova", "math-9-12-fall-2026"],
    ["vigor", "pe-health-6-8-fall-2026"],
    ["atlas", "geography-6-8-fall-2026"],
    ["pixel", "coding-6-8-fall-2026"],
    ["chrono", "social-studies-6-8-fall-2026"],
    ["spark", "science-6-8-fall-2026"],
    ["muse", "creative-arts-6-8-fall-2026"],
    ["forge", "stem-engineering-6-8-fall-2026"],
    ["harmony", "sel-6-8-fall-2026"],
    ["nova", "math-6-8-fall-2026"],
    ["sage", "ela-6-8-fall-2026"],
    ["sage", "writing-6-8-fall-2026"],
    ["cadence", "music-6-8-fall-2026"],
    ["pixel", "coding-3-5-fall-2026"],
    ["spark", "science-3-5-fall-2026"],
    ["compass", "life-skills-3-5-fall-2026"],
    ["compass", "executive-function-3-5-fall-2026"],
    ["lingua", "world-languages-3-5-fall-2026"],
    ["muse", "creative-arts-3-5-fall-2026"],
    ["vigor", "pe-health-3-5-fall-2026"],
    ["cadence", "music-3-5-fall-2026"],
    ["atlas", "geography-3-5-fall-2026"],
    ["harmony", "sel-3-5-fall-2026"],
    ...NOVA_3_5_PACK_IDS.map((id): [string, string] => ["nova", id]),
    ["sage", "ela-3-5-fall-2026"],
    ["sage", "writing-3-5-fall-2026"],
    ["spark", "science-k2-fall-2026"],
    ["atlas", "geography-k2-fall-2026"],
    ["chrono", "history-3-5-fall-2026"],
    ["compass", "life-skills-6-plus-fall-2026"],
    ["muse", "creative-arts-k2-fall-2026"],
    ["harmony", "sel-k2-fall-2026"],
    ["cadence", "music-k2-fall-2026"],
    ["vigor", "pe-health-k2-fall-2026"],
    ["echo", "speech-early-fall-2026"],
    ["forge", "stem-engineering-3-5-fall-2026"],
    ["lingua", "world-languages-novice-low-fall-2026"],
    ["compass", "executive-function-1-2-fall-2026"],
    ["compass", "life-skills-1-2-fall-2026"],
    ["vigor", "pe-health-1-2-fall-2026"],
    ["echo", "speech-1-2-fall-2026"],
    ["muse", "creative-arts-3-5-depth-fall-2026"],
    ["atlas", "geography-3-5-depth-fall-2026"],
    ["vigor", "pe-health-3-5-depth-fall-2026"],
    ["harmony", "sel-3-5-depth-fall-2026"],
    ["echo", "speech-3-5-depth-fall-2026"],
    ["muse", "creative-arts-6-8-loops-fall-2026"],
    ["sage", "ela-6-8-loops-fall-2026"],
    ["atlas", "geography-6-8-loops-fall-2026"],
    ["compass", "life-skills-6-8-loops-fall-2026"],
    ["cadence", "music-6-8-loops-fall-2026"],
    ["vigor", "pe-health-6-8-loops-fall-2026"],
    ["spark", "science-6-8-loops-fall-2026"],
    ["harmony", "sel-6-8-loops-fall-2026"],
    ["chrono", "social-studies-6-8-loops-fall-2026"],
    ["echo", "speech-6-8-depth-fall-2026"],
    ["lingua", "world-languages-6-8-fall-2026"],
    ["sage", "writing-6-8-loops-fall-2026"],
    ["muse", "creative-arts-9-12-depth-fall-2026"],
    ["compass", "life-skills-9-12-depth-fall-2026"],
    ["harmony", "sel-9-12-depth-fall-2026"],
    ["echo", "speech-9-12-depth-fall-2026"],
    ["lingua", "world-languages-9-12-depth-fall-2026"],
  ];

  for (const [tutor, packId] of EXPECTED) {
    it(`${tutor} references ${packId} and it resolves`, () => {
      const def = getTutorDefinition(tutor);
      assert.ok(def, `tutor definition ${tutor}`);
      assert.ok(
        def!.defaultContentPackRefs.includes(packId),
        `${tutor} defaultContentPackRefs must include ${packId}`,
      );
      const pack = getSeededPack(packId);
      assert.ok(pack, `${packId} must resolve from the seed registry`);
      const covered = resolvePlanContentPacks(tutor, undefined, pack!.gradeBand, DENY);
      assert.ok(
        covered.some((c) => c.pack.id === packId),
        `${packId} must be resolvable for its own band ${pack!.gradeBand}`,
      );
    });
  }
});
