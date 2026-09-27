/**
 * Session-completion rollup (P1 — learner progress pipeline).
 *
 * The web tutor stage completes a lesson with only beat counts, so nothing
 * reached the stores the parent/teacher dashboards actually read:
 *   - mastery  → brain_states.masteryLevels (family-svc /mastery + /dashboard)
 *   - history  → lesson_sessions (already written by the completion route)
 *   - rewards  → learner_streaks / learner_milestones / learner_badges
 *                (family-svc /engagement KPIs + the learner rewards page)
 *
 * This module derives a defensible subject-level mastery aggregate from the
 * session's SERVER-GRADED correctness evidence and lands the engagement
 * rows. The mastery fold reuses the canonical EWMA from @aivo/scoring (25%
 * toward the observed accuracy) — never a fabricated jump.
 *
 * CC-08: brain_states is OWNED by brain-svc. This module no longer writes
 * it — the fold is PROPOSED to brain-svc's command inbox through the
 * transactional outbox (see proposeSessionMasteryToBrainState).
 *
 * CC-08 (review follow-up): mastery moves ONLY on evidence the server
 * graded — `server_verified` (stage items re-graded against the answer keys
 * the session served) or `lesson_shell` (server-graded shell steps). The
 * client's `correctAnswers/attemptedAnswers` counts and the beat-progress
 * telemetry cursor are ENGAGEMENT counts (XP / completion quality only):
 * they are a different type here (`EngagementCounts`), cannot be passed to
 * the fold, and the owner refuses them again on its side.
 *
 * Pure derivation functions are exported separately from the DB writers so
 * they unit-test without a database (same pattern as beat-progress.ts /
 * web-mastery-writer.ts).
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import {
  brainStates,
  learnerBadges,
  learnerMilestones,
  learnerStreaks,
  lessonSessions,
} from "@aivo/db";
import { canonicalSubjectKey, moveMasteryScore } from "@aivo/scoring";
import {
  MASTERY_EVIDENCE_SOURCES,
  enqueueMasteryProjectionFoldCommand,
  isMasteryEvidenceSource,
  type BrainCommandReceipt,
  type MasteryEvidenceSource,
} from "./brain-command-emitter.js";

export { MASTERY_EVIDENCE_SOURCES, isMasteryEvidenceSource, type MasteryEvidenceSource };

interface LogLike {
  info: (obj: object, msg?: string) => void;
  warn: (obj: object, msg?: string) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

// ---------------------------------------------------------------------------
// Correctness evidence
// ---------------------------------------------------------------------------

/**
 * Server-graded correctness — the ONLY thing that may move mastery. Built
 * by the completion route from `validateCompletionObservations().verified`
 * (stage) or by lesson-shell from its server-graded steps.
 */
export interface SessionCorrectness {
  correct: number;
  attempted: number;
  /** correct / attempted, clamped to [0, 1]. */
  ratio: number;
  source: MasteryEvidenceSource;
}

/**
 * Client-claimed engagement counts (legacy `correctAnswers/attemptedAnswers`
 * body or the beat-progress telemetry cursor). Used for XP and completion
 * quality ONLY — deliberately a distinct type from SessionCorrectness so it
 * cannot be handed to the mastery fold by accident.
 */
export interface EngagementCounts {
  correct: number;
  attempted: number;
  /** correct / attempted, clamped to [0, 1]. */
  ratio: number;
  source: "body" | "beat_progress";
}

function toCount(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return Math.floor(value);
}

/**
 * Resolve the session's client-claimed ENGAGEMENT counts: the caller's
 * explicit counts win; otherwise fall back to the beatProgress cursor the
 * surface-telemetry route persisted per capture. Returns null when there are
 * none (e.g. a lesson with no graded beats) — callers must not invent a
 * score in that case. Never a mastery input (see EngagementCounts).
 */
