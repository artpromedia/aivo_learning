"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

const LEARNER_ID = "noah";

const BADGES = [
  { key: "starCollector", emoji: "🌟", bg: "bg-amber-50", locked: false },
  { key: "streak5", emoji: "🔥", bg: "bg-red-50", locked: false },
  { key: "bookworm", emoji: "📚", bg: "bg-blue-50", locked: false },
  { key: "brainBuilder", emoji: "🧠", bg: "bg-primary/10", locked: false },
  { key: "mathWhiz", emoji: "🔒", bg: "bg-[#F1ECF7]", locked: true },
  { key: "explorer", emoji: "🔒", bg: "bg-[#F1ECF7]", locked: true },
  { key: "helper", emoji: "🔒", bg: "bg-[#F1ECF7]", locked: true },
  { key: "champion", emoji: "🔒", bg: "bg-[#F1ECF7]", locked: true },
] as const;

export default function RewardsPage() {
  const t = useTranslations("learner.rewards");
  const tc = useTranslations("common");
  const engagement = useResult(() => api.getLearnerEngagement(LEARNER_ID), [LEARNER_ID]);

  return (
    <div className="mx-auto max-w-[900px] px-6 pb-16 pt-2 sm:px-8">
      <div className="mb-5 flex items-center gap-3.5">
        <Link href="/learner" className="flex items-center gap-1.5 rounded-pill border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
        <div className="hidden items-center gap-3 sm:flex">
          <img src="/assets/mascot-coach.png" alt="" className="h-12 w-auto" aria-hidden />
          <div className="rounded-[14px_14px_14px_2px] border border-subtle bg-white px-4 py-2.5 text-[14.5px] font-semibold text-muted">{t("coach")}</div>
        </div>
      </div>

      {engagement.status === "loading" && <Loading label={tc("states.loading")} />}
      {engagement.status === "error" && (
        <ErrorState onRetry={engagement.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
      )}
      {engagement.status === "success" && engagement.data && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {[
              { emoji: "⭐", value: engagement.data.stars, label: t("stars"), c: "text-amber-500" },
              { emoji: "🔥", value: engagement.data.currentStreakDays, label: t("streak"), c: "text-teal-600" },
              { emoji: "🏅", value: 7, label: t("badges"), c: "text-primary" },
              { emoji: "🎮", value: 7, label: t("stages"), c: "text-sky-500" },
            ].map((s) => (
              <div key={s.label} className="rounded-[18px] border border-subtle bg-white p-5 text-center">
                <div className="text-[30px]">{s.emoji}</div>
                <div className={cn("font-heading text-[26px] font-bold", s.c)}>{s.value}</div>
                <div className="text-[12.5px] font-bold text-muted-faint">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="mb-3 font-heading text-lg font-bold text-ink">{t("myBadges")}</div>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {BADGES.map((b) => (
              <div key={b.key} className={cn("rounded-[18px] border border-subtle bg-white p-5 text-center", b.locked && "opacity-50")}>
                <div className={cn("mx-auto mb-2 grid size-[60px] place-items-center rounded-full text-[28px]", b.bg)}>{b.emoji}</div>
                <div className="text-sm font-extrabold text-ink">{t(`badges_list.${b.key}`)}</div>
                <div className="text-xs text-muted-faint">
                  {b.locked ? t("locked") : t(`badges_list.${b.key}Sub` as never)}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
