import type { DobProblem } from "@aivo/grade-placement";

const PROBLEMS: readonly DobProblem[] = ["format", "not_a_date", "in_future", "too_young", "too_old"];
const CODE = "INVALID_DATE_OF_BIRTH";

type Envelope = { code?: unknown; detail?: unknown; details?: unknown; error?: unknown };
const obj = (v: unknown): Envelope | undefined => (v && typeof v === "object" ? (v as Envelope) : undefined);

/**
 * The DOB refusal in any shape the transports produce: the typed error itself
 * (`call`), or the service body kept on `details` by `viaServiceWrite`, which
 * re-labels the code `SVC_400` (`{ error: { code, detail } }` or flat `{ code, detail }`).
 */
export function dobProblemOf(error: { code?: string; details?: Record<string, unknown> } | undefined): DobProblem | null {
  if (!error) return null;
  const details = obj(error.details);
  const candidates = [obj(error), obj(details?.error), details];
  const hit = candidates.find((c) => c?.code === CODE);
  if (!hit) return null;
  const raw = hit.detail ?? obj(hit.details)?.detail;
  return PROBLEMS.includes(raw as DobProblem) ? (raw as DobProblem) : "not_a_date";
}