export function resolveSessionCorrectness(
  body: { correctAnswers?: unknown; attemptedAnswers?: unknown },
  beatProgress?: { captures?: unknown; correctCount?: unknown } | null,
): EngagementCounts | null {
  const bodyAttempted = toCount(body.attemptedAnswers);
  const bodyCorrect = toCount(body.correctAnswers);
  if (bodyAttempted !== null && bodyAttempted > 0 && bodyCorrect !== null) {
    const correct = Math.min(bodyCorrect, bodyAttempted);
    return { correct, attempted: bodyAttempted, ratio: correct / bodyAttempted, source: "body" };
  }
  const captures = toCount(beatProgress?.captures);
  const correctCount = toCount(beatProgress?.correctCount);
  if (captures !== null && captures > 0 && correctCount !== null) {
    const correct = Math.min(correctCount, captures);
    return { correct, attempted: captures, ratio: correct / captures, source: "beat_progress" };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Mastery fold (brain_states.masteryLevels — the family dashboard read)
// ---------------------------------------------------------------------------

/**
 * Brand tutor domain (lesson_sessions.subject) → the subject vocabulary the
 * family-svc mastery/engagement reads expect (loadMastery KNOWN_SUBJECTS).
 * Historical sessions carry the pre-rename domains, current sessions the
 * renamed ones — both vocabularies must fold to the same family token.
 */
const DOMAIN_TO_FAMILY_SUBJECT: Record<string, string> = {
  Mathematics: "math",
  "English Language Arts": "ela",
  "Reading & Writing": "ela",
  Science: "science",
  "History & Social Studies": "history",
  "Social Studies": "history",
  "Coding & Computational Thinking": "coding",
  "Speech & Language Therapy": "speech",
  Speech: "speech",
  "Social-Emotional Learning": "sel",
  "Geography & World Cultures": "geography",
  "Music & Rhythm": "music",
  "Physical Education & Health": "pe",
  "Physical Education": "pe",
  "World Languages": "languages",
  "STEM & Engineering": "stem",
  Engineering: "stem",
  "Life Skills & Executive Function": "life_skills",
  "Executive Function & Life Skills": "life_skills",
  "Creative Arts & Expression": "creative",
  Art: "creative",
};

export function familySubjectKey(subject: string): string {
  const direct = DOMAIN_TO_FAMILY_SUBJECT[subject];
  if (direct) return direct;
  const slug = String(subject ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return slug.length > 0 ? slug : "general";
}

/** Brand tutor domains that carry a family projection key (alias-pinning tests). */
export const BRAND_SUBJECT_DOMAINS: readonly string[] = Object.freeze(
  Object.keys(DOMAIN_TO_FAMILY_SUBJECT),
);

/**
 * The TWO subject keys one session carries (CC-08 review P1).
 *   - `projectionKey`: `brain_states.mastery_levels[<family key>]` — the
 *     vocabulary the family dashboard reads (`math`, `ela`, `sel`, …);
 *   - `canonicalKey`: mastery-svc's `learner_skill_mastery.subject`
 *     (@aivo/scoring canonicalSubjectKey: `math`, `reading`, `social`, …),
 *     the key the observation batch is sent under.
 * They coincide for math/science and differ for ELA (ela / reading), SEL
 * (sel / social), history (history / social-studies) and others. The fold
 * command carries BOTH so brain-svc looks up canonical precedence under the
 * canonical key while writing the projection under the family key, and the
 * reconciliation compares the right pair (scripts/reconcile-mastery-authority.mjs
 * PROJECTION_SUBJECT_ALIASES is pinned against this function).
 */
export function projectionSubjectKeys(subject: string): {
  projectionKey: string;
  canonicalKey: string;
} {
  const projectionKey = familySubjectKey(subject);
  return { projectionKey, canonicalKey: canonicalSubjectKey(subject) ?? projectionKey };
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, value));
}

/**
 * Normalize one stored mastery leaf to the 0–100 pct scale. brain-svc's clone
 * pipeline and mastery-svc's aggregate write 0..1 fractions; this rollup and
 * seed rows write 0..100. Without this, a brain-svc-built prior of 0.6 read
 * as "0.6%" and the first fold snapped the learner's mastery near zero.
 * (Same rule as family-svc's read-side normalizeMasteryPct: (0,1] → ×100.)
 */
function leafPct(value: number): number {
  return clampPct(value > 0 && value <= 1 ? value * 100 : value);
}

/** Current aggregate (0–100) for a subject in a masteryLevels blob (flat number or per-skill map). */
export function subjectAggregatePct(
  levels: Record<string, unknown> | null | undefined,
  subjectKey: string,
): number {
  const value = levels?.[subjectKey];
  if (typeof value === "number" && Number.isFinite(value)) return leafPct(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const nums = Object.values(value as Record<string, unknown>).filter(
      (v): v is number => typeof v === "number" && Number.isFinite(v),
    );
    if (nums.length > 0) return clampPct(nums.map(leafPct).reduce((a, b) => a + b, 0) / nums.length);
  }
  return 0;
}

/**
 * Fold observed accuracy into a 0–100 mastery pct with the shared EWMA
 * (moveMasteryScore: 25% of the way toward the observation).
 */
export function foldSubjectMastery(beforePct: number, ratio: number): number {
  const target = Math.max(0, Math.min(1, ratio));
  const after = moveMasteryScore(clampPct(beforePct) / 100, target) * 100;
  return Math.round(after * 10) / 10;
}

export interface MasteryFoldResult {
  levels: Record<string, unknown>;
  subjectKey: string;
  subjectBefore: number;
  subjectAfter: number;
}

/**
 * Pure fold of one session's accuracy into a masteryLevels blob:
 *   - flat/missing subject value → folded flat number,
 *   - per-skill map → fold the session's topic key (prior = existing topic
 *     value, else the subject aggregate) so the skill breakdown parents see
 *     keeps its shape and moves only where the learner actually practiced.
 */
export function applySessionMasteryFold(
  levels: Record<string, unknown> | null | undefined,
  input: { subjectKey: string; ratio: number; topic?: string },
): MasteryFoldResult {
  const current = { ...(levels ?? {}) } as Record<string, unknown>;
  const subjectBefore = subjectAggregatePct(current, input.subjectKey);
  const existing = current[input.subjectKey];
  if (existing && typeof existing === "object" && !Array.isArray(existing)) {
    const skillMap = { ...(existing as Record<string, unknown>) };
    const topicKey = (input.topic ?? "").trim() || "General";
    const prior =
      typeof skillMap[topicKey] === "number" && Number.isFinite(skillMap[topicKey])
        ? leafPct(skillMap[topicKey] as number)
        : subjectBefore;
    skillMap[topicKey] = foldSubjectMastery(prior, input.ratio);
    current[input.subjectKey] = skillMap;
  } else {
    current[input.subjectKey] = foldSubjectMastery(subjectBefore, input.ratio);
  }
  return {
    levels: current,
    subjectKey: input.subjectKey,
    subjectBefore,
    subjectAfter: subjectAggregatePct(current, input.subjectKey),
  };
}

/**
 * PROPOSE the session's accuracy fold to brain-svc (CC-08 — canonical
 * write authority). learning-svc no longer writes brain_states: it reads
 * the latest brain row (reads are fine), computes the same pure fold the
 * owner will compute (so callers can project the expected movement into
 * their own stores), and enqueues a `brain.mastery_projection.fold` command
 * through the transactional outbox. brain-svc adjudicates: it replays the
 * evidence ledger in observed order (duplicates / out-of-order converge),
 * bumps `state_seq`, and — when mastery-svc already holds canonical rows
 * for the subject — supersedes the fold with the canonical aggregate.
 *
 * Returns null (logged) when no brain state exists yet: brain rows are
 * created by the brain-build pipeline, never here, and the owner would
 * refuse the command (BRAIN_STATE_MISSING) anyway — and null (logged as a
 * refusal) when the evidence source is not server-graded, so a caller that
 * bypasses the type system still cannot turn client claims into mastery.
 */
export async function proposeSessionMasteryToBrainState(
  db: DbLike,
  log: LogLike,
  input: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    subject: string;
    topic?: string;
    correctness: SessionCorrectness;
    observedAt?: Date;
  },
): Promise<(MasteryFoldResult & { command: BrainCommandReceipt }) | null> {
  const { projectionKey: subjectKey, canonicalKey } = projectionSubjectKeys(input.subject);
  if (!isMasteryEvidenceSource(input.correctness.source)) {
    log.warn(
      {
        event: "completion_rollup.client_claimed_evidence_refused",
        learnerId: input.learnerId,
        sessionId: input.sessionId,
        subjectKey,
        source: input.correctness.source,
        accepted: MASTERY_EVIDENCE_SOURCES,
      },
      "mastery fold refused: correctness was not graded by the server",
    );
    return null;
  }
  const [brain] = await db
    .select({ id: brainStates.id, masteryLevels: brainStates.masteryLevels })
    .from(brainStates)
    .where(eq(brainStates.learnerId, input.learnerId))
    .orderBy(desc(brainStates.version))
    .limit(1);
  if (!brain) {
    log.info(
      { event: "completion_rollup.brain_state_missing", learnerId: input.learnerId, subjectKey },
      "no brain state to fold session mastery into; gradebook still records it",
    );
    return null;
  }
  const fold = applySessionMasteryFold(brain.masteryLevels as Record<string, unknown> | null, {
    subjectKey,
    ratio: input.correctness.ratio,
    topic: input.topic,
  });
  const command = await enqueueMasteryProjectionFoldCommand(db, {
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    sessionId: input.sessionId,
    subjectKey,
    canonicalSubjectKey: canonicalKey,
    topic: input.topic,
    correct: input.correctness.correct,
    attempted: input.correctness.attempted,
    source: input.correctness.source,
    proposedSubjectAfter: fold.subjectAfter,
    observedAt: input.observedAt ?? new Date(),
  });
  log.info(
    {
      event: "completion_rollup.mastery_fold_proposed",
      learnerId: input.learnerId,
      subjectKey,
      canonicalSubjectKey: canonicalKey,
      before: fold.subjectBefore,
      proposedAfter: fold.subjectAfter,
      correct: input.correctness.correct,
      attempted: input.correctness.attempted,
      source: input.correctness.source,
      commandKey: command.idempotencyKey,
      enqueued: command.enqueued,
    },
    "session correctness proposed to brain-svc as a mastery-projection fold command",
  );
  return { ...fold, command };
}

