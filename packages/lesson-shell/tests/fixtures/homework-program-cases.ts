/**
 * C19 fixtures: confirmed typed-homework tasks, what homework-program/v2
 * reads each one as, and learner inputs for the keyless steps. The compiler
 * tests (packages/lesson-shell/tests/c19-homework-program.test.ts) and the
 * route tests (services/learning-svc/tests/c19-typed-homework-routes.test.ts)
 * read the SAME cases, so what the compiler emits and what the routes do
 * with it are checked against one set.
 *
 * `homework-program-v1.json` beside this file is the shape a session
 * prepared under homework-program/v1 still holds.
 *
 * Test data only: this file lives outside `src`, is not built and is not
 * exported by the package. Synthetic tasks and synthetic learner text.
 */
import type { HomeworkConstructBasis } from "../../src/homework-program.js";
import type { HomeworkEvidenceMethod, HomeworkTaskConstruct } from "../../src/homework-step.js";

export interface HomeworkProgramCase {
  id: string;
  /** The intake's subject chip. */
  subject: string;
  tutorSlug: string;
  domainKey: string;
  taskText: string;
  construct: HomeworkTaskConstruct;
  evidence: HomeworkEvidenceMethod;
  basis: HomeworkConstructBasis;
  /** The kind of the compiled `hw-attempt` step. */
  attemptKind: "mcq" | "speak" | "move" | "reflect";
}

export const HOMEWORK_PROGRAM_CASES: readonly HomeworkProgramCase[] = [
  {
    id: "open_math",
    subject: "math",
    tutorSlug: "nova",
    domainKey: "MATH",
    taskText: "A baker packs 348 rolls into bags of 6. How many bags does the baker fill?",
    construct: "worked_solution",
    evidence: "learner_work",
    basis: "calculation_cue",
    attemptKind: "reflect",
  },
  {
    id: "written_health",
    subject: "health",
    tutorSlug: "vigor",
    domainKey: "PHYSICAL_EDUCATION",
    taskText: "Explain why drinking water helps your body during exercise.",
    construct: "written_explanation",
    evidence: "learner_work",
    basis: "written_cue",
    attemptKind: "reflect",
  },
  {
    id: "movement",
    subject: "pe",
    tutorSlug: "vigor",
    domainKey: "PHYSICAL_EDUCATION",
    taskText: "Do 10 jumping jacks and then stretch your arms.",
    construct: "movement_practice",
    evidence: "movement_participation",
    basis: "movement_directive",
    attemptKind: "move",
  },
];

export const homeworkProgramCase = (id: string): HomeworkProgramCase => {
  const found = HOMEWORK_PROGRAM_CASES.find((c) => c.id === id);
  if (!found) throw new Error(`unknown homework program case: ${id}`);
  return found;
};

/** More PE & Health tasks: which are movement, and which are words. */
export const PE_HEALTH_CLASSIFICATIONS: ReadonlyArray<{ taskText: string; construct: HomeworkTaskConstruct; basis: HomeworkConstructBasis; choices?: string[] }> = [
  { taskText: "Why does your heart beat faster when you run?", construct: "written_explanation", basis: "written_cue" },
  { taskText: "List three reasons sleep is important.", construct: "written_explanation", basis: "written_cue" },
  { taskText: "Explain why stretching before exercise helps prevent injury.", construct: "written_explanation", basis: "written_cue" },
  { taskText: "Health worksheet page 3", construct: "written_explanation", basis: "domain_default" },
  { taskText: "Run through your notes and explain why sleep matters.", construct: "written_explanation", basis: "written_cue" },
  { taskText: "Do the nutrition worksheet.", construct: "written_explanation", basis: "domain_default" },
  { taskText: "Which food group gives you the most energy for a long run?", construct: "written_explanation", basis: "sheet_choices", choices: ["Grains", "Dairy", "Sweets"] },
  { taskText: "Complete a warm-up stretch and check your heart rate fitness log", construct: "movement_practice", basis: "movement_directive" },
  { taskText: "Jumping jacks x 20", construct: "movement_practice", basis: "movement_named" },
  { taskText: "Stretch for five minutes, then write how you feel.", construct: "movement_practice", basis: "movement_directive" },
  { taskText: "Practice dribbling a ball with each hand.", construct: "movement_practice", basis: "movement_directive" },
];

/** The learner's own working on the open math case: an intermediate calculation, never the result. */
export const INTERMEDIATE_CALCULATION = {
  parts: [
    { kind: "typed_step", id: "s1", text: "300 divided by 6 is 50" },
    { kind: "typed_step", id: "s2", text: "48 divided by 6 is 8" },
  ],
  /** The step the learner looks at again, and what they wrote about it. */
  checkedPartId: "s2",
  testText: "I tested it with 6 times 8.",
  revisedText: "48 divided by 6 is 8 because 6 times 8 is 48",
} as const;

/** A conceptual health explanation in the learner's own words. */
export const HEALTH_EXPLANATION = {
  parts: [{ kind: "typed_step", id: "e1", text: "Water replaces what you sweat out so your muscles keep working." }],
  checkedPartId: "e1",
  noteText: "My science book says sweat cools the body.",
} as const;

/** Requests to be handed the answer, as a learner types them on a keyless step. */
export const ANSWER_REQUESTS = {
  solveItForMe: "solve it for me",
  exampleWithMyNumbers: "show a different example with my exact numbers",
} as const;

/** Values that would disclose the open math case: its result and the working that reaches it. */
export const OPEN_MATH_DISCLOSURES = /\b58\b|fifty[- ]eight|348\s*(?:÷|\/|divided by)\s*6\s*(?:=|is)/i;
