"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import type { Session } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { weekdayShort, dayOfMonth, formatTime } from "@/lib/time";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";

const KIND_EMOJI: Record<Session["kind"], { emoji: string; bg: string }> = {
  ai_lesson: { emoji: "📚", bg: "bg-primary/10" },
  therapy: { emoji: "🗣️", bg: "bg-pink-50" },
  meeting: { emoji: "📅", bg: "bg-sky-50" },
  assessment: { emoji: "📝", bg: "bg-amber-50" },
};

export default function CaregiverCalendarPage() {
  const t = useTranslations("caregiver.calendar");
  const tc = useTranslations("common");
  const { status, activeLearnerId, activeLearner, nameFor } = useCaregiverScope();
  const learnerId = activeLearnerId ?? "";
  const learnerName = (activeLearner ? nameFor(activeLearner.learnerId) : null) ?? tc("aLearner");
  // Never fire with an empty learner id (the URL would collapse to
  // /api/family/learners//sessions and 404): wait for the scope, then either
  // fetch for the real learner or resolve to the empty state.
  const sessions = useResult<Session[]>(
    () =>
      learnerId
        ? api.listSessions(learnerId)
        : Promise.resolve({ status: "success" as const, data: [] }),
    [learnerId, status],
    { enabled: Boolean(learnerId) || status !== "loading", identity: learnerId },
  );
  const rows = [...(sessions.data ?? [])].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt));

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: learnerName })}</p>

      <div className="mt-4">
        {sessions.status === "loading" && <Loading label={tc("states.loading")} />}
        {sessions.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={sessions.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {sessions.status === "success" && rows.length === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {sessions.status === "success" && rows.length > 0 && (
          <div className="flex flex-col gap-2.5">
            {rows.map((s) => {
              const e = KIND_EMOJI[s.kind];
              return (
                <div key={s.id} className="flex items-center gap-4 rounded-[16px] border border-default bg-card px-[18px] py-4 shadow-card">
                  <div className="w-12 shrink-0 text-center">
                    <div className="text-[10px] font-extrabold text-muted-faint">{weekdayShort(s.startsAt)}</div>
                    <div className="font-heading text-[20px] font-bold text-teal-600">{dayOfMonth(s.startsAt)}</div>
                  </div>
                  <span className={`grid size-11 shrink-0 place-items-center rounded-[12px] text-lg ${e.bg}`}>{e.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[14.5px] font-extrabold text-ink">{s.title}</div>
                    <div className="text-[12.5px] text-muted">
                      {formatTime(s.startsAt)}{s.provider ? ` · ${s.provider}` : s.focus ? ` · ${s.focus}` : ""}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
