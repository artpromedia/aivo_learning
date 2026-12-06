/**
 * K12-7 — the kindergarten-anchored band objectives and the Grade 1–2 math
 * loops, through the REAL candidate resolver and the REAL objective-bound
 * planner, with production content flags (drafts denied, no scaffold).
 *
 * What this proves, and no more: for a learner enrolled in K, grade 1 or
 * grade 2 who is assigned one of these objectives, the plan route's candidate
 * loop (exact band → band group → starter; first pack that can teach the
 * objective through the whole loop) lands on a reviewed pack LABELLED FOR THE
 * SKILL'S OWN GRADE, at every functioning level the tutor declares, and opens
 * with a probe of the real graph prerequisite where one exists. It is a
 * planner-level audit of committed content — not an executed learner journey,
 * a device run or evidence of learning.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SEEDED_PACKS, SUPERSEDED_SEEDED_PACKS, getSeededPack, getSupersededSeededPack, type ContentPack } from "@aivo/content-pack";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import type { TutorFunctioningLevel } from "@aivo/tutor-sdk";
import { buildAdaptiveStateV2 } from "../src/agent/adaptive-state.js";
import { composeLearningPlan, PlannerError } from "../src/agent/planner.js";
import { levelHasServableContent } from "./helpers/honest-levels.js";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { getTutorDefinition } from "../src/modes/registry.js";
import { resolvePinnedContentPack, resolvePlanContentPacks } from "../src/routes/learningPlan.js";
// The ONE attestation rule (owner-accepted 2026-11-15).
import { parseAttestation } from "../../../scripts/curriculum/attestation-rule.mjs";

/** Production content flags: drafts are denied when the variable is unset. */
const PRODUCTION = { NODE_ENV: "production" } as Record<string, string | undefined>;
const NOW = () => new Date("2026-11-16T12:00:00Z");

const skillGrade = new Map<string, string>();
const skillPrerequisites = new Map<string, readonly string[]>();
for (const graph of SEED_GRAPHS) {
  for (const skill of graph.skills) {
    if (!skillGrade.has(skill.id)) {
      skillGrade.set(skill.id, String(skill.gradeBand));
      skillPrerequisites.set(skill.id, skill.prerequisites ?? []);
    }
  }
}

/** The plan route's candidate loop (routes/learningPlan.ts), production mode. */
function planFor(tutorKey: string, enrolledBand: string, skillId: string, level: TutorFunctioningLevel) {
  const def = getTutorDefinition(tutorKey)!;
  const pedagogyPack = getPedagogyPack(tutorKey)!;
  const candidates = resolvePlanContentPacks(tutorKey, undefined, enrolledBand, PRODUCTION);
  const adaptiveState = buildAdaptiveStateV2({
    brainContext: { grade_band: enrolledBand, functioning_level_profile: { level } },
    functioningLevel: level,
    def,
    aiPersonalizationConsent: false,
    now: NOW,
  });
  const gaps: string[] = [];
  for (const candidate of candidates) {
    try {
      const plan = composeLearningPlan({
        tutorKey: tutorKey as never, def, pedagogyPack, contentPack: candidate.pack, adaptiveState,
        tenantId: "t-k12-7", learnerId: "l-k12-7", tutorProfileVersion: "v-k12-7",
        allowScaffold: false, objectiveSkillIds: [skillId], draftSupplement: candidate.draft,
        now: NOW, idFactory: () => "plan-k12-7",
      });
      return { plan, pack: candidate.pack, draft: candidate.draft, tried: candidates.map((c) => c.pack.id) };
    } catch (err) {
      if (err instanceof PlannerError && (err.code === "no_usable_content" || (err.code === "band_not_authored" && candidate.pack.gradeBand !== enrolledBand))) {
        gaps.push(`${candidate.pack.id}:${err.code}`);
        continue;
      }
      throw err;
    }
  }
  throw new Error(`no candidate teaches ${skillId} for ${tutorKey} at ${enrolledBand}/${level}: ${gaps.join(", ")}`);
}

interface BandObjective { entry: string; skillId: string; tutor: string; packId: string }

