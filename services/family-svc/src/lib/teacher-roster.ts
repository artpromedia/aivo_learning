/**
 * Bounded teacher roster read model (GL-F09).
 *
 * The roster used to be assembled by a per-learner query loop:
 *
 *   for (const learnerId of learnerIds) {
 *     await db.select().from(learners).where(eq(id, learnerId)).limit(1)
 *     await db.select().from(brainStates).where(eq(learnerId, learnerId)).limit(1)
 *     await db.select().from(iepGoals).where(eq(learnerId, learnerId))       // every row
 *     await db.select().from(lessonSessions)...orderBy(desc).limit(1)
 *   }
 *
 * — four sequential round trips per learner, over an UNBOUNDED id list, and
 * six endpoints each ran the whole thing (the gradebook added a fifth query
 * per learner on top). A 300-learner roster was 1200+ sequential statements
 * per request, and nothing capped the response.
 *
 * This module replaces that with bounded statements per tenant regardless of roster
 * size: three link reads (the teacher's canonical teacher grants, the legacy
 * invite links, the classroom enrollments), one learner read (ordered +
 * capped in SQL), one brain state read, and two GROUP BY aggregates. The
 * learner cap is detected rather than silently applied, so a roster larger
 * than the scan bound reports `truncated` and the counting endpoints say
 * their number is partial instead of quietly reporting a wrong one.
 *
 * Audit A01 (C01 fix round 2, F1): the invited half of the roster is DECIDED,
 * not selected. It used to be "every ACCEPTED learner_teachers row", so a
 * relationship the parent had revoked / suspended (or that time-expired) in
 * the canonical `learner_access_grants` store still listed the learner —
 * name, IEP flag, goal count, mastery, calendar — on the teacher's first
 * screen while every per-learner read denied it. `listTeacherLearnerIds`
 * (lib/policy.ts) applies the same tombstone rules as `resolveTeacherLink`,
 * so the roster and the per-learner reads are one decision.
 */
import { activeClassEnrollment } from "./active-class-enrollment.js";
import { asc, and, eq, inArray, sql } from "drizzle-orm";
import {
  brainStates,
  classroomEnrollments,
  classrooms,
  learners,
  runPrincipalScoped,
  lessonSessions,
} from "@aivo/db";
import { rosterIepSummaries } from "./roster-iep.js";
import { listTeacherLearnerIds } from "./policy.js";
import {
  insufficientEvidence,
  measureMastery,
  type MasteryMeasurement,
} from "./mastery.js";

/**
 * Hard cap on learners whose facts one request will assemble. A teacher
 * roster is realistically in the tens; this bound exists so a mis-scoped or
 * district-sized link set cannot turn one dashboard read into an unbounded
 * scan. Exceeding it is REPORTED (`truncated`), never hidden.
 */
export const ROSTER_SCAN_LIMIT = 1000;
/** Default and maximum page size for roster LIST responses. */
export const ROSTER_PAGE_DEFAULT = 50;
export const ROSTER_PAGE_MAX = 200;

/**
 * How the learner reached this teacher's roster.
 *
 * This is the canonical `TeacherRosterSource` vocabulary that
 * `GET /api/teacher/roster` already publishes — the two onboarding tracks
 * converging. The composite roster used to discard it and stamp every row
 * `provisioning: "district"`, so a parent-invited learner was presented as
 * district-provisioned; the union below already knows which link(s) matched,
 * so the real provenance is simply kept.
 */
export type RosterSource = "classroom" | "parent_invite" | "both";

/**
 * DEVIATION FROM D03, recorded deliberately.
 *
 * D03 types this field `'district_sis' | 'parent_invite'`. The shipped
 * `TeacherRosterSource` above keeps THREE values because a learner really can
 * hold both links at once (district-enrolled AND parent-invited), and
 * `GET /api/teacher/roster` already publishes that vocabulary. Collapsing to
 * the design's binary would discard true provenance — the very thing F09 is
 * about — and would add a second spelling for a concept this codebase already
 * models once. The design's INTENT ("preserved, never hardcoded") is met in
 * full; the UI renders `classroom` as "District SIS" per D03's copy.
 */

export interface RosterLearnerFacts {
  id: string;
  name: string;
  gradeLevel: string | null;
  source: RosterSource;
  mastery: MasteryMeasurement;
  goalsCount: number;
  hasIep?: boolean;
  iepReviewDate?: Date | null;
  /** Latest real lesson session, or null when the learner has never started. */
  lastActiveAt: string | null;
}

