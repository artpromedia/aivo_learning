"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { PlayCircle, Sparkles, HeartPulse, CalendarDays, ClipboardCheck, type LucideIcon } from "lucide-react";
import type { LessonRun, Session } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { cn } from "@/lib/cn";
import { weekdayShort, dayOfMonth, formatTimeRange } from "@/lib/time";
import { Modal } from "@/components/primitives/Modal";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners, useActiveLearnerResult } from "../ParentLearnerContext";
import { LessonShellSummariesSection } from "./LessonShellSummaryCard";

const KIND_ICON: Record<Session["kind"], { icon: LucideIcon; tint: string; tag: string }> = {
  ai_lesson: { icon: Sparkles, tint: "bg-primary/10 text-primary", tag: "bg-primary/10 text-primary-dark" },
  therapy: { icon: HeartPulse, tint: "bg-orange-50 text-orange-600", tag: "bg-orange-50 text-orange-600" },
  meeting: { icon: CalendarDays, tint: "bg-sky-50 text-sky-500", tag: "bg-sky-50 text-sky-600" },
  assessment: { icon: ClipboardCheck, tint: "bg-amber-50 text-amber-500", tag: "bg-amber-50 text-amber-600" },
};

export function SessionsView() {
  const t = useTranslations("parent.sessions");
  const tc = useTranslations("common");
  const { activeLearner } = useParentLearners();
  const name = activeLearner?.firstName ?? tc("aLearner");

  // Follows the active-learner context: loading until the learner list
  // resolves (never firing with an empty id, which family-svc would 404),
  // then a real fetch — or the page's empty state for a zero-learner parent
  // instead of a spinner that hangs forever.
  const sessions = useActiveLearnerResult<Session[]>((lid) => api.listSessions(lid), []);
  const runs = useActiveLearnerResult<LessonRun[]>((lid) => api.listLessonRuns(lid), []);

  const [selected, setSelected] = React.useState<Session | null>(null);

  const ready = runs.data?.find((r) => r.status === "ready");
  const tutorName = ready ? ready.tutorId.charAt(0).toUpperCase() + ready.tutorId.slice(1) : "";

  // Parameterized PIN-gate handoff: carry the ACTIVE learner (id + name) and
  // the ready run's stage destination, so the gate greets the right child and
  // the post-PIN redirect lands on the right lesson (signInLearner validates
  // returnTo server-side). The hero only renders when `ready` exists, which
  // requires a resolved active learner — the bare fallback is just for safety.
  const pinGateHref = (() => {
    if (!activeLearner) return "/onboarding/pin-gate";
    const qs = new URLSearchParams({ learnerId: activeLearner.id });
    if (activeLearner.firstName) qs.set("name", activeLearner.firstName);
    if (ready) {
      qs.set("run", ready.id);
      qs.set("returnTo", `/learner/stage/${ready.tutorId}`);
    }
    return `/onboarding/pin-gate?${qs.toString()}`;
  })();

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: name })}</p>

      {/* ready-now hero — wired to a "ready" lesson run */}
      {ready && (
        <div className="parent-hero mt-5 flex flex-wrap items-center gap-[18px] rounded-[18px] border border-[var(--parent-hero-border)] p-5">
          <span className="grid size-[52px] shrink-0 place-items-center rounded-[14px] bg-white shadow-[0_4px_12px_rgb(var(--brand-600-rgb)/0.12)]">
            <PlayCircle className="size-[26px] text-primary" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-heading text-[17px] font-bold text-ink">{t("readyTitle", { subject: ready.title })}</div>
            <p className="mt-0.5 text-[13.5px] text-muted">{t("readyBody", { tutor: tutorName, learner: name })}</p>
          </div>
          <a
            href={pinGateHref}
            className="inline-flex items-center gap-2 rounded-[13px] bg-gradient-primary px-[22px] py-3 font-heading text-[15px] font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {t("openSession")} →
          </a>
        </div>
      )}

      {/* Completed adaptive-lesson summaries (specs/05): the same payload the
          teacher / caregiver / therapist surfaces render. Each card links to
          the parent per-session review page (Parent Educator Review spec §1). */}
      {activeLearner && (
        <LessonShellSummariesSection
          learnerId={activeLearner.id}
          sessionHref={(sessionId) =>
            `/parent/learners/${activeLearner.id}/sessions/${encodeURIComponent(sessionId)}`
          }
        />
      )}

      <div className="mt-6 font-heading text-base font-bold text-ink">{t("upcomingTitle")}</div>

      <div className="mt-3">
        {sessions.status === "loading" && <Loading label={tc("states.loading")} />}
        {sessions.status === "error" && (
          <ErrorState
            title={t("errorTitle")}
            onRetry={sessions.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {sessions.status === "success" && (sessions.data?.length ?? 0) === 0 && (
          <EmptyState title={t("empty")} body={t("emptyBody", { learner: name })} variant="compact" />
        )}
        {sessions.status === "success" && (sessions.data?.length ?? 0) > 0 && (
          <ul className="flex flex-col gap-2.5">
            {[...sessions.data!]
              .sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt))
              .map((s) => {
                const { icon: Icon, tint, tag } = KIND_ICON[s.kind];
                return (
                  <li
                    key={s.id}
                    className="flex items-center gap-4 rounded-[16px] border border-default bg-card px-[18px] py-[15px] shadow-card"
                  >
                    <div className="w-[52px] shrink-0 text-center">
                      <div className="text-[10px] font-extrabold text-muted-faint">{weekdayShort(s.startsAt)}</div>
                      <div className="font-heading text-[20px] font-bold text-ink">{dayOfMonth(s.startsAt)}</div>
                    </div>
                    <span className={cn("grid size-[42px] shrink-0 place-items-center rounded-[11px]", tint)}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-extrabold text-ink">{s.title}</div>
                      <div className="text-[12.5px] text-muted">
                        {formatTimeRange(s.startsAt, s.endsAt)}
                        {s.focus ? ` · ${s.focus}` : ""}
                      </div>
                    </div>
                    <span className={cn("hidden shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold sm:inline-block", tag)}>
                      {t(`tag.${s.kind}`)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelected(s)}
                      className="shrink-0 rounded-[10px] border border-subtle bg-card px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {t("details")}
                    </button>
                  </li>
                );
              })}
          </ul>
        )}
      </div>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.title}
        description={selected ? t(`tag.${selected.kind}`) : undefined}
        size="md"
        footer={
          <button type="button" onClick={() => setSelected(null)} className="rounded-xl border border-subtle bg-card px-5 py-2.5 text-[13.5px] font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">Close</button>
        }
      >
        {selected && (
          <dl className="flex flex-col gap-3">
            <div className="flex justify-between gap-4 border-b border-subtle pb-3">
              <dt className="text-[13px] font-bold text-muted-faint">Time</dt>
              <dd className="text-[13.5px] font-extrabold text-ink">{formatTimeRange(selected.startsAt, selected.endsAt)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-subtle pb-3">
              <dt className="text-[13px] font-bold text-muted-faint">Focus</dt>
              <dd className="text-[13.5px] font-extrabold text-ink">{selected.focus ?? t(`tag.${selected.kind}`)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[13px] font-bold text-muted-faint">Provider</dt>
              <dd className="text-[13.5px] font-extrabold text-ink">{selected.provider ?? (selected.tutorId ? selected.tutorId.charAt(0).toUpperCase() + selected.tutorId.slice(1) : "AIVO")}</dd>
            </div>
          </dl>
        )}
      </Modal>
    </div>
  );
}
