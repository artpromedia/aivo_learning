"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TeacherCalendarEvent } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const KIND_COLOR: Record<string, string> = { iep: "#6D28D9", lessons: "#0D7E72", meetings: "#2563EB" };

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
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-4 rounded-[18px] border border-default bg-card p-[18px] shadow-card">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={prev} aria-label="Previous month" className="grid size-8 place-items-center rounded-[9px] border border-subtle bg-card text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <span className="min-w-[150px] text-center font-heading text-[18px] font-bold text-ink">{monthLabel}</span>
            <button type="button" onClick={next} aria-label="Next month" className="grid size-8 place-items-center rounded-[9px] border border-subtle bg-card text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </div>
          <div className="flex gap-3 text-xs font-bold">
            {legend.map((k) => (
              <span key={k} className="flex items-center gap-1.5" style={{ color: KIND_COLOR[k] }}>
                <span className="size-[9px] rounded-[3px]" style={{ background: KIND_COLOR[k] }} /> {t(`legend.${k}`)}
              </span>
            ))}
          </div>
        </div>

        {events.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {events.status === "error" && (
          <ErrorState onRetry={events.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
        )}
        {events.status === "success" && (
          <>
            <div className="mb-1.5 grid grid-cols-7 gap-1.5">
              {weekdays.map((w) => (
                <div key={w} className="py-1 text-center text-[11px] font-extrabold text-muted-faint">{w}</div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {cells.map((day, i) => (
                <div key={i} className={cn("min-h-[80px] rounded-[10px] border p-1.5", day == null ? "border-transparent" : isToday(day) ? "border-primary/50 bg-primary/5" : "border-subtle bg-surface/40")}>
                  {day != null && (
                    <>
                      <div className={cn("mb-1 text-[11px] font-bold", isToday(day) ? "text-primary" : "text-muted-strong")}>{day}</div>
                      <div className="flex flex-col gap-1">
                        {(byDay.get(day) ?? []).map((e) => (
                          <div
                            key={e.id}
                            className="truncate rounded-[6px] px-1.5 py-1 text-[10px] font-bold leading-tight"
                            style={{ background: `color-mix(in srgb, ${KIND_COLOR[e.kind]} 14%, white)`, color: KIND_COLOR[e.kind] }}
                            title={e.title}
                          >
                            {e.title}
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
      </div>

      {events.status === "success" && (
        <div className="mt-4 rounded-[18px] border border-default bg-card p-[18px] shadow-card">
          <div className="mb-3 font-heading text-base font-bold text-ink">Upcoming</div>
          {upcoming.length === 0 ? (
            <EmptyState title="Nothing scheduled" body="IEP reviews, lessons, and invite deadlines will appear here." variant="compact" />
          ) : (
            <div className="flex flex-col gap-2.5">
              {upcoming.map((e) => (
                <div key={e.id} className="flex items-center gap-3 rounded-[12px] border border-subtle px-3.5 py-2.5">
                  <span className="size-[10px] shrink-0 rounded-[3px]" style={{ background: KIND_COLOR[e.kind] }} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-[13.5px] font-extrabold text-ink">{e.title}</span>
                  <span className="shrink-0 text-[12.5px] font-bold text-muted-strong">{formatDate(e.date)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
