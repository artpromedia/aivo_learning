"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TeacherCalendarEvent } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { ErrorState } from "@/components/states/ErrorState";
import { TeacherPage, TeacherPageHeader, TeacherSection, TeacherSkeleton, TeacherStateFrame, TeacherStatePanel, TEACHER_ICON_BUTTON, TEACHER_ROW } from "@/components/teacher/ui/TeacherPage";

const KIND_COLOR: Record<string, string> = { iep: "var(--journey-status-waiting-fg)", lessons: "var(--journey-status-complete-fg)", meetings: "var(--ink)" };

export default function TeacherCalendarPage() {
  const t = useTranslations("teacher.calendar");
  const tc = useTranslations("common");
  const weekdays = t.raw("weekdays") as string[];
  const legend = ["iep", "lessons", "meetings"] as const;
  const events = useResult(() => api.listTeacherCalendar(), []);

  const today = React.useMemo(() => new Date(), []);
  const [ym, setYm] = React.useState({ y: today.getFullYear(), m: today.getMonth() });

  const all = events.data ?? [];
  const monthLabel = new Date(ym.y, ym.m, 1).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const firstWeekday = new Date(ym.y, ym.m, 1).getDay();
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const byDay = React.useMemo(() => {
    const map = new Map<number, TeacherCalendarEvent[]>();
    for (const e of all) {
      const d = new Date(e.date);
      if (d.getFullYear() === ym.y && d.getMonth() === ym.m) {
        const day = d.getDate();
        map.set(day, [...(map.get(day) ?? []), e]);
      }
    }
    return map;
  }, [all, ym]);

  const upcoming = React.useMemo(
    () =>
      [...all]
        .filter((e) => new Date(e.date).getTime() >= today.getTime() - 86_400_000)
        .sort((a, b) => +new Date(a.date) - +new Date(b.date))
        .slice(0, 8),
    [all, today],
  );

  const prev = () => setYm(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }));
  const next = () => setYm(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }));
  const isToday = (day: number) => ym.y === today.getFullYear() && ym.m === today.getMonth() && day === today.getDate();

  return (
    <TeacherPage>
      <TeacherPageHeader title={t("title")} description={t("subtitle")} />

      <TeacherSection aria-label={t("title")}>
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={prev} aria-label={t("previousMonth")} className={TEACHER_ICON_BUTTON}>
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <h2 className="min-w-0 flex-1 text-center font-heading text-base font-bold text-ink min-[834px]:text-lg">{monthLabel}</h2>
            <button type="button" onClick={next} aria-label={t("nextMonth")} className={TEACHER_ICON_BUTTON}>
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
          <div className="flex gap-3 text-xs font-bold">
            {legend.map((k) => (
              <span key={k} className="flex items-center gap-1.5" style={{ color: KIND_COLOR[k] }}>
                <span className="size-[9px] rounded-sm" style={{ background: KIND_COLOR[k] }} /> {t(`legend.${k}`)}
              </span>
            ))}
          </div>
        </div>

        {events.status === "loading" && <TeacherSkeleton label={tc("states.loading")} />}
        {events.status === "error" && (
          <TeacherStateFrame><ErrorState onRetry={events.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></TeacherStateFrame>
        )}
        {events.status === "success" && (
          <>
            <div className="mb-1.5 grid grid-cols-7 gap-1.5">
              {weekdays.map((w) => (
                <div key={w} className="py-1 text-center text-xs font-bold text-ink-2">{w}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {cells.map((day, i) => (
                <div key={i} className={cn("min-w-0 min-h-[56px] rounded-md border p-1 min-[834px]:min-h-[100px] min-[834px]:p-2", day == null ? "border-transparent" : isToday(day) ? "border-action bg-surface" : "border-default bg-surface/40")}>
                  {day != null && (
                    <>
                      <div className="mb-1 text-xs font-bold text-ink">{day}</div>
                      <div className="flex flex-col gap-1">
                        {(byDay.get(day) ?? []).map((e) => (
                          <div
                            key={e.id}
                            className="h-2 overflow-hidden rounded-sm min-[834px]:h-auto min-[834px]:truncate min-[834px]:px-1.5 min-[834px]:py-1 text-xs font-bold leading-tight"
                            style={{ background: `color-mix(in srgb, ${KIND_COLOR[e.kind]} 8%, white)`, color: KIND_COLOR[e.kind] }}
                            title={e.title}
                          >
                            <span aria-hidden className="block h-2 rounded-sm min-[834px]:hidden" style={{ background: KIND_COLOR[e.kind] }} />
                            <span className="sr-only min-[834px]:not-sr-only">{e.title}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </TeacherSection>

      {events.status === "success" && (
        <TeacherSection title={t("upcoming")}>
          {upcoming.length === 0 ? (
            <TeacherStatePanel kind="empty" title={t("empty")} body={t("emptyBody")} />
          ) : (
            <div className="flex flex-col gap-2.5">
              {upcoming.map((e) => (
                <div key={e.id} className={cn(TEACHER_ROW, "flex flex-wrap items-center gap-3")}>
                  <span className="size-[10px] shrink-0 rounded-sm" style={{ background: KIND_COLOR[e.kind] }} aria-hidden />
                  <span className="min-w-0 flex-1 break-words text-sm font-bold text-ink">{e.title}</span>
                  <span className="text-xs font-bold text-ink-2">{formatDate(e.date)}</span>
                </div>
              ))}
            </div>
          )}
        </TeacherSection>
      )}
    </TeacherPage>
  );
}
