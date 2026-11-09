/**
 * Apply a cross-domain-support-plan/v1 to a composed lesson (pure).
 *
 *   - presentation_access → ADD render flags only (readAloudAuto, chunking)
 *     and their support chips. A flag that is already on stays on; nothing
 *     the learner's required supports turned on is ever turned off. The
 *     planner already refused any support that changes the target construct.
 *   - a bridge action → ONE short teach step with the reviewed bridge copy,
 *     inserted before the lesson's first guided step (or first scored step):
 *     the bridge is modeled before transfer is asked for. It is a teaching
 *     step (purpose `teaching`, objectiveRole `target`): viewing it is
 *     exposure only and earns nothing.
 *
 * The target objective, its items and keys are untouched; the lesson's
 * `crossDomain` block carries only safe identities for the client (which
 * action, which relation) — never source answers or evidence.
 */
import type { CrossDomainSupportPlan } from "@aivo/pedagogy";
import type { Lesson, RenderProfile, Step } from "./types.js";
import { isScoredKind } from "./types.js";

export interface AppliedCrossDomain {
  lesson: Lesson;
  renderProfile: RenderProfile;
  /** Step ids inserted, in order. */
  bridgeStepIds: string[];
}

const CHIP: Record<string, string> = { read_aloud: "Read aloud", chunking: "Smaller steps" };

export function applyCrossDomainPlan(lesson: Lesson, renderProfile: RenderProfile, plan: CrossDomainSupportPlan): AppliedCrossDomain {
  let profile: RenderProfile = { ...renderProfile, supports: [...renderProfile.supports] };
  for (const action of plan.actions) {
    if (action.kind !== "presentation_access") continue;
    if (action.supports.includes("read_aloud")) profile = { ...profile, readAloudAuto: true };
    if (action.supports.includes("chunking")) profile = { ...profile, chunking: true };
    for (const s of action.supports) {
      const chip = CHIP[s];
      if (chip && !profile.supports.includes(chip)) profile.supports.push(chip);
    }
  }

  const bridges: Step[] = plan.actions
    .filter((a) => a.kind !== "presentation_access" && a.bridge && a.relationId)
    .map((a) => ({
      id: `xd-${a.relationId}`,
      stage: "learn" as const,
      kind: "teach" as const,
      title: a.bridge!.title,
      prompt: a.bridge!.learnerCue,
      // The model only: the try-it tool (and its explanation, shown after
      // "Check my thinking") renders from `bridgeTool` on web and mobile —
      // putting the explanation in the chunks would show the answer first.
      chunks: [...a.bridge!.modelChunks],
      ...(a.bridge!.tool ? { bridgeTool: a.bridge!.tool as Step["bridgeTool"] } : {}),
      readAloud: [a.bridge!.learnerCue, ...a.bridge!.modelChunks].join(" "),
      hints: [],
      purpose: "teaching" as const,
      objectiveRole: "target" as const,
    }));
  if (bridges.length === 0) return { lesson, renderProfile: profile, bridgeStepIds: [] };

  const existing = new Set(lesson.steps.map((s) => s.id));
  const fresh = bridges.filter((b) => !existing.has(b.id));
  let at = lesson.steps.findIndex((s) => s.stage === "guided");
  if (at < 0) at = lesson.steps.findIndex((s) => s.stage !== "ready" && isScoredKind(s.kind));
  if (at < 0) at = lesson.steps.length - 1; // before reflect at the latest
  const steps = [...lesson.steps.slice(0, at), ...fresh, ...lesson.steps.slice(at)];
  return {
    lesson: { ...lesson, steps },
    renderProfile: profile,
    bridgeStepIds: fresh.map((b) => b.id),
  };
}
