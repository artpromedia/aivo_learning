// Existing web consumers and canonical projection code share the native instrument.
import {
  roleInstrument as baseRoleInstrument,
  type AssessorRole,
  type ConstructSection,
  type LearnerAgeBand,
} from "@aivo/prelearner/constructs";
import {
  FRUSTRATION_CONSTRUCT_ID,
  FRUSTRATION_INTAKE_SECTION,
  frustrationIntakeQuestion,
} from "./frustrationItem";

export * from "@aivo/prelearner/constructs";
export * from "./frustrationItem";

/**
 * Ensures the shared closed frustration intake item (`attention.REG-04`) is
 * present in every role's `attention` section in web forms without duplicating
 * it once `@aivo/prelearner` includes `REG-04`.
 */
export function roleInstrument(
  role: AssessorRole,
  learnerName: string,
  options?: { ageBand?: LearnerAgeBand },
): ConstructSection[] {
  const sections = baseRoleInstrument(role, learnerName, options);
  return sections.map((section) => {
    if (section.key !== FRUSTRATION_INTAKE_SECTION) return section;
    if (section.questions.some((q) => q.id === FRUSTRATION_CONSTRUCT_ID)) return section;
    const reg01Idx = section.questions.findIndex((q) => q.id === "REG-01");
    const questions = [...section.questions];
    const insertAt = reg01Idx >= 0 ? reg01Idx + 1 : questions.length;
    questions.splice(insertAt, 0, frustrationIntakeQuestion(learnerName));
    return { ...section, questions };
  });
}
