/**
 * Four-step homework helper engine: UNDERSTAND -> PLAN -> SOLVE -> CHECK.
 *
 * WHAT THIS IS AND IS NOT (LJ WS5, HW-05 / HW-14):
 *   - The live Homework Helper (web and mobile) runs in tutor-svc. Its step
 *     plan is services/tutor-svc/src/lib/homework-step-plan.ts, which carries
 *     this engine and, unlike it, reads progress from the learner's stored
 *     turns: a step is done only after the learner's own attempt on it.
 *   - This copy serves homework-svc's own routes only (the Classroom Sync
 *     companion flow, flagged off in production). Here a step advances on
 *     any POST /api/homework-sessions/:id/step, with no learner input, and
 *     `isFinalAnswerGuardSatisfied` is not called by any route: it is a
 *     helper, not an enforced policy. Do not cite it as evidence for the live
 *     path.
 */

export type HomeworkStep = "understand" | "plan" | "solve" | "check" | "complete";

export interface HomeworkStepState {
  currentStep: HomeworkStep;
  history: HomeworkStep[];
}

export const STEP_ORDER: HomeworkStep[] = ["understand", "plan", "solve", "check", "complete"];

export function initialStepState(): HomeworkStepState {
  return { currentStep: "understand", history: [] };
}

export function nextStep(state: HomeworkStepState): HomeworkStepState {
  const index = STEP_ORDER.indexOf(state.currentStep);
  if (index === -1 || index === STEP_ORDER.length - 1) {
    return { currentStep: "complete", history: [...state.history, state.currentStep] };
  }
  return {
    currentStep: STEP_ORDER[index + 1],
    history: [...state.history, state.currentStep],
  };
}

export function isFinalAnswerGuardSatisfied(state: HomeworkStepState): boolean {
  // Final answer cannot be revealed until learner has at least entered SOLVE.
  return (
    state.history.includes("solve") ||
    state.currentStep === "solve" ||
    state.currentStep === "check" ||
    state.currentStep === "complete"
  );
}

export function summarizeProgress(state: HomeworkStepState): {
  completedSteps: HomeworkStep[];
  remaining: HomeworkStep[];
} {
  const currentIndex = STEP_ORDER.indexOf(state.currentStep);
  return {
    completedSteps: state.history,
    remaining: STEP_ORDER.slice(Math.max(0, currentIndex)),
  };
}
