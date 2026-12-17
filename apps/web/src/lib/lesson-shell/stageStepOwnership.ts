/**
 * Which surface answers a lesson step while the learner Stage is on.
 *
 * The Stage presentation draws a step's workspace, and turns its own submit
 * into Next, only for a step it answers itself: the presentation is eligible
 * and the step has no shell-owned response surface. A subject response, a
 * Studio task (studioTask) or a generated activity answers through the lesson
 * shell's own surface even inside the Stage frame. For those steps the shell
 * must also draw the feedback and Next, because a shell answer never produces
 * the Stage outcome that turns the Stage submit into Next.
 *
 * Mobile E2E run 49981263730 (Android and iOS, staging with the Stage switch
 * on): after a generated Studio answer the lesson root went to feedback, the
 * Stage submit stayed "Check my answer" and disabled, and no Next was drawn
 * anywhere. A learner could only save and exit.
 *
 * Web (LessonShellClient) and mobile (TutorStage) read this one rule for the
 * workspace, the shell feedback and the docked Next, so the three cannot
 * disagree about who owns the step.
 */
export interface StageStepShape {
  subjectResponseKind?: unknown;
  studioTask?: unknown;
  activity?: unknown;
}

export function stageDrawsStep(
  eligible: boolean | null | undefined,
  step: StageStepShape | null | undefined,
): boolean {
  return !!eligible && !step?.subjectResponseKind && !step?.studioTask && !step?.activity;
}
