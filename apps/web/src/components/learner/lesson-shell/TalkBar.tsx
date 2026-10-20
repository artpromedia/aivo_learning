"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { Mic, Send } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { useSpeechRecognition } from "@/lib/useSpeech";
import { FOCUS_RING, ringStyle } from "./identity";

export interface TalkBarProps {
  tutor: TutorShellIdentity;
  /** On speak steps the bar routes text straight to the answer path. */
  isSpeakStep: boolean;
  sessionId?: string | null;
  turnId?: string | null;
  captureEnabled?: boolean;
  answerVerdictKey?: string | null;
  interpretationRetryKey?: string | null;
  onAnswerText: (text: string) => void;
  onChatText: (text: string) => void;
}

/**
 * The always-present voice-first talk bar. Mic dictates into the input;
 * send routes to the step answer (speak steps) or opens the chat drawer.
 */
export function TalkBar({
  tutor,
  isSpeakStep,
  sessionId,
  turnId,
  captureEnabled,
  answerVerdictKey,
  interpretationRetryKey,
  onAnswerText,
  onChatText,
}: TalkBarProps) {
  const locale = useLocale();
  const t = useTranslations("learner.lesson");
  const [text, setText] = React.useState("");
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
    (heard) => setText((prev) => (prev ? `${prev} ${heard}` : heard)),
    { sessionId, turnId, captureEnabled, locale },
  );

  React.useEffect(() => {
    if (previousTurnIdRef.current !== turnId) {
      previousTurnIdRef.current = turnId;
      previousVerdictKeyRef.current = answerVerdictKey;
      submittedTextRef.current = null;
      setText("");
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

  const send = () => {
    if (listening || captureState === "requesting_permission" || captureState === "finishing") return;
    const value = text.trim();
    if (!value) return;
    if (isSpeakStep) {
      submittedTextRef.current = value;
      onAnswerText(value);
    } else {
      submittedTextRef.current = null;
      onChatText(value);
    }
    setText("");
  };

  return (
    <div className="sticky bottom-3 z-30 mt-5">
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
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              send();
            }
          }}
          placeholder={t("talkPlaceholder", { tutor: tutor.name })}
          aria-label={t("talkPlaceholder", { tutor: tutor.name })}
          className="h-[42px] min-w-0 flex-1 border-none bg-transparent font-rounded text-[15px] text-ink outline-none placeholder:text-muted-faint"
        />
        <button
          type="button"
          onClick={send}
          aria-label={t("send")}
          className={cn("grid size-11 shrink-0 place-items-center rounded-full bg-gradient-primary text-white", FOCUS_RING)}
          style={ringStyle(tutor.color)}
        >
          <Send className="size-[18px]" aria-hidden />
        </button>
      </div>
      {captureState === "listening" || captureState === "requesting_permission" || captureState === "finishing" ? (
        <div className="mx-auto mt-2 flex max-w-[760px] items-center justify-center gap-2">
          <span role="status" className="text-[12px] font-bold text-muted">
            {captureState === "requesting_permission"
              ? t("speechCapture.requestingPermission")
              : captureState === "finishing"
                ? t("speechCapture.finishing")
                : t("micListening")}
          </span>
          <button type="button" onClick={finish} disabled={!listening} className={cn("min-h-[44px] rounded-pill border border-subtle bg-white px-3 text-[12px] font-extrabold", FOCUS_RING)}>
            {t("speechCapture.done")}
          </button>
          <button type="button" onClick={() => cancel()} className={cn("min-h-[44px] rounded-pill border border-subtle bg-white px-3 text-[12px] font-extrabold", FOCUS_RING)}>
            {t("speechCapture.cancel")}
          </button>
        </div>
      ) : captureState === "cancelled" || captureState === "failed" ? (
        <p role="status" className="mx-auto mt-2 max-w-[760px] text-center text-[12px] font-bold text-muted">
          {t(`speechCapture.${captureState}`)}
        </p>
      ) : null}
    </div>
  );
}
