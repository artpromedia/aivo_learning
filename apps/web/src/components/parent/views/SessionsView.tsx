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
import { PartialDataState } from "@/components/home/HomeBits";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners, useActiveLearnerResult } from "../ParentLearnerContext";
import { LessonShellSummariesSection } from "./LessonShellSummaryCard";
import { SESSIONS_PAGE_SIZE, useOlderSessions } from "./useOlderSessions";

const KIND_ICON: Record<Session["kind"], { icon: LucideIcon; tint: string; tag: string }> = {
  ai_lesson: { icon: Sparkles, tint: "bg-action/10 text-action", tag: "bg-action/10 text-action" },
  therapy: { icon: HeartPulse, tint: "bg-orange-50 text-orange-700", tag: "bg-orange-50 text-orange-700" },
  meeting: { icon: CalendarDays, tint: "bg-sky-50 text-sky-700", tag: "bg-sky-50 text-sky-700" },
  assessment: { icon: ClipboardCheck, tint: "bg-amber-50 text-amber-800", tag: "bg-amber-50 text-amber-800" },
};

export function SessionsView() {
  const t = useTranslations("parent.sessions");
  const tc = useTranslations("common");
  const roster = useTranslations("parent.learners");
  const { activeLearner, status, errorCode, reload } = useParentLearners();
  const name = activeLearner?.firstName ?? tc("aLearner");

  // Follows the active-learner context: loading until the learner list
  // resolves (never firing with an empty id, which family-svc would 404),
  // then a real fetch — or the page's empty state for a zero-learner parent
  // instead of a spinner that hangs forever.
  // One row more than a page is asked for: it says whether older sessions
  // exist (useOlderSessions). An older family-svc ignores the limit and
  // answers its 20 most recent, which then show with no "older" control.
  const sessions = useActiveLearnerResult<Session[]>((lid) => api.listSessions(lid, { limit: SESSIONS_PAGE_SIZE + 1 }), []);
  const older = useOlderSessions(activeLearner?.id, sessions.status === "success" ? sessions.data : undefined);
  const olderButtonRef = React.useRef<HTMLButtonElement>(null);
  const olderEndRef = React.useRef<HTMLParagraphElement>(null);
  const olderHadFocus = React.useRef(false);
  // When the last page arrives the control goes away; keep keyboard focus
  // in the list's tail (the end-of-list status) instead of dropping it to
  // the document.
  React.useEffect(() => {
    if (older.status === "end" && olderHadFocus.current) {
      olderHadFocus.current = false;
      olderEndRef.current?.focus();
    }
  }, [older.status]);
  const olderAnnouncement =
    older.status === "loading"
      ? t("olderLoading")
      : older.status === "error"
        ? t("olderError")
        : older.paged && older.lastAdded > 0
          ? `${t("olderLoaded", { count: older.lastAdded })}${older.status === "end" ? ` ${t("olderEnd")}` : ""}`
          : older.status === "end"
            ? t("olderEnd")
            : "";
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

  if (status === "error") return <ErrorState code={errorCode} title={roster("errorTitle")} onRetry={reload} />;

  return (
    <div>
      <header className="mb-6 border-b border-default pb-5">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-base text-muted">{t("subtitle", { learner: name })}</p>
      </header>

      {/* ready-now hero — wired to a "ready" lesson run */}
      {runs.status === "error" && (
        <PartialDataState message={tc("states.errorBody")} code={runs.error?.code} onRetry={runs.reload} />
      )}
      {ready && (
        <div className="parent-hero mt-5 flex flex-wrap items-center gap-[18px] rounded-lg border border-[var(--parent-hero-border)] p-5">
          <span className="grid size-[52px] shrink-0 place-items-center rounded-lg bg-white shadow-[0_4px_12px_rgb(var(--brand-600-rgb)/0.12)]">
            <PlayCircle className="size-[26px] text-action" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-heading text-lg font-bold text-ink">{t("readyTitle", { subject: ready.title })}</div>
            <p className="mt-0.5 text-sm text-muted">{t("readyBody", { tutor: tutorName, learner: name })}</p>
          </div>
          <a
            href={pinGateHref}
            className="inline-flex items-center gap-2 rounded-lg bg-action px-[22px] py-3 font-heading text-base font-semibold text-white shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2"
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

      <div className="mt-6 font-heading text-base font-bold text-ink">{t("pastTitle")}</div>

      <div className="mt-3">
        {sessions.status === "loading" && <Loading label={tc("states.loading")} />}
        {sessions.status === "error" && (
          <ErrorState
            title={t("errorTitle")}
            code={sessions.error?.code}
            onRetry={sessions.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {sessions.status === "success" && (sessions.data?.length ?? 0) === 0 && (
          <EmptyState title={t("empty")} body={t("emptyBody", { learner: name })} variant="compact" />
        )}
        {sessions.status === "success" && (sessions.data?.length ?? 0) > 0 && (
          <>
          {/* Server order (newest first, a total order), so an older page
              appends below without moving any row already shown. */}
          <ul className="flex flex-col gap-2.5">
            {older.rows
              .map((s) => {
                const { icon: Icon, tint, tag } = KIND_ICON[s.kind];
                return (
                  <li
                    key={s.id}
                    className="flex items-center gap-4 rounded-lg border border-default bg-card px-[18px] py-[15px] shadow-none"
                  >
                    <div className="w-[52px] shrink-0 text-center">
                      <div className="text-xs font-extrabold text-muted">{weekdayShort(s.startsAt)}</div>
                      <div className="font-heading text-xl font-bold text-ink">{dayOfMonth(s.startsAt)}</div>
                    </div>
                    <span className={cn("grid size-[42px] shrink-0 place-items-center rounded-md", tint)}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-ink">{s.title}</div>
                      <div className="text-xs text-muted">
                        {formatTimeRange(s.startsAt, s.endsAt)}
                        {s.focus ? ` · ${s.focus}` : ""}
                      </div>
                    </div>
                    <span className={cn("hidden shrink-0 rounded-sm px-2.5 py-1 text-xs font-extrabold sm:inline-block", tag)}>
                      {t(`tag.${s.kind}`)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelected(s)}
                      className="shrink-0 rounded-md border border-subtle bg-card px-4 py-2.5 text-sm font-extrabold text-action hover:bg-action/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                    >
                      {t("details")}
                    </button>
                  </li>
                );
              })}
          </ul>
          {older.showControl && (
            <div className="mt-4 flex flex-col items-center gap-2">
              {older.status === "error" && (
                <p className="text-sm font-bold text-danger">{t("olderError")}</p>
              )}
              <button
                ref={olderButtonRef}
                type="button"
                aria-busy={older.status === "loading" || undefined}
                aria-disabled={older.status === "loading" || undefined}
                onClick={() => {
                  if (older.status === "loading") return;
                  olderHadFocus.current = document.activeElement === olderButtonRef.current;
                  void older.loadOlder();
                }}
                className="rounded-md border border-subtle bg-card px-5 py-2.5 text-sm font-extrabold text-action transition-colors hover:bg-action/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action aria-disabled:cursor-wait aria-disabled:opacity-70 motion-reduce:transition-none"
              >
                {older.status === "loading" ? t("olderLoading") : older.status === "error" ? t("olderRetry") : t("olderShow")}
              </button>
            </div>
          )}
          {older.paged && older.status === "end" && (
            <p ref={olderEndRef} tabIndex={-1} className="mt-4 text-center text-sm font-bold text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
              {t("olderEnd")}
            </p>
          )}
          </>
        )}
        {/* Polite status for the older-sessions control (loading, how many
            rows arrived, failure, end of list). */}
        <p role="status" aria-live="polite" className="sr-only">
          {olderAnnouncement}
        </p>
      </div>

      <Modal
        open={selected !== null}
        onClose={() => setSelected(null)}
        title={selected?.title}
        description={selected ? t(`tag.${selected.kind}`) : undefined}
        size="md"
        footer={
          <button type="button" onClick={() => setSelected(null)} className="rounded-card border border-subtle bg-card px-5 py-2.5 text-sm font-extrabold text-muted-strong hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">Close</button>
        }
      >
        {selected && (
          <dl className="flex flex-col gap-3">
            <div className="flex justify-between gap-4 border-b border-subtle pb-3">
              <dt className="text-sm font-bold text-muted">Time</dt>
              <dd className="text-sm font-extrabold text-ink">{formatTimeRange(selected.startsAt, selected.endsAt)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-subtle pb-3">
              <dt className="text-sm font-bold text-muted">Focus</dt>
              <dd className="text-sm font-extrabold text-ink">{selected.focus ?? t(`tag.${selected.kind}`)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm font-bold text-muted">Provider</dt>
              <dd className="text-sm font-extrabold text-ink">{selected.provider ?? (selected.tutorId ? selected.tutorId.charAt(0).toUpperCase() + selected.tutorId.slice(1) : "AIVO")}</dd>
            </div>
          </dl>
        )}
      </Modal>
    </div>
  );
}