export interface RosterFacts {
  /** The full bounded set, ordered by (name, id) — a stable keyset order. */
  learners: RosterLearnerFacts[];
  /**
   * True when the teacher's link set exceeded ROSTER_SCAN_LIMIT, so every
   * aggregate derived from `learners` covers only part of the roster.
   */
  truncated: boolean;
  /** Distinct learner ids the teacher is linked to, before the scan cap. */
  linkedTotal: number;
}

/**
 * Load roster facts in bounded queries per tenant.
 *
 * `teacher` is the caller's claims (`sub` + `tenantId`); a bare user id is
 * accepted for the roster's own unit tests and resolves without a tenant
 * context (the relationship tables carry no RLS).
 */
export async function loadRosterFacts(
  db: any,
  teacher: string | { sub: string; tenantId: string },
  now: Date = new Date(),
): Promise<RosterFacts> {
  const user = typeof teacher === "string" ? { sub: teacher, tenantId: "" } : teacher;
  const teacherUserId = user.sub;
  // 1 + 2 + 3. The two onboarding tracks. Kept separate (not UNIONed)
  // precisely so the provenance below is derivable. The invited track is the
  // canonical, tombstone-aware teacher decision (two statements); the
  // classroom track is the enrollment itself. A lookup failure propagates:
  // the routes fail closed rather than serving a partial roster as whole.
  const [invited, enrolled] = await Promise.all([
    listTeacherLearnerIds(db, user, now),
    db
      .select({ learnerId: classroomEnrollments.learnerId })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classroomEnrollments.classroomId, classrooms.id))
      .innerJoin(learners, eq(learners.id, classroomEnrollments.learnerId))
      .where(and(
        eq(classrooms.teacherId, teacherUserId),
        user.tenantId ? eq(classrooms.tenantId, user.tenantId) : undefined,
        activeClassEnrollment(),
      )),
  ]);

  const invitedIds = new Set<string>(invited);
  const classroomIds = new Set<string>(enrolled.map((r: any) => r.learnerId));
  const allIds = new Set<string>([...invitedIds, ...classroomIds]);
  const linkedTotal = allIds.size;
  if (linkedTotal === 0) return { learners: [], truncated: false, linkedTotal: 0 };

  // 3. Learners, ORDERED AND CAPPED IN SQL. Requesting one more row than the
  // cap is how truncation is detected rather than assumed.
  const learnerRows = await runPrincipalScoped(db, { ...user, role: "TEACHER" }, tx => tx
    .select({
      id: learners.id,
      name: learners.name,
      tenantId: learners.tenantId,
      gradeLevel: learners.gradeLevel,
    })
    .from(learners)
    .where(inArray(learners.id, [...allIds]))
    .orderBy(asc(learners.name), asc(learners.id))
    .limit(ROSTER_SCAN_LIMIT + 1));

  const truncated = learnerRows.length > ROSTER_SCAN_LIMIT;
  const scoped = truncated ? learnerRows.slice(0, ROSTER_SCAN_LIMIT) : learnerRows;
  const ids = scoped.map((r: any) => r.id);
  if (ids.length === 0) return { learners: [], truncated, linkedTotal };

  // 4 + 5 + 6. Enrichment: one brain-state read and two aggregates. The goal
  // and session reads are COUNT/MAX in the database — the loop pulled every
  // IEP goal row and re-sorted every session per learner just to get a count
  // and a maximum.
  const [brainRows, iepByLearner, sessionRows] = await Promise.all([
    db
      .select({
        learnerId: brainStates.learnerId,
        masteryLevels: brainStates.masteryLevels,
        updatedAt: brainStates.updatedAt,
      })
      .from(brainStates)
      .where(inArray(brainStates.learnerId, ids)),
    rosterIepSummaries(db, scoped, now),
    db
      .select({
        learnerId: lessonSessions.learnerId,
        lastStartedAt: sql<Date | null>`max(${lessonSessions.startedAt})`,
      })
      .from(lessonSessions)
      .where(inArray(lessonSessions.learnerId, ids))
      .groupBy(lessonSessions.learnerId),
  ]);

  // A learner can hold MORE than one brain state row historically; the newest
  // is the present one. The loop's `limit(1)` took an arbitrary row.
  const brainByLearner = new Map<string, { masteryLevels: unknown; updatedAt: Date | null }>();
  for (const row of brainRows as any[]) {
    const prev = brainByLearner.get(row.learnerId);
    const at = row.updatedAt ? new Date(row.updatedAt) : null;
    if (!prev || (at && (!prev.updatedAt || at > prev.updatedAt))) {
      brainByLearner.set(row.learnerId, { masteryLevels: row.masteryLevels, updatedAt: at });
    }
  }
  const lastActiveByLearner = new Map<string, string | null>(
    (sessionRows as any[]).map((r) => {
      const at = r.lastStartedAt ? new Date(r.lastStartedAt) : null;
      return [r.learnerId, at && !Number.isNaN(at.getTime()) ? at.toISOString() : null];
    }),
  );

  const out: RosterLearnerFacts[] = scoped.map((row: any) => {
    const brain = brainByLearner.get(row.id);
    return {
      id: row.id,
      name: (row.name ?? "Learner").replace(/\s*\([^)]*\)\s*$/, "").trim(),
      gradeLevel: row.gradeLevel ?? null,
      source: sourceOf(row.id, invitedIds, classroomIds),
      // No brain-state row means NO EVIDENCE, not zero.
      mastery: brain
        ? measureMastery(brain.masteryLevels, brain.updatedAt, now)
        : insufficientEvidence(),
      goalsCount: iepByLearner.get(row.id)?.goals ?? 0,
      hasIep: iepByLearner.get(row.id)?.hasIep ?? false,
      iepReviewDate: iepByLearner.get(row.id)?.reviewDate ?? null,
      lastActiveAt: lastActiveByLearner.get(row.id) ?? null,
    };
  });

  return { learners: out, truncated, linkedTotal };
}

