"use client";

/**
 * useLearnerPresentation: the ONE client seam between "what did the profile
 * read say" and "how does this learner surface present itself" (redesign
 * slice D0).
 *
 * It replaces the read-or-default-to-the-first-support-level pattern that
 * used to sit in every learner client. That fallback answered a missing
 * profile with the LEAST supported rendering, which is exactly backwards: a
 * read that has not landed is not evidence that a learner needs less. This
 * hook resolves through the pure module in @aivo/learner-ui/presentation, so
 * a pending, failed or forbidden read lands on cached_safe or safe_unknown,
 * never on a numeric level and never on "standard".
 *
 * Three behaviours worth knowing before changing anything here:
 *
 * 1. ONE READ PER TREE. LearnerAppShell wraps every learner surface and
 *    publishes its handle on LearnerPresentationContext. A nested caller
 *    (the home) asking for the same learner INHERITS that handle instead of
 *    firing a second getLearner, so the shell chrome and the page content can
 *    no longer disagree about who this learner is.
 *
 * 2. THE ENVELOPE CACHE IS THE DEGRADE PATH. Every successful read persists
 *    the non-clinical envelope (schema version, presentation profile, age
 *    band, timestamp: nothing else, see the package header) under
 *    learnerPresentationCacheKey(learnerId). The next mount feeds it back in,
 *    so a slow or failed read degrades to cached_safe rather than
 *    safe_unknown. Every storage touch is wrapped: server rendering, private
 *    browsing and a full quota all have to be non-events, because a cache
 *    miss must never be the reason a learner cannot open their lesson.
 *
 * 3. RECOVERY IS SILENT AND NEVER MID TASK. A later successful read simply
 *    resolves to "known" and the surface re-renders; there is no banner and
 *    no interruption. The cache is read once per mount (in an effect, so the
 *    hydrated markup matches the server pass), so a mode cannot flip
 *    underneath a learner from storage alone. Surfaces that own a task, the
 *    lesson shell in particular, additionally freeze the mode for the
 *    duration of a step.
 */

import * as React from "react";
import {
  isLearnerPresentationEnvelope,
  learnerPresentationCacheKey,
  resolveLearnerPresentation,
  type LearnerPresentationEnvelope,
  type LearnerPresentationResolution,
} from "@aivo/learner-ui/presentation";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useMediaFlag } from "@/hooks/useMediaFlag";
import { trackLearnerEvent } from "@/lib/learner-analytics";
import type { Learner, Result } from "@/lib/contracts/types";
import {
  ageBandFromGradeBand,
  learnerDensityForMode,
  learnerHomePresentation,
  lessonShellPresentation,
  presentationCatalogueBand,
  type LearnerAgeBand,
  type LearnerHomeDensity,
  type LearnerHomePresentation,
  type LessonShellPresentation,
} from "@/components/home/contract";

/** Register options both resolvers accept (viewport shape, not identity). */
export interface LearnerPresentationOptions {
  narrow?: boolean;
  sideNavCapable?: boolean;
}

export interface LearnerPresentationHandle {
  /** Whose presentation this is. Used to decide whether a nested caller can inherit. */
  learnerId: string;
  resolution: LearnerPresentationResolution;
  /** The age register actually used for composition (the resolver may know none). */
  ageBand: LearnerAgeBand;
  /** Hit targets, motion budget and secondary/tertiary gating for this mode. */
  density: LearnerHomeDensity;
  /** True when the device asks for reduced motion (already folded into density). */
  reduceMotion: boolean;
  /** The underlying profile read, so no surface needs a second getLearner. */
  learner: Result<Learner | undefined>;
  reloadLearner: () => void;
  homePresentation: (options?: LearnerPresentationOptions) => LearnerHomePresentation;
  shellPresentation: (options?: LearnerPresentationOptions) => LessonShellPresentation;
}

/**
 * Published by LearnerAppShell so nested learner surfaces share one read.
 * Exported for the shell and for tests; ordinary callers just use the hook.
 */
