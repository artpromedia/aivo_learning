/**
 * BX04 — server-side XP policy.
 *
 * What an event is worth is decided HERE (code defaults, tunable per tenant
 * through the xp_policies table), never by the learner's client: the public
 * award route refuses a client-supplied xpAmount outright, and the
 * lesson-completion award is computed from server-graded evidence.
 *
 * Award shape for a lesson completion:
 *   base                       participation — earned by finishing, even a
 *                              supported-only session (mastery XP then 0);
 *   + independent × indepMult  per independently-correct graded step;
 *   + supported × suppMult     per supported step (participation credit);
 *   + firstSkillBonus          once, when the session is the learner's first
 *                              evidence on any of its graph skills;
 *   + onGradeBonus             once, when the session was served at the
 *                              learner's enrolled grade band.
 */
import { and, eq, isNull } from "drizzle-orm";
import { xpPolicies } from "@aivo/db";

export interface XpPolicy {
  eventType: string;
  baseXp: number;
  independentMultiplier: number;
  supportedMultiplier: number;
  firstSkillBonus: number;
  onGradeBonus: number;
}

/** Code defaults — the floor when no xp_policies row exists. */
export const DEFAULT_XP_POLICIES: Record<string, XpPolicy> = {
  lesson_completed: {
    eventType: "lesson_completed",
    baseXp: 10,
    independentMultiplier: 3,
    supportedMultiplier: 1,
    firstSkillBonus: 10,
    onGradeBonus: 5,
  },
  homework_completed: {
    eventType: "homework_completed",
    baseXp: 10,
    independentMultiplier: 2,
    supportedMultiplier: 1,
    firstSkillBonus: 0,
    onGradeBonus: 0,
  },
  tutor_session_completed: {
    eventType: "tutor_session_completed",
    baseXp: 8,
    independentMultiplier: 2,
    supportedMultiplier: 1,
    firstSkillBonus: 0,
    onGradeBonus: 0,
  },
  assessment_completed: { eventType: "assessment_completed", baseXp: 20, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  quest_completed: { eventType: "quest_completed", baseXp: 50, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  challenge_won: { eventType: "challenge_won", baseXp: 30, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  badge_earned: { eventType: "badge_earned", baseXp: 5, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  streak_maintained: { eventType: "streak_maintained", baseXp: 5, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  sel_checkin: { eventType: "sel_checkin", baseXp: 5, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  break_activity: { eventType: "break_activity", baseXp: 3, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  first_lesson: { eventType: "first_lesson", baseXp: 15, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  perfect_score: { eventType: "perfect_score", baseXp: 15, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  daily_login: { eventType: "daily_login", baseXp: 2, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
  milestone_achieved: { eventType: "milestone_achieved", baseXp: 10, independentMultiplier: 0, supportedMultiplier: 0, firstSkillBonus: 0, onGradeBonus: 0 },
};

function toNum(value: unknown, fallback: number): number {
  const n = typeof value === "string" ? Number(value) : (value as number);
  return Number.isFinite(n) ? (n as number) : fallback;
}

/**
 * Resolve the policy for one event type: tenant row → platform row (tenant
 * NULL) → code default. Unknown event types get null — nothing is awarded
 * for an event no policy names.
 */
export async function resolveXpPolicy(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  tenantId: string | null,
  eventType: string,
): Promise<XpPolicy | null> {
  const fallback = DEFAULT_XP_POLICIES[eventType] ?? null;
  try {
    const rows = tenantId
      ? await db
          .select()
          .from(xpPolicies)
          .where(and(eq(xpPolicies.eventType, eventType), eq(xpPolicies.tenantId, tenantId)))
      : [];
    const platformRows =
      rows.length > 0
        ? []
        : await db
            .select()
            .from(xpPolicies)
            .where(and(eq(xpPolicies.eventType, eventType), isNull(xpPolicies.tenantId)));
    const row = rows[0] ?? platformRows[0];
    if (!row) return fallback;
    return {
      eventType,
      baseXp: row.baseXp,
      independentMultiplier: toNum(row.independentMultiplier, fallback?.independentMultiplier ?? 0),
      supportedMultiplier: toNum(row.supportedMultiplier, fallback?.supportedMultiplier ?? 0),
      firstSkillBonus: row.firstSkillBonus,
      onGradeBonus: row.onGradeBonus,
    };
  } catch {
    return fallback;
  }
}

export interface LessonXpEvidence {
  /** Independently-correct graded steps (server-graded). */
  independentCorrect: number;
  /** Supported/guided graded steps. */
  supportedSteps: number;
  /** First durable evidence on any of the session's graph skills. */
  firstTimeSkill: boolean;
  /** Served at the learner's enrolled grade band. */
  onGrade: boolean;
}

/** Deterministic lesson award from server-graded evidence. Pure. */
export function computeLessonXp(policy: XpPolicy, evidence: LessonXpEvidence): number {
  const mastery =
    Math.max(0, evidence.independentCorrect) * policy.independentMultiplier +
    Math.max(0, evidence.supportedSteps) * policy.supportedMultiplier;
  const bonuses =
    (evidence.firstTimeSkill ? policy.firstSkillBonus : 0) +
    (evidence.onGrade ? policy.onGradeBonus : 0);
  return Math.round(policy.baseXp + mastery + bonuses);
}
