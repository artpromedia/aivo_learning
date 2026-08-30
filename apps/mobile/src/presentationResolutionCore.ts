/**
 * Pure core of the mobile learner-presentation resolution (redesign slice D0).
 *
 * Everything here is ALIAS-FREE on purpose (the one import is a relative path
 * into the same pure module the "@aivo/learner-ui/presentation" babel alias
 * points at), so this file runs under `node --experimental-strip-types --test`
 * exactly like productAnalyticsCore.ts. The React hook that binds these
 * functions to SecureStore and the learner analytics transport lives in
 * ./presentationResolution.tsx-land (presentationResolution.ts).
 *
 * The two invariants this core exists to uphold:
 *
 *   1. A FAILED OR SLOW PROFILE READ NEVER RESOLVES TO THE LEAST SUPPORTED
 *      PRESENTATION. It degrades to the cached envelope (cached_safe) and
 *      then to safe_unknown. There is no branch that answers "standard"
 *      because evidence was missing.
 *   2. STORAGE IO NEVER BREAKS A SCREEN. Every read and write of the cached
 *      envelope is guarded: a throwing store, a corrupt value or a foreign
 *      schema all degrade to "no cache", which resolves to safe_unknown.
 */
import {
  isLearnerPresentationEnvelope,
  learnerPresentationCacheKey,
  resolveLearnerPresentation,
  type LearnerPresentationEnvelope,
  type LearnerPresentationResolution,
} from "../../../packages/learner-ui/src/presentation/safeUnknown.ts";

export type {
  LearnerPresentationEnvelope,
  LearnerPresentationResolution,
} from "../../../packages/learner-ui/src/presentation/safeUnknown.ts";

/**
 * Structural mirror of the shared KeyValueStore interface
 * (apps/web/src/lib/offline/storage.ts), declared locally so this pure module
 * stays alias-free for the node test runner. secureKeyValueStore satisfies it.
 */
export interface PresentationEnvelopeStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * The shape of a learner read as useData/useResult expose it. `data` and
 * `error` are optional because the Result union only carries each on its own
 * branch; extra fields (reload, names, avatar) are ignored structurally.
 */
export interface LearnerPresentationReadLike {
  status: "loading" | "error" | "success";
  data?: { functioningLevel?: number | null; gradeBand?: string | null } | null;
  error?: { code?: string | null } | null;
}

/** Only the five known levels count as evidence; anything else is unknown. */
function usableLevel(value: unknown): 1 | 2 | 3 | 4 | 5 | null {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5 ? value : null;
}

/**
 * 403/404 from the profile read are authoritative answers, not transport
 * noise: they resolve to "unavailable" (renders like safe_unknown plus the
 * adult-help affordance) and deliberately ignore the cache.
 */
export function presentationUnavailableReason(
  read: LearnerPresentationReadLike,
): "forbidden" | "not_found" | null {
  if (read.status !== "error") return null;
  const code = (read.error?.code ?? "").toUpperCase();
  if (code.includes("403") || code.includes("FORBIDDEN")) return "forbidden";
  if (code.includes("404") || code.includes("NOT_FOUND")) return "not_found";
  return null;
}

/**
 * Closed failure-reason code for the analytics plane. Every value here is a
 * member of LEARNER_REASON_CODES in @/lib/learner-analytics; never widen this
 * without updating that closed set first (deploy order rule).
 */
export function presentationReadFailureReason(
  read: LearnerPresentationReadLike,
): "forbidden" | "not_found" | "unauthorized" | "network" | "timeout" | "server" | "unknown" {
  if (read.status !== "error") return "unknown";
  const code = (read.error?.code ?? "").toUpperCase();
  if (code.includes("403") || code.includes("FORBIDDEN")) return "forbidden";
  if (code.includes("404") || code.includes("NOT_FOUND")) return "not_found";
  if (code.includes("401") || code.includes("UNAUTHORIZED")) return "unauthorized";
  if (code.includes("UNREACHABLE") || code.includes("NETWORK")) return "network";
  if (code.includes("TIMEOUT")) return "timeout";
  if (code.includes("UNCONFIGURED") || code.includes("SVC_5") || code.includes("5XX")) {
    return "server";
  }
  return "unknown";
}

/**
 * Resolve a learner read (plus the device-cached envelope) into the shared
 * presentation resolution. Pure passthrough to resolveLearnerPresentation:
 * success with a recognized level wins; 403/404 resolve unavailable; a fresh
 * cached envelope resolves cached_safe; everything else is safe_unknown.
 */