export const LearnerPresentationContext =
  React.createContext<LearnerPresentationHandle | null>(null);

/* ------------------------------------------------------------------ */
/* Guarded envelope storage                                            */
/* ------------------------------------------------------------------ */

/**
 * Reads the cached envelope. Returns null for every failure mode there is:
 * no window (server render), storage disabled (private browsing, enterprise
 * policy), a corrupt or older-schema value, or a value that is not an
 * envelope at all. Storage is an optimization, never a dependency.
 */
export function readCachedEnvelope(learnerId: string): LearnerPresentationEnvelope | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage?.getItem(learnerPresentationCacheKey(learnerId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isLearnerPresentationEnvelope(parsed) ? parsed : null;
  } catch {
    // Storage unavailable or the stored value is not JSON. The surface simply
    // resolves without a cache, which is safe_unknown: everything on.
    return null;
  }
}

/** Persists the envelope. A quota or policy throw is swallowed on purpose. */
export function writeCachedEnvelope(
  learnerId: string,
  envelope: LearnerPresentationEnvelope,
): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage?.setItem(
      learnerPresentationCacheKey(learnerId),
      JSON.stringify(envelope),
    );
  } catch {
    // Quota exceeded, storage disabled, or a serialization failure. The next
    // read simply finds no cache. Never surface this to the learner.
  }
}

/* ------------------------------------------------------------------ */
/* Read failure vocabulary                                             */
/* ------------------------------------------------------------------ */

/**
 * Transport error code to the closed analytics reason vocabulary. Anything
 * unmapped is "unknown" rather than an invented cause.
 */
export function readFailureReason(code: string | undefined): string {
  switch (code) {
    case "NETWORK":
      return "network";
    case "SVC_401":
      return "unauthorized";
    case "SVC_403":
      return "forbidden";
    case "SVC_404":
      return "not_found";
    case "BAD_ENVELOPE":
      return "parse";
    case "SERVICE_UNCONFIGURED":
    case "SERVICE_UNREACHABLE":
      return "unavailable";
    default:
      if (typeof code === "string" && /^SVC_5\d\d$/.test(code)) return "server";
      return "unknown";
  }
}

/**
 * The two authoritative "this profile is not yours to see" answers. Anything
 * else is a transient failure and keeps its cached presentation; these two do
 * not, because the server has stated a fact about access rather than failed.
 */
export function unavailableReasonFor(
  read: Result<Learner | undefined>,
): "forbidden" | "not_found" | null {
  if (read.status !== "error") return null;
  if (read.error?.code === "SVC_403") return "forbidden";
  if (read.error?.code === "SVC_404") return "not_found";
  return null;
}

/* ------------------------------------------------------------------ */
/* The hook                                                            */
/* ------------------------------------------------------------------ */

const NEVER_RESOLVES_LOADING: Result<Learner | undefined> = { status: "loading" };

/**
 * Resolve this learner's presentation.
 *
 * Callers inside LearnerAppShell inherit the shell's handle for the same
 * learner and issue no read of their own; callers outside it (a standalone
 * render, a test) own the read.
 */
