/**
 * Learner row → frontend `Learner` DTO mapping shared by the local (web BFF)
 * parent-learner routes. Lives outside the route modules because Next route
 * files may only export handlers/config.
 */
import type { FunctioningLevel, Learner } from "@/lib/contracts/types";

const LEVEL: Record<string, FunctioningLevel> = {
  STANDARD: 1,
  SUPPORTED: 2,
  LOW_VERBAL: 3,
  NON_VERBAL: 4,
  PRE_SYMBOLIC: 5,
};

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
  },
  input: {
    hasIep: boolean;
    /**
     * Both required first-run inputs (submitted parent assessment + completed
     * baseline) are in per the LOCAL stores — the doc-12 row-17 semantic.
     */
    setupComplete: boolean;
  },
): Learner {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    age: gradeAge(row.grade),
    gradeBand: gradeBand(row.grade),
    functioningLevel: LEVEL[row.functioningLevel] ?? 1,
    // Active = the local evidence stores say setup is done, OR an active IEP
    // exists. The IEP floor matters in the microservices topology: the
    // adaptive baseline finalizes ONLY into assessment-svc's canonical
    // stores, so a fully-onboarded learner can have empty local rows — an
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
