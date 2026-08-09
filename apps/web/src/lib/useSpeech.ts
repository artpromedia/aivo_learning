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

type RecognitionCtor = new () => {
  lang: string; interimResults: boolean; continuous: boolean;
  start: () => void; stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: (() => void) | null;
};

/**
 * Speech-to-text via the Web Speech API (SpeechRecognition). Used for the learner voice/mic
 * input. `supported: false` where unavailable so the UI can hide/disable the mic.
 */
export function useSpeechRecognition(onTranscript: (text: string) => void, lang = "en-US") {
  const [listening, setListening] = React.useState(false);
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
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
    return true;
  }, [Ctor, lang]);

  React.useEffect(() => () => recRef.current?.stop(), []);

  return { start, stop, listening, supported };
}
