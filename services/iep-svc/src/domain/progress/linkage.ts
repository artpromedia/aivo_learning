/**
 * Exact goal-evidence linkage (pure domain core).
 *
 * The ONLY sanctioned pathways from external evidence (tutor sessions,
 * mastery movement, probes, classroom observations) to an IEP goal:
 *
 *   1. an explicit goal/objective-skill link, or
 *   2. an explicit goal/objective id carried by the producer.
 *
 * Name/subject/domain strings NEVER participate in matching. An evidence
 * event that resolves to zero goals is recorded as unlinked (visible,
 * queryable, assignable by a human) — it is never guessed onto a goal.
 * An event resolving to multiple goals links to EACH matched goal
 * explicitly; nothing picks "the first hit".
 */

import type { IepGoal, IepGoalMeasurementPlan } from "@aivo/iep-contracts";

export interface IncomingEvidence {
  /** Producer event id — the idempotency anchor. */
  sourceEventId: string;
  /** Explicit skill refs carried by the producer. */
  skillRefs: { skillGraphId: string; skillId: string }[];
  /** Explicit goal binding when the producer already knows the goal. */
  explicitGoalId?: string;
  explicitObjectiveId?: string;
}

export interface ObjectiveSkillLink {
  id: string;
  skillRefs: { skillGraphId: string; skillId: string }[];
}

export type LinkageResolution =
  | {
      outcome: "linked";
      links: {
        goalId: string;
        objectiveId?: string;
        measurementPlanId: string;
        via: "explicit_goal_id" | "goal_skill_link" | "objective_skill_link";
      }[];
    }
  | {
      outcome: "unlinked";
      reason: "no_matching_goal" | "goal_has_no_active_plan" | "explicit_goal_unknown" | "incompatible_measurement_unit";
    };

const skillKey = (r: { skillGraphId: string; skillId: string }) => `${r.skillGraphId}::${r.skillId}`;

/**
 * Resolve an incoming evidence event against a learner's goals and their
 * ACTIVE measurement plans. Pure: callers load the rows.
 */
export function resolveGoalLinks(
  evidence: IncomingEvidence,
  goals: IepGoal[],
  activePlansByGoal: Map<string, IepGoalMeasurementPlan>,
  objectivesByGoal: Map<string, ObjectiveSkillLink[]> = new Map(),
): LinkageResolution {
  if (evidence.explicitGoalId) {
    const goal = goals.find((g) => g.id === evidence.explicitGoalId);
    if (!goal) return { outcome: "unlinked", reason: "explicit_goal_unknown" };
    const plan = activePlansByGoal.get(goal.id);
    if (!plan) return { outcome: "unlinked", reason: "goal_has_no_active_plan" };
    return {
      outcome: "linked",
      links: [
        {
          goalId: goal.id,
          objectiveId: evidence.explicitObjectiveId,
          measurementPlanId: plan.id,
          via: "explicit_goal_id",
        },
      ],
    };
  }

  const evidenceSkills = new Set(evidence.skillRefs.map(skillKey));
  if (evidenceSkills.size === 0) return { outcome: "unlinked", reason: "no_matching_goal" };

  const links: Extract<LinkageResolution, { outcome: "linked" }>["links"] = [];
  let matchedPlanless = false;
  for (const goal of goals) {
    // Links resolve through the ACTIVE measurement plan's skill refs first
    // (the team-approved measurement contract), falling back to the goal's
    // own declared skill refs.
    const plan = activePlansByGoal.get(goal.id);
    const goalSkills = new Set(
      [...(plan?.skillRefs ?? []), ...goal.skillRefs].map(skillKey),
    );
    const goalOverlaps = [...evidenceSkills].some((k) => goalSkills.has(k));
    if (goalOverlaps) {
      if (!plan) {
        matchedPlanless = true;
        continue;
      }
      links.push({ goalId: goal.id, measurementPlanId: plan.id, via: "goal_skill_link" });
      continue;
    }

    const objective = objectivesByGoal.get(goal.id)?.find((candidate) =>
      candidate.skillRefs.some((ref) => evidenceSkills.has(skillKey(ref))),
    );
    if (!objective) continue;
    if (!plan) {
      matchedPlanless = true;
      continue;
    }
    links.push({
      goalId: goal.id,
      objectiveId: objective.id,
      measurementPlanId: plan.id,
      via: "objective_skill_link",
    });
  }

  if (links.length > 0) return { outcome: "linked", links };

  // Distinguish "matched a goal without a plan" from "matched nothing".
  return {
    outcome: "unlinked",
    reason: matchedPlanless ? "goal_has_no_active_plan" : "no_matching_goal",
  };
}
