/**
 * Agentic capability discovery for learning-svc's lesson-shell prepare.
 *
 * `PrepareLessonResponse.agentic` is the ONLY signal a client uses to open a
 * tutor-svc agent session for a lesson run (ABSENT = unavailable). The web
 * app's local mirror already advertised it; learning-svc — the primary
 * prepare path — never did, so the agent session (and its objective-bound
 * plan, receipt-bound evidence and outcome lifecycle) never ran for real
 * lessons. This module asks tutor-svc the same server-authoritative question
 * the mirror asks (`GET /api/tutor/agent/availability`: rollout flag AND
 * evidence gate AND per-tutor gate) and maps the answer onto that block.
 *
 * HONEST-FAILURE CONTRACT (same as apps/web …/lesson-shell/agentic.ts): an
 * unconfigured TUTOR_SVC_URL, a missing service token, a non-2xx, a timeout
 * or a malformed body all resolve to `{ available: false, reason: "tutor-svc
 * unreachable" }` — never a thrown error (prepare keeps serving the
 * deterministic lesson) and never an invented `available: true`. A session
 * route is advertised only when tutor-svc said `available: true` with a
 * usable path; tutor-svc's /open re-checks every gate regardless.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { PrepareLessonResponse } from "@aivo/lesson-shell";

export type PrepareAgentic = NonNullable<PrepareLessonResponse["agentic"]>;

const UNREACHABLE: PrepareAgentic = { available: false, reason: "tutor-svc unreachable" };

/** Availability probe budget — prepare latency matters more than the agent. */
export const AGENTIC_AVAILABILITY_TIMEOUT_MS = 1_500;

/** Only a same-origin agent path is ever advertised to a client. */
const SESSION_ROUTE_RE = /^\/[A-Za-z0-9/_-]+$/;

export async function resolveAgenticForPrepare(
  tutorSlug: string,
  deps: {
    /** Injectable for tests; defaults to global fetch. */
    fetchImpl?: typeof fetch;
    env?: Record<string, string | undefined>;
  } = {},
): Promise<PrepareAgentic> {
  const env = deps.env ?? process.env;
  const doFetch = deps.fetchImpl ?? fetch;
  // Unset/blank TUTOR_SVC_URL means tutor-svc is not part of this topology
  // (staging/production load it from the aivo-svc-urls ConfigMap).
  const base = (env.TUTOR_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
  // The platform's server→service auth: x-service-token, with the shared
  // dev default outside production (tutor-svc's auth hook accepts it).
  const token =
    internalSenderSecret("INTERNAL_SERVICE_TOKEN", env);
  if (!base || !token) return { ...UNREACHABLE };
  try {
    const res = await doFetch(
      `${base}/api/tutor/agent/availability?tutorKey=${encodeURIComponent(tutorSlug)}`,
      {
        headers: {
          "x-service-token": token,
          "x-internal-service": "learning-svc",
          accept: "application/json",
        },
        signal: AbortSignal.timeout(AGENTIC_AVAILABILITY_TIMEOUT_MS),
      },
    );
    if (!res.ok) return { ...UNREACHABLE };
    const body = (await res.json().catch(() => null)) as {
      available?: unknown;
      reason?: unknown;
      sessionRoute?: unknown;
      profileVersion?: unknown;
    } | null;
    if (!body || typeof body !== "object") return { ...UNREACHABLE };
    if (body.available === true && typeof body.sessionRoute === "string" && SESSION_ROUTE_RE.test(body.sessionRoute)) {
      return {
        available: true,
        sessionRoute: body.sessionRoute,
        ...(typeof body.profileVersion === "string" && body.profileVersion
          ? { profileVersion: body.profileVersion }
          : {}),
      };
    }
    // Withheld — carry tutor-svc's honest reason through.
    return {
      available: false,
      reason: typeof body.reason === "string" && body.reason ? body.reason : "agentic unavailable",
    };
  } catch {
    return { ...UNREACHABLE };
  }
}
