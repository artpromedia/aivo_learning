/**
 * What a parent surface may say about a learner's age and grade.
 *
 * `Learner.age` and `Learner.gradeBand` are required by the contract, so a
 * learner whose age or grade is not known still carries values there: `0`
 * and `""`. Printed through a sentence such as "Age {age} · Grade {grade}"
 * they read "Age 0 · Grade", which states two things nobody knows. That is
 * what a learner known only to family-svc showed when its placement could
 * not be read (`placementUnavailable`, GET /api/parent/learners), and what
 * any learner without a date of birth or a grade on file shows.
 *
 * An age is a positive number; 0, a negative or a non-number is "not known".
 * A grade band is non-blank text. The surfaces keep their own sentence when
 * both are known and ask unknownPlacementText for the wording otherwise.
 * The copy is the shared learner meta line both apps print
 * (`mobile.components.learnerMeta`), so the web and the native roster say
 * the same thing about the same learner.
 */
import type { Learner } from "@/lib/contracts/types";

export type PlacementSubject = Pick<Learner, "age" | "gradeBand" | "placementUnavailable">;

/** A translator bound to `mobile.components.learnerMeta` (useTranslations or getTranslations). */
export type LearnerMetaTranslator = (key: string, values?: Record<string, string | number>) => string;

export function knownAge(learner: PlacementSubject): number | null {
  if (learner.placementUnavailable) return null;
  return typeof learner.age === "number" && Number.isFinite(learner.age) && learner.age > 0 ? learner.age : null;
}

export function knownGradeBand(learner: PlacementSubject): string | null {
  if (learner.placementUnavailable) return null;
  const band = typeof learner.gradeBand === "string" ? learner.gradeBand.trim() : "";
  return band ? band : null;
}

/**
 * The grade band without a leading "Grade"/"Grades" label, for a sentence
 * whose own label supplies it ("Grade {grade}"). The family-svc detail read
 * answers `gradeBand: "Grade 4"`, which such a sentence printed as
 * "Grade Grade 4". A band that is nothing but the label is kept as it is.
 */
export function gradeWithoutLabel(band: string): string {
  return band.replace(/^(grades?\s+)+/i, "") || band;
}

/**
 * The age-and-grade wording for a learner whose age or grade band is not
 * known; null when both are, and the surface prints its own sentence.
 *
 *   - placement could not be read: "Age and grade not available right now";
 *   - no age: "Age not provided", followed by the grade when there is one;
 *   - an age but no grade: the age alone.
 */
export function unknownPlacementText(tMeta: LearnerMetaTranslator, learner: PlacementSubject): string | null {
  if (learner.placementUnavailable) return tMeta("placementUnavailable");
  const age = knownAge(learner);
  const grade = knownGradeBand(learner);
  if (age !== null && grade !== null) return null;
  const parts = [age !== null ? tMeta("age", { age }) : tMeta("ageUnknown")];
  // The label supplies "Grade": a band that already carries it is not prefixed twice.
  if (grade !== null) parts.push(tMeta("grade.single", { grade: gradeWithoutLabel(grade) }));
  return parts.join(" · ");
}