/** The ten kindergarten-anchored objectives (five CSTA 1A, five C3 K-2) and the skill that covers each. */
const K_BAND_REPAIR: readonly BandObjective[] = [
  { entry: "u.coding.csta.1a-ap-11", skillId: "csta.depth.1.AP.11", tutor: "pixel", packId: "coding-1-depth-fall-2026" },
  { entry: "u.coding.csta.1a-ap-12", skillId: "csta.depth.1.AP.12", tutor: "pixel", packId: "coding-1-depth-fall-2026" },
  { entry: "u.coding.csta.1a-ap-13", skillId: "csta.depth.2.AP.13", tutor: "pixel", packId: "coding-2-depth-fall-2026" },
  { entry: "u.coding.csta.1a-ap-15", skillId: "csta.depth.2.AP.15", tutor: "pixel", packId: "coding-2-depth-fall-2026" },
  { entry: "u.coding.csta.1a-ni-04", skillId: "csta.depth.2.NI.04", tutor: "pixel", packId: "coding-2-depth-fall-2026" },
  { entry: "u.social-studies.c3.d2-civ-1-k-2", skillId: "c3.depth.2.Civ.1", tutor: "chrono", packId: "social-studies-2-fall-2026" },
  { entry: "u.social-studies.c3.d2-eco-1-k-2", skillId: "c3.depth.1.Eco.1", tutor: "chrono", packId: "social-studies-1-fall-2026" },
  { entry: "u.social-studies.c3.d2-geo-1-k-2", skillId: "c3.depth.1.Geo.1", tutor: "chrono", packId: "social-studies-1-fall-2026" },
  { entry: "u.social-studies.c3.d2-his-1-k-2", skillId: "c3.depth.1.His.1", tutor: "chrono", packId: "social-studies-1-fall-2026" },
  { entry: "u.social-studies.c3.d2-his-2-k-2", skillId: "c3.depth.2.His.2", tutor: "chrono", packId: "social-studies-2-fall-2026" },
];
/** The prerequisite the grade-2 password skill names, taught for the first time here. */
const PREREQUISITE_ONLY: readonly BandObjective[] = [
  { entry: "u.coding.csta.1a-da-05", skillId: "csta.depth.1.DA.05", tutor: "pixel", packId: "coding-1-depth-fall-2026" },
];
const K2_BANDS = ["K", "1", "2"] as const;

function assertFullLoop(plan: ReturnType<typeof planFor>["plan"], skillId: string, label: string) {
  assert.deepEqual(plan.objective.skillIds, [skillId], `${label}: the plan's objective is the assigned skill`);
  const target = plan.segments.filter((s) => s.objectiveRole === "target" && s.skillId === skillId);
  const phases = target.map((s) => s.phase);
  const concept = phases.indexOf("concept");
  const independent = phases.indexOf("independent_practice");
  assert.ok(concept >= 0, `${label}: teaches before it asks`);
  assert.ok(independent > concept, `${label}: independent practice follows instruction`);
  assert.ok(phases.includes("guided_practice"), `${label}: guided practice`);
  assert.ok(phases.includes("transfer"), `${label}: transfer`);
  assert.ok(phases.includes("reflection"), `${label}: reflection`);
  for (const seg of target) {
    const independentPhase = seg.phase === "independent_practice" || seg.phase === "application" || seg.phase === "transfer";
    assert.equal(seg.evidenceChannel, independentPhase ? "independent" : "supported", `${label}: ${seg.phase} evidence channel`);
    assert.ok(seg.activityRefs.length > 0, `${label}: ${seg.phase} cites an activity`);
    assert.ok(seg.responseMethodOptions.length > 0, `${label}: ${seg.phase} offers a response method the learner has`);
  }
  // Supported practice is never recorded as independent evidence.
  assert.ok(plan.segments.filter((s) => s.phase === "guided_practice" || s.phase === "worked_example").every((s) => s.evidenceChannel === "supported"));
}

/** D4: an authored-only level with no servable variant in any candidate pack must refuse. */
function servableAt(tutorKey: string, enrolledBand: string, skillId: string, level: TutorFunctioningLevel): boolean {
  const packs = resolvePlanContentPacks(tutorKey, undefined, enrolledBand, PRODUCTION).map((c) => c.pack);
  return levelHasServableContent(packs, skillId, level);
}

