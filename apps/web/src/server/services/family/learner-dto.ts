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

export function toLearnerDto(row: {
  id: string;
  firstName: string;
  lastName: string;
  grade: string;
  functioningLevel: string;
  guardianIds: string[];
}, hasIep: boolean): Learner {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    age: gradeAge(row.grade),
    gradeBand: gradeBand(row.grade),
    functioningLevel: LEVEL[row.functioningLevel] ?? 1,
    status: hasIep ? "active" : "setup_needed",
    streakDays: 0,
    hasIep,
    guardianIds: row.guardianIds,
  };
}