export function useLearnerPresentation(learnerId: string): LearnerPresentationHandle {
  const inherited = React.useContext(LearnerPresentationContext);
  const owns = inherited === null || inherited.learnerId !== learnerId;

  const read = useResult<Learner | undefined>(
    () => (owns ? api.getLearner(learnerId) : Promise.resolve(NEVER_RESOLVES_LOADING)),
    [learnerId, owns],
  );

  // Read once per mount, in an effect: the server pass has no storage, so
  // seeding this synchronously would make the hydrated markup disagree with
  // the server markup on every device that has a cache.
  const [cached, setCached] = React.useState<LearnerPresentationEnvelope | null>(null);
  React.useEffect(() => {
    if (!owns) return;
    setCached(readCachedEnvelope(learnerId));
  }, [learnerId, owns]);

  const reduceMotion = useMediaFlag("(prefers-reduced-motion: reduce)", false);

  const readState: "loading" | "error" | "success" =
    read.status === "success" ? "success" : read.status === "error" ? "error" : "loading";
  // The look follows age, content follows grade: a learner with a date of
  // birth on file presents in their age band (presentationCatalogueBand);
  // without one, in their grade band's register, as before.
  const gradeBand = read.status === "success" ? presentationCatalogueBand(read.data) : null;
  const functioningLevel = read.status === "success" ? (read.data?.functioningLevel ?? null) : null;
  const unavailableReason = unavailableReasonFor(read);

  const resolution = React.useMemo(
    () =>
      resolveLearnerPresentation({
        readState,
        functioningLevel,
        gradeBand,
        cached,
        unavailableReason,
      }),
    [readState, functioningLevel, gradeBand, cached, unavailableReason],
  );

  // Persist on every successful read. resolveLearnerPresentation only hands
  // back an envelope worth writing when it actually knows a profile AND a
  // band, so this never stores a guess.
  const envelopeJson = resolution.state === "known" && resolution.envelope
    ? JSON.stringify(resolution.envelope)
    : null;
  React.useEffect(() => {
    if (!owns || envelopeJson === null) return;
    try {
      writeCachedEnvelope(learnerId, JSON.parse(envelopeJson) as LearnerPresentationEnvelope);
    } catch {
      // Unreachable in practice: the string came from JSON.stringify above.
    }
  }, [owns, learnerId, envelopeJson]);

  /* -------- telemetry: only the instance that owns the read reports -------- */

  const lastState = React.useRef<LearnerPresentationResolution["state"] | null>(null);
  const failureReported = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!owns) return;
    // The very first frame is always "read in flight". Reporting it would
    // count every page load as a safe_unknown incident.
    if (readState === "loading" && lastState.current === null) return;
    const previous = lastState.current;
    if (previous === resolution.state) return;
    lastState.current = resolution.state;
    trackLearnerEvent("profile_resolution", {
      state: resolution.state,
      mode: resolution.mode,
      band: resolution.ageBand ?? ageBandFromGradeBand(null),
    });
    if (resolution.state === "safe_unknown" || resolution.state === "unavailable") {
      trackLearnerEvent("safe_unknown_entered", { state: resolution.state, mode: resolution.mode });
    } else if (
      resolution.state === "known" &&
      (previous === "safe_unknown" || previous === "unavailable" || previous === "cached_safe")
    ) {
      trackLearnerEvent("safe_unknown_recovered", { state: previous, mode: resolution.mode });
    }
  }, [owns, readState, resolution.state, resolution.mode, resolution.ageBand]);

  const errorCode = read.status === "error" ? read.error?.code : undefined;
  React.useEffect(() => {
    if (!owns || errorCode === undefined) return;
    if (failureReported.current === errorCode) return;
    failureReported.current = errorCode;
    trackLearnerEvent("profile_read_failed", { reason: readFailureReason(errorCode) });
  }, [owns, errorCode]);

  const ageBand = resolution.ageBand ?? ageBandFromGradeBand(gradeBand);
  const density = React.useMemo(
    () => learnerDensityForMode(resolution.mode, reduceMotion),
    [resolution.mode, reduceMotion],
  );

  const reload = read.reload;
  const own = React.useMemo<LearnerPresentationHandle>(
    () => ({
      learnerId,
      resolution,
      ageBand,
      density,
      reduceMotion,
      learner: { status: read.status, data: read.data, error: read.error },
      reloadLearner: reload,
      homePresentation: (options) => learnerHomePresentation(resolution.mode, ageBand, options),
      shellPresentation: (options) => lessonShellPresentation(resolution.mode, ageBand, options),
    }),
    [learnerId, resolution, ageBand, density, reduceMotion, read.status, read.data, read.error, reload],
  );

  return owns ? own : inherited;
}
