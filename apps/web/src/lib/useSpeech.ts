"use client";

import * as React from "react";
import {
  getSpeechCapturePolicyForContext,
  type SpeechCaptureContext,
  type SpeechCapturePolicy,
} from "@/lib/api/speech-capture-policy";
import { captureEligibility } from "@/lib/speech-capture-policy";
import {
  DEFAULT_SPEECH_RATE,
  clampSpeechRate,
  getDefaultSpeechRate,
  setDefaultSpeechRate,
} from "@/lib/speechRate";

export {
  DEFAULT_SPEECH_RATE,
  clampSpeechRate,
  getDefaultSpeechRate,
  setDefaultSpeechRate,
};

/**
 * Text-to-speech via the Web Speech API (window.speechSynthesis). Real, on-device speech with
 * no backend; gracefully reports `supported: false` where the API is missing (e.g. some
 * embedded webviews) so callers can fall back.
 */
export function useSpeech(defaults?: { rate?: number }) {
  const [speaking, setSpeaking] = React.useState(false);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;
  const hookRate = defaults?.rate;

  const cancel = React.useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [supported]);

  const speak = React.useCallback(
    (text: string, opts?: { rate?: number; pitch?: number; lang?: string }) => {
      if (!supported || !text) return false;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = clampSpeechRate(opts?.rate ?? hookRate ?? getDefaultSpeechRate());
      u.pitch = opts?.pitch ?? 1;
      if (opts?.lang) u.lang = opts.lang;
      u.onstart = () => setSpeaking(true);
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
      return true;
    },
    [supported, hookRate],
  );

  React.useEffect(() => () => { if (supported) window.speechSynthesis?.cancel(); }, [supported]);

  return { speak, cancel, speaking, supported };
}

/**
 * The SpeechRecognition `error` codes we distinguish, normalised. Anything the
 * browser reports that is not in this list collapses to `"other"` — we never
 * invent a cause we did not observe.
 *
 * `not-allowed` / `service-not-allowed` are the ONLY codes that mean "the
 * microphone permission was refused". They are what the mic-denied UI is
 * allowed to key off: a real denial reported by the browser, never a flag.
 */
export type SpeechRecognitionErrorKind =
  | "not-allowed"
  | "service-not-allowed"
  | "no-speech"
  | "audio-capture"
  | "aborted"
  | "network"
  | "language-not-supported"
  | "other";

const KNOWN_ERROR_KINDS = new Set<string>([
  "not-allowed",
  "service-not-allowed",
  "no-speech",
  "audio-capture",
  "aborted",
  "network",
  "language-not-supported",
]);

function normalizeError(code: unknown): SpeechRecognitionErrorKind {
  return typeof code === "string" && KNOWN_ERROR_KINDS.has(code)
    ? (code as SpeechRecognitionErrorKind)
    : "other";
}

/** The SpeechRecognitionErrorEvent shape we actually read (structurally typed — jsdom has none). */
type RecognitionErrorEvent = { error?: unknown };

type RecognitionCtor = new () => {
  lang: string; interimResults: boolean; continuous: boolean;
  start: () => void; stop: () => void; abort?: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: ((e?: RecognitionErrorEvent) => void) | null;
  onstart?: (() => void) | null;
};

/**
 * Speech-to-text via the Web Speech API (SpeechRecognition). Used for the learner voice/mic
 * input. `supported: false` where unavailable so the UI can hide/disable the mic.
 *
 * The hook USED to swallow `onerror` (`rec.onerror = () => setListening(false)`),
 * which made a refused microphone permission indistinguishable from a normal
 * stop: the UI could only say "not listening any more" and had no truthful way
 * to say WHY. `error` now carries the browser's own reason, so callers can tell
 * a real permission denial apart from "I heard nothing" apart from everything
 * else — and so no UI ever has to guess (or fake) a permission state.
 *
 * Return shape is additive: `start`, `stop`, `listening`, `supported` are
 * unchanged for existing callers.
 */
