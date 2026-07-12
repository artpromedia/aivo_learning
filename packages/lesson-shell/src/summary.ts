/**
 * Session summary builder — one payload, five audiences (specs/05 §1).
 *
 * The same object renders on parent / teacher / caregiver / therapist /
 * district surfaces (audience trimming happens at the read layer). Learner
 * dignity rule: nothing here would embarrass the learner; nothing on the
 * learner's celebration screen hides struggle from adults.
 */
import type { Lesson, LessonShellState, RenderProfile, SessionSummary } from "./types.js";
import type { TutorShellDefinition } from "./registry.js";
import { activeMinutes } from "./machine.js";

export interface BuildSummaryInput {
  learnerId: string;
  learnerName: string;
  shell: TutorShellDefinition;
  lesson: Lesson;
  state: LessonShellState;
  renderProfile: RenderProfile;
  now: Date;
  completed: boolean;
}

export function buildSessionSummary(input: BuildSummaryInput): SessionSummary {
  const { state, lesson, shell } = input;

  const flags: string[] = [];
  const supportSteps = state.outcomes.filter((o) => o.result === "support").length;
  const checkOutcomes = state.outcomes.filter((o) => o.isCheck);
  const checksRight = checkOutcomes.filter((o) => o.result === "correct").length;
  if (checkOutcomes.length > 0) {
    flags.push(`Got ${checksRight} of ${checkOutcomes.length} show-what-you-know checks right`);
  }
  if (state.hintsUsed > 0) flags.push(`Used ${state.hintsUsed} hint${state.hintsUsed === 1 ? "" : "s"}`);
  if (supportSteps > 0) flags.push(`Solved ${supportSteps} step${supportSteps === 1 ? "" : "s"} together with ${shell.name}`);
  if (state.breaks > 0) flags.push(`Took ${state.breaks} break${state.breaks === 1 ? "" : "s"} and came back`);
  const spoke = state.outcomes.some((o) => o.kind === "speak");
  if (spoke) flags.push("Explained thinking out loud");
  // ADAPT/RETEACH evidence: adults see the branch AND how the reassessment
  // landed — struggle is never hidden, and neither is the recovery.
  for (const r of state.reteach?.entries ?? []) {
    flags.push(
      r.passed === true
        ? "Missed a check, was retaught another way, then passed it independently"
        : r.passed === false
          ? "Missed a check and was retaught another way — still working on it"
          : "Missed a check and was retaught another way",
    );
  }
  if (flags.length === 0) flags.push("Worked straight through without extra help");

  return {
    learnerId: input.learnerId,
    learner: input.learnerName,
    tutorSlug: shell.slug,
    tutorName: shell.name,
    subject: shell.subject,
    lesson: lesson.title,
    skillCode: lesson.skillCode,
    completed: input.completed,
    date: input.now.toISOString(),
    mins: activeMinutes(state, input.now),
    hintsUsed: state.hintsUsed,
    breaks: state.breaks,
    stars: state.stars,
    masteryFrom: state.masteryStart,
    masteryTo: state.masteryEst,
    confidence: {
      ...(state.confidenceStart ? { start: state.confidenceStart } : {}),
      ...(state.confidenceEnd ? { end: state.confidenceEnd } : {}),
    },
    flagsUsed: flags,
    supportsActive: input.renderProfile.supports,
    nextUp: lesson.nextUp,
    homeworkTie: lesson.homeworkTie,
  };
}
