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
import { SEED_ACTIVITY_TOPICS } from "../seeds/activity-topics.js";
import type { Activity } from "../types.js";

/**
 * The current version is sealed through `sealSeedPack`, which adds the D16
 * topic tags from the generated map (CX11); the retained version keeps the
 * digest stored plans pinned, so it has none. Strip exactly those topics,
 * after checking they are the map's, and compare everything else.
 */
function withoutSealedTopics(oldActivity: Activity, next: Activity): Activity {
  const expected = SEED_ACTIVITY_TOPICS[next.id];
  if (!expected) return next;
  expect(next.topics, `${next.id}: topics are the generated D16 tags`).toEqual(
    Array.from(new Set([...(oldActivity.topics ?? []), ...expected])),
  );
  const { topics: _topics, ...rest } = next;
  return oldActivity.topics ? { ...rest, topics: oldActivity.topics } : rest;
}

/**
 * The D4 NON_VERBAL rewrite (special-needs fix, PR #556, 2026-12-07): the
 * K12-7 math packs' NON_VERBAL variants were templates that did not count
 * toward the level. Each was rewritten for the level by one agent run and
 * reviewed by a separate run. This is the only change it may make to a 2.0.0
 * activity: the NON_VERBAL variant, which must be `agent_checked` and carry
 * that batch's review. Everything else is compared as before.
 */
const NV_REWRITE_BATCH = "cc-nv-k12-7-math-2026-12-07";

function withoutNonVerbalVariant(activity: Activity): Activity {
  const variants = activity.adaptations?.variants;
  if (!variants?.NON_VERBAL) return activity;
  const { NON_VERBAL: _nonVerbal, ...rest } = variants;
  return { ...activity, adaptations: { ...activity.adaptations, variants: rest } };
}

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

  it("the current version only adds or applies documented Round 2 defect fixes: untouched 2.0.0 activities and assets remain unchanged", () => {
    const documentedRound2Fixes: Record<string, { activities: Set<string>; assets: Set<string> }> = {
      "math-1-fall-2026": {
        activities: new Set([
          "math-1-inst-01",
          "math-1-guided-01",
          "math-1-form-01",
          "math-1-ind-01",
          "math-1-ind-02",
          "math-1-ind-03",
          "math-1-trans-01",
          "math-1-summ-01",
          "math-1-summ-02",
        ]),
        assets: new Set(["img-rods-52"]),
      },
      "math-2-fall-2026": {
        activities: new Set([
          "math-2-inst-01",
          "math-2-guided-01",
          "math-2-form-01",
          "math-2-form-03",
          "math-2-ind-05",
          "math-2-trans-01",
          "math-2-summ-01",
          "math-2-summ-02",
        ]),
        assets: new Set(["img-blocks-247"]),
      },
    };

    for (const old of SUPERSEDED_SEEDED_PACKS) {
      const current = SEEDED_PACKS[old.id]!;
      const fixes = documentedRound2Fixes[old.id] ?? { activities: new Set<string>(), assets: new Set<string>() };
      const activities = new Map(current.activities.map((a) => [a.id, a]));
      for (const activity of old.activities) {
        const next = activities.get(activity.id);
        expect(next, `${old.id}: ${activity.id} is still present`).toBeDefined();
        if (fixes.activities.has(activity.id)) {
          expect(next!.skillId).toBe(activity.skillId);
          expect(next!.phase).toBe(activity.phase);
          expect(next!.type).toBe(activity.type);
        } else if (next!.adaptations?.variants?.NON_VERBAL?.agentReview?.batch === NV_REWRITE_BATCH) {
          expect(next!.adaptations!.variants!.NON_VERBAL!.authoredBy, `${old.id}: ${activity.id} NON_VERBAL`).toBe("agent_checked");
          expect(
            withoutNonVerbalVariant(withoutSealedTopics(activity, next!)),
            `${old.id}: ${activity.id} is unchanged apart from its D16 topics and its reviewed NON_VERBAL rewrite`,
          ).toEqual(withoutNonVerbalVariant(activity));
        } else {
          expect(withoutSealedTopics(activity, next!), `${old.id}: ${activity.id} is unchanged apart from its D16 topics`).toEqual(activity);
        }
      }
      const assets = new Map(current.assets.map((a) => [a.id, a]));
      for (const asset of old.assets) {
        const next = assets.get(asset.id);
        expect(next, `${old.id}: asset ${asset.id} is still present`).toBeDefined();
        if (fixes.assets.has(asset.id)) {
          expect(next!.kind).toBe(asset.kind);
        } else {
          expect(next, `${old.id}: asset ${asset.id} is unchanged`).toEqual(asset);
        }
      }
      expect(current.activities.length).toBeGreaterThan(old.activities.length);
      expect(current.subject).toBe(old.subject);
      expect(current.gradeBand).toBe(old.gradeBand);
    }
  });
});