export type SpeechCaptureState =
  | "idle"
  | "requesting_permission"
  | "listening"
  | "finishing"
  | "cancelled"
  | "failed";

export interface SpeechRecognitionOptions {
  sessionId?: string | null;
  turnId?: string | null;
  captureContext?: SpeechCaptureContext;
  captureEnabled?: boolean;
  locale?: string;
}

interface ActiveRecognition {
  id: number;
  responseLanguage: string;
  contextKey: string;
  recognition: InstanceType<RecognitionCtor>;
  transcript: string;
  finishing: boolean;
}

function serializeSpeechCaptureContext(context: SpeechCaptureContext | null): string {
  if (!context) return "";
  if (context.kind === "lesson") {
    return JSON.stringify(["lesson", context.sessionId, context.turnId]);
  }
  if (context.kind === "homework") {
    return JSON.stringify(["homework", context.homeworkSessionId, context.problemIndex]);
  }
  return JSON.stringify(["homework_intake"]);
}

export function useSpeechRecognition(
  onTranscript: (text: string) => void,
  optionsOrLegacyLocale: SpeechRecognitionOptions | string = {},
) {
  const options = typeof optionsOrLegacyLocale === "string" ? {} : optionsOrLegacyLocale;
  const localeHint = typeof optionsOrLegacyLocale === "string" ? optionsOrLegacyLocale : options.locale ?? null;
  const sessionId = options.sessionId ?? null;
  const turnId = options.turnId ?? null;
  const captureEnabled = options.captureEnabled === true;
  const captureContextKind = options.captureContext?.kind ?? null;
  const explicitSessionId =
    options.captureContext?.kind === "lesson" ? options.captureContext.sessionId : null;
  const explicitTurnId =
    options.captureContext?.kind === "lesson" ? options.captureContext.turnId : null;
  const homeworkSessionId =
    options.captureContext?.kind === "homework" ? options.captureContext.homeworkSessionId : null;
  const problemIndex =
    options.captureContext?.kind === "homework" ? options.captureContext.problemIndex : null;
  const effectiveContext = React.useMemo<SpeechCaptureContext | null>(() => {
    if (
      captureContextKind === "lesson" &&
      explicitSessionId !== null &&
      explicitTurnId !== null
    ) {
      return { kind: "lesson", sessionId: explicitSessionId, turnId: explicitTurnId };
    }
    if (
      captureContextKind === "homework" &&
      homeworkSessionId !== null &&
      problemIndex !== null
    ) {
      return { kind: "homework", homeworkSessionId, problemIndex };
    }
    if (captureContextKind === "homework_intake") return { kind: "homework_intake" };
    if (!captureContextKind && sessionId && turnId) {
      return { kind: "lesson", sessionId, turnId };
    }
    return null;
  }, [
    captureContextKind,
    explicitSessionId,
    explicitTurnId,
    homeworkSessionId,
    problemIndex,
    sessionId,
    turnId,
  ]);
  const serializedContext = serializeSpeechCaptureContext(effectiveContext);
  const policyRequestKey = `${serializedContext}:${captureEnabled}:${localeHint ?? ""}`;
  const [listening, setListening] = React.useState(false);
  const [captureState, setCaptureState] = React.useState<SpeechCaptureState>("idle");
  const [permission, setPermission] = React.useState<"unknown" | "granted" | "denied">("unknown");
  const [policyState, setPolicyState] = React.useState<{ key: string; policy: SpeechCapturePolicy | null } | null>(null);
  const policy = policyState?.key === policyRequestKey ? policyState.policy : null;
  const [error, setError] = React.useState<SpeechRecognitionErrorKind | null>(null);
  const activeRef = React.useRef<ActiveRecognition | null>(null);
  const generationRef = React.useRef(0);
  /** Generation of a start() still waiting for the server's policy re-check. */
  const pendingStartRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);
  const cbRef = React.useRef(onTranscript);
  cbRef.current = onTranscript;

  const Ctor: RecognitionCtor | undefined =
    typeof window !== "undefined"
      ? ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
         (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition)
      : undefined;
  const supported = !!Ctor;

  React.useEffect(() => {
    if (!captureEnabled || !effectiveContext) {
      setPolicyState(null);
      return;
    }
    const controller = new AbortController();
    setPolicyState(null);
    void getSpeechCapturePolicyForContext(effectiveContext, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPolicyState({ key: policyRequestKey, policy: result });
    });
    return () => controller.abort();
  }, [captureEnabled, effectiveContext, localeHint, policyRequestKey]);

  const contextKey = `${serializedContext}:${policy?.allowed === true}:${policy?.responseLanguage ?? ""}:${captureEnabled}:${localeHint ?? ""}`;
  const contextKeyRef = React.useRef(contextKey);
  contextKeyRef.current = contextKey;
  React.useEffect(() => {
    if (pendingStartRef.current !== null) {
      // A start still waiting on its policy re-check belongs to the old context.
      pendingStartRef.current = null;
      generationRef.current += 1;
      setCaptureState("cancelled");
    }
    const active = activeRef.current;
    if (active && active.contextKey !== contextKey) {
      activeRef.current = null;
      generationRef.current += 1;
      active.recognition.onresult = null;
      active.recognition.onerror = null;
      active.recognition.onend = null;
      active.recognition.onstart = null;
      try {
        active.recognition.abort?.();
      } catch {}
      setListening(false);
      setCaptureState("cancelled");
    }
  }, [contextKey]);

  const eligibility = captureEligibility({
    organizationEnabled: captureEnabled,
    purposeConsented: captureEnabled,
    sessionEligible: policy?.allowed === true,
    apiSupported: supported,
    permission,
    responseLanguage: policy?.responseLanguage ?? null,
  });

  const cancel = React.useCallback((showCancelled = true) => {
    const hadPendingStart = pendingStartRef.current !== null;
    if (hadPendingStart) {
      pendingStartRef.current = null;
      generationRef.current += 1;
    }
    const active = activeRef.current;
    if (active) {
      activeRef.current = null;
      generationRef.current += 1;
      active.recognition.onresult = null;
      active.recognition.onerror = null;
      active.recognition.onend = null;
      active.recognition.onstart = null;
      try {
        active.recognition.abort?.();
      } catch {}
    }
    if (mountedRef.current) {
      setListening(false);
      if (showCancelled) setCaptureState("cancelled");
      else if (hadPendingStart) setCaptureState("idle");
    }
  }, []);

  const finish = React.useCallback(() => {
    const active = activeRef.current;
    if (!active || active.contextKey !== contextKey) return false;
    active.finishing = true;
    setCaptureState("finishing");
    try {
      active.recognition.stop();
    } catch {
      cancel();
      return false;
    }
    return true;
  }, [cancel, contextKey]);

  /**
   * Starting capture re-asks the server for the policy immediately before
   * `rec.start()`. The cached policy only decides whether the mic is offered;
   * it is never trusted as consent, because a guardian can withdraw consent
   * mid-lesson and the cached value would otherwise keep authorising capture.
   */
  const start = React.useCallback(async (): Promise<boolean> => {
    if (
      !Ctor ||
      activeRef.current ||
      pendingStartRef.current !== null ||
      !effectiveContext ||
      !policy?.allowed ||
      !policy.responseLanguage ||
      !(eligibility.mayStart || eligibility.mayRequestPermission)
    ) {
      return false;
    }
    const generation = ++generationRef.current;
    pendingStartRef.current = generation;
    setError(null);
    setCaptureState("requesting_permission");
    const fresh = await getSpeechCapturePolicyForContext(effectiveContext);
    const stillCurrent =
      pendingStartRef.current === generation &&
      generationRef.current === generation &&
      mountedRef.current &&
      contextKeyRef.current === contextKey;
    if (pendingStartRef.current === generation) pendingStartRef.current = null;
    if (!stillCurrent) return false;
    if (!fresh) {
      // The current policy could not be confirmed: fail closed, keep the cached
      // policy so the learner can retry once the server is reachable again.
      setError("other");
      setListening(false);
      setCaptureState("failed");
      return false;
    }
    if (!fresh.allowed || !fresh.responseLanguage || fresh.responseLanguage !== policy.responseLanguage) {
      // Consent was withdrawn (or the capture language moved): adopt the
      // server's answer so the mic stops being offered, and never start.
      setPolicyState({ key: policyRequestKey, policy: fresh });
      setListening(false);
      setCaptureState("idle");
      return false;
    }
    const rec = new Ctor();
    rec.lang = fresh.responseLanguage;
    rec.interimResults = false;
    rec.continuous = false;
    const active: ActiveRecognition = {
      id: generation,
      responseLanguage: fresh.responseLanguage,
      contextKey,
      recognition: rec,
      transcript: "",
      finishing: false,
    };
    activeRef.current = active;
    setCaptureState(permission === "unknown" ? "requesting_permission" : "listening");
    rec.onstart = () => {
      if (activeRef.current?.id !== generation || active.contextKey !== contextKeyRef.current) return;
      setPermission("granted");
      setCaptureState("listening");
      setListening(false);
      setListening(true);
    };
    rec.onresult = (event) => {
      if (activeRef.current?.id !== generation || active.contextKey !== contextKeyRef.current) return;
      active.transcript = Array.from({ length: event.results.length }, (_, index) =>
        event.results[index]?.[0]?.transcript ?? "",
      ).join(" ").trim();
    };
    rec.onerror = (event) => {
      if (activeRef.current?.id !== generation || active.contextKey !== contextKeyRef.current) return;
      const kind = normalizeError(event?.error);
      if (kind === "not-allowed" || kind === "service-not-allowed") setPermission("denied");
      setError(kind);
      activeRef.current = null;
      generationRef.current += 1;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      try {
        rec.abort?.();
      } catch {}
      setListening(false);
      setCaptureState("failed");
    };
    rec.onend = () => {
      if (activeRef.current?.id !== generation || active.contextKey !== contextKeyRef.current) return;
      activeRef.current = null;
      generationRef.current += 1;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      setListening(false);
      setCaptureState("idle");
      if (active.transcript) cbRef.current(active.transcript);
    };
    try {
      rec.start();
    } catch {
      activeRef.current = null;
      generationRef.current += 1;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      rec.onstart = null;
      setError("other");
      setListening(false);
      setCaptureState("failed");
      return false;
    }
    return true;
  }, [Ctor, contextKey, effectiveContext, eligibility.mayRequestPermission, eligibility.mayStart, permission, policy, policyRequestKey]);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      pendingStartRef.current = null;
      generationRef.current += 1;
      const active = activeRef.current;
      if (!active) return;
      activeRef.current = null;
      generationRef.current += 1;
      active.recognition.onresult = null;
      active.recognition.onerror = null;
      active.recognition.onend = null;
      active.recognition.onstart = null;
      try {
        active.recognition.abort?.();
      } catch {}
    };
  }, []);

  /** The microphone permission was refused — the only honest trigger for a mic-denied UI. */
  const permissionDenied = error === "not-allowed" || error === "service-not-allowed";
  /** The mic worked; nothing was said. Not a failure, and never a denial. */
  const noSpeechHeard = error === "no-speech";

  return {
    start,
    finish,
    stop: finish,
    cancel,
    listening,
    supported,
    error,
    permissionDenied,
    noSpeechHeard,
    captureState,
    eligible: eligibility.productEligible && (eligibility.mayStart || eligibility.mayRequestPermission),
    policy,
  };
}
