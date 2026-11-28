/**
 * LJ WS7 Step 0 contract: lesson-step `workMode` + `work-turn-in/1`.
 *
 * Aligns every lesson step across all subjects on an explicit working-surface
 * contract (INK-01, INK-05, INK-08, LJ-D6):
 *   - `none`: no scrap pad needed (welcome, reflection, exit, checkin).
 *   - `scratch`: optional ungraded rough-work pad alongside the step.
 *   - `show_work`: learner writes/sketches steps on the scrap pad and submits
 *     a `WorkTurnIn` with both the persisted ink artifact ref and a
 *     learner-confirmed answer.
 *   - `answer_by_ink`: primary answer is written/drawn in ink and turned in
 *     via `WorkTurnIn` (recognition is always a proposal; the confirmed answer
 *     is what gets scored, LJ-D6).
 *
 * Client-safe: holds zero answer keys and zero server-only imports.
 */
import { z } from "zod";
import type { TutorKey } from "@aivo/billing-entitlements";

export const WORK_TURN_IN_CONTRACT = "work-turn-in/1" as const;

export const WORK_MODES = ["none", "scratch", "show_work", "answer_by_ink"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const TURN_IN_WORK_MODES = ["show_work", "answer_by_ink"] as const;
export type TurnInWorkMode = (typeof TURN_IN_WORK_MODES)[number];

export const CONFIRMED_ANSWER_INPUT_MODES = ["typed", "number_pad", "choice", "spoken"] as const;
export type ConfirmedAnswerInputMode = (typeof CONFIRMED_ANSWER_INPUT_MODES)[number];

export const EXPECTED_ANSWER_FORMS = [
  "numeric",
  "expression",
  "fraction",
  "short_text",
  "diagram_labels",
  "trace",
  "sketch",
] as const;
export type ExpectedAnswerForm = (typeof EXPECTED_ANSWER_FORMS)[number];

export const workModeSchema = z.enum(WORK_MODES);
export const expectedAnswerFormSchema = z.enum(EXPECTED_ANSWER_FORMS);

export const workTurnInStrokesRefSchema = z.object({
  kind: z.literal("ink"),
  artifactId: z.string().min(1),
  artifactRevision: z.number().int().min(1),
});
export type WorkTurnInStrokesRef = z.infer<typeof workTurnInStrokesRefSchema>;

export const workTurnInConfirmedAnswerSchema = z.object({
  text: z.string().trim().min(1),
  inputMode: z.enum(CONFIRMED_ANSWER_INPUT_MODES),
});
export type WorkTurnInConfirmedAnswer = z.infer<typeof workTurnInConfirmedAnswerSchema>;

export const workTurnInRecognitionProposalSchema = z.object({
  text: z.string(),
  confidence: z.number().min(0).max(1),
  qualificationId: z.string().min(1).optional(),
});
export type WorkTurnInRecognitionProposal = z.infer<typeof workTurnInRecognitionProposalSchema>;

export const workTurnInSchema = z.object({
  contract: z.literal(WORK_TURN_IN_CONTRACT),
  workMode: z.enum(TURN_IN_WORK_MODES),
  strokesRef: workTurnInStrokesRefSchema,
  confirmedAnswer: workTurnInConfirmedAnswerSchema,
  recognition: workTurnInRecognitionProposalSchema.nullable().optional(),
  supported: z.boolean(),
});
export type WorkTurnIn = z.infer<typeof workTurnInSchema>;

export interface WorkTurnInIssue {
  code:
    | "invalid_schema"
    | "unsupported_work_mode"
    | "missing_confirmed_answer"
    | "invalid_artifact_ref";
  detail: string;
}

export interface WorkTurnInValidation {
  valid: boolean;
  issues: WorkTurnInIssue[];
  parsed?: WorkTurnIn;
}

export function validateWorkTurnIn(
  input: unknown,
  stepWorkMode?: WorkMode,
): WorkTurnInValidation {
  if (stepWorkMode === "none" || stepWorkMode === "scratch") {
    return {
      valid: false,
      issues: [
        {
          code: "unsupported_work_mode",
          detail: `Step workMode "${stepWorkMode}" does not accept a work-turn-in/1 submission.`,
        },
      ],
    };
  }
  const result = workTurnInSchema.safeParse(input);
  if (!result.success) {
    return {
      valid: false,
      issues: result.error.issues.map((issue) => ({
        code: "invalid_schema" as const,
        detail: `${issue.path.join(".") || "root"}: ${issue.message}`,
      })),
    };
  }
  const parsed = result.data;
  if (stepWorkMode && parsed.workMode !== stepWorkMode) {
    return {
      valid: false,
      issues: [
        {
          code: "unsupported_work_mode",
          detail: `WorkTurnIn workMode "${parsed.workMode}" does not match step workMode "${stepWorkMode}".`,
        },
      ],
    };
  }
  return { valid: true, issues: [], parsed };
}

export interface StepWorkModeDefaults {
  workMode: WorkMode;
  expectedAnswerForm?: ExpectedAnswerForm;
}

/**
 * Deterministic default workMode + expectedAnswerForm for any step across all
 * 14 tutors (and homework). Existing explicit `step.workMode` always wins.
 */
export function inferDefaultWorkModeForStep(
  tutorSlug: TutorKey | "homework",
  step: {
    stage: string;
    kind: string;
    prompt?: string;
    gradeBand?: string;
    workMode?: WorkMode;
    expectedAnswerForm?: ExpectedAnswerForm;
    evidenceForm?: unknown;
  },
): StepWorkModeDefaults {
  if (step.workMode) {
    return {
      workMode: step.workMode,
      ...(step.expectedAnswerForm ? { expectedAnswerForm: step.expectedAnswerForm } : {}),
    };
  }

  // Non-working framing / reflection stages do not open a scored scrap pad.
  if (
    step.kind === "welcome" ||
    step.kind === "checkin" ||
    step.kind === "reflect" ||
    step.kind === "exit" ||
    step.stage === "ready" ||
    step.stage === "reflect"
  ) {
    return { workMode: "none" };
  }

  // Direct ink canvas steps always answer by ink.
  if (step.kind === "ink") {
    const isK2 = step.gradeBand === "K-2" || step.gradeBand === "k2" || step.gradeBand === "K_2";
    return {
      workMode: "answer_by_ink",
      expectedAnswerForm:
        step.expectedAnswerForm ??
        (isK2
          ? "trace"
          : tutorSlug === "nova" || tutorSlug === "homework"
            ? "expression"
            : tutorSlug === "muse"
              ? "sketch"
              : "short_text"),
    };
  }

  // Teach/story steps offer optional ungraded scratch space during instruction.
  if (step.kind === "teach" || step.kind === "story" || step.stage === "learn") {
    return { workMode: "scratch" };
  }

  // Working stages (`guided`, `practice`, `show`) across every subject:
  const isWorkingStage =
    step.stage === "guided" || step.stage === "practice" || step.stage === "show";

  if (!isWorkingStage) {
    return { workMode: "scratch" };
  }

  // Math (Nova) & Homework: show work with numeric/fraction/expression form.
  if (tutorSlug === "nova" || tutorSlug === "homework") {
    const promptLower = (step.prompt ?? "").toLowerCase();
    const form: ExpectedAnswerForm = /fraction|\/\d|numerator|denominator/.test(promptLower)
      ? "fraction"
      : /equation|solve|expression|variable|algebra|graph|slope/.test(promptLower)
        ? "expression"
        : "numeric";
    return {
      workMode: "show_work",
      expectedAnswerForm: step.expectedAnswerForm ?? form,
    };
  }

  // Science (Spark), Geography (Atlas), Engineering (Forge): diagram/map labelling.
  if (tutorSlug === "spark" || tutorSlug === "atlas" || tutorSlug === "forge") {
    return {
      workMode: "show_work",
      expectedAnswerForm: step.expectedAnswerForm ?? "diagram_labels",
    };
  }

  // Creative Arts (Muse): sketch work turn-in.
  if (tutorSlug === "muse") {
    return {
      workMode: "show_work",
      expectedAnswerForm: step.expectedAnswerForm ?? "sketch",
    };
  }

  // Reading/Writing (Sage), Social Studies (Chrono), World Languages (Lingua),
  // Coding (Pixel): show work on constructed/evidence steps, scratch on quick checks.
  if (
    tutorSlug === "sage" ||
    tutorSlug === "chrono" ||
    tutorSlug === "lingua" ||
    tutorSlug === "pixel"
  ) {
    const hasConstructed = Boolean(step.evidenceForm) || step.kind === "guided";
    return {
      workMode: hasConstructed ? "show_work" : "scratch",
      ...(hasConstructed
        ? { expectedAnswerForm: step.expectedAnswerForm ?? "short_text" }
        : {}),
    };
  }

  // Speech (Echo), SEL (Harmony), Music (Cadence), PE (Vigor), Life Skills (Compass):
  // scratch pad available for planning/notes without forcing ink where speech/movement/rhythm leads.
  if (step.kind === "speak" || step.kind === "move" || step.kind === "pads") {
    return { workMode: "scratch" };
  }

  return {
    workMode: "scratch",
    ...(step.expectedAnswerForm ? { expectedAnswerForm: step.expectedAnswerForm } : {}),
  };
}
