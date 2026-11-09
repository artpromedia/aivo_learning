/**
 * useLearnerPresentationResolution · the ONE mobile seam between a learner
 * profile read and the presentation a surface may render (redesign slice D0).
 *
 * Feeds the shared pure resolver (@aivo/learner-ui/presentation) with the
 * read state plus a SecureStore-cached presentation envelope, so:
 *
 *   read succeeded            -> known (the real profile; envelope persisted)
 *   read loading or failed    -> cached_safe (fresh envelope from the last
 *                                successful read on this device)
 *   no usable cache           -> safe_unknown (the MOST supported rendering)
 *   authoritative 403/404     -> unavailable (renders like safe_unknown)
 *
 * There is no path back to the old `: 1` standard fallback: missing evidence
 * never yields the least supported presentation.
 *
 * Storage rules: the envelope is the ONLY thing cached (schemaVersion,
 * profile, ageBand, cachedAt; no functioning level number, no clinical data),
 * it is tiny (well under the ~2KB SecureStore cap), and every read/write is
 * guarded in the core so a throwing store can never break a screen.
 *
 * Telemetry: emits profile_resolution / profile_read_failed /
 * safe_unknown_entered / safe_unknown_recovered through the learner-safe
 * analytics plane (configured once in App.tsx's learner shell; inert until
 * then). Payloads carry only closed-vocabulary props; identity is attached
 * server-side from the session, never by the client.
 */
import * as React from "react";
import type { LearnerPresentationEnvelope, LearnerPresentationResolution } from "@aivo/learner-ui/presentation";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import {
  loadStoredEnvelope,
  persistEnvelope,
  planPresentationTelemetry,
  resolvePresentationRead,
  type LearnerPresentationReadLike,
  type PresentationTelemetryState,
} from "./presentationResolutionCore";

export type { LearnerPresentationReadLike } from "./presentationResolutionCore";

/**
 * Module-level memory of the per-learner envelope: instant cached_safe on
 * remounts (every navigation remounts a screen) without re-reading storage,
 * and one storage read per learner per app run. `checked` marks that storage
 * was consulted, so "no envelope" is remembered too.
 */
const envelopeMemory = new Map<
  string,
  { checked: boolean; envelope: LearnerPresentationEnvelope | null }
>();

/**
 * Module-level telemetry dedupe shared by every hook instance: the shell and
 * a screen resolving the same learner report each transition once, not once
 * per mounted surface.
 */
const telemetryMemory = new Map<string, PresentationTelemetryState | null>();

/** Test hook: clears the per-learner memory between cases. */
export function _resetPresentationResolutionState(): void {
  envelopeMemory.clear();
  telemetryMemory.clear();
}

const NO_CACHE = { checked: true, envelope: null } as const;

export function useLearnerPresentationResolution(
  learnerId: string | null | undefined,
  learner: LearnerPresentationReadLike,
): LearnerPresentationResolution {
  const key = learnerId ?? null;
  const [, bump] = React.useReducer((n: number) => n + 1, 0);
  // Without a learner id there is no cache key: resolve from the read alone
  // (which still degrades to safe_unknown, never standard).
  const entry = key ? envelopeMemory.get(key) ?? { checked: false, envelope: null } : NO_CACHE;

  // Hydrate the envelope from SecureStore once per learner per app run.
  // loadStoredEnvelope is fully guarded: a throwing store resolves to null.
  React.useEffect(() => {
    if (!key || envelopeMemory.get(key)?.checked) return;
    let alive = true;
    void loadStoredEnvelope(secureKeyValueStore, key).then((envelope) => {
      envelopeMemory.set(key, { checked: true, envelope });
      if (alive) bump();
    });
    return () => {
      alive = false;
    };
  }, [key]);

  const resolution = React.useMemo(
    () => resolvePresentationRead(learner, entry.envelope),
    // learner.data / learner.error are stable per fetch result, so this
    // recomputes once per settled read (plus once when the cache hydrates).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [learner.status, learner.data, learner.error, entry.envelope, key],
  );
  const resolutionRef = React.useRef(resolution);
  resolutionRef.current = resolution;

  // Persist the envelope on EVERY successful read (refreshes the 30-day
  // freshness window) and feed it straight back into memory so a later failed
  // or slow read on any surface degrades to cached_safe instantly. Guarded:
  // a failed write only means the next cold start has no cache.
  React.useEffect(() => {
    if (!key) return;
    const current = resolutionRef.current;
    if (current.state !== "known" || !current.envelope) return;
    envelopeMemory.set(key, { checked: true, envelope: current.envelope });
    void persistEnvelope(secureKeyValueStore, key, current.envelope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, learner.status, learner.data]);

  // Telemetry: only after the cache has been consulted (so the one-frame
  // safe_unknown flash before hydration never reports as an entry), and only
  // for settled reads (the planner ignores "loading"). Never throws.
  const hydrated = entry.checked;
  React.useEffect(() => {
    if (!hydrated) return;
    try {
      const memoryKey = key ?? "";
      const { events, next } = planPresentationTelemetry(
        telemetryMemory.get(memoryKey) ?? null,
        learner,
        resolution,
      );
      telemetryMemory.set(memoryKey, next);
      for (const event of events) trackLearnerEvent(event.name, event.props);
    } catch {
      /* telemetry must never break a learner surface */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, key, resolution]);

  return resolution;
}