export function resolvePresentationRead(
  read: LearnerPresentationReadLike,
  cached: LearnerPresentationEnvelope | null,
  nowMs: number = Date.now(),
): LearnerPresentationResolution {
  return resolveLearnerPresentation({
    readState: read.status,
    functioningLevel: read.status === "success" ? usableLevel(read.data?.functioningLevel) : null,
    gradeBand: read.data?.gradeBand ?? null,
    cached,
    unavailableReason: presentationUnavailableReason(read),
    nowMs,
  });
}

/**
 * Read the cached envelope back from device storage. GUARDED: a throwing
 * store, non-string value, corrupt JSON or foreign shape all return null.
 * Freshness is judged later by the resolver, not here.
 */
export async function loadStoredEnvelope(
  store: PresentationEnvelopeStore,
  learnerId: string,
): Promise<LearnerPresentationEnvelope | null> {
  try {
    const raw = await store.getItem(learnerPresentationCacheKey(learnerId));
    if (typeof raw !== "string" || raw.length === 0) return null;
    const parsed: unknown = JSON.parse(raw);
    return isLearnerPresentationEnvelope(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Persist the envelope after a successful read. GUARDED: returns false on any
 * storage failure instead of throwing. The envelope is a four-field JSON
 * object (schemaVersion, profile, ageBand, cachedAt), well under the ~2KB
 * SecureStore value cap, and carries NO clinical data by construction.
 */
export async function persistEnvelope(
  store: PresentationEnvelopeStore,
  learnerId: string,
  envelope: LearnerPresentationEnvelope,
): Promise<boolean> {
  try {
    await store.setItem(learnerPresentationCacheKey(learnerId), JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Telemetry planning (pure; the hook feeds trackLearnerEvent)         */
/* ------------------------------------------------------------------ */

/**
 * The four D0 event names. Each is a member of the closed LEARNER_EVENT_NAMES
 * vocabulary in @/lib/learner-analytics; props use only closed keys/values
 * (state, mode, reason). No learner id ever rides in a payload: the server
 * attaches identity from the authenticated session.
 */
export interface PresentationTelemetryEvent {
  name: "profile_resolution" | "profile_read_failed" | "safe_unknown_entered" | "safe_unknown_recovered";
  props: Record<string, string | number>;
}

export interface PresentationTelemetryState {
  /** `${state}|${mode}` of the last reported resolution. */
  signature: string;
  /** True from safe_unknown entry until a KNOWN resolution recovers it. */
  safeUnknownActive: boolean;
  /** True once the current failure episode has been reported (reset on success). */
  reportedFailure: boolean;
}

/**
 * Decide which events a settled resolution should emit, given what was
 * already reported. Pure and deduplicating:
 *   - nothing is emitted while the read is still loading (a loading flash is
 *     not "entering" safe_unknown);
 *   - profile_resolution fires once per distinct state|mode;
 *   - profile_read_failed fires once per failure episode;
 *   - safe_unknown_entered fires on the transition INTO mode safe_unknown;
 *   - safe_unknown_recovered fires only when a KNOWN profile ends a
 *     safe_unknown episode (cached_safe is not a recovery: identity integrity
 *     is still unconfirmed).
 */
export function planPresentationTelemetry(
  prev: PresentationTelemetryState | null,
  read: LearnerPresentationReadLike,
  resolution: LearnerPresentationResolution,
): { events: PresentationTelemetryEvent[]; next: PresentationTelemetryState | null } {
  if (read.status === "loading") return { events: [], next: prev };
  const events: PresentationTelemetryEvent[] = [];
  const failed = read.status === "error";
  const signature = `${resolution.state}|${resolution.mode}`;

  if (failed && !prev?.reportedFailure) {
    events.push({ name: "profile_read_failed", props: { reason: presentationReadFailureReason(read) } });
  }
  if (!prev || prev.signature !== signature) {
    events.push({ name: "profile_resolution", props: { state: resolution.state, mode: resolution.mode } });
  }
  const safeNow = resolution.mode === "safe_unknown";
  if (safeNow && !prev?.safeUnknownActive) {
    events.push({
      name: "safe_unknown_entered",
      props: { reason: failed ? "profile_read_failed" : "unknown" },
    });
  }
  if (!safeNow && prev?.safeUnknownActive && resolution.state === "known") {
    events.push({ name: "safe_unknown_recovered", props: { mode: resolution.mode } });
  }
  return {
    events,
    next: {
      signature,
      safeUnknownActive: safeNow || (Boolean(prev?.safeUnknownActive) && resolution.state !== "known"),
      reportedFailure: failed,
    },
  };
}