describe("K12-7 — kindergarten-anchored band objectives bind a reviewed loop at the skill's own grade", () => {
  for (const { entry, skillId, tutor, packId } of [...K_BAND_REPAIR, ...PREREQUISITE_ONLY]) {
    const def = getTutorDefinition(tutor)!;
    it(`${entry} → ${skillId} via ${packId} for K, grade-1 and grade-2 learners at ${def.functioningLevels.join("/")}`, () => {
      const grade = skillGrade.get(skillId);
      assert.ok(grade === "1" || grade === "2", `${skillId} is a grade-1 or grade-2 skill (got ${grade})`);
      for (const band of K2_BANDS) {
        for (const level of def.functioningLevels) {
          if (!servableAt(tutor, band, skillId, level)) {
            assert.throws(() => planFor(tutor, band, skillId, level), /no candidate teaches/);
            continue;
          }
          const { plan, pack, draft, tried } = planFor(tutor, band, skillId, level);
          const label = `${skillId} @ enrolled ${band}/${level}`;
          assert.equal(pack.id, packId, `${label}: first pack that binds (tried ${tried.join(" → ")})`);
          assert.equal(pack.gradeBand, grade, `${label}: the pack is labelled for the skill's own grade — never a kindergarten relabel`);
          assert.equal(draft, null, `${label}: production denies draft content`);
          assert.ok(pack.review?.contentDigest, `${label}: the pack is sealed`);
          assertFullLoop(plan, skillId, label);
        }
      }
    });
  }

  it("no kindergarten- or PreK-labelled pack carries any of these grade-1 / grade-2 skills", () => {
    const skills = new Set([...K_BAND_REPAIR, ...PREREQUISITE_ONLY].map((o) => o.skillId));
    for (const pack of Object.values(SEEDED_PACKS) as ContentPack[]) {
      if (pack.gradeBand !== "K" && pack.gradeBand !== "PRE_K") continue;
      const carried = pack.activities.filter((a) => skills.has(a.skillId)).map((a) => `${a.id}:${a.skillId}`);
      assert.deepEqual(carried, [], `${pack.id} (labelled ${pack.gradeBand}) must not teach a grade-1/2 skill`);
    }
  });

  it("a plan opens by probing the real graph prerequisite, including one taught in the other grade's pack", () => {
    const cases: Array<[tutor: string, skillId: string, prerequisite: string]> = [
      ["pixel", "csta.depth.1.AP.12", "csta.depth.1.AP.11"], // same pack
      ["pixel", "csta.depth.2.AP.15", "csta.depth.1.AP.12"], // grade-1 prerequisite, grade-2 pack
      ["pixel", "csta.depth.2.NI.04", "csta.depth.1.DA.05"],
      ["chrono", "c3.depth.2.His.2", "c3.depth.1.His.1"],
    ];
    for (const [tutor, skillId, prerequisite] of cases) {
      assert.ok((skillPrerequisites.get(skillId) ?? []).includes(prerequisite), `${skillId} declares ${prerequisite} in its graph`);
      for (const level of getTutorDefinition(tutor)!.functioningLevels) {
        if (!servableAt(tutor, skillGrade.get(skillId)!, skillId, level)) {
          assert.throws(() => planFor(tutor, skillGrade.get(skillId)!, skillId, level), /no candidate teaches/);
          continue;
        }
        const { plan, pack } = planFor(tutor, skillGrade.get(skillId)!, skillId, level);
        const probe = plan.segments[0]!;
        assert.equal(probe.phase, "prerequisite_check");
        assert.equal(probe.objectiveRole, "prerequisite_probe");
        assert.equal(probe.skillId, prerequisite, `${skillId} @ ${level}: the opening probe checks ${prerequisite}`);
        const probed = pack.activities.filter((a) => probe.activityRefs.includes(a.id));
        assert.ok(probed.length > 0 && probed.every((a) => a.skillId === prerequisite && a.phase === "formative_check"), "the probe is a formative check that carries the prerequisite's own skill id");
        assert.equal(probe.evidenceChannel, "supported", "a readiness probe is not independent mastery evidence for the target");
      }
    }
  });

  it("an entry-point skill opens with a check on itself, never on an unrelated skill", () => {
    for (const [tutor, skillId] of [["pixel", "csta.depth.1.AP.11"], ["chrono", "c3.depth.1.Eco.1"], ["chrono", "c3.depth.2.Civ.1"]] as const) {
      assert.deepEqual(skillPrerequisites.get(skillId), [], `${skillId} is an entry point`);
      const { plan } = planFor(tutor, skillGrade.get(skillId)!, skillId, "STANDARD");
      assert.equal(plan.segments[0]!.phase, "prerequisite_check");
      assert.equal(plan.segments[0]!.skillId, skillId);
    }
  });
});

