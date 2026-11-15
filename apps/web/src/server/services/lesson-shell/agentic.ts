/**
 * Phase 9 — server-side agentic capability resolution for the in-process
 * prepare path (store.ts).
 *
 * Asks tutor-svc's discovery endpoint (GET /api/tutor/agent/availability,
 * routes/agentAvailability.ts) whether this tutor may serve agentically —
 * the global rollout-flag + evidence gate AND the per-tutor gate, decided
 * entirely server-side — and maps the answer onto
 * `PrepareLessonResponse.agentic`.
 *
 * HONEST-FAILURE CONTRACT: an unconfigured TUTOR_SVC_URL, a missing
 * service token, a non-2xx, a timeout, or a malformed body all resolve to
 * `{ available: false, reason: "tutor-svc unreachable" }` — never a thrown
 * error (prepare must keep serving the deterministic lesson) and never an
 * invented `available: true`. The session route is used only when the
 * server explicitly said `available: true` with a usable path.
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";
import type { PrepareLessonResponse } from "@aivo/lesson-shell/server";

export type PrepareAgentic = NonNullable<PrepareLessonResponse["agentic"]>;

const UNREACHABLE: PrepareAgentic = { available: false, reason: "tutor-svc unreachable" };

/** Availability probe budget — prepare latency matters more than the agent. */
const AVAILABILITY_TIMEOUT_MS = 1_500;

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
  // Same resolution rule as lib/services/registry serviceBaseUrl("tutor"):
  // unset/blank TUTOR_SVC_URL means the service is not part of this topology.
  const base = (env.TUTOR_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
  // Same server→service auth as brain/profileRevision.ts: x-service-token,
  // with the shared dev default outside production (tutor-svc's auth hook
  // accepts exactly that pair).
  const token =
    internalSenderSecret("INTERNAL_SERVICE_TOKEN", env);
  if (!base || !token) return { ...UNREACHABLE };
  try {
    const res = await doFetch(
      `${base}/api/tutor/agent/availability?tutorKey=${encodeURIComponent(tutorSlug)}`,
      {
        headers: {
          "x-service-token": token,
          "x-internal-service": "web-bff",
          accept: "application/json",
        },
        signal: AbortSignal.timeout(AVAILABILITY_TIMEOUT_MS),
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
    if (
      body.available === true &&
      typeof body.sessionRoute === "string" &&
      body.sessionRoute.startsWith("/")
    ) {
      return {
        available: true,
        sessionRoute: body.sessionRoute,
        ...(typeof body.profileVersion === "string" && body.profileVersion
          ? { profileVersion: body.profileVersion }
          : {}),
      };
    }
    // Withheld — carry the server's honest reason through to the client.
    return {
      available: false,
      reason:
        typeof body.reason === "string" && body.reason ? body.reason : "agentic unavailable",
    };
  } catch {
    return { ...UNREACHABLE };
  }
}
