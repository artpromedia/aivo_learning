/**
 * K12-7 — superseded seed versions.
 *
 * A sealed seed that is re-versioned keeps its previous version available to
 * the plans that pinned it, and to nothing else. These tests pin the exact
 * review digests stored plans recorded, prove the retained packs still clear
 * the validators they cleared when published, and prove the new version only
 * ADDS to what was reviewed.
 */
import { describe, expect, it } from "vitest";
import {
  SEEDED_PACKS,
  SUPERSEDED_SEEDED_PACKS,
  computeContentDigest,
  getSeededPack,
  getSupersededSeededPack,
  validateAuthoredPackFloor,
  validateContentPack,
} from "../index.js";
import { compareSemver } from "../semver.js";

/** Review digests of the versions on main at d4c36e9e (the K12-7 integration base). */
const PINNED: Record<string, string> = {
  "math-1-fall-2026@2.0.0": "880a6fb3902fd01c28c671e0a061b8854cc52d5f7d02cb102ccdabc3a415767f",
  "math-2-fall-2026@2.0.0": "1856feb827b6765a26239b7a957c1102df6ef968f73010f985ea7de3b3532786",
};

describe("superseded seed versions", () => {
  it("retains exactly the versions listed, each with the digest stored plans pinned", () => {
    expect(SUPERSEDED_SEEDED_PACKS.map((p) => `${p.id}@${p.version}`).sort()).toEqual(Object.keys(PINNED).sort());
    for (const pack of SUPERSEDED_SEEDED_PACKS) {
      const key = `${pack.id}@${pack.version}`;
      expect(pack.review?.contentDigest, key).toBe(PINNED[key]);
      expect(computeContentDigest(pack), `${key}: the seal still covers the content`).toBe(PINNED[key]);
      expect(getSupersededSeededPack(pack.id, pack.version)).toBe(pack);
    }
  });

  it("still clears the structural validator and the publish floor", () => {
    for (const pack of SUPERSEDED_SEEDED_PACKS) {
      expect(validateContentPack(pack), pack.id).toEqual([]);
      expect(validateAuthoredPackFloor(pack), pack.id).toEqual([]);
    }
  });

  it("is never offered as current: the registry holds a newer version under the same id", () => {
    for (const old of SUPERSEDED_SEEDED_PACKS) {
      const current = SEEDED_PACKS[old.id];
      expect(current, `${old.id} is still a seeded pack`).toBeDefined();
      expect(compareSemver(current!.version, old.version), `${old.id}: ${current!.version} supersedes ${old.version}`).toBeGreaterThan(0);
      expect(getSeededPack(old.id)).toBe(current);
      expect(Object.values(SEEDED_PACKS)).not.toContain(old);
      expect(getSupersededSeededPack(old.id, current!.version)).toBeUndefined();
    }
  });

  it("the current version only ADDS: every reviewed activity and asset of the old version is unchanged in it", () => {
    for (const old of SUPERSEDED_SEEDED_PACKS) {
      const current = SEEDED_PACKS[old.id]!;
      const activities = new Map(current.activities.map((a) => [a.id, a]));
      for (const activity of old.activities) {
        expect(activities.get(activity.id), `${old.id}: ${activity.id} is still present`).toEqual(activity);
      }
      const assets = new Map(current.assets.map((a) => [a.id, a]));
      for (const asset of old.assets) expect(assets.get(asset.id), `${old.id}: asset ${asset.id}`).toEqual(asset);
      expect(current.activities.length).toBeGreaterThan(old.activities.length);
      expect(current.subject).toBe(old.subject);
      expect(current.gradeBand).toBe(old.gradeBand);
    }
  });
});
