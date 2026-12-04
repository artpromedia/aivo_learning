/**
 * Canonical per-skill learning-evidence state (Devin mission Workstream 5;
 * red-team review Oct 2026 R07).
 *
 * Before this module, two different shortcuts read the same durable
 * session evidence two different ways:
 *   - the prepare path treated a skill as mastered if ANY of the last 50
 *     completed sessions recorded masteryAfter >= 70 on it;
 *   - completion built peer snapshots from the MAXIMUM historical score.
 * Both ignore a newer, weaker result: a learner who regressed kept being
 * sequenced (and recommended) as if the old high score still held.
 *
 * This is the ONE reading: recency-ordered, regression-aware, freshness-
 * aware, with the shared PROGRESSION_POLICY minimum observation count. The
 * sequencer's mastered set, the completion snapshots and (via the plan
 * contract) the adult surfaces all derive from it. Pure; the clock is an
 * input.
 */
import { PROGRESSION_POLICY, type ProgressionPolicy } from "@aivo/pedagogy";
import { subjectAggregateMastery, type TutorAdaptationProfile } from "@aivo/lesson-shell";

export type SkillEvidenceStatus =
  | "mastered_current"
  | "mastered_stale"
  | "regressed"
  | "emerging"
  | "not_demonstrated";

export interface SkillEvidenceState {
  skillId: string;
  /** Most recent observation (0–100). */
  latestScore: number;
  latestAt: string | null;
  /** Historical best — reported, never used as the current estimate. */
  bestScore: number;
  /** Total observations (completed sessions carrying this skill). */
  observations: number;
  /** Observations at or above the mastery threshold. */
  masteryObservations: number;
  /** Days since the latest observation at `now`; null when unknown. */
  recencyDays: number | null;
  status: SkillEvidenceStatus;
  /** The ONE boolean the sequencer/recommendations may consume. */
  masteredCurrent: boolean;
  needsRetentionCheck: boolean;
  policyVersion: ProgressionPolicy["version"];
}

export interface CompletedSessionEvidence {
  completedAt: Date | string | null;
  masteryAfter: unknown;
}

function scoresOf(session: CompletedSessionEvidence): Array<[string, number]> {
  const raw = session.masteryAfter;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  return Object.entries(raw as Record<string, unknown>)
    .filter((e): e is [string, number] => typeof e[1] === "number" && Number.isFinite(e[1]))
    .map(([k, v]) => [k, Math.max(0, Math.min(100, v))]);
}

function toTime(value: Date | string | null | undefined): number | null {
  if (value == null) return null;
  const t = value instanceof Date ? value.getTime() : Date.parse(String(value));
  return Number.isFinite(t) ? t : null;
}

/**
 * Derive the per-skill evidence state from completed sessions. Accepts the
 * sessions in ANY order — they are sorted newest-first by completedAt here
 * (unknown timestamps sort last), so a caller's query order cannot change
 * the verdict.
 */
