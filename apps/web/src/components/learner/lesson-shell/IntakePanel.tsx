"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Send } from "lucide-react";
import type { ClientStep, TutorShellIdentity } from "@aivo/lesson-shell";
import { cn } from "@/lib/cn";
import { FOCUS_RING, ringStyle } from "./identity";

export interface IntakePanelProps {
  step: ClientStep;
  tutor: TutorShellIdentity;
  awaitingNext: boolean;
  largeText: boolean;
  onAnswer: (response: Record<string, unknown>, inputMode: "tap" | "type") => void;
}

/**
 * Homework intake confirmation: subject chips plus a free-text line. The
 * real subject detection happened pre-session — this step just confirms.
 */
export function IntakePanel({ step, tutor, awaitingNext, largeText, onAnswer }: IntakePanelProps) {
  const t = useTranslations("learner.lesson");
  const [typed, setTyped] = React.useState("");
  const [picked, setPicked] = React.useState<number | null>(null);

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    const text = typed.trim();
    if (!text || awaitingNext) return;
    onAnswer({ text }, "type");
    setTyped("");
  };

  return (
    <div className="space-y-4">
      <div role="group" className="flex flex-wrap gap-2.5">
        {(step.subjects ?? []).map((subject, i) => (
          <button
            key={`${i}-${subject.t}`}
            type="button"
            disabled={awaitingNext}
            onClick={() => {
              setPicked(i);
              onAnswer({ choiceIndex: i, subject: subject.t }, "tap");
            }}
            className={cn(
              "inline-flex items-center gap-2 rounded-[16px] border-[2.5px] bg-white px-5 font-heading font-semibold text-ink transition disabled:cursor-not-allowed",
              largeText ? "min-h-[64px] text-[17px]" : "min-h-[56px] text-[15.5px]",
              picked === i ? "" : "border-[#EFEAFA] hover:border-primary-light",
              FOCUS_RING,
            )}
            style={{ ...ringStyle(tutor.color), ...(picked === i ? { borderColor: tutor.color, background: tutor.tint } : undefined) }}
          >
            {subject.e && <span aria-hidden>{subject.e}</span>}
            {subject.t}
          </button>
        ))}
      </div>

      <p className="text-[12px] font-bold text-muted">{t("speakOrType")}</p>
      <form onSubmit={send} className="flex items-center gap-2">
        <input
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          disabled={awaitingNext}
          placeholder={t("homework.describePlaceholder")}
          aria-label={t("homework.describePlaceholder")}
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
    </div>
  );
}
