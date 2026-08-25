"use client";

import * as React from "react";

/**
 * Text-to-speech via the Web Speech API (window.speechSynthesis). Real, on-device speech with
 * no backend; gracefully reports `supported: false` where the API is missing (e.g. some
 * embedded webviews) so callers can fall back.
 */
export function useSpeech() {
  const [speaking, setSpeaking] = React.useState(false);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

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
      u.rate = opts?.rate ?? 0.92; // a touch slower ΓÇö calmer for younger learners
      u.pitch = opts?.pitch ?? 1;
      if (opts?.lang) u.lang = opts.lang;
      u.onstart = () => setSpeaking(true);
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
      return true;
    },
    [supported],
  );

  React.useEffect(() => () => { if (supported) window.speechSynthesis.cancel(); }, [supported]);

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
  start: () => void; stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: ((e?: RecognitionErrorEvent) => void) | null;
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
export function useSpeechRecognition(onTranscript: (text: string) => void, lang = "en-US") {
  const [listening, setListening] = React.useState(false);
  const [error, setError] = React.useState<SpeechRecognitionErrorKind | null>(null);
  const recRef = React.useRef<InstanceType<RecognitionCtor> | null>(null);
  const cbRef = React.useRef(onTranscript);
  cbRef.current = onTranscript;

  const Ctor: RecognitionCtor | undefined =
    typeof window !== "undefined"
      ? ((window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }).SpeechRecognition ??
         (window as unknown as { webkitSpeechRecognition?: RecognitionCtor }).webkitSpeechRecognition)
      : undefined;
  const supported = !!Ctor;

  const stop = React.useCallback(() => { recRef.current?.stop(); }, []);

  const start = React.useCallback(() => {
    if (!Ctor) return false;
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const text = Array.from({ length: e.results.length }, (_, i) => e.results[i][0].transcript).join(" ");
      cbRef.current(text);
    };
    // `onend` fires after `onerror` too — it must NOT clear the reason we just
    // learned, or the denial would vanish before the UI could render it.
    rec.onend = () => setListening(false);
    rec.onerror = (e) => {
      setError(normalizeError(e?.error));
      setListening(false);
    };
    recRef.current = rec;
    // A fresh attempt clears the previous reason — otherwise a stale "denied"
    // would outlive a permission the grown-up has since granted.
    setError(null);
    setListening(true);
    try {
      rec.start();
    } catch {
      // start() throws synchronously (InvalidStateError, or a hard platform
      // refusal) — nothing is listening, so never leave the UI saying it is.
      setError("other");
      setListening(false);
      return false;
    }
    return true;
  }, [Ctor, lang]);

  React.useEffect(() => () => recRef.current?.stop(), []);

  /** The microphone permission was refused — the only honest trigger for a mic-denied UI. */
  const permissionDenied = error === "not-allowed" || error === "service-not-allowed";
  /** The mic worked; nothing was said. Not a failure, and never a denial. */
  const noSpeechHeard = error === "no-speech";

  return { start, stop, listening, supported, error, permissionDenied, noSpeechHeard };
}
