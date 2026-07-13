/**
 * Sprint E — every seeded content pack must pass the validator.
 *
 * This is the floor for the authored-content slice: a pack that fails
 * validation cannot ship because tutor-runtime's cold-start loader
 * refuses to load it. Adding a new pack to SEEDED_PACKS automatically
 * brings it under this gate.
 */
import { describe, it, expect } from "vitest";
import {
  AUTHORED_SUBJECT_PACKS,
  REAL_AUTHORED_PACK_IDS,
  SEEDED_PACKS,
  validateContentPack,
} from "../index.js";

describe("Sprint E — authored content-pack seeds", () => {
  for (const [id, pack] of Object.entries(SEEDED_PACKS)) {
    it(`${id} passes validateContentPack with no issues`, () => {
      const issues = validateContentPack(pack);
      if (issues.length > 0) {
        // Pretty-print so a regression points at the actual cause.
        const formatted = issues
          .map((i) => `  - [${i.code}] ${i.refId ? `(${i.refId}) ` : ""}${i.detail}`)
          .join("\n");
        throw new Error(`Pack "${id}" failed validation:\n${formatted}`);
      }
      expect(issues).toEqual([]);
    });

    it(`${id} declares activities`, () => {
      expect(pack.activities.length).toBeGreaterThan(0);
    });

    it(`${id} references at least one skill graph`, () => {
      expect(pack.skillGraphRefs.length).toBeGreaterThan(0);
    });
  }


  describe("reviewed subject catalog", () => {
    const allLevels = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

    for (const pack of AUTHORED_SUBJECT_PACKS) {
      it(`${pack.id} is a complete reviewed sequence`, () => {
        expect(pack.activities.length).toBeGreaterThanOrEqual(6);
        expect(pack.publisher.email).toMatch(/@aivolearning\.com$/);
        expect(pack.defaultAdaptations?.functioningLevels).toEqual(allLevels);
        expect(pack.assets.length).toBeGreaterThan(0);
        expect(pack.assets.every((asset) => Boolean(asset.alt?.trim()))).toBe(true);
        expect(
          pack.activities
            .filter((activity) => activity.type === "voice")
            .every((activity) => Boolean(activity.expectedAnswer?.trim())),
        ).toBe(true);
        expect(
          pack.activities.every((activity) => activity.tags?.includes("curriculum-reviewed")),
        ).toBe(true);
      });
    }

    it("contains no repeated template assessment choices", () => {
      const choiceSets = AUTHORED_SUBJECT_PACKS.flatMap((pack) =>
        pack.activities
          .filter((activity) => activity.type === "multiple_choice")
          .map((activity) => (activity.choices ?? []).map((choice) => choice.label).join("|")),
      );
      expect(new Set(choiceSets).size).toBe(choiceSets.length);
      expect(choiceSets.join("|")).not.toContain("Observe, explain, then choose");
    });

    it("does not exclude any seeded pack from production authored delivery", () => {
      expect([...REAL_AUTHORED_PACK_IDS].sort()).toEqual(Object.keys(SEEDED_PACKS).sort());
    });
  });

  it("SEEDED_PACKS keys match the contained pack ids", () => {
    for (const [id, pack] of Object.entries(SEEDED_PACKS)) {
      expect(pack.id).toBe(id);
    }
  });
});