describe("K12-7 — Grade 1–2 math loops completed in math-1 and math-2", () => {
  const LADDER: ReadonlyArray<[skillId: string, packId: string]> = [
    ["ccss-math.1.OA.A.1", "math-1-fall-2026"],
    ["ccss-math.1.NBT.B.2", "math-1-fall-2026"],
    ["ccss-math.1.NBT.C.4", "math-1-fall-2026"],
    ["ccss-math.2.OA.B.2", "math-2-fall-2026"],
    ["ccss-math.2.NBT.A.1", "math-2-fall-2026"],
    ["ccss-math.2.NBT.B.5", "math-2-fall-2026"],
  ];
  const OTHER: ReadonlyArray<[skillId: string, packId: string]> = [
    ["ccss-math.1.MD.B.3", "math-1-fall-2026"],
    ["ccss-math.1.G.A.2", "math-1-fall-2026"],
    ["ccss-math.2.MD.A.1", "math-2-fall-2026"],
    ["ccss-math.2.G.A.1", "math-2-fall-2026"],
  ];
  const nova = getTutorDefinition("nova")!;

  for (const [skillId, packId] of [...LADDER, ...OTHER]) {
    it(`${skillId} binds through ${packId} for grade-1 and grade-2 learners at ${nova.functioningLevels.join("/")}`, () => {
      for (const band of ["1", "2"] as const) {
        for (const level of nova.functioningLevels) {
          if (!servableAt("nova", band, skillId, level)) {
            assert.throws(() => planFor("nova", band, skillId, level), /no candidate teaches/);
            continue;
          }
          const { plan, pack, draft } = planFor("nova", band, skillId, level);
          const label = `${skillId} @ enrolled ${band}/${level}`;
          assert.equal(pack.id, packId, label);
          assert.equal(pack.gradeBand, skillGrade.get(skillId), `${label}: taught by the pack of the skill's own grade`);
          assert.equal(draft, null, `${label}: no draft content in production`);
          assertFullLoop(plan, skillId, label);
        }
      }
    });
  }

  it("a grade-2 learner with a grade-1 gap is planned the grade-1 rung from the grade-1 pack, then the grade-2 rung from the grade-2 pack", () => {
    // The route plans ONE objective per plan; the gap path is two plans whose
    // packs are each labelled for the rung's own grade. Enrollment stays 2.
    const gap = planFor("nova", "2", "ccss-math.1.NBT.C.4", "STANDARD");
    const target = planFor("nova", "2", "ccss-math.2.NBT.B.5", "STANDARD");
    assert.equal(gap.pack.id, "math-1-fall-2026");
    assert.equal(target.pack.id, "math-2-fall-2026");
    assert.notDeepEqual(
      gap.plan.segments.flatMap((s) => s.activityRefs),
      target.plan.segments.flatMap((s) => s.activityRefs),
      "the two paths serve different activities",
    );
    for (const { plan } of [gap, target]) {
      const independent = plan.segments.filter((s) => s.objectiveRole === "target" && s.evidenceChannel === "independent");
      assert.ok(independent.length >= 2, "each path ends in independent evidence for its own skill");
      assert.ok(independent.every((s) => s.skillId === plan.objective.skillIds[0]));
    }
  });
});

/**
 * Grade 1–2 first units in writing and reading. `intentionallyUnbound` names
 * the (skill, level) pairs a pack does not claim: the author judged that no
 * performance at that level evidences the skill. Those pairs must REFUSE — a
 * plan there would be a relabelled level — and every other declared level
 * must bind a full loop.
 */
