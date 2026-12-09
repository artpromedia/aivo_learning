/**
 * Canonical therapy projection helpers (GL-F05).
 *
 * The therapist read endpoints used to manufacture the facts a clinician
 * makes decisions from:
 *
 *   - every goal came back `progressPct: 0, sessionsDone: 0, sessionsTotal: 0,
 *     nextReview: "", evidenceCount: {0,0,0}` and — unless the row said
 *     "completed" — `status: "on_track"`. A goal with no measurement was
 *     therefore indistinguishable from a goal measured at zero, and every
 *     unmeasured goal claimed to be on track.
 *   - every session came back `provider: "SLP"`, 45 minutes long, with
 *     `focus: "Speech & Language"` — regardless of the actual discipline,
 *     the recorded duration, or the goal domain. An OT's session was
 *     presented as speech therapy.
 *   - "today" was `sessionDate >= startOfToday()` with NO UPPER BOUND, in
 *     SERVER-LOCAL time, keeping at most one session per learner. So a
 *     future appointment appeared as today's, a later future appointment
 *     displaced a real one, and a second session today was invisible.
 *
 * Everything here returns either a measured fact or an explicit unknown.
 * Nothing defaults a discipline, a duration or a progress figure.
 */
import { and, eq, inArray } from "drizzle-orm";
import { learnerTherapists, users } from "@aivo/db";

// ---------------------------------------------------------------------------
// Time zones and day ranges
// ---------------------------------------------------------------------------

/** A half-open range: `start <= t < endExclusive`. */
export interface DayRange {
  start: Date;
  endExclusive: Date;
  timeZone: string;
  /** How the zone was determined, so a UI can say whose day it is showing. */
  timeZoneSource: "user_profile" | "request" | "fallback_utc";
}

export function isValidTimeZone(tz: string | null | undefined): tz is string {
  if (!tz || typeof tz !== "string") return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * The UTC instant at which the given wall-clock day starts in `timeZone`.
 *
 * Computed by asking Intl for the zone's offset at the instant in question
 * and subtracting it, which is DST-correct because the offset is evaluated
 * for that specific date rather than assumed from today's.
 */
export function startOfDayInZone(instant: Date, timeZone: string): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const y = Number(get("year"));
  const m = Number(get("month"));
  const d = Number(get("day"));
  // Guess midnight UTC for that calendar date, then correct by the zone's
  // real offset at that moment. One correction pass is enough for every
  // IANA zone, including half-hour and 45-minute offsets.
  let utc = Date.UTC(y, m - 1, d, 0, 0, 0, 0);
  for (let i = 0; i < 2; i += 1) {
    const offset = zoneOffsetMs(new Date(utc), timeZone);
    const corrected = Date.UTC(y, m - 1, d, 0, 0, 0, 0) - offset;
    if (corrected === utc) break;
    utc = corrected;
  }
  return new Date(utc);
}

/** The zone's UTC offset in ms at `instant` (positive east of Greenwich). */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return asUtc - instant.getTime();
}

/**
 * The half-open day range containing `instant` in `timeZone`.
 *
 * Half-open is the point: the old comparison had only a lower bound, so
 * every FUTURE session also satisfied "today".
 */
export function dayRangeInZone(
  instant: Date,
  timeZone: string,
  source: DayRange["timeZoneSource"] = "user_profile",
): DayRange {
  const start = startOfDayInZone(instant, timeZone);
  // Add 26 hours and re-derive the day start, so a DST transition inside the
  // day (23h or 25h long) still yields the correct next boundary.
  const nextDayProbe = new Date(start.getTime() + 26 * 60 * 60_000);
  const endExclusive = startOfDayInZone(nextDayProbe, timeZone);
  return { start, endExclusive, timeZone, timeZoneSource: source };
}

/** True when `at` falls inside the half-open range. */
export function withinRange(at: Date, range: DayRange): boolean {
  const t = at.getTime();
  return t >= range.start.getTime() && t < range.endExclusive.getTime();
}

/**
 * Resolve whose day "today" means: the viewer's stored IANA timezone first
 * (an explicit choice, or a browser detection the profile recorded), then a
 * validated request hint, then UTC — never the SERVER's local zone, which is
 * a deployment detail and not a fact about anyone.
 */
