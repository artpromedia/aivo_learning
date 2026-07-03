"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Mic, Send } from "lucide-react";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { useSpeechRecognition } from "@/lib/useSpeech";
import { FOCUS_RING, ringStyle } from "./identity";

export interface TalkBarProps {
  tutor: TutorShellIdentity;
  /** On speak steps the bar routes text straight to the answer path. */
  isSpeakStep: boolean;
  onAnswerText: (text: string) => void;
  onChatText: (text: string) => void;
}

/**
 * The always-present voice-first talk bar. Mic dictates into the input;
 * send routes to the step answer (speak steps) or opens the chat drawer.
 */
export function TalkBar({ tutor, isSpeakStep, onAnswerText, onChatText }: TalkBarProps) {
  const t = useTranslations("learner.lesson");
  const [text, setText] = React.useState("");
  const { start, stop, listening, supported } = useSpeechRecognition((heard) =>
    setText((prev) => (prev ? `${prev} ${heard}` : heard)),
  );

  const send = () => {
    const value = text.trim();
    if (!value) return;
    if (listening) stop();
    if (isSpeakStep) onAnswerText(value);
    else onChatText(value);
    setText("");
  };

  return (
    <div className="sticky bottom-3 z-30 mt-5">
      <div className="mx-auto flex max-w-[760px] items-center gap-2 rounded-pill border border-subtle bg-white py-1.5 pl-2 pr-1.5 shadow-card">
        {supported && (
          <button
            type="button"
            onClick={() => (listening ? stop() : start())}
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
    </div>
  );
}
