/**
 * Every seeded content pack must clear BOTH validation bars:
 *
 *   - `validateContentPack` — the structural rules every pack obeys at
 *     every lifecycle stage; and
 *   - `validateAuthoredPackFloor` — the publishable floor (digest-verified
 *     review block, skill-graph membership, asset checksums, coverage of
 *     all five functioning levels).
 *
 * `isRealAuthoredPack` / `REAL_AUTHORED_PACK_IDS` are COMPUTED from the
 * floor at module load, so a seed that regresses below the floor drops out
 * of authored serving in tutor-svc planSession — and fails here loudly.
 * Adding a new pack to SEEDED_PACKS automatically brings it under this
 * gate.
 */
import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import {
  REAL_AUTHORED_PACK_IDS,
  SEEDED_PACKS,
  canonicalJson,
  computeContentDigest,
  isRealAuthoredPack,
  validateAuthoredPackFloor,
  validateContentPack,
} from "../index.js";

function formatIssues(issues: ReturnType<typeof validateContentPack>): string {
  return issues
    .map((i) => `  - [${i.code}] ${i.refId ? `(${i.refId}) ` : ""}${i.detail}`)
    .join("\n");
}

describe("authored content-pack seeds", () => {
  for (const [id, pack] of Object.entries(SEEDED_PACKS)) {
    it(`${id} passes validateContentPack with no issues`, () => {
      const issues = validateContentPack(pack);
      if (issues.length > 0) {
        throw new Error(`Pack "${id}" failed validation:\n${formatIssues(issues)}`);
      }
      expect(issues).toEqual([]);
    });

    it(`${id} clears the publishable floor (validateAuthoredPackFloor)`, () => {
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
      expect(review!.reviewedAt).toBe(pack.publishedAt);
    });

    it(`${id} declares activities`, () => {
      expect(pack.activities.length).toBeGreaterThan(0);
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

  it("every shipped seed feeds isRealAuthoredPack (floor-computed, no hand-curated list)", () => {
    const seedIds = Object.keys(SEEDED_PACKS).sort();
    expect([...REAL_AUTHORED_PACK_IDS].sort()).toEqual(seedIds);
    for (const id of seedIds) {
      expect(isRealAuthoredPack(id), id).toBe(true);
    }
    expect(isRealAuthoredPack("not-a-seeded-pack")).toBe(false);
  });
});
