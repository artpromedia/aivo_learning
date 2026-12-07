"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Mic, Send } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell/client";
import { cn } from "@/lib/cn";
import { useSpeechRecognition } from "@/lib/useSpeech";
import { FOCUS_RING, ringStyle } from "./identity";
import { useLearnerAccessTarget } from "@/components/learner/access/LearnerAccessInputProvider";
import { WordPredictionBar } from "@/components/learner/access/WordPredictionBar";

export interface TalkBarProps {
  tutor: TutorShellIdentity;
  /** On speak steps the bar routes text straight to the answer path. */
  isSpeakStep: boolean;
  sessionId?: string | null;
  turnId?: string | null;
  captureEnabled?: boolean;
  answerVerdictKey?: string | null;
  interpretationRetryKey?: string | null;
  /** Optional current step prompt for context-aware word prediction (AT7 / AG5). */
  contextText?: string | null;
  onAnswerText: (text: string, inputMode?: "voice" | "type") => void;
  onChatText: (text: string) => void;
}

/**
 * The voice-first talk bar with typed fallback and word prediction (AT7 / AG5).
 * Mic dictates into the input when capture is eligible; send routes to the step
 * answer (speak steps) or opens the chat drawer.
 */
export function TalkBar({
  tutor,
  isSpeakStep,
  sessionId,
  turnId,
  captureEnabled,
  answerVerdictKey,
  interpretationRetryKey,
  contextText,
  onAnswerText,
  onChatText,
}: TalkBarProps) {
  const locale = useLocale();
  const t = useTranslations("learner.lesson");
  const [text, setText] = React.useState("");
  const [dictated, setDictated] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const submittedTextRef = React.useRef<string | null>(null);
  const previousTurnIdRef = React.useRef(turnId);
  const previousVerdictKeyRef = React.useRef(answerVerdictKey);
  const {
    start,
    finish,
    cancel,
    listening,
    supported,
    eligible,
    captureState,
  } = useSpeechRecognition(
    (heard) => {
      setDictated(true);
      setText((prev) => (prev ? `${prev} ${heard}` : heard));
    },
    { sessionId, turnId, captureEnabled, locale },
  );

  React.useEffect(() => {
    if (previousTurnIdRef.current !== turnId) {
      previousTurnIdRef.current = turnId;
      previousVerdictKeyRef.current = answerVerdictKey;
      submittedTextRef.current = null;
      setText("");
      setDictated(false);
      return;
    }

    if (answerVerdictKey && answerVerdictKey !== previousVerdictKeyRef.current) {
      if (isSpeakStep && interpretationRetryKey === answerVerdictKey && submittedTextRef.current) {
        setText(submittedTextRef.current);
        inputRef.current?.focus();
      }
      submittedTextRef.current = null;
    }
    previousVerdictKeyRef.current = answerVerdictKey;
  }, [answerVerdictKey, interpretationRetryKey, isSpeakStep, turnId]);

  const send = React.useCallback(() => {
    if (listening || captureState === "requesting_permission" || captureState === "finishing") return;
    const value = text.trim();
    if (!value) return;
    const mode: "voice" | "type" = dictated ? "voice" : "type";
    if (isSpeakStep) {
      submittedTextRef.current = value;
      onAnswerText(value, mode);
    } else {
      submittedTextRef.current = null;
      onChatText(value);
    }
    setText("");
    setDictated(false);
  }, [captureState, dictated, isSpeakStep, listening, onAnswerText, onChatText, text]);

  const sendTarget = useLearnerAccessTarget("talkbar-send", t("send"), send, text.trim().length > 0);

  return (
    <div className="sticky bottom-3 z-30 mt-5" data-testid="lesson-talk-bar">
      {text.trim().length > 0 && (
        <div className="mx-auto mb-2 max-w-[760px]">
          <WordPredictionBar
            value={text}
            onChange={(next) => {
              setText(next);
              setDictated(false);
              inputRef.current?.focus();
            }}
            contextText={contextText}
            idPrefix="talkbar-wp"
          />
        </div>
      )}
      <div className="mx-auto flex max-w-[760px] items-center gap-2 rounded-pill border border-subtle bg-white py-1.5 pl-2 pr-1.5 shadow-card">
        {supported && eligible && (
          <button
            type="button"
            onClick={() => void start()}
            aria-label={t("voice")}
            aria-pressed={listening}
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-full",
              listening ? "bg-gradient-primary text-white ring-4 ring-primary/25 motion-safe:animate-pulse-soft" : "bg-surface text-primary",
              FOCUS_RING,
            )}
            style={ringStyle(tutor.color)}
          >
            <Mic className="size-5" aria-hidden />
          </button>
        )}
        <input
          ref={inputRef}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setDictated(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              send();
            }
          }}
          placeholder={t("talkPlaceholder", { tutor: tutor.name })}
          aria-label={t("talkPlaceholder", { tutor: tutor.name })}
          className="h-[42px] min-w-0 flex-1 border-none bg-transparent font-rounded text-base text-ink outline-none placeholder:text-muted-faint"
        />
        <button
          ref={sendTarget.ref}
          type="button"
          onClick={send}
          aria-label={t("send")}
          data-aac-highlighted={sendTarget.isHighlighted ? "true" : undefined}
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full bg-gradient-primary text-white",
            FOCUS_RING,
            sendTarget.isHighlighted && "ring-[3px] ring-primary ring-offset-2",
          )}
          style={ringStyle(tutor.color)}
        >
          <Send className="size-[18px]" aria-hidden />
        </button>
      </div>
      {captureState === "listening" || captureState === "requesting_permission" || captureState === "finishing" ? (
        <div className="mx-auto mt-2 flex max-w-[760px] items-center justify-center gap-2">
          <span role="status" className="text-xs font-bold text-muted">
            {captureState === "requesting_permission"
              ? t("speechCapture.requestingPermission")
              : captureState === "finishing"
                ? t("speechCapture.finishing")
                : t("micListening")}
          </span>
          <button type="button" onClick={finish} disabled={!listening} className={cn("min-h-[44px] rounded-pill border border-subtle bg-white px-3 text-xs font-extrabold", FOCUS_RING)}>
            {t("speechCapture.done")}
          </button>
          <button type="button" onClick={() => cancel()} className={cn("min-h-[44px] rounded-pill border border-subtle bg-white px-3 text-xs font-extrabold", FOCUS_RING)}>
            {t("speechCapture.cancel")}
          </button>
        </div>
      ) : captureState === "cancelled" || captureState === "failed" ? (
        <p role="status" className="mx-auto mt-2 max-w-[760px] text-center text-xs font-bold text-muted">
          {t(`speechCapture.${captureState}`)}
        </p>
      ) : null}
    </div>
  );
}