function sourceOf(id: string, invited: Set<string>, classroom: Set<string>): RosterSource {
  const byInvite = invited.has(id);
  const byClassroom = classroom.has(id);
  if (byInvite && byClassroom) return "both";
  return byInvite ? "parent_invite" : "classroom";
}

/**
 * D03's `RosterPage` contract: `{ rows, cursor, total }` — "one bounded
 * aggregate query per page — not 4x per learner (F09)". `truncated` is added
 * on top: D03 assumes a roster smaller than the scan bound, and a roster that
 * exceeds it must SAY so rather than silently present a partial page as whole.
 */
export interface RosterPage<T> {
  rows: T[];
  /** Opaque keyset cursor for the next page; null when this is the last one. */
  cursor: string | null;
  /** Total in the (bounded) roster, so a client can show "Showing 4 of 22". */
  total: number;
  truncated: boolean;
}

/** Clamp a client-supplied page size into the allowed range. */
export function resolvePageSize(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return ROSTER_PAGE_DEFAULT;
  return Math.min(Math.floor(n), ROSTER_PAGE_MAX);
}

/**
 * Page the loaded facts on the same (name, id) keyset the SQL order used, so
 * a cursor stays meaningful across requests and a learner can neither be
 * skipped nor repeated when the roster changes between pages.
 */
export function pageRoster<T extends { id: string; name: string }>(
  items: readonly T[],
  cursor: string | null | undefined,
  pageSize: number,
  truncated: boolean,
): RosterPage<T> {
  let start = 0;
  if (cursor) {
    const after = decodeCursor(cursor);
    if (after) {
      start = items.findIndex(
        (i) => i.name > after.name || (i.name === after.name && i.id > after.id),
      );
      if (start < 0) start = items.length;
    }
  }
  const slice = items.slice(start, start + pageSize);
  const last = slice[slice.length - 1];
  const more = start + slice.length < items.length;
  return {
    rows: slice,
    cursor: more && last ? encodeCursor(last.name, last.id) : null,
    total: items.length,
    truncated,
  };
}

function encodeCursor(name: string, id: string): string {
  return Buffer.from(JSON.stringify({ name, id }), "utf8").toString("base64url");
}

function decodeCursor(cursor: string): { name: string; id: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (parsed && typeof parsed.name === "string" && typeof parsed.id === "string") return parsed;
  } catch {
    // A malformed cursor reads as "start from the beginning" rather than
    // throwing a 500 at a client that kept a stale token.
  }
  return null;
}
