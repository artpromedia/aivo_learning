/**
 * brain-svc curriculum resolver client — the ONE resolver every lesson uses
 * (`GET /api/brain/{learner}/curriculum-context`). Shared by the parent
 * Curriculum Hub and the effective-sources read so both ask the same
 * question the same way. `null` means "the resolver could not be reached or
 * refused" — callers must treat that as unknown, never as "no curriculum".
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
const BRAIN_SVC_URL = process.env.BRAIN_SVC_URL || "http://localhost:8010";
const INTERNAL_SERVICE_TOKEN = internalSenderSecret("INTERNAL_SERVICE_TOKEN");

export async function fetchCurriculumContext(
  learnerId: string,
  subject: string,
  /** Resolve for this calendar date (YYYY-MM-DD) instead of the learner's today. */
  on?: string | null,
): Promise<any | null> {
  try {
    const qs = `subject=${encodeURIComponent(subject)}${on ? `&on=${encodeURIComponent(on)}` : ""}`;
    const res = await fetch(
      `${BRAIN_SVC_URL}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?${qs}`,
      {
        headers: { "x-service-token": INTERNAL_SERVICE_TOKEN },
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * The resolver answered with a decision (even a fallback one). A typed
 * `unavailable` state or a retryable infrastructure reason is NOT an answer.
 */
export function resolverAnswered(context: any | null): boolean {
  if (!context || typeof context !== "object") return false;
  if (context.resolutionState === "unavailable") return false;
  const reason = context.degradationReason;
  return reason !== "resolver_unavailable" && reason !== "resolver_error";
}
