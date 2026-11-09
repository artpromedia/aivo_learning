"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { BookOpen, CalendarDays, ClipboardCheck, MessageSquare } from "lucide-react";
import type { Session } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { weekdayShort, dayOfMonth, formatTime } from "@/lib/time";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { CarePage, CarePageHeader, CareSection } from "@/components/care-workspace/CarePage";

const KIND_ICON: Record<Session["kind"], React.ComponentType<{ className?: string }>> = {
  ai_lesson: BookOpen,
  therapy: MessageSquare,
  meeting: CalendarDays,
  assessment: ClipboardCheck,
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
    <CarePage>
      <CarePageHeader title={t("title")} description={t("subtitle", { learner: learnerName })} />

      <CareSection title={t("title")}>
        {sessions.status === "loading" && <Loading label={tc("states.loading")} />}
        {sessions.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={sessions.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {sessions.status === "success" && rows.length === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {sessions.status === "success" && rows.length > 0 && (
          <div className="flex flex-col gap-2">
            {rows.map((s) => {
              const Icon = KIND_ICON[s.kind];
              return (
                <div key={s.id} className="flex min-w-0 items-center gap-4 rounded-md border border-default bg-card px-4 py-3">
                  <div className="w-12 shrink-0 text-center">
                    <div className="text-xs font-extrabold text-muted-faint">{weekdayShort(s.startsAt)}</div>
                    <div className="font-heading text-xl font-bold text-ink">{dayOfMonth(s.startsAt)}</div>
                  </div>
                  <span className="grid size-10 shrink-0 place-items-center rounded-sm border border-default bg-surface">
                    <Icon className="size-5 text-ink-2" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-ink">{s.title}</div>
                    <div className="text-xs text-muted">
                      {formatTime(s.startsAt)}{s.provider ? ` · ${s.provider}` : s.focus ? ` · ${s.focus}` : ""}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CareSection>
    </CarePage>
  );
}
