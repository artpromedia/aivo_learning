/**
 * Curriculum-truth state vocabulary (syllabus-sync Slice 0).
 *
 * One shared vocabulary for every syllabus-sync surface: codes map 1:1 to
 * docs/curriculum-sync-holiday-learning state matrix rows, translation keys
 * (`states.<code>`), telemetry (`state` property), and tests. Every state is
 * server truth — a persisted row or a real service response. Nothing here
 * derives state from color, client guesses, or the existence of a school id.
 */

export const STATE_CODES = [
  // A. Instructional-target states
  "READY_SCHOOL_SYNC",
  "READY_LMS_FOCUS",
  "READY_PUBLISHED_CURRICULUM",
  "HOLIDAY_PREP",
  "SUMMER_BRIDGE",
  "STALE",
  "PENDING_REVIEW",
  "SCHEDULED",
  "EXPIRED",
  "NO_AUTHORITATIVE_SOURCE",
  "RESOLVER_UNAVAILABLE",
  "CALENDAR_MISSING",
  "FEATURE_DISABLED",
  "PERMISSION_DENIED",
  "PARTIAL_FAILURE",
  // B. Classroom Sync operational states
  "MAPPING_CONFLICT",
  "SOURCE_DISPUTED",
  "SOURCE_REVOKED",
  "SYNCING",
  "IDLE",
  "ERROR",
  "REAUTH_NEEDED",
  // C. Holiday plan lifecycle
  "HOLIDAY_PLAN_DRAFT",
  "HOLIDAY_PLAN_APPROVED",
  "HOLIDAY_PLAN_ACTIVE",
  "HOLIDAY_PLAN_PAUSED",
  "HOLIDAY_PLAN_ENDED",
  // D. Mobile offline states
  "OFFLINE_WITH_CACHED_PLAN",
  "OFFLINE_WITH_UNSYNCED_CHANGE",
] as const;

export type StateCode = (typeof STATE_CODES)[number];

/** Badge tones map to the existing semantic token families (non-color-only:
 *  the badge always pairs the tone with an icon glyph + translated text). */
export type StateTone = "success" | "info" | "warning" | "danger" | "slate";

const TONE_BY_STATE: Record<StateCode, StateTone> = {
  READY_SCHOOL_SYNC: "success",
  READY_LMS_FOCUS: "success",
  READY_PUBLISHED_CURRICULUM: "success",
  HOLIDAY_PLAN_ACTIVE: "success",
  HOLIDAY_PLAN_APPROVED: "success",
  IDLE: "success",
  SCHEDULED: "info",
  PENDING_REVIEW: "info",
  SUMMER_BRIDGE: "info",
  HOLIDAY_PLAN_DRAFT: "info",
  SYNCING: "info",
  STALE: "warning",
  HOLIDAY_PREP: "warning",
  HOLIDAY_PLAN_PAUSED: "warning",
  PARTIAL_FAILURE: "warning",
  REAUTH_NEEDED: "warning",
  MAPPING_CONFLICT: "danger",
  SOURCE_DISPUTED: "danger",
  SOURCE_REVOKED: "danger",
  EXPIRED: "danger",
  RESOLVER_UNAVAILABLE: "danger",
  NO_AUTHORITATIVE_SOURCE: "danger",
  ERROR: "danger",
  CALENDAR_MISSING: "slate",
  FEATURE_DISABLED: "slate",
  PERMISSION_DENIED: "slate",
  HOLIDAY_PLAN_ENDED: "slate",
  OFFLINE_WITH_CACHED_PLAN: "slate",
  OFFLINE_WITH_UNSYNCED_CHANGE: "slate",
};

/** Non-color redundancy: the glyph varies with the tone so no state is
 *  communicated by tint alone (contract sheet: ● ◆ ▲ ■ ○). */
const GLYPH_BY_TONE: Record<StateTone, string> = {
  success: "●",
  info: "◆",
  warning: "▲",
  danger: "■",
  slate: "○",
};

export function stateTone(code: StateCode): StateTone {
  return TONE_BY_STATE[code];
}

export function stateGlyph(code: StateCode): string {
  return GLYPH_BY_TONE[TONE_BY_STATE[code]];
}

export function isStateCode(value: unknown): value is StateCode {
  return typeof value === "string" && (STATE_CODES as readonly string[]).includes(value);
}

/* ------------------------------ Freshness ------------------------------ */

export type FreshnessBucket =
  | { kind: "today" }
  | { kind: "days"; days: number }
  | { kind: "staleDays"; days: number };

/**
 * Freshness phrasing policy (component-contracts §2): <24h "checked
 * today/this morning"; <7d "checked N days ago"; ≥7d amber "last checked N
 * days ago"; unknown → null — the caller OMITS the line (never guesses,
 * never renders a zero).
 */
export function freshnessBucket(checkedAt: string | null | undefined, now: Date = new Date()): FreshnessBucket | null {
  if (!checkedAt) return null;
  const at = new Date(checkedAt);
  if (Number.isNaN(at.getTime())) return null;
  const ms = now.getTime() - at.getTime();
  if (ms < 0) return { kind: "today" };
  const days = Math.floor(ms / 86_400_000);
  if (days < 1) return { kind: "today" };
  if (days < 7) return { kind: "days", days };
  return { kind: "staleDays", days };
}

/* --------------------- Degradation reason vocabulary -------------------- */

/** Resolver degradation reasons, verbatim (state-matrix §E). The UI maps
 *  each to plain language via `states.degraded.<reason>`; unknown reasons
 *  fall back to the generic line — the UI never invents codes. */
export const KNOWN_DEGRADATION_REASONS = [
  "learner_not_found",
  "no_authoritative_curriculum_source",
  "no_catalogue_units_for_grade",
  "no_next_grade_catalogue_units",
  "resolver_unavailable",
  "feature_disabled",
] as const;

export type KnownDegradationReason = (typeof KNOWN_DEGRADATION_REASONS)[number];

export function degradationReasonKey(reason: string | null | undefined): string {
  if (!reason) return "generic";
  return (KNOWN_DEGRADATION_REASONS as readonly string[]).includes(reason) ? reason : "generic";
}
