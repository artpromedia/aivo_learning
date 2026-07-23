"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Mic, Send, Volume2 } from "lucide-react";
import type { Step, TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { useSpeechRecognition } from "@/lib/useSpeech";
import { FOCUS_RING, ringStyle } from "./identity";

export interface SpeakPanelProps {
  step: Step;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  largeText: boolean;
  /**
   * ADR-003 §1 — the renderer's one switch. Off (default): the designed
   * simulated recording (2.2–2.6 s timer + waveform → warm acceptance);
   * nothing is captured. On (org-enabled, consent flow TBD): live speech
   * recognition. The tap-to-continue fallback is permanent in both modes.
   */
  realSpeechCapture: boolean;
  onAnswer: (response: Record<string, unknown>, inputMode: "tap" | "type" | "voice") => void;
  /** Fired (once per session, guarded by the caller) when the mic is unsupported. */
  onVoiceUnsupported: () => void;
  /** Play the modelled line (TTS of the target utterance) — model first, always. */
  onHearModel?: () => void;
}

/** Simulated-recording length: mid of the designed 2.2–2.6 s window. */
const SIM_RECORD_MS = 2400;

/**
 * Speak-step activity: 112px mic + live transcript, with an ALWAYS-present
 * equal-status type path. When voice is unsupported this renders the
 * tap/type note instead of a dead end and reports the fallback once.
 */
export function SpeakPanel({ step, tutor, awaitingNext, largeText, realSpeechCapture, onAnswer, onVoiceUnsupported, onHearModel }: SpeakPanelProps) {
  const t = useTranslations("learner.lesson");
  const [typed, setTyped] = React.useState("");
  const [heard, setHeard] = React.useState<string | null>(null);
  const [simRecording, setSimRecording] = React.useState(false);
  const simTimerRef = React.useRef<number | null>(null);

  const onAnswerRef = React.useRef(onAnswer);
  onAnswerRef.current = onAnswer;
  const { start, stop, listening, supported } = useSpeechRecognition((text) => {
    if (!realSpeechCapture) return;
    const transcript = text.trim();
    if (!transcript) return;
    setHeard(transcript);
    onAnswerRef.current({ transcript }, "voice");
  });

  React.useEffect(() => {
    if (realSpeechCapture && !supported) onVoiceUnsupported();
  }, [realSpeechCapture, supported, onVoiceUnsupported]);

  React.useEffect(() => () => {
    if (simTimerRef.current !== null) window.clearTimeout(simTimerRef.current);
  }, []);

  // Simulated recording: the mic lights up and "records" for the designed
  // window, then warmly accepts — the learner spoke, nothing was captured.
  const startSimulated = () => {
    if (awaitingNext || simRecording) return;
    setSimRecording(true);
    simTimerRef.current = window.setTimeout(() => {
      setSimRecording(false);
      onAnswerRef.current({ saidAloud: true }, "tap");
    }, SIM_RECORD_MS);
  };

  const micActive = realSpeechCapture ? listening : simRecording;

  const sendTyped = (event: React.FormEvent) => {
    event.preventDefault();
    const text = typed.trim();
    if (!text || awaitingNext) return;
    onAnswer({ text }, "type");
    setTyped("");
  };

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Model first, always — with the caption (CC) line so tutor audio is never sound-only. */}
      {step.micSeed && (
        <div className="flex flex-col items-center gap-1.5">
          {onHearModel && (
            <button
              type="button"
              onClick={onHearModel}
              className={cn(
                "inline-flex min-h-[44px] items-center gap-2 rounded-pill border-2 px-5 font-heading font-semibold",
                largeText ? "text-[16px]" : "text-[15px]",
                FOCUS_RING,
              )}
              style={{ background: tutor.tint, borderColor: tutor.border, color: tutor.color, ...ringStyle(tutor.color) }}
            >
              <Volume2 className="size-4" aria-hidden /> {t("hearIt")}
            </button>
          )}
          <p className="text-[12px] font-extrabold text-muted">{t("ccLine", { text: step.micSeed })}</p>
        </div>
      )}
      {!realSpeechCapture || supported ? (
        <>
          <button
            type="button"
            disabled={awaitingNext || (!realSpeechCapture && simRecording)}
            aria-label={t("a11y.micButton")}
            aria-pressed={micActive}
            onClick={realSpeechCapture ? () => (listening ? stop() : start()) : startSimulated}
            className={cn(
              "grid size-28 place-items-center rounded-full bg-gradient-primary text-white shadow-purple transition disabled:opacity-60",
              micActive && "ring-8 ring-primary/20 motion-safe:animate-pulse-soft",
              FOCUS_RING,
            )}
            style={ringStyle(tutor.color)}
          >
            <Mic className="size-10" aria-hidden />
          </button>
          <div role="status" className="flex min-h-[24px] items-center gap-2 text-[13px] font-extrabold text-muted">
            {micActive && (
              <span className="flex items-end gap-[3px]" aria-hidden>
                {[10, 16, 22, 14, 8].map((h, i) => (
                  <span
                    key={i}
                    className="w-[4px] rounded-pill motion-safe:animate-pulse-soft"
                    style={{ height: h, background: tutor.color, animationDelay: `${i * 120}ms` }}
                  />
                ))}
              </span>
            )}
            {micActive ? t("micListening") : t("micTap")}
          </div>
          {step.micLabel && <p className="text-center text-[14px] font-bold text-ink">{step.micLabel}</p>}
          {realSpeechCapture && heard && (
            <p className="rounded-pill bg-surface px-4 py-1.5 text-[13px] font-bold text-ink">{t("micHeard", { transcript: heard })}</p>
          )}
        </>
      ) : (
        <div className="w-full rounded-[14px] border border-amber-200 bg-amber-50 px-4 py-3.5" role="note">
          <div className="text-[13.5px] font-extrabold text-amber-800">{t("states.voiceTitle")}</div>
          <div className="mt-0.5 text-[12.5px] font-semibold text-amber-700">{t("states.voiceSub")}</div>
        </div>
      )}

      {/* Tap counts too — an attestation, always available, never second-class. */}
      <button
        type="button"
        disabled={awaitingNext}
        onClick={() => onAnswer({ saidAloud: true }, "tap")}
        className={cn(
          "inline-flex min-h-[44px] items-center rounded-pill border border-subtle bg-white px-4 text-[13px] font-extrabold text-ink hover:bg-surface disabled:opacity-60",
          FOCUS_RING,
        )}
        style={ringStyle(tutor.color)}
      >
        {t("speakFallback")}
      </button>

      {/* Equal-status type path — always rendered, never gated behind the mic. */}
      <form onSubmit={sendTyped} className="flex w-full items-center gap-2">
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          disabled={awaitingNext}
          placeholder={t("typeInstead")}
          aria-label={t("typeInstead")}
          className={cn(
            "min-w-0 flex-1 rounded-pill border border-subtle bg-white px-4 font-rounded text-ink outline-none placeholder:text-muted-faint focus-visible:ring-[3px]",
            largeText ? "h-14 text-[17px]" : "h-12 text-[15px]",
          )}
          style={ringStyle(tutor.color)}
        />
        <button
          type="submit"
          disabled={awaitingNext || !typed.trim()}
          aria-label={t("send")}
          className={cn(
            "grid size-12 shrink-0 place-items-center rounded-full bg-gradient-primary text-white shadow-purple disabled:opacity-50",
            FOCUS_RING,
          )}
          style={ringStyle(tutor.color)}
        >
          <Send className="size-[18px]" aria-hidden />
        </button>
      </form>
      <p className="text-center text-[12px] font-bold text-muted">{t("speakOrType")}</p>
    </div>
  );
}
