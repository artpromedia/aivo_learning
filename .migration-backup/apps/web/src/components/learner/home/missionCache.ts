/**
 * Last-good mission cache (redesign slice D2, board 1d).
 *
 * The home is the first thing a learner opens, and it has to say something
 * true when the network is gone. That "something true" is the card they saw
 * last time, LABELLED as such, never a fresh-looking card built from stale
 * bytes.
 *
 * WHAT IS CACHED, AND WHY IT IS SO LITTLE. Only the fields board 1d actually
 * paints (the tutor, the title, the step the learner was on) plus the two
 * opaque ids the deep link needs to resume the exact session. Deliberately
 * NOT cached:
 *   · dueAt / dueSource: a deadline read hours ago is exactly the value that
 *     goes wrong while you are offline, and a wrong deadline is pressure the
 *     learner cannot check;
 *   · whyKey / whyParams: the reason a lesson was chosen is a live judgement;
 *   · estimatedMinutesRemaining, recommendationReasonCode, lastActivityAt.
 * They rehydrate as null, so the offline card structurally cannot show a due
 * chip or a why box.
 *
 * The envelope is versioned. A value written by an older build fails the
 * shape guard and is ignored rather than migrated: a mission is cheap to
 * re-read and expensive to get wrong.
 */
import type { MissionDTO, MissionKind, MissionNextAction } from "@/lib/api/learner-home";

export const MISSION_CACHE_SCHEMA_VERSION: 1 = 1;

/** Base key. Namespaced per learner so one device with two learners cannot cross wires. */
export const MISSION_CACHE_KEY = "aivo.learner-mission.v1";

/** Beyond this the card carries an "as of" tag. It is still shown, never hidden. */
export const MISSION_CACHE_STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/** Beyond this the cache is dropped: a week-old mission is not a mission. */
export const MISSION_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface CachedMission {
  schemaVersion: 1;
  kind: MissionKind;
  title: string | null;
  tutorSlug: string | null;
  currentStepIndex: number | null;
  totalSteps: number | null;
  resumeSessionId: string | null;
  /** ISO 8601 timestamp of the successful read this came from. */
  cachedAt: string;
}

export function missionCacheKey(learnerId: string): string {
  return `${MISSION_CACHE_KEY}.${learnerId}`;
}

const KINDS: readonly MissionKind[] = ["continue", "homeworkFirst", "start", "chooseTutor"];

const NEXT_ACTION_BY_KIND: Readonly<Record<MissionKind, MissionNextAction>> = {
  continue: "resume_step",
  homeworkFirst: "open_homework",
  start: "start_lesson",
  chooseTutor: "choose_tutor",
};

function nullableString(value: unknown): boolean {
  return value === null || typeof value === "string";
}

function nullableCount(value: unknown): boolean {
  return value === null || (typeof value === "number" && Number.isInteger(value) && value >= 0);
}

/** Shape guard for a value read back from device storage, which is untrusted. */
export function isCachedMission(value: unknown): value is CachedMission {
  if (typeof value !== "object" || value === null) return false;
  const c = value as Record<string, unknown>;
  if (c.schemaVersion !== MISSION_CACHE_SCHEMA_VERSION) return false;
  if (typeof c.kind !== "string" || !KINDS.includes(c.kind as MissionKind)) return false;
  if (!nullableString(c.title) || !nullableString(c.tutorSlug)) return false;
  if (!nullableString(c.resumeSessionId)) return false;
  if (!nullableCount(c.currentStepIndex) || !nullableCount(c.totalSteps)) return false;
  if (typeof c.cachedAt !== "string") return false;
  return Number.isFinite(Date.parse(c.cachedAt));
}

/** The subset of a live mission that is safe to keep on the device. */
export function cacheableMission(mission: MissionDTO, nowIso: string): CachedMission {
  return {
    schemaVersion: MISSION_CACHE_SCHEMA_VERSION,
    kind: mission.kind,
    title: mission.title,
    tutorSlug: mission.tutorSlug,
    currentStepIndex: mission.currentStepIndex,
    totalSteps: mission.totalSteps,
    resumeSessionId: mission.resumeSessionId,
    cachedAt: nowIso,
  };
}

/**
 * Rehydrate a MissionDTO from the cache. Every field the cache does not hold
 * comes back null, which is the same "no evidence" the renderer already knows
 * how to draw: nothing.
 */
export function missionFromCache(cached: CachedMission): MissionDTO {
  return {
    kind: cached.kind,
    lessonId: null,
    tutorSlug: cached.tutorSlug,
    title: cached.title,
    currentStepIndex: cached.currentStepIndex,
    totalSteps: cached.totalSteps,
    estimatedMinutesRemaining: null,
    lastActivityAt: null,
    resumeSessionId: cached.resumeSessionId,
    nextExpectedAction: NEXT_ACTION_BY_KIND[cached.kind],
    offlineAvailability: "unknown",
    dueAt: null,
    dueSource: null,
    recommendationReasonCode: null,
    whyKey: null,
    whyParams: null,
  };
}

/** Age of the cache in ms, or null when the timestamp is unusable. */
export function missionCacheAgeMs(cached: CachedMission, nowMs: number): number | null {
  const at = Date.parse(cached.cachedAt);
  if (!Number.isFinite(at)) return null;
  const age = nowMs - at;
  // A clock far enough out that the cache reads as written in the future is
  // treated as unusable rather than as very fresh.
  return age < 0 ? null : age;
}

export function isMissionCacheStale(cached: CachedMission, nowMs: number): boolean {
  const age = missionCacheAgeMs(cached, nowMs);
  return age === null || age > MISSION_CACHE_STALE_AFTER_MS;
}

export function isMissionCacheUsable(cached: CachedMission, nowMs: number): boolean {
  const age = missionCacheAgeMs(cached, nowMs);
  return age !== null && age <= MISSION_CACHE_MAX_AGE_MS;
}

/** Guarded read. Server rendering, blocked storage and corrupt values all answer null. */
export function readCachedMission(learnerId: string): CachedMission | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage?.getItem(missionCacheKey(learnerId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isCachedMission(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Guarded write. A quota or policy throw leaves the learner with no cache, not an error. */
export function writeCachedMission(learnerId: string, cached: CachedMission): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage?.setItem(missionCacheKey(learnerId), JSON.stringify(cached));
  } catch {
    // Storage disabled or full. The next offline visit simply shows no card.
  }
}