interface UnitSkill { skillId: string; packId: string; intentionallyUnbound: readonly TutorFunctioningLevel[] }
const WRITING_UNITS: readonly UnitSkill[] = [
  { skillId: "ccss-writing.1.L.2a", packId: "writing-1-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  { skillId: "ccss-writing.1.L.2b", packId: "writing-1-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  { skillId: "ccss-writing.1.W.1", packId: "writing-1-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  { skillId: "ccss-writing.1.W.5.topic-focus", packId: "writing-1-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  // Its evidence statements say "writing, typing, or dictating": the independent pass judged that assembling
  // cards is none of those, so NON_VERBAL is not claimed either (docs/curriculum/k12-7/review/writing-2-fall-2026.md).
  { skillId: "ccss-writing.2.W.1.reasons-closure", packId: "writing-2-fall-2026", intentionallyUnbound: ["NON_VERBAL", "PRE_SYMBOLIC"] },
  { skillId: "ccss-writing.2.L.2a", packId: "writing-2-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
];

function describeUnits(title: string, tutor: string, units: readonly UnitSkill[]) {
  describe(title, () => {
    const def = getTutorDefinition(tutor)!;
    for (const { skillId, packId, intentionallyUnbound } of units) {
      const bound = def.functioningLevels.filter((l) => !intentionallyUnbound.includes(l));
      it(`${skillId} binds through ${packId} at ${bound.join("/")}${intentionallyUnbound.length ? `; refuses at ${intentionallyUnbound.join("/")}` : ""}`, () => {
        for (const level of intentionallyUnbound) assert.ok(def.functioningLevels.includes(level), `${level} is a level ${tutor} declares`);
        for (const band of ["1", "2"] as const) {
          for (const level of bound) {
            if (!servableAt(tutor, band, skillId, level)) {
              assert.throws(() => planFor(tutor, band, skillId, level), /no candidate teaches/);
              continue;
            }
            const { plan, pack, draft } = planFor(tutor, band, skillId, level);
            const label = `${skillId} @ enrolled ${band}/${level}`;
            assert.equal(pack.id, packId, label);
            assert.equal(pack.gradeBand, skillGrade.get(skillId), `${label}: taught by the pack of the skill's own grade`);
            assert.equal(draft, null, `${label}: no draft content in production`);
            assertFullLoop(plan, skillId, label);
          }
          for (const level of intentionallyUnbound) {
            // No candidate may plan it: not this pack, and not another pack standing in for it.
            assert.throws(() => planFor(tutor, band, skillId, level), /no candidate teaches/, `${skillId} @ enrolled ${band}/${level}: a typed refusal, never a relabelled level`);
          }
        }
      });
    }
  });
}

describeUnits("K12-7 — Grade 1–2 writing first units", "sage", WRITING_UNITS);

// Blending speech sounds and decoding print both depend on treating sounds and
// letters as symbols, so no reading-foundations skill is claimed at PRE_SYMBOLIC.
const READING_UNITS: readonly UnitSkill[] = [
  { skillId: "ccss-ela.1.RF.2b", packId: "ela-1-foundations-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  { skillId: "ccss-ela.1.RF.3b", packId: "ela-1-foundations-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  { skillId: "ccss-ela.1.RF.3c", packId: "ela-1-foundations-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  { skillId: "ccss-ela.1.RF.4a", packId: "ela-1-foundations-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  { skillId: "ccss-ela.2.RF.3a", packId: "ela-2-foundations-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
  { skillId: "ccss-ela.2.RF.3b", packId: "ela-2-foundations-fall-2026", intentionallyUnbound: ["PRE_SYMBOLIC"] },
];
describeUnits("K12-7 — Grade 1–2 reading foundations units", "sage", READING_UNITS);

describe("K12-7 — reading and writing units open on the real graph prerequisite", () => {
  it("a grade-2 unit probes its grade-1 prerequisite from inside the grade-2 pack; a grade-1 decoding skill probes the one before it", () => {
    const cases: Array<[skillId: string, prerequisite: string]> = [
      ["ccss-ela.1.RF.3b", "ccss-ela.1.RF.2b"],
      ["ccss-ela.1.RF.3c", "ccss-ela.1.RF.3b"],
      ["ccss-ela.1.RF.4a", "ccss-ela.1.RF.3b"],
      ["ccss-ela.2.RF.3a", "ccss-ela.1.RF.2a"],
      ["ccss-ela.2.RF.3b", "ccss-ela.1.RF.3c"],
      ["ccss-writing.2.W.1.reasons-closure", "ccss-writing.1.W.1"],
      ["ccss-writing.2.L.2a", "ccss-writing.1.L.2a"],
    ];
    for (const [skillId, prerequisite] of cases) {
      assert.ok((skillPrerequisites.get(skillId) ?? []).includes(prerequisite), `${skillId} declares ${prerequisite} in its graph`);
      const { plan, pack } = planFor("sage", skillGrade.get(skillId)!, skillId, "STANDARD");
      const probe = plan.segments[0]!;
      assert.equal(probe.phase, "prerequisite_check");
      assert.equal(probe.skillId, prerequisite, `${skillId}: the opening probe checks ${prerequisite}`);
      const probed = pack.activities.filter((a) => probe.activityRefs.includes(a.id));
      assert.ok(probed.length > 0 && probed.every((a) => a.skillId === prerequisite && a.phase === "formative_check"), `${skillId}: the probe is a formative check carrying the prerequisite's own skill id`);
      assert.equal(probe.evidenceChannel, "supported");
    }
  });
});

describe("K12-7 — review of record on the packs this candidate adds or re-versions", () => {
  const PACKS: ReadonlyArray<[id: string, version: string]> = [
    ["coding-1-depth-fall-2026", "1.0.0"],
    ["coding-2-depth-fall-2026", "1.0.0"],
    ["social-studies-1-fall-2026", "1.0.0"],
    ["social-studies-2-fall-2026", "1.0.0"],
    ["math-1-fall-2026", "2.1.0"],
    ["math-2-fall-2026", "2.1.0"],
    ["writing-1-fall-2026", "1.0.0"],
    ["writing-2-fall-2026", "1.0.0"],
    ["ela-1-foundations-fall-2026", "1.0.0"],
    ["ela-2-foundations-fall-2026", "1.0.0"],
  ];
  for (const [id, version] of PACKS) {
    it(`${id}@${version} is sealed and records the owner attestation of 2026-11-16 in the one accepted form`, () => {
      const pack = getSeededPack(id);
      assert.ok(pack, `${id} is registered`);
      assert.equal(pack!.version, version);
      const notes = pack!.review?.releaseNotes ?? "";
      const tags = [...notes.matchAll(/owner-attested:\d{4}-\d{2}-\d{2}/g)].map((m) => m[0]);
      assert.ok(tags.includes("owner-attested:2026-11-16"), `${id}: release notes carry owner-attested:2026-11-16`);
      for (const tag of tags) assert.deepEqual(parseAttestation(tag)?.form, "owner", `${tag} is an accepted attestation`);
      assert.match(notes, /agent-authored/i, `${id}: the notes say the content is agent-authored`);
      assert.match(notes, /not an independent subject-specialist read/i, `${id}: the notes do not claim a specialist review`);
      assert.doesNotMatch(notes, /owner-directed:/, "only the accepted attestation form is used");
    });
  }

  it("the two promoted nova draft supplements are gone and no supplement targets a re-versioned pack", async () => {
    const { DRAFT_PACK_SUPPLEMENTS } = await import("../src/content-packs/draft-supplements.js");
    for (const s of DRAFT_PACK_SUPPLEMENTS) {
      assert.ok(!(s.packId === "math-1-fall-2026" || s.packId === "math-2-fall-2026"), `${s.packId}@${s.packVersion}: promoted into the sealed pack`);
    }
    for (const id of ["math-1-fall-2026", "math-2-fall-2026"]) {
      assert.ok(!getSeededPack(id)!.activities.some((a) => a.id.startsWith("draft-")), `${id}: no draft-prefixed id in a sealed pack`);
    }
  });
});

describe("K12-7 — a pin on a re-versioned pack resolves the retained version exactly, or nothing", () => {
  const RETAINED: ReadonlyArray<[id: string, version: string, digest: string]> = [
    ["math-1-fall-2026", "2.0.0", "880a6fb3902fd01c28c671e0a061b8854cc52d5f7d02cb102ccdabc3a415767f"],
    ["math-2-fall-2026", "2.0.0", "1856feb827b6765a26239b7a957c1102df6ef968f73010f985ea7de3b3532786"],
  ];
  const nova = getTutorDefinition("nova")!;

  for (const [id, version, digest] of RETAINED) {
    it(`${id}@${version} resolves by exact id, version and review digest, and only that way`, () => {
      const retained = getSupersededSeededPack(id, version);
      assert.ok(retained, `${id}@${version} is retained`);
      assert.equal(retained!.review?.contentDigest, digest, "the retained source is the one a stored plan would have recorded");
      const current = getSeededPack(id)!;
      assert.notEqual(current.version, version, "the current pack was re-versioned");
      assert.notEqual(current.review?.contentDigest, digest);

      const ref = { packId: id, version, contentDigest: digest };
      assert.strictEqual(resolvePinnedContentPack("nova", ref, PRODUCTION), retained, "the pin resolves the retained pack itself — never the current version");
      // Never a substitution: a different digest or an unknown version is explicit recovery.
      assert.equal(resolvePinnedContentPack("nova", { ...ref, contentDigest: "0".repeat(64) }, PRODUCTION), null);
      assert.equal(resolvePinnedContentPack("nova", { ...ref, version: "1.9.9" }, PRODUCTION), null);
      // A pin on the current version still resolves the current pack.
      assert.strictEqual(
        resolvePinnedContentPack("nova", { packId: id, version: current.version, contentDigest: current.review!.contentDigest }, PRODUCTION),
        current,
      );
      // A plan that cited the promoted (and removed) draft supplement cannot be
      // re-applied: explicit recovery, even where drafts are allowed.
      const draftPin = { ...ref, draftSupplement: { digest: `sha256:${"1".repeat(64)}`, activityIds: ["draft-nova-removed"], status: "draft_pending_review" as const } };
      assert.equal(resolvePinnedContentPack("nova", draftPin, { AIVO_DRAFT_TUTOR_CONTENT: "allow" }), null);
    });

    it(`${id}@${version} alone never composed a plan, so only a draft-layered plan can have pinned it`, () => {
      // Stated so the rollout note is not read as "paused production plans
      // resume on 2.0.0": with drafts denied the planner refused every skill
      // of this version at every level — the gap this candidate closes.
      const retained = getSupersededSeededPack(id, version)!;
      for (const level of nova.functioningLevels) {
        const adaptiveState = buildAdaptiveStateV2({
          brainContext: { grade_band: retained.gradeBand, functioning_level_profile: { level } },
          functioningLevel: level, def: nova, aiPersonalizationConsent: false, now: NOW,
        });
        const compose = (objectiveSkillIds?: string[]) => composeLearningPlan({
          tutorKey: "nova" as never, def: nova, pedagogyPack: getPedagogyPack("nova")!, contentPack: retained, adaptiveState,
          tenantId: "t-k12-7", learnerId: "l-k12-7", tutorProfileVersion: "v-k12-7", allowScaffold: false,
          objectiveSkillIds, draftSupplement: null, now: NOW, idFactory: () => "plan-k12-7-retained",
        });
        assert.throws(() => compose(), (err: unknown) => err instanceof PlannerError && err.code === "no_usable_content", `${level}: derived objective`);
        for (const skillId of new Set(retained.activities.map((a) => a.skillId))) {
          assert.throws(() => compose([skillId]), (err: unknown) => err instanceof PlannerError && err.code === "no_usable_content", `${level}: ${skillId}`);
        }
      }
    });
  }

  it("a superseded version is never offered to a new plan and never registered", () => {
    for (const retained of SUPERSEDED_SEEDED_PACKS) {
      assert.notStrictEqual(getSeededPack(retained.id), retained);
      assert.ok(!(Object.values(SEEDED_PACKS) as ContentPack[]).includes(retained));
    }
    for (const band of ["PRE_K", "K", "1", "2", "3", "5", "8", "12"]) {
      for (const env of [PRODUCTION, { AIVO_DRAFT_TUTOR_CONTENT: "allow" }]) {
        for (const candidate of resolvePlanContentPacks("nova", undefined, band, env)) {
          assert.ok(!SUPERSEDED_SEEDED_PACKS.some((r) => r.id === candidate.pack.id && r.version === candidate.pack.version), `${candidate.pack.id}@${candidate.pack.version} offered at ${band}`);
        }
      }
    }
  });
});