export async function resolveViewerTimeZone(
  db: any,
  userId: string | null | undefined,
  requestHint?: string | null,
): Promise<{ timeZone: string; source: DayRange["timeZoneSource"] }> {
  if (userId) {
    try {
      const [row] = await db
        .select({ timezone: users.timezone })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (isValidTimeZone(row?.timezone)) {
        return { timeZone: row.timezone, source: "user_profile" };
      }
    } catch {
      // A profile read failure must not decide the clinician's day silently;
      // fall through to the hint / UTC and let the response say which.
    }
  }
  if (isValidTimeZone(requestHint)) return { timeZone: requestHint, source: "request" };
  return { timeZone: "UTC", source: "fallback_utc" };
}

// ---------------------------------------------------------------------------
// Session duration
// ---------------------------------------------------------------------------

/**
 * `therapy_sessions.duration` is free-text (`family-goals.ts` writes
 * `"45 min"`; seeds and imports have used other spellings). Parse what is
 * there and return null when nothing usable is recorded — the pre-fix code
 * assumed 45 minutes for every session in the fleet.
 */
export function parseDurationMinutes(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return Math.round(raw);
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  // ISO-8601 duration, e.g. PT45M / PT1H30M
  const iso = /^P(?:\d+D)?T(?:(\d+)H)?(?:(\d+)M)?$/i.exec(value);
  if (iso) {
    const minutes = (Number(iso[1] ?? 0) * 60) + Number(iso[2] ?? 0);
    return minutes > 0 ? minutes : null;
  }
  // hh:mm
  const clock = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (clock) {
    const minutes = Number(clock[1]) * 60 + Number(clock[2]);
    return minutes > 0 ? minutes : null;
  }
  // "45", "45 min", "45 minutes", "1.5 h", "1 hour"
  const num = /^(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes)?$/i.exec(value);
  if (num) {
    const amount = Number(num[1]);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const unit = (num[2] ?? "min").toLowerCase();
    const minutes = unit.startsWith("h") ? amount * 60 : amount;
    return Math.round(minutes) || null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Practitioner identity and discipline
// ---------------------------------------------------------------------------

export interface PractitionerIdentity {
  /** The care-team link id, which is what therapy_sessions.therapistId holds. */
  linkId: string;
  learnerId: string;
  tenantId: string;
  therapistUserId: string | null;
  /** The recorded discipline, e.g. "SLP", "OT", "PT". Null when unrecorded. */
  specialty: string | null;
  credentials: string | null;
}

/**
 * Resolve the practitioners behind a set of sessions.
 *
 * NOTE on provenance: `therapy_sessions.therapistId` stores the
 * `learner_therapists` ROW id, not a user id — see the writer in
 * routes/family-goals.ts. Joining on `therapistUserId` would silently match
 * nothing and reintroduce an unknown discipline, so the lookup is by link id.
 */
export async function resolvePractitioners(
  db: any,
  tenantId: string | null,
  linkIds: string[],
): Promise<Map<string, PractitionerIdentity>> {
  const out = new Map<string, PractitionerIdentity>();
  const ids = [...new Set(linkIds.filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) return out;
  const where = tenantId
    ? and(inArray(learnerTherapists.id, ids), eq(learnerTherapists.tenantId, tenantId))
    : inArray(learnerTherapists.id, ids);
  const rows = await db
    .select({
      id: learnerTherapists.id,
      learnerId: learnerTherapists.learnerId,
      tenantId: learnerTherapists.tenantId,
      therapistUserId: learnerTherapists.therapistUserId,
      specialty: learnerTherapists.specialty,
      credentials: learnerTherapists.credentials,
    })
    .from(learnerTherapists)
    .where(where);
  for (const row of rows) {
    out.set(row.id, {
      linkId: row.id,
      learnerId: row.learnerId,
      tenantId: row.tenantId,
      therapistUserId: row.therapistUserId ?? null,
      specialty: row.specialty ?? null,
      credentials: row.credentials ?? null,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Goal measurement
// ---------------------------------------------------------------------------

/**
 * How long a progress observation stays current before a clinician should
 * re-measure. 45 days is a PROVISIONAL default, not a clinical standard:
 * it is here so "stale" is a stated rule rather than an invisible one, and
 * it belongs in tenant policy once an owner sets it.
 */
export const DEFAULT_PROGRESS_STALE_DAYS = 45;

export type GoalMeasurement =
  | {
      kind: "measured";
      pct: number;
      /** The literal text the clinician recorded, for provenance. */
      recorded: string;
      observedAt: string | null;
      baseline: string | null;
      target: string | null;
    }
  | {
      kind: "stale";
      pct: number;
      recorded: string;
      observedAt: string;
      staleAfterDays: number;
      baseline: string | null;
      target: string | null;
    }
  | {
      /** No usable measurement exists. NOT the same as measured-at-zero. */
      kind: "insufficient_evidence";
      reason: "no_progress_recorded" | "unparseable_progress";
      recorded: string | null;
      baseline: string | null;
      target: string | null;
    };

/**
 * Read a percentage out of `therapy_goals.currentProgress`, which is
 * free-text a clinician types ("60%", "8/10 trials", "emerging").
 *
 * Returns null for anything that is not a quantity — "emerging" is a real
 * clinical observation but it is not 60%, and inventing a number for it is
 * exactly the defect.
 */
export function parseProgressPct(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return clampPct(raw <= 1 ? raw * 100 : raw);
  }
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  const pct = /^(\d+(?:\.\d+)?)\s*%$/.exec(value);
  if (pct) return clampPct(Number(pct[1]));
  const ratio = /^(\d+(?:\.\d+)?)\s*(?:\/|of|out of)\s*(\d+(?:\.\d+)?)/i.exec(value);
  if (ratio) {
    const num = Number(ratio[1]);
    const den = Number(ratio[2]);
    if (den > 0) return clampPct((num / den) * 100);
  }
  const bare = /^(\d+(?:\.\d+)?)$/.exec(value);
  if (bare) {
    const n = Number(bare[1]);
    // A bare 0..1 is a fraction; a bare 0..100 is a percentage. Above 100 is
    // not a percentage at all and must not be clamped into looking like one.
    if (n <= 1) return clampPct(n * 100);
    if (n <= 100) return clampPct(n);
    return null;
  }
  return null;
}

function clampPct(n: number): number {
  return Math.max(0, Math.min(100, Math.round(n)));
}

export interface GoalRowForMeasurement {
  currentProgress: unknown;
  baseline: unknown;
  targetCriteria: unknown;
  updatedAt: Date | string | null;
}

export function measureGoal(
  goal: GoalRowForMeasurement,
  now: Date = new Date(),
  staleAfterDays = DEFAULT_PROGRESS_STALE_DAYS,
): GoalMeasurement {
  const baseline = typeof goal.baseline === "string" && goal.baseline.trim() ? goal.baseline : null;
  const target =
    typeof goal.targetCriteria === "string" && goal.targetCriteria.trim()
      ? goal.targetCriteria
      : null;
  const recorded =
    typeof goal.currentProgress === "string" && goal.currentProgress.trim()
      ? goal.currentProgress.trim()
      : null;
  if (!recorded) {
    return { kind: "insufficient_evidence", reason: "no_progress_recorded", recorded: null, baseline, target };
  }
  const pct = parseProgressPct(recorded);
  if (pct === null) {
    // The clinician DID record something, it just is not a quantity. Say so
    // and carry their words through rather than rendering a fabricated bar.
    return { kind: "insufficient_evidence", reason: "unparseable_progress", recorded, baseline, target };
  }
  const observedAtDate = goal.updatedAt ? new Date(goal.updatedAt) : null;
  const observedAt =
    observedAtDate && Number.isFinite(observedAtDate.getTime())
      ? observedAtDate.toISOString()
      : null;
  if (observedAt) {
    const ageDays = (now.getTime() - new Date(observedAt).getTime()) / 86_400_000;
    if (ageDays > staleAfterDays) {
      return { kind: "stale", pct, recorded, observedAt, staleAfterDays, baseline, target };
    }
  }
  return { kind: "measured", pct, recorded, observedAt, baseline, target };
}

export type GoalStatus = "completed" | "on_track" | "review_due" | "unknown";

/**
 * Derive a goal's status from FACTS.
 *
 * The pre-fix projection labelled every non-completed goal `on_track`,
 * including goals with no measurement at all. The rules here are explicit
 * and, where they involve a threshold, that threshold is stated:
 *
 *   completed   the row says so
 *   review_due  the measurement is stale, or a review date has passed
 *   unknown     there is no usable measurement — the honest answer
 *   on_track    measured, current, and at or above the on-track floor
 */
export function deriveGoalStatus(
  rowStatus: string | null | undefined,
  measurement: GoalMeasurement,
  nextReview: string | null,
  now: Date = new Date(),
  onTrackFloorPct = 50,
): GoalStatus {
  if (rowStatus === "completed") return "completed";
  if (nextReview) {
    const due = new Date(nextReview);
    if (Number.isFinite(due.getTime()) && due.getTime() <= now.getTime()) return "review_due";
  }
  if (measurement.kind === "stale") return "review_due";
  if (measurement.kind === "insufficient_evidence") return "unknown";
  return measurement.pct >= onTrackFloorPct ? "on_track" : "review_due";
}
