"use client";

import * as React from "react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronLeft } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

/**
 * Presentation metadata for the badge keys the completion rollup awards
 * (learning-svc completion-rollup badgesEarnedNow). Labels come from i18n
 * (learner.rewards.badges_list.<key>); unknown keys fall back to a humanized
 * form of the real key — nothing here fabricates an award.
 */
const KNOWN_BADGES: Record<string, { emoji: string; bg: string }> = {
  first_lesson: { emoji: "🌟", bg: "bg-amber-50" },
  streak_3: { emoji: "🔥", bg: "bg-red-50" },
  streak_7: { emoji: "🏆", bg: "bg-primary/10" },
  lessons_10: { emoji: "📚", bg: "bg-blue-50" },
  lessons_25: { emoji: "🧠", bg: "bg-primary/10" },
};

/** Badge key → display meta; exported for tests. */
export function badgeDisplay(key: string): { emoji: string; bg: string; known: boolean; fallbackLabel: string } {
  const known = KNOWN_BADGES[key];
  const fallbackLabel = key
    .replace(/[_-]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
  return known
    ? { ...known, known: true, fallbackLabel }
    : { emoji: "🏅", bg: "bg-[#F1ECF7]", known: false, fallbackLabel };
}

export function RewardsClient({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.rewards");
  const tc = useTranslations("common");
  const format = useFormatter();
  const rewards = useResult(() => api.getLearnerRewards(learnerId), [learnerId]);

  return (
    <div className="mx-auto max-w-[900px] px-6 pb-16 pt-2 sm:px-8">
      <div className="mb-5 flex items-center gap-3.5">
        <Link href="/learner" className="flex items-center gap-1.5 rounded-pill border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("back")}
        </Link>
        <div className="hidden items-center gap-3 sm:flex">
          <img src="/assets/cloud-coach.png" alt="" className="h-12 w-auto" aria-hidden />
          <div className="rounded-[14px_14px_14px_2px] border border-subtle bg-white px-4 py-2.5 text-[14.5px] font-semibold text-muted">{t("coach")}</div>
        </div>
      </div>

      {rewards.status === "loading" && <Loading label={tc("states.loading")} />}
      {rewards.status === "error" && (
        <ErrorState onRetry={rewards.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      )}
      {rewards.status === "success" && rewards.data && (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3.5 sm:grid-cols-4">
            {[
              { emoji: "⭐", value: rewards.data.stars, label: t("stars"), c: "text-amber-500" },
              { emoji: "🔥", value: rewards.data.currentStreakDays, label: t("streak"), c: "text-teal-600" },
              { emoji: "🏅", value: rewards.data.badges.length, label: t("badges"), c: "text-primary" },
              { emoji: "🎮", value: rewards.data.lessonsCompleted, label: t("stages"), c: "text-sky-500" },
            ].map((s) => (
              <div key={s.label} className="rounded-[18px] border border-subtle bg-white p-5 text-center">
                <div className="text-[30px]">{s.emoji}</div>
                <div className={cn("font-heading text-[26px] font-bold", s.c)}>{s.value}</div>
                <div className="text-[12.5px] font-bold text-muted-faint">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="mb-3 font-heading text-lg font-bold text-ink">{t("myBadges")}</div>
          {rewards.data.badges.length === 0 ? (
            <div className="rounded-[18px] border border-subtle bg-white px-6 py-9 text-center">
              <div className="text-[34px]" aria-hidden>🏅</div>
              <div className="mt-1.5 font-heading text-lg font-bold text-ink">{t("emptyTitle")}</div>
              <p className="mx-auto mt-1.5 max-w-sm text-sm font-semibold text-muted">{t("emptyBody")}</p>
              <Link
                href="/learner/stages"
                className="mt-4 inline-block rounded-pill bg-gradient-primary px-5 py-2.5 text-sm font-extrabold text-white shadow-purple"
              >
                {t("emptyCta")}
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
              {rewards.data.badges.map((b) => {
                const display = badgeDisplay(b.key);
                return (
                  <div key={b.key} className="rounded-[18px] border border-subtle bg-white p-5 text-center">
                    <div className={cn("mx-auto mb-2 grid size-[60px] place-items-center rounded-full text-[28px]", display.bg)}>{display.emoji}</div>
                    <div className="text-sm font-extrabold text-ink">
                      {display.known ? t(`badges_list.${b.key}` as never) : display.fallbackLabel}
                    </div>
                    {b.earnedAt && (
                      <div className="text-xs text-muted-faint">
                        {t("earnedOn", { date: format.dateTime(new Date(b.earnedAt), { dateStyle: "medium" }) })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
