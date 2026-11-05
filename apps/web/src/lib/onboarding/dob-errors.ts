import type { DobProblem } from "@aivo/grade-placement";

const PROBLEMS: readonly DobProblem[] = ["format", "not_a_date", "in_future", "too_young", "too_old"];

/** The `INVALID_DATE_OF_BIRTH` detail from a typed error, wherever the transport put it. */
export function dobProblemOf(
  error: { code?: string; details?: Record<string, unknown> } | undefined,
): DobProblem | null {
  if (!error || error.code !== "INVALID_DATE_OF_BIRTH") return null;
  const raw = (error as { detail?: unknown }).detail ?? error.details?.detail;
  return PROBLEMS.includes(raw as DobProblem) ? (raw as DobProblem) : "not_a_date";
}