export function deriveSkillEvidenceState(
  sessions: readonly CompletedSessionEvidence[],
  opts: { now: Date; policy?: ProgressionPolicy },
): Map<string, SkillEvidenceState> {
  const policy = opts.policy ?? PROGRESSION_POLICY;
  const ordered = [...sessions]
    .map((s, i) => ({ s, t: toTime(s.completedAt), i }))
    .sort((a, b) => (b.t ?? -Infinity) - (a.t ?? -Infinity) || a.i - b.i);

  const bySkill = new Map<string, { scores: number[]; times: Array<number | null> }>();
  for (const { s, t } of ordered) {
    for (const [skillId, score] of scoresOf(s)) {
      const entry = bySkill.get(skillId) ?? { scores: [], times: [] };
      entry.scores.push(score);
      entry.times.push(t);
      bySkill.set(skillId, entry);
    }
  }

  const out = new Map<string, SkillEvidenceState>();
  const nowMs = opts.now.getTime();
  for (const [skillId, { scores, times }] of bySkill) {
    const latestScore = scores[0]!;
    const latestTime = times[0] ?? null;
    const bestScore = Math.max(...scores);
    const masteryObservations = scores.filter((x) => x >= policy.masteryScoreThreshold).length;
    const recencyDays = latestTime === null ? null : Math.max(0, Math.floor((nowMs - latestTime) / 86_400_000));
    const everMastered = masteryObservations > 0;
    const latestMastered = latestScore >= policy.masteryScoreThreshold;
    const regressed = everMastered && latestScore < policy.regressionScoreThreshold;
    const stale = recencyDays !== null && recencyDays > policy.masteryFreshnessDays;

    let status: SkillEvidenceStatus;
    if (regressed) status = "regressed";
    else if (latestMastered && masteryObservations >= policy.masteryMinObservations) status = stale ? "mastered_stale" : "mastered_current";
    else if (everMastered || latestScore >= policy.regressionScoreThreshold) status = "emerging";
    else status = "not_demonstrated";

    out.set(skillId, {
      skillId,
      latestScore,
      latestAt: latestTime === null ? null : new Date(latestTime).toISOString(),
      bestScore,
      observations: scores.length,
      masteryObservations,
      recencyDays,
      status,
      masteredCurrent: status === "mastered_current",
      needsRetentionCheck: status === "mastered_stale",
      policyVersion: policy.version,
    });
  }
  return out;
}

/**
 * The generated-lesson reserve's lookahead (lesson-reserve-runner.ts): the
 * evidence state of a skill the reserve filler ASSUMES mastered so prepare
 * plans the NEXT objective ahead of time. Current mastery at the policy's
 * threshold and minimum observation count, observed `now`: the state the
 * learner's own completed sessions produce when they master the skill.
 * Honoured only for the filler's internal identity; never persisted.
 */
export function assumedMasteredEvidence(skillId: string, now: Date, policy: ProgressionPolicy = PROGRESSION_POLICY): SkillEvidenceState {
  return {
    skillId,
    latestScore: policy.masteryScoreThreshold,
    latestAt: now.toISOString(),
    bestScore: policy.masteryScoreThreshold,
    observations: policy.masteryMinObservations,
    masteryObservations: policy.masteryMinObservations,
    recencyDays: 0,
    status: "mastered_current",
    masteredCurrent: true,
    needsRetentionCheck: false,
    policyVersion: policy.version,
  };
}

/** The sequencer's mastered set — CURRENT mastery only. */
export function masteredSkillIdsFrom(state: ReadonlyMap<string, SkillEvidenceState>): Set<string> {
  return new Set([...state.values()].filter((s) => s.masteredCurrent).map((s) => s.skillId));
}

/** Current (latest) score per skill for completion peer snapshots — never best-ever. */
export function snapshotScoresFrom(state: ReadonlyMap<string, SkillEvidenceState>): Map<string, number> {
  return new Map([...state.values()].map((s) => [s.skillId, s.latestScore]));
}

/**
 * D-B: the current mastery (ai-svc's 0–1 scale) prepare forwards to lesson
 * generation for the planned skill. Same precedence as the session's mastery
 * start (IX02): the skill's OWN durable evidence (latest independent
 * masteryAfter, keyed by graph skill id) first, then the subject aggregate
 * read in `masteryBySkill`'s real key space (the subject family key — the
 * old lookup by skill id always missed). Another skill's evidence is never
 * borrowed. Undefined when neither exists, so the request omits the field
 * rather than inventing a prior.
 */
export function generationCurrentMastery(args: {
  adaptation: Pick<TutorAdaptationProfile, "subject" | "masteryBySkill">;
  skillEvidence: ReadonlyMap<string, { latestScore: number }> | null;
  skillId: string | null | undefined;
}): number | undefined {
  const own = args.skillId ? args.skillEvidence?.get(args.skillId)?.latestScore : undefined;
  const pct = typeof own === "number" && Number.isFinite(own) ? own : subjectAggregateMastery(args.adaptation);
  if (pct === null) return undefined;
  return Math.min(1, Math.max(0, pct / 100));
}
