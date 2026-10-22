/**
 * Small authoring helpers shared by the draft (pending human review)
 * supplements. They only shape data — every prompt, choice, variant and
 * rubric descriptor is authored per activity in the tutor's draft file.
 */
import type { AdaptationProfile, RubricCriterion, Rubric } from "@aivo/content-pack/authoring";

type Level = NonNullable<AdaptationProfile["functioningLevels"]>[number];

/** Levels a tutor declares, in ladder order (copied from the tutor definitions). */
export const LEVELS_STD_TO_NV: readonly Level[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"];
export const LEVELS_STD_TO_LV: readonly Level[] = ["STANDARD", "SUPPORTED", "LOW_VERBAL"];
export const LEVELS_ALL: readonly Level[] = [
  "STANDARD",
  "SUPPORTED",
  "LOW_VERBAL",
  "NON_VERBAL",
  "PRE_SYMBOLIC",
];

/** Mutable copy for an activity's `functioningLevels`. */
export function levels(set: readonly Level[]): Level[] {
  return [...set];
}

/** One rubric criterion with the three standard achievement levels. */
export function criterion(
  id: string,
  description: string,
  emerging: string,
  developing: string,
  secure: string,
): RubricCriterion {
  return {
    id,
    description,
    levels: [
      { score: 1, label: "Emerging", descriptor: emerging },
      { score: 2, label: "Developing", descriptor: developing },
      { score: 3, label: "Secure", descriptor: secure },
    ],
  };
}

export function rubric(...criteria: RubricCriterion[]): Rubric {
  return { criteria };
}
