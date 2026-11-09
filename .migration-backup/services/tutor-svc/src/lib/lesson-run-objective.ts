/**
 * The objective of the lesson run an agent session was opened for.
 *
 * When learning-svc's prepare advertises an agent session, the client opens
 * it with `lessonRunId` = the lesson-shell session the learner is actually
 * doing. The agent plan must teach THAT lesson's objective — the tutor
 * model is told the plan's objective, so a plan that picked its own goal
 * from tutor-svc content would contradict the served lesson (platform
 * follow-up PF03/Q13: "a fallback cannot … switch to an unrelated goal").
 *
 * The objective is read server-side from learning-svc's persisted plan row
 * for that run (`adaptive_lesson_plans`, same shared Postgres — the
 * established cross-domain read pattern, like the lesson-shell event log):
 * the instruction contract's target skill, else the mastery-evidence plan's
 * skill. Both are skill-graph ids, the vocabulary tutor-svc plans in. The
 * lookup is scoped to the authorized tenant + learner, so a foreign or
 * forged `lessonRunId` resolves to nothing. A client-sent objective is never
 * consulted. Anything that cannot be mapped is reported, and no plan is
 * bound — never a substitute objective.
 */
import { and, desc, eq } from "drizzle-orm";
import { adaptiveLessonPlans, lessonSessions } from "@aivo/db";
import type { SkillGraph } from "@aivo/skill-graphs";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type LessonRunObjective =
  | { status: "bound"; lessonRunId: string; skillIds: string[]; source: "instruction_contract" | "mastery_evidence_plan" }
  | {
      status: "unmapped";
      lessonRunId: string;
      reason: "lesson_run_not_found" | "no_lesson_plan" | "no_target_skill" | "skill_not_in_tutor_graphs";
      /** The lesson run's skill ids that were found but are outside the tutor's graphs. */
      skillIds?: string[];
    };

export async function resolveLessonRunObjective(
  db: any,
  scope: { tenantId: string; learnerId: string; lessonRunId: string },
  graphs: readonly SkillGraph[],
): Promise<LessonRunObjective> {
  const { tenantId, learnerId, lessonRunId } = scope;
  const unmapped = (reason: Extract<LessonRunObjective, { status: "unmapped" }>["reason"], skillIds?: string[]) =>
    ({ status: "unmapped", lessonRunId, reason, ...(skillIds ? { skillIds } : {}) }) as const;
  if (!UUID_RE.test(lessonRunId)) return unmapped("lesson_run_not_found");

  const [run] = await db
    .select({ id: lessonSessions.id, tenantId: lessonSessions.tenantId, learnerId: lessonSessions.learnerId })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.id, lessonRunId),
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.tenantId, tenantId),
      ),
    )
    .limit(1);
  if (!run || run.learnerId !== learnerId || run.tenantId !== tenantId) return unmapped("lesson_run_not_found");

  const [planRow] = await db
    .select({
      instructionContract: adaptiveLessonPlans.instructionContract,
      masteryEvidencePlan: adaptiveLessonPlans.masteryEvidencePlan,
    })
    .from(adaptiveLessonPlans)
    .where(
      and(
        eq(adaptiveLessonPlans.lessonSessionId, lessonRunId),
        eq(adaptiveLessonPlans.learnerId, learnerId),
        eq(adaptiveLessonPlans.tenantId, tenantId),
      ),
    )
    .orderBy(desc(adaptiveLessonPlans.createdAt))
    .limit(1);
  if (!planRow) return unmapped("no_lesson_plan");

  const contractSkill = (planRow.instructionContract as { skills?: { targetSkill?: { id?: unknown } | null } } | null)
    ?.skills?.targetSkill?.id;
  const evidenceSkills = Array.isArray(planRow.masteryEvidencePlan)
    ? (planRow.masteryEvidencePlan as Array<{ skillId?: unknown }>)
        .map((e) => e?.skillId)
        .filter((id): id is string => typeof id === "string" && id.length > 0 && id !== "authored")
    : [];
  const source: "instruction_contract" | "mastery_evidence_plan" =
    typeof contractSkill === "string" && contractSkill ? "instruction_contract" : "mastery_evidence_plan";
  const candidates = [
    ...new Set(typeof contractSkill === "string" && contractSkill ? [contractSkill] : evidenceSkills),
  ];
  if (candidates.length === 0) return unmapped("no_target_skill");

  const known = new Set(graphs.flatMap((g) => g.skills.map((s) => s.id)));
  const mapped = candidates.filter((id) => known.has(id)).slice(0, 4);
  if (mapped.length === 0) return unmapped("skill_not_in_tutor_graphs", candidates.slice(0, 4));
  return { status: "bound", lessonRunId, skillIds: mapped, source };
}
