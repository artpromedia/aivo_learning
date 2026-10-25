/**
 * B23 (coverage-reality gap 5): plan content-pack resolution matches by US
 * band group, not exact grade-string equality — a "K" pack covers PreK/K/1/2,
 * a "3" pack covers 3-5, "6" covers 6-8, "9" covers 9-12 — and the 11
 * previously-orphaned floor-valid seeded packs are referenced by their
 * tutors' definitions and therefore reachable. Agent path only; no
 * production serving change while the agent is off.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolvePlanContentPacks } from "../src/routes/learningPlan.js";
import { getTutorDefinition } from "../src/modes/registry.js";

const ENV = { AIVO_DRAFT_TUTOR_CONTENT: "deny" };

function packIds(tutorKey: string, gradeBand: string | undefined): string[] {
  return resolvePlanContentPacks(tutorKey, undefined, gradeBand, ENV).map((c) => c.pack.id);
}

describe("band-group pack matching", () => {
  it("a grade-2 learner reaches the K packs of the same band group", () => {
    const ids = packIds("spark", "2");
    assert.ok(ids.includes("science-k-fall-2026"), `science-k missing: ${ids.join(",")}`);
    assert.ok(ids.includes("science-k2-fall-2026"), `science-k2 missing: ${ids.join(",")}`);
  });

  it("an exact-band pack stays ahead of band-group matches", () => {
    const ids = packIds("nova", "2");
    assert.equal(ids[0], "math-2-fall-2026");
    assert.ok(ids.includes("math-k-fall-2026"));
    assert.ok(ids.includes("math-1-fall-2026"));
  });

  it("a literal PRE_K learner matches the K-group packs (never nothing)", () => {
    const ids = packIds("echo", "PRE_K");
    assert.ok(ids.includes("speech-early-fall-2026"), `speech-early missing: ${ids.join(",")}`);
    assert.ok(ids.includes("speech-k-fall-2026"), `speech-k missing: ${ids.join(",")}`);
  });

  it("a pinned band outside every pack's group is still an honest refusal (no starter leak)", () => {
    // Nova has only K-2 packs; grade 4 (3-5 group) must refuse rather than
    // serve a K pack or an off-group starter.
    const ids = packIds("nova", "4");
    assert.deepEqual(ids, []);
  });

  it("an unpinned band keeps today's behavior (all defaults plus starter)", () => {
    const unpinned = packIds("nova", undefined);
    assert.ok(unpinned.includes("math-k-fall-2026"));
  });
});

describe("the 11 orphan seeded packs are referenced and resolvable", () => {
  const CASES: Array<[tutorKey: string, grade: string, packId: string]> = [
    ["spark", "1", "science-k2-fall-2026"],
    ["atlas", "2", "geography-k2-fall-2026"],
    ["chrono", "4", "history-3-5-fall-2026"],
    ["compass", "7", "life-skills-6-plus-fall-2026"],
    ["muse", "1", "creative-arts-k2-fall-2026"],
    ["harmony", "2", "sel-k2-fall-2026"],
    ["cadence", "1", "music-k2-fall-2026"],
    ["vigor", "2", "pe-health-k2-fall-2026"],
    ["echo", "K", "speech-early-fall-2026"],
    ["forge", "4", "stem-engineering-3-5-fall-2026"],
    ["lingua", "7", "world-languages-novice-low-fall-2026"],
  ];

  for (const [tutorKey, grade, packId] of CASES) {
    it(`${packId} is referenced by ${tutorKey} and resolves at grade ${grade}`, () => {
      const def = getTutorDefinition(tutorKey);
      assert.ok(def, `no tutor definition for ${tutorKey}`);
      assert.ok(def!.defaultContentPackRefs.includes(packId), `${tutorKey} does not reference ${packId}`);
      const ids = packIds(tutorKey, grade);
      assert.ok(ids.includes(packId), `${packId} not resolved for ${tutorKey}@${grade}: ${ids.join(",")}`);
    });
  }
});
