"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { Session } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { weekdayShort, dayOfMonth, formatTime } from "@/lib/time";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";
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
  const { toast } = useToast();
  const sessions = useResult(() => api.listTherapySessions(THERAPIST_ID), []);
  const rows = [...(sessions.data ?? [])].sort((a, b) => +new Date(b.startsAt) - +new Date(a.startsAt));

  const [active, setActive] = React.useState<Session | null>(null);
  const [notes, setNotes] = React.useState("");
  const activeUpcoming = active ? Date.parse(active.startsAt) >= REF : false;

  const openSession = (s: Session) => { setActive(s); setNotes(""); };
  const saveNote = () => {
    setActive(null);
    toast(tc("states.savedToast"), { tone: "success" });
  };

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
                  <button type="button" onClick={() => openSession(s)} className="shrink-0 rounded-[10px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-pink-700 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    {upcoming ? t("prep") : t("note")}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={active !== null}
        onClose={() => setActive(null)}
        title={active ? `${activeUpcoming ? t("prep") : t("note")} · ${active.title}` : undefined}
        description={active ? `${formatTime(active.startsAt)}${active.focus ? ` · ${active.focus}` : ""}` : undefined}
        footer={
          <>
            <button type="button" onClick={() => setActive(null)} className="rounded-[11px] border border-subtle bg-card px-4 py-2 text-[13px] font-extrabold text-muted-strong hover:bg-surface">{tc("actions.cancel")}</button>
            <button type="button" onClick={saveNote} className="rounded-[11px] bg-pink-700 px-4 py-2 text-[13px] font-extrabold text-white hover:brightness-105">{tc("actions.save")}</button>
          </>
        }
      >
        <label className="mb-2 block text-[13px] font-extrabold text-slate-700">{t("note")}</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={5}
          placeholder={activeUpcoming ? "Prep notes for this session…" : "Session notes…"}
          className="w-full resize-none rounded-[11px] border-[1.5px] border-default bg-card px-3.5 py-2.5 text-[15px] text-ink outline-none placeholder:text-muted-faint focus-within:border-primary focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/15"
        />
      </Modal>
    </div>
  );
}
