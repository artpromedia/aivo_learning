"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import type { V2Beat } from "@aivo/lesson-shell/client";
import { lessonBeats } from "@/lib/lesson-shell/v2Beats";

export function beatLabel(beat: V2Beat, t: (key: string) => string) {
  switch (beat) {
    case "start": return t("beats.start");
    case "watch": return t("beats.watch");
    case "together": return t("beats.together");
    case "my_turn": return t("beats.my_turn");
    case "extra": return t("beats.extra");
    case "show": return t("beats.show");
  }
}

export function V2BeatTrack({ current }: { current: V2Beat }) {
  const t = useTranslations("learner.lesson");
  const active = lessonBeats.indexOf(current);
  return (
    <ol
      aria-label={t("a11y.roadmap")}
      data-testid="lesson-beats"
      className="m-0 flex max-w-full list-none flex-wrap items-center justify-center gap-x-3 gap-y-1 p-0 text-base font-semibold min-[761px]:max-w-[55vw] lg:text-lg"
    >
      {lessonBeats.map((beat, index) => {
        const label = beatLabel(beat, t);
        const aria = index < active
          ? t("a11y.stageDone", { stage: label })
          : index === active
            ? t("a11y.stageCurrent", { stage: label })
            : t("a11y.stageUpcoming", { stage: label });
        return (
          <li
            key={beat}
            data-beat={beat}
            aria-current={beat === current ? "step" : undefined}
            aria-label={aria}
            className="flex items-center gap-1 [overflow-wrap:anywhere] aria-[current=step]:font-extrabold aria-[current=step]:underline aria-[current=step]:underline-offset-4"
            style={{ color: beat === current
              ? "var(--stage-color-accentDeep, var(--access-ink))"
              : "var(--stage-color-muted, var(--access-muted))" }}
          >
            {index < active && <Check aria-hidden className="size-4 shrink-0" />}
            <span>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
