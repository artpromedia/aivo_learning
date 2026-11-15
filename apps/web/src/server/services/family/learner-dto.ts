/**
 * Learner row → frontend `Learner` DTO mapping shared by the local (web BFF)
 * parent-learner routes. Lives outside the route modules because Next route
 * files may only export handlers/config.
 */
import type { FunctioningLevel, Learner } from "@/lib/contracts/types";
import { ageFacts, isGradeSource } from "./learner-onboarding";

const LEVEL: Record<string, FunctioningLevel> = {
  STANDARD: 1,
  SUPPORTED: 2,
  LOW_VERBAL: 3,
  NON_VERBAL: 4,
  PRE_SYMBOLIC: 5,
};

/**
 * What an UNRECOGNIZED stored value maps to.
 *
 * It used to be 1, which is the LEAST supported presentation: an unknown
 * string (a newer enum member, a bad import, a typo in a migration) silently
 * handed the learner the densest screen with the fewest supports. An unknown
 * value is missing information about a child, and missing information must
 * never resolve to less support, so it resolves to SUPPORTED instead. Being
 * more supportive than needed costs a learner nothing they cannot undo;
 * being less supportive can cost them the session.
 */
export const UNKNOWN_LEVEL_FALLBACK: FunctioningLevel = LEVEL.SUPPORTED;

/**
 * An age ESTIMATE from a grade (grade n is roughly n + 5). Used only when no
 * date of birth is on file; with a date, the DTO's `age` is the real age
 * (see ageFacts in ./learner-onboarding).
 */
export function gradeAge(grade: string): number {
  const n = Number(/\d+/.exec(grade)?.[0] ?? 0);
  if (n > 0) return n + 5;
  if (/k|kindergarten/i.test(grade)) return 5;
  return 0;
}

export function gradeBand(grade: string): string {
  const n = Number(/\d+/.exec(grade)?.[0] ?? 0);
  if (!n) return grade;
  if (n <= 2) return "K-2";
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  return "9-12";
}

export function toLearnerDto(
  row: {
    id: string;
    firstName: string;
    lastName: string;
    grade: string;
    functioningLevel: string;
    guardianIds: string[];
    /** 'YYYY-MM-DD' (0070); never copied onto the DTO, only what derives from it. */
    dateOfBirth?: string | null;
    gradeSource?: string | null;
    gradeSchoolYear?: string | null;
    gradeRuleVersion?: string | null;
    gradeNeedsConfirmation?: boolean | null;
  },
  input: {
    hasIep: boolean;
    /**
     * Both required first-run inputs (submitted parent assessment + completed
     * baseline) are in per the LOCAL stores: the doc-12 row-17 semantic.
     */
    setupComplete: boolean;
  },
): Learner {
  // The look follows age, content follows grade: `age`, `ageYears`,
  // `ageBand` and the consent rule come from the date of birth when one is
  // on file; `gradeBand` (content) always comes from the stored grade.
  const facts = ageFacts(row.dateOfBirth, gradeAge(row.grade));
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    age: facts.age,
    gradeBand: gradeBand(row.grade),
    gradeLevel: row.grade,
    gradeSource: isGradeSource(row.gradeSource) ? row.gradeSource : null,
    gradeSchoolYear: row.gradeSchoolYear ?? null,
    gradeRuleVersion: row.gradeRuleVersion ?? null,
    ageYears: facts.ageYears,
    ageBand: facts.ageBand,
    needsGradeConfirmation: row.gradeNeedsConfirmation === true,
    needsDateOfBirth: facts.needsDateOfBirth,
    requiresParentConsent: facts.requiresParentConsent,
    functioningLevel: LEVEL[row.functioningLevel] ?? UNKNOWN_LEVEL_FALLBACK,
    // Active = the local evidence stores say setup is done, OR an active IEP
    // exists. The IEP floor matters in the microservices topology: the
    // adaptive baseline finalizes ONLY into assessment-svc's canonical
    // stores, so a fully-onboarded learner can have empty local rows. An
    // active IEP is downstream proof onboarding happened, and dropping it
    // would strand exactly those learners back in "setup needed". Surfaces
    // needing the authoritative per-learner answer read the brain readiness
    // report (which does the canonical fallback).
    status: input.setupComplete || input.hasIep ? "active" : "setup_needed",
    streakDays: 0,
    hasIep: input.hasIep,
    guardianIds: row.guardianIds,
  };
}
