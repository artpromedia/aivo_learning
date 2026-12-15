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
const RESOLVER_TOTAL_BUDGET_MS = 8000;
const RESOLVER_ATTEMPT_TIMEOUT_MS = 4000;

function isRetryableTransportError(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (error && typeof error === "object") {
    const transportError = error as { name?: unknown; code?: unknown; cause?: { code?: unknown } };
    if (transportError.name === "AbortError" || transportError.name === "TimeoutError") return true;
    const code = transportError.code ?? transportError.cause?.code;
    return typeof code === "string" && /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH|EAI_AGAIN|ENOTFOUND|UND_ERR_)/.test(code);
  }
  return false;
}

export async function fetchCurriculumContext(
  learnerId: string,
  subject: string,
  /** Resolve for this calendar date (YYYY-MM-DD) instead of the learner's today. */
  on?: string | null,
): Promise<any | null> {
  const qs = `subject=${encodeURIComponent(subject)}${on ? `&on=${encodeURIComponent(on)}` : ""}`;
  const url = `${BRAIN_SVC_URL}/api/brain/${encodeURIComponent(learnerId)}/curriculum-context?${qs}`;
  const startedAt = Date.now();

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const remaining = RESOLVER_TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remaining <= 0) return null;

    try {
      const res = await fetch(url, {
        headers: { "x-service-token": INTERNAL_SERVICE_TOKEN },
        signal: AbortSignal.timeout(Math.min(RESOLVER_ATTEMPT_TIMEOUT_MS, remaining)),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch (error) {
      if (attempt > 0 || !isRetryableTransportError(error)) return null;
    }
  }

  return null;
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
