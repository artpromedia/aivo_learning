"use client";

/**
 * Learner "Today" holiday card (syllabus-sync S5, holidayPlans flag).
 *
 * Renders ONLY while the server says an approved plan is ACTIVE and has a
 * card for today — no plan, a paused plan, or a load failure renders
 * nothing (the home stays calm; the surface is absent, never a dead
 * button). Every activity launches through the canonical Lesson Shell
 * with the item pinned; "done" states come back from the durable server
 * marks, never optimistic.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Sun } from "lucide-react";
import { useResult } from "@/lib/api/useResult";
import { getHolidayToday } from "@/lib/api/holiday";
import { cn } from "@/lib/cn";

export function HolidayTodayCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.holiday");
  const router = useRouter();
  const today = useResult(() => getHolidayToday(learnerId), [learnerId]);

  // Calm absence: loading, errors, no plan, paused plan → nothing renders.
  if (today.status !== "success" || !today.data?.plan) return null;
  const { plan, today: items = [] } = today.data;
  if (plan.status !== "ACTIVE" || items.length === 0) return null;

  const done = items.filter((i) => i.status === "completed").length;

  return (
    <section
      aria-label={t("cardTitle")}
      className="mt-4 rounded-[24px] border border-amber-200 bg-amber-50 px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-heading text-[17px] font-bold text-amber-900">
          <Sun className="size-5 text-amber-500" aria-hidden />
          {plan.planDay
            ? t("cardTitleWithDay", { day: plan.planDay, length: plan.planLength })
            : t("cardTitle")}
        </p>
        <p className="text-[13px] font-extrabold text-amber-700">
          {t("progress", { done, total: items.length })}
        </p>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {items.map((item) => {
          const finished = item.status === "completed";
          const launchable = !finished && item.status !== "skipped" && item.tutorSlug;
          return (
            <li
              key={item.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-2 rounded-[16px] border bg-white px-3.5 py-3",
                finished ? "border-emerald-200" : "border-amber-100",
              )}
            >
              <div>
                <p className="text-[14.5px] font-extrabold text-ink">
                  {item.objectiveText ?? t(`subjects.${item.subject}` as never)}
                </p>
                <p className="text-[12.5px] font-semibold text-muted">
                  {t("itemMeta", { minutes: item.minutes })}
                  {item.optional ? ` · ${t("optional")}` : ""}
                </p>
              </div>
              {finished ? (
                <span className="rounded-pill bg-emerald-50 px-3 py-1.5 text-[12.5px] font-extrabold text-emerald-700">
                  ✓ {t("done")}
                </span>
              ) : launchable ? (
                <button
                  type="button"
                  onClick={() =>
                    router.push(`/learner/stage/${item.tutorSlug}?holidayItem=${encodeURIComponent(item.id)}`)
                  }
                  className="min-h-[48px] rounded-pill bg-amber-500 px-5 py-2 font-heading text-[14px] font-bold text-white transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 focus-visible:ring-offset-2"
                >
                  {t("start")}
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
