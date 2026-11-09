/**
 * Nova teaching-program templates (teaching-program/v1).
 *
 * The registered template is the compiled NEUTRAL realization (plain bar,
 * child register): it is what band selection, conformance, the registry
 * tests and any client without a learner context see. At prepare the server
 * recompiles it for the learner's qualified context with
 * `realizeTeachingTemplate` — same objective, items and keys.
 */
import type { LessonTemplate } from "../types.js";
import { compileTeachingLesson } from "../teaching/compile.js";
import { registerTeachingProgram } from "../teaching/personalization.js";
import {
  NOVA_UNIT_FRACTIONS_PROGRAM,
  NOVA_UNIT_FRACTIONS_REALIZATIONS,
} from "../teaching/programs/nova-unit-fractions.js";
import { neutralRealization } from "../teaching/personalization.js";

const PREREQUISITE_LABELS = { "equal-shares": "Equal parts" };

registerTeachingProgram({
  program: NOVA_UNIT_FRACTIONS_PROGRAM,
  realizations: NOVA_UNIT_FRACTIONS_REALIZATIONS,
  prerequisiteLabels: PREREQUISITE_LABELS,
});

const neutral = neutralRealization(NOVA_UNIT_FRACTIONS_REALIZATIONS, "child");
if (!neutral) throw new Error("nova.unit-fractions ships no qualified neutral realization");

export const NOVA_TEACHING_TEMPLATES: LessonTemplate[] = [
  compileTeachingLesson(NOVA_UNIT_FRACTIONS_PROGRAM, neutral, { register: "child", prerequisiteLabels: PREREQUISITE_LABELS }).template,
];
