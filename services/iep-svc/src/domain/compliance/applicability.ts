/**
 * Age-driven applicability, resolved from GOVERNED FACTS (pure core).
 *
 * Whether the transition requirements apply to a version used to be read off
 * the version itself: "a transition plan row exists" meant "transition age",
 * and a recorded age-of-majority date meant "inside the age-of-majority
 * window". So the one learner the rule exists for — old enough, with NO
 * transition plan on the draft — was the learner for whom the checks never
 * ran. Missing content suppressed the requirement to have it.
 *
 * Applicability is a fact about the LEARNER and the period the plan will be
 * in force, so it is computed from the learner's date of birth and the
 * version's effective window:
 *
 *   transition age        the learner reaches the pack's transition age on
 *                         or before the last day the version is in force
 *                         (34 C.F.R. §300.320(b): "the first IEP to be in
 *                         effect when the child turns 16", or younger where
 *                         the pack says so)
 *   age-of-majority window  the learner is within one year of the age of
 *                         majority at any point while the version is in
 *                         force (§300.320(c))
 *
 * When the date of birth is not on record the answer is UNKNOWN — reported
 * as such, with the previous content-derived signal used only as a stated
 * fallback so an unknown never silently reads as "does not apply".
 */

export type ApplicabilitySource = "learner_date_of_birth" | "version_content_fallback";

export interface AgeApplicability {
  transitionAge: { applies: boolean; source: ApplicabilitySource; ageAtEnd: number | null; threshold: number };
  ageOfMajorityWindow: { applies: boolean; source: ApplicabilitySource; ageAtEnd: number | null; threshold: number };
  /** Facts the decision needed and did not have. */
  unknownFacts: ("learner_date_of_birth")[];
  /** The last day used as "while the version is in force". */
  evaluatedThrough: string;
}

/** The age of majority the federal default assumes; a state pack may differ and should carry its own. */
export const DEFAULT_AGE_OF_MAJORITY = 18;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** Whole years of age on `on` for someone born `born` — string arithmetic, never a timezone-shifted Date. */
export function ageOn(born: string, on: string): number | null {
  const b = ISO_DATE.exec(born);
  const o = ISO_DATE.exec(on);
  if (!b || !o) return null;
  const [by, bm, bd] = [Number(b[1]), Number(b[2]), Number(b[3])];
  const [oy, om, od] = [Number(o[1]), Number(o[2]), Number(o[3])];
  if (!(bm >= 1 && bm <= 12 && bd >= 1 && bd <= 31 && om >= 1 && om <= 12 && od >= 1 && od <= 31)) return null;
  const age = oy - by - (om < bm || (om === bm && od < bd) ? 1 : 0);
  return age >= 0 && age < 130 ? age : null;
}

function plusOneYear(iso: string): string {
  const m = ISO_DATE.exec(iso);
  return m ? `${Number(m[1]) + 1}-${m[2]}-${m[3]}` : iso;
}

export function resolveAgeApplicability(input: {
  dateOfBirth: string | null | undefined;
  /** Version effective window; with no end, an IEP is in force for up to one year from its start. */
  effectiveStart: string | null | undefined;
  effectiveEnd: string | null | undefined;
  /** Today (ISO) — the start when the version has none yet. */
  today: string;
  transitionAge: number;
  ageOfMajority?: number;
  /** The previous, content-derived signals — used ONLY when the date of birth is unknown. */
  fallback: { hasTransitionPlan: boolean; ageOfMajorityRecorded: boolean };
}): AgeApplicability {
  const start = (input.effectiveStart ?? input.today).slice(0, 10);
  const evaluatedThrough = (input.effectiveEnd ?? plusOneYear(start)).slice(0, 10);
  const majority = input.ageOfMajority ?? DEFAULT_AGE_OF_MAJORITY;
  const ageAtEnd = input.dateOfBirth ? ageOn(input.dateOfBirth, evaluatedThrough) : null;
  if (ageAtEnd === null) {
    return {
      transitionAge: { applies: input.fallback.hasTransitionPlan, source: "version_content_fallback", ageAtEnd: null, threshold: input.transitionAge },
      ageOfMajorityWindow: { applies: input.fallback.ageOfMajorityRecorded, source: "version_content_fallback", ageAtEnd: null, threshold: majority - 1 },
      unknownFacts: ["learner_date_of_birth"],
      evaluatedThrough,
    };
  }
  return {
    transitionAge: { applies: ageAtEnd >= input.transitionAge, source: "learner_date_of_birth", ageAtEnd, threshold: input.transitionAge },
    ageOfMajorityWindow: { applies: ageAtEnd >= majority - 1, source: "learner_date_of_birth", ageAtEnd, threshold: majority - 1 },
    unknownFacts: [],
    evaluatedThrough,
  };
}
