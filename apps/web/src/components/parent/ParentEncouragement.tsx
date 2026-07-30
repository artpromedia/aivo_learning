"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useParentLearners } from "./ParentLearnerContext";

/**
 * The parent sidebar's closing note. Lives in the shared sidebar's footer slot
 * so the parent keeps its warmth without forking the navigation component.
 */
export function ParentEncouragement() {
  const t = useTranslations("parent.shell");
  const { activeLearner } = useParentLearners();

  return (
    <div className="m-3 overflow-hidden rounded-2xl bg-gradient-to-b from-[#F4F0FE] to-[#EDE7FB] px-3.5 pt-3.5 text-center">
      <div className="font-heading text-sm font-bold text-slate-900">{t("encourageTitle")}</div>
      <p className="mt-1 text-xs leading-snug text-slate-500">
        {t("encourageBody", { learner: activeLearner?.firstName ?? t("yourLearner") })}
      </p>
      <img src="/assets/cloud-coach.png" alt="" className="mx-auto mt-2 h-auto w-[110px] pb-3" aria-hidden />
    </div>
  );
}
