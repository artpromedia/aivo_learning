import { ageInYears } from "@aivo/db";

// The authored kit calls the middle (8–11) register "child". No content
// level, enrolled grade or access setting participates in this decision.
type LearnerRegister = "early" | "child" | "teen";

export function learnerRegisterForBirthDate(
  dateOfBirth: Date | string | null | undefined,
  asOf: Date = new Date(),
): LearnerRegister | null {
  const age = ageInYears(dateOfBirth, asOf);
  if (age === null || !Number.isFinite(age) || age < 0) return null;
  return age < 8 ? "early" : age < 12 ? "child" : "teen";
}

const AUDIENCE_BY_REGISTER: Record<LearnerRegister, string> = {
  early: "Early (under 8)",
  child: "Middle (ages 8–11)",
  teen: "Teen (ages 12 and up)",
};

/** Only this coarse label goes to the model. A host-approved audience is
 * useful for older records without a birth date. Never guess from a skill. */
export function studioAudienceBand(register: LearnerRegister | null, approvedAudience?: string): string {
  if (register) return AUDIENCE_BY_REGISTER[register];
  return approvedAudience?.trim() || "Age-neutral, respectful language, visuals and examples";
}

/** Review the same audience that Studio planned. Only the closed register labels
 * can reach reviewer instructions. Older callers retain their grade fallback. */
export function servedReviewAgeBand(grade: string, studioAudience?: string): string {
  if (studioAudience && (studioAudience === studioAudienceBand(null) || Object.values(AUDIENCE_BY_REGISTER).includes(studioAudience))) return studioAudience;
  const n = /^k/i.test(grade.trim()) ? 0 : Number.parseInt(grade, 10);
  if (!Number.isFinite(n) || n <= 2) return "5-8";
  if (n <= 5) return "8-11";
  if (n <= 8) return "11-14";
  return "14-18";
}
