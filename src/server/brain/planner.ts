/**
 * In-session planner (IMPROVEMENT #1 — the legacy orchestrator was myopic: one action per
 * observation, no goal). The planner maintains a session goal (move a skill from its current
 * mastery band toward target) and picks the least-intrusive next action that advances it,
 * honoring the functioning-level action policy. Pure + deterministic; the orchestrator wraps it
 * with tool use, guardrails, the degradation ladder, and tracing.
 */
import { masteryLevel, scaffold, type MasteryLevel } from "./pedagogy";
import { allowedActions, type AgentAction, type FunctioningLevel } from "./tutors";

export interface SessionGoal {
  skillId: string;
  subject: string;
  targetMastery: number; // 0..1
}

export interface Observation {
  isCorrect: boolean;
  attemptsOnBeat: number;
  recentMissStreak: number;
  hintsUsed: number;
  secondsOnBeat: number;
  frustration: boolean;
}

export interface PlanStep {
  action: AgentAction;
  rationale: string;
  scaffoldLevel: string;
}

/** Choose ONE next action toward the goal — least-intrusive effective move. */
export function planNextStep(
  goal: SessionGoal,
  currentMastery: number,
  level: FunctioningLevel,
  obs: Observation,
): PlanStep {
  const allowed = new Set(allowedActions(level));
  const band: MasteryLevel = masteryLevel(currentMastery);
  const want = (a: AgentAction, fallback: AgentAction = "present_surface"): AgentAction => (allowed.has(a) ? a : allowed.has(fallback) ? fallback : "present_surface");

  // Safety/regulation first.
  if (obs.frustration && allowed.has("offer_break")) {
    return { action: "offer_break", rationale: "Frustration signal — offer a regulation break before continuing.", scaffoldLevel: "none" };
  }
  // Struggling: scaffold or remediate.
  if (!obs.isCorrect || obs.recentMissStreak >= 1) {
    const s = scaffold(obs.recentMissStreak);
    if (s.level === "simplify") return { action: want("switch_modality"), rationale: "Repeated misses — switch modality to a more supportive surface.", scaffoldLevel: s.level };
    if (s.level === "model" || s.level === "hint") return { action: want("insert_scaffold"), rationale: s.rationale, scaffoldLevel: s.level };
    return { action: want("remediate"), rationale: "Miss — remediate the current skill.", scaffoldLevel: s.level };
  }
  // Mastered enough → advance toward the goal.
  if (currentMastery >= goal.targetMastery) {
    return { action: want("advance"), rationale: `Mastery ${(currentMastery * 100) | 0}% ≥ target — advance to the next skill.`, scaffoldLevel: "none" };
  }
  // On track but below target → present the next practice item.
  return { action: want("present_surface"), rationale: `On track in the ${band} band — present the next ${goal.subject} practice item.`, scaffoldLevel: "none" };
}
