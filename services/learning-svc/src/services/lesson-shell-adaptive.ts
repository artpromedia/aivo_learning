/**
 * Lesson-shell adaptive actions — server glue between a durable shell
 * session, its (optional) concept bundle and the deterministic policy
 * (Child-Profile Adaptive Teaching pack, Oct 2026 — A06, B5, R4).
 *
 * Builds the `AdaptiveContext` the pure engines read: the current step, the
 * bundle's REVIEWED representations / glossary / prerequisite teaching /
 * spare fresh checks for that step (when the lesson came from a concept
 * bundle), and the response methods the step's construct permits. Lessons
 * without a bundle adapt from the step's own authored material only.
 *
 * Also maps policy vocabulary onto the shared contracts: the revision
 * reason uses tutor-svc's TUTOR_PLAN_REVISION_REASONS (one replan
 * vocabulary across both plan owners), and the durable event row type.
 */
import type { TutorPlanRevisionReason } from "@aivo/aivo-intelligence-contracts";
import {
  LEARNER_SIGNALS,
  type AdaptiveActionDecision,
  type LearnerSignal,
} from "@aivo/pedagogy";
import {
  RESPONSE_METHODS,
  rootItemId,
  type AdaptiveContext,
  type Lesson,
  type LessonShellState,
  type ResponseMethod,
  type Step,
} from "@aivo/lesson-shell";
import { conceptBundleById } from "./concepts/registry.js";
import type { ConceptContentBundle } from "./concepts/types.js";

/**
 * Signals a CLIENT may post. `incorrect_attempt` is never client-asserted:
 * correctness is decided by the answer route's server-side scorer.
 */
export const CLIENT_ADAPT_SIGNALS = LEARNER_SIGNALS.filter((s) => s !== "incorrect_attempt") as readonly LearnerSignal[];

export function isClientAdaptSignal(value: unknown): value is LearnerSignal {
  return typeof value === "string" && (CLIENT_ADAPT_SIGNALS as readonly string[]).includes(value);
}

/** Response methods a step's construct permits (movement steps measure movement). */
export function permittedResponseMethodsFor(step: Pick<Step, "kind">): ResponseMethod[] {
  if (step.kind === "move") return ["move", "partner"];
  if (step.kind === "speak") return ["voice", "type", "aac", "partner"];
  return RESPONSE_METHODS.filter((m) => m !== "move");
}

export interface ShellForAdaptation {
  lesson: Lesson;
  state: LessonShellState;
  concept?: { conceptId: string; bundleId: string | null; bundleVersion: string | null } | null;
}

export function adaptiveContextFor(shell: ShellForAdaptation, step: Step): { ctx: AdaptiveContext; bundle: ConceptContentBundle | null } {
  const bundle = shell.concept?.bundleId ? conceptBundleById(shell.concept.bundleId) : null;
  const reps = bundle?.representations[rootItemId(step.id)] ?? null;
  const diagram = reps?.diagramId ? (bundle!.diagrams.find((d) => d.id === reps.diagramId) ?? null) : null;

  // A prerequisite branch is offered once per prerequisite per session.
  const alreadyBranched = (skillId: string) =>
    shell.lesson.steps.some((s) => s.objectiveRole === "bridge" && s.constructId === skillId && s.id.includes("prereq-check"));
  const prereqTeaching = reps?.prerequisiteSkillId && !alreadyBranched(reps.prerequisiteSkillId)
    ? (bundle!.prerequisiteTeaching.find((p) => p.skillId === reps.prerequisiteSkillId) ?? null)
    : null;

  // A spare independent item never yet served in this session.
  const servedPrompts = new Set(shell.lesson.steps.map((s) => s.prompt));
  const freshCheck = bundle?.freshChecks.find((c) => !servedPrompts.has(c.prompt)) ?? null;

  const ctx: AdaptiveContext = {
    lesson: shell.lesson,
    state: shell.state,
    step,
    representations: reps
      ? {
          alternateExplanation: reps.alternateExplanation,
          concreteExample: reps.concreteExample,
          chunks: reps.chunks,
          workedExample: reps.workedExample,
          diagram: diagram
            ? {
                title: diagram.title,
                labels: diagram.labels.map((l) => ({ label: l.label, description: l.description })),
                accessibleDescription: diagram.accessibleDescription,
                checkSafeDescription: diagram.checkSafeDescription,
                modelDisclaimer: diagram.modelDisclaimer,
              }
            : null,
        }
      : null,
    glossary: bundle?.glossary ?? null,
    prerequisite: prereqTeaching
      ? { skillId: prereqTeaching.skillId, title: prereqTeaching.title, chunks: prereqTeaching.chunks, check: prereqTeaching.check }
      : null,
    freshCheck,
    canReadAloud: true,
    responseMethod: shell.state.responseMethod ?? null,
    permittedResponseMethods: permittedResponseMethodsFor(step),
  };
  return { ctx, bundle };
}

/** The misconception a chosen distractor signals, when the bundle names one. */
export function misconceptionForChoice(bundle: ConceptContentBundle | null, stepId: string, choiceIndex: number | null): string | null {
  if (!bundle || choiceIndex == null) return null;
  return bundle.representations[rootItemId(stepId)]?.misconceptionByChoice?.[choiceIndex] ?? null;
}

/** One replan vocabulary across plan owners (tutor-svc TUTOR_PLAN_REVISION_REASONS). */
export function revisionReasonFor(decision: AdaptiveActionDecision): TutorPlanRevisionReason {
  switch (decision.action) {
    case "targeted_prerequisite":
      return "prerequisite_gap";
    case "response_mode_change":
    case "access_read_aloud":
      return "access_barrier";
    case "pause":
      return "frustration";
    case "adult_help":
      return decision.reasonCodes.some((r) => r.startsWith("representations-exhausted")) ? "content_unavailable" : "frustration";
    default:
      return decision.reasonCodes.some((r) => r.startsWith("misconception:")) ? "misconception_confirmed" : "representation_ineffective";
  }
}
