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
import type { Activity } from "@aivo/content-pack";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { compassPedagogyPack } from "../src/agent/pedagogy/compass.pedagogy.js";
import { composeLearningPlan, graphsForDefinition } from "../src/agent/planner.js";
import { lifeSkillsTutor } from "../src/modes/lifeSkillsTutor.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import { packCoversBand, resolvePlanContentPacks } from "../src/routes/learningPlan.js";

const DENY: Record<string, string | undefined> = { AIVO_DRAFT_TUTOR_CONTENT: "deny" };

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

  it("a pinned band with no group-covering pack is still an honest refusal", () => {
    const candidates = resolvePlanContentPacks("nova", undefined, "7", DENY);
    assert.deepEqual(
      candidates.map((c) => c.pack.id),
      [],
      "no nova pack covers 6-8; nothing may be substituted",
    );
  });
});

describe("Compass Grades 9–12", () => {
  const packIds = ["life-skills-9-12-fall-2026", "executive-function-9-12-fall-2026"] as const;
  const grades = ["9", "10", "11", "12", "ADULT"] as const;
  const levels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

  it("resolves the registered packs in order for the declared grades", () => {
    for (const grade of grades) {
      const candidates = resolvePlanContentPacks("compass", undefined, grade, DENY);
      assert.deepEqual(candidates.map(({ pack }) => pack.id), [...packIds]);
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
