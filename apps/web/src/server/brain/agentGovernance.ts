/**
 * TAP-15 — per-tutor agentic governance for the web-embedded brain loop.
 *
 * The embedded chat loop (brain/orchestrator.ts) predates the tutor-agent
 * program and historically ignored BOTH agentic gate layers, so an operator
 * pausing or killing a tutor in tutor-svc (`tutor_agent_controls`, surfaced
 * through GET /api/tutor/agent/availability) had no effect on "Ask my tutor"
 * chat. This module closes exactly that gap: it asks the SAME availability
 * endpoint the lesson-shell prepare path already consults
 * (services/lesson-shell/agentic.ts) and maps the answer onto the embedded
 * loop's much narrower question — "may this tutor's turns be model-served
 * right now, or must the deterministic canned floor answer?"
 *
 * Deliberate asymmetry with the prepare path's fail-CLOSED contract: prepare
 * decides whether to ADVERTISE an extra capability (agent sessions), so an
 * unreachable tutor-svc must hide it. Here the probe guards the DEFAULT chat
 * engine — a probe outage must never take chat down — so transport errors,
 * timeouts, non-2xx and malformed bodies all FAIL OPEN to "embedded"
 * (unchanged behavior). Only an explicit operator verdict from tutor-svc
 * (reasonCode `tutor_kill_switch` / `tutor_paused`) forces the loop off the
 * model onto the canned floor. Every other reasonCode — including
 * `available: true` and global gate-off reasons like `flag_off` or
 * `evidence_gate` — leaves the embedded loop untouched: those codes govern
 * the tutor-svc agent-session path, not this legacy one.
 *
 * No TUTOR_SVC_URL → self-contained topology → "embedded" with NO probe at
 * all (unchanged default topology). Verdicts are cached in-process for 15s
 * per tutorKey so a chatty learner costs one probe per window, not one per
 * turn; the probe itself gets a 1.5s budget (same as the prepare path).
 */
import { internalSenderSecret } from "@aivo/security/internal-service-token";

export type TutorGovernanceMode = "embedded" | "tutor-killed" | "tutor-paused";

export interface TutorGovernance {
  mode: TutorGovernanceMode;
  /** Operator-readable reason from tutor-svc (present on killed/paused). */
  reason?: string;
  /** TutorAgentProfile version for traceability, when tutor-svc knows one. */
  profileVersion?: string;
}

/** Probe budget — chat latency matters more than governance freshness. */
const PROBE_TIMEOUT_MS = 1_500;
/** In-process verdict cache TTL per tutorKey. */
const CACHE_TTL_MS = 15_000;

const EMBEDDED: TutorGovernance = { mode: "embedded" };

interface CacheEntry {
  at: number;
  value: TutorGovernance;
}

const cache = new Map<string, CacheEntry>();

/** Test seam: drop all cached verdicts (each test starts from a cold cache). */
export function __resetTutorGovernanceCache(): void {
  cache.clear();
}

export interface GovernanceDeps {
  /** Injectable for tests; defaults to global fetch. */
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  /** Injectable clock for cache-TTL tests; defaults to Date.now. */
  now?: () => number;
}

/**
 * Resolve the embedded loop's governance verdict for one tutor. Never throws;
 * never returns anything but "embedded" unless tutor-svc explicitly said the
 * OPERATOR paused or killed this tutor.
 */
export async function resolveTutorGovernance(
  tutorKey: string,
  deps: GovernanceDeps = {},
): Promise<TutorGovernance> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? Date.now;

  // Same resolution rule as lib/services/registry serviceBaseUrl("tutor"):
  // unset/blank TUTOR_SVC_URL means tutor-svc is not part of this topology —
  // the embedded loop is the only engine and there is nothing to probe.
  const base = (env.TUTOR_SVC_URL ?? "").trim().replace(/\/+$/, "") || null;
  if (!base) return { ...EMBEDDED };

  // Same server→service auth as services/lesson-shell/agentic.ts:
  // x-service-token, with the shared dev default outside production. Without
  // a token the probe cannot authenticate — fail open, don't fail chat.
  const token =
    internalSenderSecret("INTERNAL_SERVICE_TOKEN", env);
  if (!token) return { ...EMBEDDED };

  const hit = cache.get(tutorKey);
  if (hit && now() - hit.at < CACHE_TTL_MS) return hit.value;

  const doFetch = deps.fetchImpl ?? fetch;
  let value: TutorGovernance = { ...EMBEDDED };
  try {
    const res = await doFetch(
      `${base}/api/tutor/agent/availability?tutorKey=${encodeURIComponent(tutorKey)}`,
      {
        headers: {
          "x-service-token": token,
          "x-internal-service": "web-bff",
          accept: "application/json",
        },
        signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
      },
    );
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as {
        reasonCode?: unknown;
        reason?: unknown;
        profileVersion?: unknown;
      } | null;
      if (body && typeof body === "object") {
        const reason = typeof body.reason === "string" && body.reason ? body.reason : undefined;
        const profileVersion =
          typeof body.profileVersion === "string" && body.profileVersion
            ? body.profileVersion
            : undefined;
        if (body.reasonCode === "tutor_kill_switch") {
          value = {
            mode: "tutor-killed",
            reason: reason ?? "tutor kill switch engaged by an operator",
            ...(profileVersion ? { profileVersion } : {}),
          };
        } else if (body.reasonCode === "tutor_paused") {
          value = {
            mode: "tutor-paused",
            reason: reason ?? "tutor paused by an operator",
            ...(profileVersion ? { profileVersion } : {}),
          };
        } else {
          // available:true, flag_off, evidence_gate, unknown codes — all of
          // these leave the embedded loop as-is.
          value = { ...EMBEDDED, ...(profileVersion ? { profileVersion } : {}) };
        }
      }
    }
    // Non-2xx falls through with the fail-open "embedded" default.
  } catch {
    // Transport error / timeout — fail open. A probe outage must never take
    // down chat.
  }
  cache.set(tutorKey, { at: now(), value });
  return value;
}
