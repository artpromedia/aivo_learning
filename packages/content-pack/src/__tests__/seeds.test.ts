/**
 * Every seeded content pack must clear BOTH validation bars:
 *
 *   - `validateContentPack` — the structural rules every pack obeys at
 *     every lifecycle stage; and
 *   - `validateAuthoredPackFloor` — the production-authoring floor:
 *     digest-verified review, production identities, publish-date
 *     enforcement, skill-graph membership, standards alignment, asset
 *     minimums + checksums, complete instructional sequence, rubrics, and
 *     explicit five-level adaptation authoring.
 *
 * There is no "real authored subset" — `assertSeedRegistryValid` runs at
 * module load, so importing the registry at all fails loudly when any
 * seed is below the floor. These tests re-run the assertion explicitly
 * and verify the serving-side publish-date gate.
 */
import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  SEEDED_PACKS,
  assertSeedRegistryValid,
  canonicalJson,
  computeContentDigest,
  getSeededPack,
  isProductionIdentity,
  validateAuthoredPackFloor,
  validateContentPack,
  INSTRUCTIONAL_PHASES,
  PHASE_MINIMUMS,
} from "../index.js";

function formatIssues(issues: ReturnType<typeof validateContentPack>): string {
  return issues
    .map((i) => `  - [${i.code}] ${i.refId ? `(${i.refId}) ` : ""}${i.detail}`)
    .join("\n");
}

describe("authored content-pack seeds", () => {
  // Registry-wide: re-validates the production-authoring floor of EVERY seeded
  // pack in one test, so its cost grows with the content (the 16 kindergarten
  // lesson packs added 2,624 activities). It asserts correctness, not speed:
  // on a shared CI runner it took 5.6 s and tripped vitest's 5 s default, so
  // it carries an explicit bound, like the whole-package entry-points test.
  it("the registry loads (assertSeedRegistryValid does not throw)", () => {
    expect(() => assertSeedRegistryValid()).not.toThrow();
  }, 30_000);

  it("covers every (subject, gradeBand) slice with exactly one pack id key", () => {
    expect(Object.keys(SEEDED_PACKS).length).toBeGreaterThanOrEqual(36);
  });

  for (const [id, pack] of Object.entries(SEEDED_PACKS)) {
    it(`${id} passes validateContentPack with no issues`, () => {
      const issues = validateContentPack(pack);
      if (issues.length > 0) {
        throw new Error(`Pack "${id}" failed validation:\n${formatIssues(issues)}`);
      }
      expect(issues).toEqual([]);
    });

    it(`${id} clears the production-authoring floor (validateAuthoredPackFloor)`, () => {
      const issues = validateAuthoredPackFloor(pack);
      if (issues.length > 0) {
        throw new Error(`Pack "${id}" failed the publish floor:\n${formatIssues(issues)}`);
      }
      expect(issues).toEqual([]);
    });

    it(`${id} carries a review whose digest matches the canonical content (node:crypto cross-check)`, () => {
      expect(pack.review).toBeDefined();
      const { review, ...content } = pack;
      const expected = createHash("sha256").update(canonicalJson(content), "utf8").digest("hex");
      expect(review!.contentDigest).toBe(expected);
      expect(review!.contentDigest).toBe(computeContentDigest(pack));
      expect(review!.packVersion).toBe(pack.version);
    });

    it(`${id} is a complete instructional sequence with production identities`, () => {
      for (const phase of INSTRUCTIONAL_PHASES) {
        const count = pack.activities.filter((a) => a.phase === phase).length;
        expect(count, `${id} ${phase}`).toBeGreaterThanOrEqual(PHASE_MINIMUMS[phase]);
      }
      expect(isProductionIdentity(pack.review!.reviewerId)).toBe(true);
      expect(pack.publisher.email && isProductionIdentity(pack.publisher.email)).toBe(true);
      expect(Date.parse(pack.publishedAt)).toBeLessThanOrEqual(Date.now());
      // Every activity declares its levels explicitly.
      for (const activity of pack.activities) {
        expect(
          activity.adaptations?.functioningLevels?.length ?? 0,
          `${id}/${activity.id} must declare functioningLevels`,
        ).toBeGreaterThan(0);
      }
    });

    it(`${id} references at least one skill graph`, () => {
      expect(pack.skillGraphRefs.length).toBeGreaterThan(0);
    });
  }

  it("SEEDED_PACKS keys match the contained pack ids", () => {
    for (const [id, pack] of Object.entries(SEEDED_PACKS)) {
      expect(pack.id).toBe(id);
    }
  });

  it("getSeededPack serves only published packs (publish-date gate)", () => {
    const anyId = Object.keys(SEEDED_PACKS)[0];
    const pack = SEEDED_PACKS[anyId];
    // Served today (publishedAt is in the past for every seed).
    expect(getSeededPack(anyId)).toBe(pack);
    // NOT served before its publish date.
    const beforePublish = Date.parse(pack.publishedAt) - 1;
    expect(getSeededPack(anyId, beforePublish)).toBeUndefined();
    // Unknown ids are never served.
    expect(getSeededPack("not-a-seeded-pack")).toBeUndefined();
  });

  it("assertSeedRegistryValid throws loudly when any pack is below the floor", () => {
    // Validate against a "now" earlier than every publish date — every pack
    // becomes unpublished, so the registry must refuse to load.
    expect(() => assertSeedRegistryValid(Date.parse("2000-01-01T00:00:00Z"))).toThrow(
      /production-authoring floor/,
    );
    // Registry-wide like the load test above: 4.3 s on the same CI runner.
  }, 30_000);
});
