/**
 * The last-good mission cache (board 1d).
 *
 * Locks: the cache holds only what the board paints plus the deep link, a
 * rehydrated mission carries null wherever the cache holds nothing (so the
 * offline card structurally cannot show a deadline or a why line), corrupt
 * and older-schema values are ignored rather than migrated, and the 24h and
 * 7d boundaries mean what they say.
 */
import { describe, it, expect } from "vitest";
import type { MissionDTO } from "@/lib/api/learner-home";
import {
  cacheableMission,
  isCachedMission,
  isMissionCacheStale,
  isMissionCacheUsable,
  MISSION_CACHE_STALE_AFTER_MS,
  missionCacheKey,
  missionFromCache,
} from "./missionCache";

const mission: MissionDTO = {
  kind: "continue",
  lessonId: "lesson-1",
  tutorSlug: "nova",
  title: "Fractions on a number line",
  currentStepIndex: 2,
  totalSteps: 6,
  estimatedMinutesRemaining: null,
  lastActivityAt: "2026-05-11T09:00:00.000Z",
  resumeSessionId: "sess-abc",
  nextExpectedAction: "resume_step",
  offlineAvailability: "unknown",
  dueAt: "2026-05-13T00:00:00.000Z",
  dueSource: "teacher_assignment",
  recommendationReasonCode: "class_goal_focus",
  whyKey: "resumeSaved",
  whyParams: { step: "3", total: "6" },
};

const NOW = Date.parse("2026-05-12T10:00:00.000Z");

describe("cacheableMission", () => {
  it("keeps only the fields the offline card paints plus the deep link", () => {
    const cached = cacheableMission(mission, new Date(NOW).toISOString());
    expect(Object.keys(cached).sort()).toEqual(
      [
        "cachedAt",
        "currentStepIndex",
        "kind",
        "resumeSessionId",
        "schemaVersion",
        "title",
        "totalSteps",
        "tutorSlug",
      ].sort(),
    );
  });

  it("never stores a deadline, a reason or a why line", () => {
    const cached = cacheableMission(mission, new Date(NOW).toISOString()) as unknown as Record<
      string,
      unknown
    >;
    for (const forbidden of [
      "dueAt",
      "dueSource",
      "whyKey",
      "whyParams",
      "recommendationReasonCode",
      "estimatedMinutesRemaining",
      "lastActivityAt",
    ]) {
      expect(cached[forbidden]).toBeUndefined();
    }
  });
});

describe("missionFromCache", () => {
  it("rehydrates every uncached field as null, so nothing can be claimed offline", () => {
    const restored = missionFromCache(cacheableMission(mission, new Date(NOW).toISOString()));
    expect(restored.dueAt).toBeNull();
    expect(restored.dueSource).toBeNull();
    expect(restored.whyKey).toBeNull();
    expect(restored.whyParams).toBeNull();
    expect(restored.estimatedMinutesRemaining).toBeNull();
    expect(restored.recommendationReasonCode).toBeNull();
    expect(restored.offlineAvailability).toBe("unknown");
  });

  it("keeps the step position and the resume link the learner needs", () => {
    const restored = missionFromCache(cacheableMission(mission, new Date(NOW).toISOString()));
    expect(restored.currentStepIndex).toBe(2);
    expect(restored.totalSteps).toBe(6);
    expect(restored.resumeSessionId).toBe("sess-abc");
    expect(restored.tutorSlug).toBe("nova");
  });
});

describe("isCachedMission", () => {
  it("rejects an older schema version rather than migrating it", () => {
    const cached = { ...cacheableMission(mission, new Date(NOW).toISOString()), schemaVersion: 0 };
    expect(isCachedMission(cached)).toBe(false);
  });

  it("rejects an unknown rung and an unparseable timestamp", () => {
    const base = cacheableMission(mission, new Date(NOW).toISOString());
    expect(isCachedMission({ ...base, kind: "somethingElse" })).toBe(false);
    expect(isCachedMission({ ...base, cachedAt: "not a date" })).toBe(false);
    expect(isCachedMission(null)).toBe(false);
    expect(isCachedMission("continue")).toBe(false);
  });
});

describe("freshness", () => {
  it("is fresh inside 24h and stale past it", () => {
    const fresh = cacheableMission(mission, new Date(NOW - 60_000).toISOString());
    const old = cacheableMission(mission, new Date(NOW - MISSION_CACHE_STALE_AFTER_MS - 1).toISOString());
    expect(isMissionCacheStale(fresh, NOW)).toBe(false);
    expect(isMissionCacheStale(old, NOW)).toBe(true);
    expect(isMissionCacheUsable(old, NOW)).toBe(true);
  });

  it("drops a cache older than a week and one written in the future", () => {
    const ancient = cacheableMission(mission, new Date(NOW - 8 * 24 * 3600_000).toISOString());
    const future = cacheableMission(mission, new Date(NOW + 3600_000).toISOString());
    expect(isMissionCacheUsable(ancient, NOW)).toBe(false);
    expect(isMissionCacheUsable(future, NOW)).toBe(false);
    expect(isMissionCacheStale(future, NOW)).toBe(true);
  });
});

describe("missionCacheKey", () => {
  it("namespaces per learner so one device cannot cross wires", () => {
    expect(missionCacheKey("a")).not.toBe(missionCacheKey("b"));
    expect(missionCacheKey("a")).toContain("aivo.learner-mission.v1");
  });
});
