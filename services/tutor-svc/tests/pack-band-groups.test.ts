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
import { getSeedGraph, indexGraph } from "@aivo/skill-graphs";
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
    const candidates = resolvePlanContentPacks("nova", undefined, "10", DENY);
    assert.deepEqual(
      candidates.map((c) => c.pack.id),
      [],
      "no nova pack covers 9-12; nothing may be substituted",
    );
  });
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

describe("orphan seeded packs are referenced (B23/C4)", () => {
  const EXPECTED: Array<[tutor: string, packId: string]> = [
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
