"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { weekdayShort, dayOfMonth, formatTime } from "@/lib/time";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

const THERAPIST_ID = "david-reyes";
const REF = Date.parse("2026-05-18T00:00:00Z"); // reference "now" for upcoming/done
const CLIENT_COLOR: Record<string, string> = { liam: "#0D9488", maya: "#7C3AED", noah: "#0EA5E9", ava: "#EC4899" };
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function TherapistSessionsPage() {
  const t = useTranslations("therapist.sessions");
  const tc = useTranslations("common");
  const sessions = useResult(() => api.listTherapySessions(THERAPIST_ID), []);
  const rows = [...(sessions.data ?? [])].sort((a, b) => +new Date(b.startsAt) - +new Date(a.startsAt));
  const [selected, setSelected] = React.useState<(typeof rows)[number] | null>(null);

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle")}</p>

      <div className="mt-4">
        {sessions.status === "loading" && <Loading label={tc("states.loading")} />}
        {sessions.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={sessions.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />
        )}
        {sessions.status === "success" && rows.length === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {sessions.status === "success" && rows.length > 0 && (
          <div className="flex flex-col gap-2.5">
            {rows.map((s) => {
              const upcoming = Date.parse(s.startsAt) >= REF;
              return (
                <div key={s.id} className="flex items-center gap-4 rounded-[16px] border border-default bg-card px-[18px] py-[15px] shadow-card">
                  <div className="w-12 shrink-0 text-center">
                    <div className="text-[10px] font-extrabold text-muted-faint">{weekdayShort(s.startsAt)}</div>
                    <div className="font-heading text-[20px] font-bold text-ink">{dayOfMonth(s.startsAt)}</div>
                  </div>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full text-[12px] font-extrabold text-white" style={{ background: CLIENT_COLOR[s.learnerId] ?? "#6366F1" }}>{initials(s.title)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-extrabold text-ink">{s.title}</div>
                    <div className="text-[12.5px] text-muted">{formatTime(s.startsAt)} · {s.focus}</div>
                  </div>
                  <span className={cn("hidden shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold sm:inline-block", upcoming ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-600")}>
                    {upcoming ? t("upcoming") : t("done")}
                  </span>
                  <button type="button" onClick={() => setSelected(s)} className="shrink-0 rounded-[10px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-pink-700 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    {upcoming ? t("prep") : t("note")}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal open={selected !== null} onClose={() => setSelected(null)} title={selected?.title}
        footer={<button type="button" onClick={() => setSelected(null)} className="w-full rounded-[11px] bg-gradient-primary px-4 py-2.5 text-[13px] font-extrabold text-white shadow-purple">{tc("actions.done")}</button>}>
        {selected && (
          <div className="flex flex-col gap-1.5 text-[13px] text-muted">
            <div>{formatTime(selected.startsAt)}</div>
            <div>{selected.focus}</div>
          </div>
        )}
      </Modal>
    </div>
  );
}
