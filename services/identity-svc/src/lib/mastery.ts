/**
 * District mastery roll-up — the metric definition that de-stubs
 * GET /api/district/analytics/mastery.
 *
 * METRIC (v1): For each COMPLETED lesson session that recorded post-session
 * mastery, a session's mastery is the mean of its `masteryAfter` skill scores
 * (the canonical scale is 0–1; see `masteryLevelFromScore`). Those per-session
 * means are rolled up — equally weighted per session — by subject, by learner
 * grade level, and by learner school, and reported as a 0–100 percentage with
 * the contributing session count. Sessions with no recorded mastery (null or
 * empty `masteryAfter`) are excluded.
 *
 * Caveat: equal-per-session weighting means a learner with more sessions
 * contributes more; a per-learner-latest variant is a documented future
 * refinement. The aggregation is intentionally a pure function so it is unit
 * tested without a database.
 */

export interface MasterySessionRow {
  learnerId?: string | null;
  subject: string | null;
  /** jsonb `Record<string, number>` (skill → 0–1 score), or null/empty. */
  masteryAfter: unknown;
  gradeLevel: string | null;
  schoolId: string | null;
  schoolName: string | null;
}

export interface MasteryBucket {
  mastery: number; // 0–100 (session-weighted)
  sessions: number;
  learnerWeightedMastery?: number | null;
  learners?: number;
}

export interface MasteryRollup {
  bySubject: Array<{
    subject: string;
    mastery: number;
    sessions: number;
    learnerWeightedMastery: number | null;
    learners: number;
  }>;
  byGrade: Array<{
    grade: string;
    mastery: number;
    sessions: number;
    learnerWeightedMastery: number | null;
    learners: number;
  }>;
  bySchool: Array<{
    schoolId: string;
    schoolName: string;
    mastery: number;
    sessions: number;
    learnerWeightedMastery: number | null;
    learners: number;
  }>;
  /** Total sessions that contributed (had a usable mastery reading). */
  totalSessions: number;
  /** Total distinct learners that contributed (when learnerId is supplied). */
  totalLearners: number;
}

/** Mean of a session's `masteryAfter` skill scores, or null if none are usable. */
export function sessionMean(masteryAfter: unknown): number | null {
  if (!masteryAfter || typeof masteryAfter !== "object") return null;
  // Only real finite numbers count — guard against null/string/NaN values
  // (note: Number(null) is 0, so coerce-then-filter would wrongly keep nulls).
  const vals = Object.values(masteryAfter as Record<string, unknown>).filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );
  if (vals.length === 0) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

/** 0–1 session means → a clamped 0–100 percentage. */
function toPct(sum: number, n: number): number {
  if (n === 0) return 0;
  return Math.max(0, Math.min(100, Math.round((sum / n) * 100)));
}

function learnerMeanPct(perLearner: Map<string, { sum: number; n: number }>): {
  learnerWeightedMastery: number | null;
  learners: number;
} {
  if (perLearner.size === 0) {
    return { learnerWeightedMastery: null, learners: 0 };
  }
  let learnerSum = 0;
  for (const v of perLearner.values()) {
    learnerSum += v.sum / v.n;
  }
  return {
    learnerWeightedMastery: toPct(learnerSum, perLearner.size),
    learners: perLearner.size,
  };
}

export function aggregateMastery(rows: MasterySessionRow[]): MasteryRollup {
  const subj = new Map<string, { sum: number; n: number; byLearner: Map<string, { sum: number; n: number }> }>();
  const grade = new Map<string, { sum: number; n: number; byLearner: Map<string, { sum: number; n: number }> }>();
  const school = new Map<string, { name: string; sum: number; n: number; byLearner: Map<string, { sum: number; n: number }> }>();
  const distinctLearners = new Set<string>();
  let totalSessions = 0;

  const bump = (
    m: Map<string, { sum: number; n: number; byLearner: Map<string, { sum: number; n: number }> }>,
    key: string,
    v: number,
    learnerId?: string | null,
  ) => {
    const cur = m.get(key) ?? { sum: 0, n: 0, byLearner: new Map() };
    cur.sum += v;
    cur.n += 1;
    if (learnerId) {
      const lv = cur.byLearner.get(learnerId) ?? { sum: 0, n: 0 };
      lv.sum += v;
      lv.n += 1;
      cur.byLearner.set(learnerId, lv);
    }
    m.set(key, cur);
  };

  for (const r of rows) {
    const mean = sessionMean(r.masteryAfter);
    if (mean === null) continue;
    totalSessions += 1;
    if (r.learnerId) distinctLearners.add(r.learnerId);

    bump(subj, r.subject ?? "unknown", mean, r.learnerId);
    if (r.gradeLevel) bump(grade, r.gradeLevel, mean, r.learnerId);
    if (r.schoolId) {
      const cur = school.get(r.schoolId) ?? {
        name: r.schoolName ?? "—",
        sum: 0,
        n: 0,
        byLearner: new Map(),
      };
      cur.sum += mean;
      cur.n += 1;
      if (r.schoolName) cur.name = r.schoolName;
      if (r.learnerId) {
        const lv = cur.byLearner.get(r.learnerId) ?? { sum: 0, n: 0 };
        lv.sum += mean;
        lv.n += 1;
        cur.byLearner.set(r.learnerId, lv);
      }
      school.set(r.schoolId, cur);
    }
  }

  return {
    bySubject: [...subj.entries()]
      .map(([subject, v]) => ({
        subject,
        mastery: toPct(v.sum, v.n),
        sessions: v.n,
        ...learnerMeanPct(v.byLearner),
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject)),
    byGrade: [...grade.entries()]
      .map(([g, v]) => ({
        grade: g,
        mastery: toPct(v.sum, v.n),
        sessions: v.n,
        ...learnerMeanPct(v.byLearner),
      }))
      .sort((a, b) => a.grade.localeCompare(b.grade, undefined, { numeric: true })),
    bySchool: [...school.entries()]
      .map(([schoolId, v]) => ({
        schoolId,
        schoolName: v.name,
        mastery: toPct(v.sum, v.n),
        sessions: v.n,
        ...learnerMeanPct(v.byLearner),
      }))
      .sort((a, b) => b.mastery - a.mastery),
    totalSessions,
    totalLearners: distinctLearners.size,
  };
}

/** Days of completed-session history the roll-up considers. */
export const MASTERY_WINDOW_DAYS = 90;
