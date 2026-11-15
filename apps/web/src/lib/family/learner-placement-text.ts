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
import {
  gradeLabelText,
  profileGradeLabel,
  type ProfileGradeLabel,
} from "@/components/parent/learning-profile/grade-label";

/**
 * `gradeLevel` is the saved grade ("Grade 5", "K", "PreK") where the read
 * carries it; only the learner profile header reads it (`savedGrade`).
 */
export type PlacementSubject = Pick<Learner, "age" | "gradeBand" | "placementUnavailable"> & {
  gradeLevel?: string | null;
};

/** A translator bound to `mobile.components.learnerMeta` (useTranslations or getTranslations). */
export type LearnerMetaTranslator = (key: string, values?: Record<string, string | number>) => string;

export function knownAge(learner: PlacementSubject): number | null {
  if (learner.placementUnavailable) return null;
  return typeof learner.age === "number" && Number.isFinite(learner.age) && learner.age > 0 ? learner.age : null;
}

export function knownGradeBand(learner: PlacementSubject): string | null {
  if (learner.placementUnavailable) return null;
  const band = typeof learner.gradeBand === "string" ? learner.gradeBand.trim() : "";
  // A no-grade sentinel ("unspecified") is not a grade either.
  return band && profileGradeLabel(band) ? band : null;
}

/**
 * The learner's grade as a label of the shared grade vocabulary
 * (learning-profile/grade-label.ts, the native formatGradeBand's rules),
 * so a stored band such as "3-5" is worded in the reader's locale
 * ("Grades 3–5", "Klasse 3–5") instead of printed as a code. Null when no
 * grade is known.
 *
 * `savedGrade: true` (the learner profile header): the saved grade
 * (`gradeLevel`) when the read carries a readable one, else the band. A save
 * that moves the grade inside one band (4 to 5) then shows on the header.
 */
export function learnerGradeLabel(
  learner: PlacementSubject,
  opts: { savedGrade?: boolean } = {},
): ProfileGradeLabel | null {
  if (learner.placementUnavailable) return null;
  if (opts.savedGrade && typeof learner.gradeLevel === "string") {
    const saved = profileGradeLabel(learner.gradeLevel);
    if (saved) return saved;
  }
  const band = knownGradeBand(learner);
  return band ? profileGradeLabel(band) : null;
}

/** The worded grade (see learnerGradeLabel); null when no grade is known. */
export function learnerGradeText(
  tMeta: LearnerMetaTranslator,
  learner: PlacementSubject,
  opts: { savedGrade?: boolean } = {},
): string | null {
  const label = learnerGradeLabel(learner, opts);
  return label ? gradeLabelText(tMeta, label) : null;
}

/**
 * The age-and-grade wording for a learner whose age or grade band is not
 * known; null when both are, and the surface prints its own sentence.
 *
 *   - placement could not be read: "Age and grade not available right now";
 *   - no age: "Age not provided", followed by the grade when there is one;
 *   - an age but no grade: the age alone.
 */
export function unknownPlacementText(
  tMeta: LearnerMetaTranslator,
  learner: PlacementSubject,
  opts: { savedGrade?: boolean } = {},
): string | null {
  if (learner.placementUnavailable) return tMeta("placementUnavailable");
  const age = knownAge(learner);
  const grade = learnerGradeText(tMeta, learner, opts);
  if (age !== null && grade !== null) return null;
  const parts = [age !== null ? tMeta("age", { age }) : tMeta("ageUnknown")];
  // Worded through the grade vocabulary, which carries its own label once.
  if (grade !== null) parts.push(grade);
  return parts.join(" · ");
}