// ---------------------------------------------------------------------------
// Engagement rollup (learner_streaks / learner_milestones / learner_badges)
// ---------------------------------------------------------------------------

export interface StreakSnapshot {
  currentStreak: number;
  longestStreak: number;
  /** YYYY-MM-DD */
  lastActiveDate: string;
}

function previousDayIso(dayIso: string): string {
  const ms = Date.parse(`${dayIso}T00:00:00.000Z`);
  return new Date(ms - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Advance a daily streak for activity on `todayIso` (idempotent within a day). */
export function advanceStreak(
  prev: { currentStreak?: number | null; longestStreak?: number | null; lastActiveDate?: string | null } | undefined,
  todayIso: string,
): StreakSnapshot {
  const current = Math.max(0, prev?.currentStreak ?? 0);
  const longest = Math.max(0, prev?.longestStreak ?? 0);
  const last = prev?.lastActiveDate ? String(prev.lastActiveDate).slice(0, 10) : null;
  if (last === todayIso) {
    const kept = Math.max(current, 1);
    return { currentStreak: kept, longestStreak: Math.max(longest, kept), lastActiveDate: todayIso };
  }
  const next = last === previousDayIso(todayIso) ? current + 1 : 1;
  return { currentStreak: next, longestStreak: Math.max(longest, next), lastActiveDate: todayIso };
}

/**
 * Achievement rules — every key must stay deterministic and re-derivable from
 * real counts (no fabricated awards). Keys are rendered by the learner
 * rewards page (learner.rewards.badges_list.<key>).
 */
export function badgesEarnedNow(input: { lessonsCompleted: number; currentStreak: number }): string[] {
  const earned: string[] = [];
  if (input.lessonsCompleted >= 1) earned.push("first_lesson");
  if (input.lessonsCompleted >= 10) earned.push("lessons_10");
  if (input.lessonsCompleted >= 25) earned.push("lessons_25");
  if (input.currentStreak >= 3) earned.push("streak_3");
  if (input.currentStreak >= 7) earned.push("streak_7");
  return earned;
}

export interface EngagementRollupResult {
  streak: StreakSnapshot;
  lessonsCompleted: number;
  newBadges: string[];
}

/**
 * Land one completed lesson in the engagement stores:
 *   - learner_streaks upsert (daily streak),
 *   - one learner_milestones row (powers the parent home week strip,
 *     lessonsToday and the activity feed),
 *   - any newly earned learner_badges (stars on the rewards/engagement reads).
 * Runs AFTER the session row flipped COMPLETED so the completed-lesson count
 * includes this session.
 */
export async function recordLessonEngagement(
  db: DbLike,
  log: LogLike,
  input: { learnerId: string; subject: string; sessionId: string; now?: Date },
): Promise<EngagementRollupResult> {
  const now = input.now ?? new Date();
  const today = now.toISOString().slice(0, 10);

  const [prev] = await db
    .select()
    .from(learnerStreaks)
    .where(eq(learnerStreaks.learnerId, input.learnerId))
    .limit(1);
  const streak = advanceStreak(
    prev
      ? {
          currentStreak: prev.currentStreak,
          longestStreak: prev.longestStreak,
          lastActiveDate: prev.lastActiveDate ? String(prev.lastActiveDate) : null,
        }
      : undefined,
    today,
  );
  if (prev) {
    await db
      .update(learnerStreaks)
      .set({ ...streak, updatedAt: now })
      .where(eq(learnerStreaks.id, prev.id));
  } else {
    await db.insert(learnerStreaks).values({ id: randomUUID(), learnerId: input.learnerId, ...streak, updatedAt: now });
  }

  // Every column this row owns is written explicitly rather than left to a
  // server-side DEFAULT: a deployment whose column carries NOT NULL without
  // the default the schema declares turns an omitted column into a 23502
  // that aborts the whole completion claim.
  await db.insert(learnerMilestones).values({
    id: randomUUID(),
    learnerId: input.learnerId,
    type: "lesson_completed",
    title: `Completed a ${input.subject} lesson`,
    metadata: { sessionId: input.sessionId, subject: input.subject },
    shared: false,
    createdAt: now,
  });

  const [countRow] = await db
    .select({ count: sql<number>`count(*)` })
    .from(lessonSessions)
    .where(
      and(eq(lessonSessions.learnerId, input.learnerId), eq(lessonSessions.status, "COMPLETED")),
    );
  const lessonsCompleted = Number(countRow?.count ?? 0);

  const earned = badgesEarnedNow({ lessonsCompleted, currentStreak: streak.currentStreak });
  const existingBadges = await db
    .select({ badgeKey: learnerBadges.badgeKey })
    .from(learnerBadges)
    .where(eq(learnerBadges.learnerId, input.learnerId));
  const have = new Set(existingBadges.map((b: { badgeKey: string }) => b.badgeKey));
  const newBadges = earned.filter((key) => !have.has(key));
  for (const badgeKey of newBadges) {
    await db.insert(learnerBadges).values({ id: randomUUID(), learnerId: input.learnerId, badgeKey, earnedAt: now });
  }

  log.info(
    {
      event: "completion_rollup.engagement_recorded",
      learnerId: input.learnerId,
      sessionId: input.sessionId,
      currentStreak: streak.currentStreak,
      lessonsCompleted,
      newBadges,
    },
    "lesson completion landed in streak/milestone/badge stores",
  );
  return { streak, lessonsCompleted, newBadges };
}
