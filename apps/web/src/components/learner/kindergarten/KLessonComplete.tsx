"use client";

/** K-L9 — lesson done. Never says "saved" before the completion receipt is delivered (B11). */
import * as React from "react";
import { useTranslations } from "next-intl";
import { completionSaveKey, independentCorrectCount, type KDeliveryState, type KOutcome } from "./kModel";

export interface KLessonCompleteProps {
  outcomes: KOutcome[];
  delivery: KDeliveryState | null;
  nextLessonTitle?: string | null;
  onHome: () => void;
  onAgain: () => void;
}

export function KLessonComplete({ outcomes, delivery, nextLessonTitle, onHome, onAgain }: KLessonCompleteProps) {
  const t = useTranslations("learner.kindergarten");
  const save = completionSaveKey(delivery);
  return (
    <section className="flex flex-col items-center gap-4 text-center" data-testid="k-lesson-complete">
      <h2 className="text-3xl font-extrabold">{t("complete.title")}</h2>
      <p className="w-full rounded-xl bg-emerald-100 p-3">{t("complete.onYourOwn", { count: independentCorrectCount(outcomes) })}</p>
      <p className="w-full rounded-xl bg-violet-100 p-3" role="status" data-testid={`k-save-${save}`}>
        {t(`complete.${save}`)}
      </p>
      {nextLessonTitle ? (
        <div className="w-full rounded-[22px] bg-[#FFFCF4] p-3 text-left">
          <b className="block">{t("complete.next")}</b>
          <span className="text-sm text-[#5C5067]">{nextLessonTitle}</span>
        </div>
      ) : null}
      <button type="button" className="h-[72px] w-full rounded-[22px] bg-violet-600 text-2xl font-extrabold text-white" onClick={onHome}>
        {t("complete.home")}
      </button>
      <button type="button" className="h-[72px] w-full rounded-[22px] bg-[#FBF1DE] text-2xl font-extrabold" onClick={onAgain}>
        {t("complete.again")}
      </button>
    </section>
  );
}
