"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const KIND_COLOR: Record<string, string> = { iep: "#6D28D9", lessons: "#0D7E72", meetings: "#2563EB" };
// May 2026: May 1 is a Friday (getUTCDay 5).
const YEAR = 2026, MONTH = 4;

export default function TeacherCalendarPage() {
  const t = useTranslations("teacher.calendar");
  const weekdays = t.raw("weekdays") as string[];
  const events = t.raw("events") as { day: number; kind: string; title: string }[];
  const legend = ["iep", "lessons", "meetings"] as const;

  const firstWeekday = new Date(Date.UTC(YEAR, MONTH, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(YEAR, MONTH + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const eventsOn = (day: number) => events.filter((e) => e.day === day);

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-4 rounded-[18px] border border-default bg-card p-[18px] shadow-card">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          <span className="font-heading text-[18px] font-bold text-ink">May 2026</span>
          <div className="flex gap-3 text-xs font-bold">
            {legend.map((k) => (
              <span key={k} className="flex items-center gap-1.5" style={{ color: KIND_COLOR[k] }}>
                <span className="size-[9px] rounded-[3px]" style={{ background: KIND_COLOR[k] }} /> {t(`legend.${k}`)}
              </span>
            ))}
          </div>
        </div>

        <div className="mb-1.5 grid grid-cols-7 gap-1.5">
          {weekdays.map((w) => (
            <div key={w} className="py-1 text-center text-[11px] font-extrabold text-muted-faint">{w}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {cells.map((day, i) => (
            <div key={i} className={cn("min-h-[80px] rounded-[10px] border p-1.5", day == null ? "border-transparent" : "border-subtle bg-surface/40")}>
              {day != null && (
                <>
                  <div className="mb-1 text-[11px] font-bold text-muted-strong">{day}</div>
                  <div className="flex flex-col gap-1">
                    {eventsOn(day).map((e) => (
                      <div
                        key={e.title}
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
      </div>
    </div>
  );
}
