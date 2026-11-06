/**
 * useTTS — React hook wrapping the browser's SpeechSynthesis API with
 * per-tutor voice prefs and adaptation-aware volume.
 *
 * Extracted from apps/web/src/components/stage/useTTS.ts as part of the
 * §8 #2 Stage extraction (v2.1).
 *
 * K-T3: the voice follows the lesson's instruction language
 * (`options.instructionLanguage`), each tutor keeps its pitch and rate, and
 * the hook reports voice availability for that language on this device as
 * the certification record's `LanguageServiceState`. The selection rules live
 * in voice-selection.ts (pure, tested without a speech engine).
 */
"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SensoryAdaptations } from "@aivo/stage-ui";
import type { LanguageServiceState } from "@aivo/content-pack";
import { pickVoice, ttsAvailability, tutorVoicePrefs, voiceLangFor } from "./voice-selection.js";

export interface UseTTSOptions {
  /**
   * The lesson's instruction language (`lesson.languages.instructionLanguage`):
   * the language of the words being read. Wins over the legacy `locale`
   * argument. English gives en-US, as before.
   */
  instructionLanguage?: string | null;
}

export interface UseTTSResult {
  speak: (text: string) => Promise<void>;
  stop: () => void;
  isSpeaking: boolean;
  /** K-T3: the BCP-47 tag the tutor speaks in. */
  voiceLang: string;
  /** K-T3: whether this device has a voice for `voiceLang`. */
  availability: LanguageServiceState;
}

/**
 * Split a long string into utterance-sized chunks on sentence/clause
 * boundaries. The browser's SpeechSynthesis silently truncates utterances
 * that run past ~15s / ~200 chars in Chrome, so we queue many short
 * utterances instead of one big one.
 */
function chunkForSpeech(input: string, maxLen = 180): string[] {
  const text = input.replace(/\s+/g, " ").trim();
  if (!text) return [];
  if (text.length <= maxLen) return [text];
  const out: string[] = [];
  const sentences = text.match(/[^.!?]+[.!?]+(?:["')\]]+)?\s*|[^.!?]+$/g) || [text];
  let buf = "";
  const flush = () => {
    if (buf.trim()) out.push(buf.trim());
    buf = "";
  };
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > maxLen) {
      flush();
      const clauses = s.split(/(?<=[,;:])\s+/);
      let sub = "";
      for (const c of clauses) {
        if ((sub + " " + c).trim().length > maxLen && sub) {
          out.push(sub.trim());
          sub = c;
        } else {
          sub = sub ? `${sub} ${c}` : c;
        }
      }
      if (sub.trim().length > maxLen) {
        for (let i = 0; i < sub.length; i += maxLen) out.push(sub.slice(i, i + maxLen).trim());
      } else if (sub.trim()) {
        out.push(sub.trim());
      }
      continue;
    }
    if ((buf + " " + s).trim().length > maxLen) {
      flush();
      buf = s;
    } else {
      buf = buf ? `${buf} ${s}` : s;
    }
  }
  flush();
  return out;
}

export function useTTS(
  tutorKey: string,
  adaptations: SensoryAdaptations,
  locale?: string,
  options: UseTTSOptions = {},
): UseTTSResult {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const utterancesRef = useRef<SpeechSynthesisUtterance[]>([]);
  const keepAliveRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const instructionLanguage = options.instructionLanguage ?? null;
  // The voice language follows the lesson's instruction language, then the
  // legacy `locale` argument, then the tutor's default; pitch and rate stay
  // the tutor's own. Depend on the inputs directly so the memo doesn't churn
  // on unrelated re-renders.
  const voicePrefs = useMemo(() => {
    const base = tutorVoicePrefs(tutorKey);
    return { ...base, lang: voiceLangFor({ instructionLanguage, locale, tutorDefault: base.lang }) };
  }, [tutorKey, locale, instructionLanguage]);

  // K-T3: availability of a voice for that language on this device. Voices
  // load asynchronously, so re-check on `voiceschanged`.
  const [availability, setAvailability] = useState<LanguageServiceState>("UNAVAILABLE");
  useEffect(() => {
    if (typeof window === "undefined" || !window.speechSynthesis) {
      setAvailability("UNAVAILABLE");
      return;
    }
    const synth = window.speechSynthesis;
    const update = () => setAvailability(ttsAvailability(synth.getVoices(), voicePrefs.lang));
    update();
    synth.addEventListener?.("voiceschanged", update);
    return () => synth.removeEventListener?.("voiceschanged", update);
  }, [voicePrefs.lang]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (keepAliveRef.current !== null && typeof window !== "undefined") {
        window.clearInterval(keepAliveRef.current);
        keepAliveRef.current = null;
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speak = useCallback(
    (text: string): Promise<void> => {
      return new Promise((resolve) => {
        if (typeof window === "undefined" || !window.speechSynthesis) {
          resolve();
          return;
        }
        const chunks = chunkForSpeech(text || "");
        if (chunks.length === 0) {
          resolve();
          return;
        }
        window.speechSynthesis.cancel();
        cancelledRef.current = false;
        utterancesRef.current = [];

        // Resolve voice once for the whole queue.
        const preferred = pickVoice(window.speechSynthesis.getVoices(), voicePrefs.lang);

        // Chrome silently halts speech after ~15s. pause/resume on a
        // 10s interval defeats the cutoff for the lifetime of the queue.
        if (keepAliveRef.current !== null) {
          window.clearInterval(keepAliveRef.current);
        }
        keepAliveRef.current = window.setInterval(() => {
          try {
            if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
              window.speechSynthesis.pause();
              window.speechSynthesis.resume();
            }
          } catch {
            /* best-effort */
          }
        }, 10_000);

        const finish = () => {
          if (keepAliveRef.current !== null) {
            window.clearInterval(keepAliveRef.current);
            keepAliveRef.current = null;
          }
          setIsSpeaking(false);
          resolve();
        };

        const speakIndex = (i: number) => {
          if (cancelledRef.current || i >= chunks.length) {
            finish();
            return;
          }
          const utterance = new SpeechSynthesisUtterance(chunks[i]);
          utterance.pitch = voicePrefs.pitch;
          utterance.rate = voicePrefs.rate;
          utterance.volume = adaptations.volumeLevel;
          utterance.lang = voicePrefs.lang;
          if (preferred) utterance.voice = preferred;
          if (i === 0) utterance.onstart = () => setIsSpeaking(true);
          utterance.onend = () => speakIndex(i + 1);
          utterance.onerror = () => speakIndex(i + 1);
          utterancesRef.current.push(utterance);
          window.speechSynthesis.speak(utterance);
        };

        speakIndex(0);
      });
    },
    [voicePrefs, adaptations.volumeLevel],
  );

  const stop = useCallback(() => {
    cancelledRef.current = true;
    if (keepAliveRef.current !== null && typeof window !== "undefined") {
      window.clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  return { speak, stop, isSpeaking, voiceLang: voicePrefs.lang, availability };
}
