"use client";

import * as React from "react";
import { useEducatorChoice } from "@/components/teacher/EducatorChoice";
import { SessionLog, SessionTime } from "./SessionLog";
import { useSearchParams } from "next/navigation";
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
import { GentleLessonShellSummariesSection } from "@/components/parent/views/GentleLessonShellSummaries";
import { GentleSessionRollup } from "@/components/brain/GentleSessionRollup";
import { TherapistContextSwitcher, TherapistNameError } from "@/components/therapist/TherapistContextSwitcher";
import {
  useRequestedTherapistLearner,
  useTherapistExactRouteOverride,
} from "@/components/therapist/TherapistScope";
import { sessionNoteRequestFor, type SessionNoteRequestSlot } from "@/lib/therapy/sessionNoteRequest";
import { CarePage, CarePageHeader } from "@/components/care-workspace/CarePage";

const COLORS = ["var(--action-bg)"];
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export default function TherapistSessionsPage() {
  const educator = useEducatorChoice();
  const t = useTranslations("therapist.sessions");
  const tc = useTranslations("common");
  const { toast } = useToast();
  // Real clock — upcoming/done was previously classified against a frozen
  // reference date, so every session after it stayed "Upcoming" forever.
  const [now] = React.useState(() => Date.now());
  // The active client from the therapist's own scope (same source the goals
  // page uses) — the gentle roll-up is per learner, never per caseload.
  const search = useSearchParams();
  const exactRoute = useTherapistExactRouteOverride();
  const requestedLearnerId = exactRoute.unpinned ? null : search.get("learner");
  const requestedSessionId = exactRoute.unpinned ? null : search.get("session");
  const { scope, selectionLoading, unavailable } =
    useRequestedTherapistLearner(requestedLearnerId);
  const hasExactQuery = Boolean(requestedLearnerId || requestedSessionId);
  const exactLearnerReadEnabled =
    scope.status === "ready" &&
    (!requestedLearnerId || (!selectionLoading && !unavailable));
  const sessions = useResult(
    () =>
      !exactLearnerReadEnabled
        ? Promise.resolve({ status: "success", data: [] } as never)
        : api.listTherapySessions(),
    [requestedLearnerId, exactLearnerReadEnabled, scope.status, scope.activeLearnerId],
  );
  const rows = [...(sessions.data ?? [])]
    .filter((row) => (!requestedLearnerId || row.learnerId === requestedLearnerId) && (!requestedSessionId || row.id === requestedSessionId))
    .sort((a, b) => +new Date(b.startsAt) - +new Date(a.startsAt));

  const [active, setActive] = React.useState<Session | null>(null);
  const [notes, setNotes] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  // Notes already persisted for the open session (loaded on open, prepended on save)
  // so the modal reflects what's saved and a reload shows the same history.
  const [existing, setExisting] = React.useState<api.SessionNote[]>([]);
  const [notesLoadFailed, setNotesLoadFailed] = React.useState(false);
  // Tracks which session's notes are currently being viewed, so an in-flight
  // load can't clobber a newer selection when it resolves.
  const openIdRef = React.useRef<string | null>(null);
  /**
   * The idempotency key of the submission in flight — the SAME shared
   * per-submission helper the Notes page and both mobile composers use
   * (lib/therapy/sessionNoteRequest.ts). A retry of the same submission
   * (same learner, session, state and text) reuses the key, so a lost
   * response cannot file a second clinical record; EDITED text gets a fresh
   * key. This page used to mint one key when the modal opened and keep it
   * across edits: a prep note (a draft) edited after a failed save was then
   * answered "saved" with the earlier text, and once family-svc refused the
   * reused key (idempotency_key_conflict) every later Save in the modal
   * failed the same way until it was reopened (h4, P05 review).
   */
  const requestRef = React.useRef<SessionNoteRequestSlot | null>(null);
  const activeUpcoming = active ? Date.parse(active.startsAt) >= now : false;
  const learnerName = requestedLearnerId
    ? scope.nameFor(requestedLearnerId) ?? tc("nameUnavailable")
    : null;

  const openSession = async (s: Session) => {
    openIdRef.current = s.id;
    requestRef.current = null;
    setActive(s);
    setNotes("");
    setExisting([]);
    setNotesLoadFailed(false);
    // GL-F06: the CANONICAL note history — the same rows the Notes page and
    // the mobile client read. This used to read the web BFF's own separate
    // database, which is why those surfaces disagreed.
    const res = await api.listSessionNotes({ learnerId: s.learnerId, sessionId: s.id });
    if (openIdRef.current !== s.id) return;
    if (res.status === "success") setExisting(res.data ?? []);
    else setNotesLoadFailed(true);
  };

  const closeModal = () => {
    openIdRef.current = null;
    setActive(null);
  };

  const saveNote = async () => {
    if (!active) return;
    const body = notes.trim();
    if (!body) return;
    setSaving(true);
    // GL-F06: ONE write path. A note on an UPCOMING session is prep — a
    // DRAFT, which deliberately does not clear the session's notes-due
    // obligation; a note on a held session is the note of record.
    const state = activeUpcoming ? "draft" : "final";
    const request = sessionNoteRequestFor(requestRef.current, {
      learnerId: active.learnerId,
      sessionId: active.id,
      state,
      body,
    });
    requestRef.current = request;
    const res = await api.saveSessionNote({
      learnerId: active.learnerId,
      sessionId: active.id,
      body,
      state,
      // A retried submit is the same note, not a second clinical record.
      clientRequestId: request.id,
    });
    setSaving(false);
    if (res.status === "success" && res.data) {
      const saved = res.data.note;
      requestRef.current = null;
      setExisting((prev) => [saved, ...prev]);
      setNotes("");
      closeModal();
      toast(
        res.data.clearedNotesDue ? t("noteFiledAndCleared") : t("noteSaved"),
        { tone: "success" },
      );
    } else {
      // The typed text stays in the textarea. A key the service says already
      // names a DIFFERENT write saved nothing: drop it, so the next Save goes
      // out as its own write instead of failing the same way until reopened.
      if (res.error?.code === "idempotency_key_conflict") requestRef.current = null;
      toast(
        res.error?.code === "learner_mismatch" ? t("noteLearnerMismatch") : t("noteError"),
        { tone: "error" },
      );
    }
  };

  if (scope.status === "loading" || selectionLoading) {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={t("subtitle")} />
        <Loading label={tc("states.loading")} card />
      </CarePage>
    );
  }
  if (scope.status === "error") {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={t("subtitle")} />
        <ErrorState
          title={t("errorTitle")}
          code={scope.errorCode}
          onRetry={scope.reload}
          retryLabel={tc("actions.tryAgain")}
          helpLabel={tc("actions.getHelp")}
        />
      </CarePage>
    );
  }
  if (unavailable) {
    return (
      <CarePage>
        <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
        <CarePageHeader title={learnerName ? `${t("title")} · ${learnerName}` : t("title")} description={t("subtitle")} />
        <EmptyState
          title={tc("states.notFoundTitle")}
          body={tc("states.notFoundBody")}
          variant="compact"
        />
      </CarePage>
    );
  }
  if (scope.status === "ready" && scope.learners.length === 0) {
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={t("subtitle")} />
        <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
      </CarePage>
    );
  }

  return (
    <CarePage>
      <TherapistContextSwitcher onContextChange={exactRoute.clearExactRoute} />
      <CarePageHeader
        title={learnerName ? `${t("title")} · ${learnerName}` : t("title")}
        description={t("subtitle")}
      />

      {scope.status === "ready" && <TherapistNameError />}
      {/* Gentle-scoring roll-up for the active client: accepted attempts,
          typed fallbacks, confidence chips and never-scored check-ins from the
          real session ledger. Renders nothing when no gentle practice exists. */}
      {scope.activeLearnerId && (
        <div className="mt-4">
          <GentleSessionRollup learnerId={scope.activeLearnerId} />
        </div>
      )}

      <div className="mt-4">
        {sessions.status === "loading" && <Loading label={tc("states.loading")} />}
        {sessions.status === "error" && (
          <ErrorState title={t("errorTitle")} code={sessions.error?.code} onRetry={sessions.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {sessions.status === "success" && rows.length === 0 && <EmptyState title={hasExactQuery ? tc("states.notFoundTitle") : t("empty")} body={hasExactQuery ? tc("states.notFoundBody") : undefined} variant="compact" />}
        {sessions.status === "success" && rows.length > 0 && (educator ? (
          <SessionLog rows={rows} now={now} onOpen={openSession} />
        ) : (
          <div className="flex flex-col gap-2.5">
            {rows.map((s) => {
              const upcoming = Date.parse(s.startsAt) >= now;
              return (
                <div key={s.id} className="flex items-center gap-4 rounded-lg border border-default bg-card px-[18px] py-[15px] ">
                  <div className="w-12 shrink-0 text-center">
                    <div className="text-xs font-extrabold text-muted-faint">{weekdayShort(s.startsAt)}</div>
                    <div className="font-heading text-xl font-bold text-ink">{dayOfMonth(s.startsAt)}</div>
                  </div>
                  <span className="grid size-10 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white" style={{ background: COLORS[s.title.length % COLORS.length] }}>{initials(s.title)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-extrabold text-ink">{s.title}</div>
                    <div className="text-xs text-muted">{formatTime(s.startsAt)} · {s.focus}</div>
                  </div>
                  <span className={cn("hidden shrink-0 rounded-sm px-2.5 py-1 text-xs font-extrabold sm:inline-block", upcoming ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-600")}>
                    {upcoming ? t("upcoming") : t("done")}
                  </span>
                  <button type="button" onClick={() => openSession(s)} className="shrink-0 rounded-md border border-subtle bg-card px-4 py-2.5 text-sm font-extrabold text-action hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
                    {upcoming ? t("prep") : t("note")}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <Modal
        open={active !== null}
        onClose={closeModal}
        title={active ? `${activeUpcoming ? t("prep") : t("note")} · ${active.title}` : undefined}
        closeLabel={educator ? tc("actions.close") : undefined}
        description={active && educator ? (
          <><SessionTime at={active.startsAt} />{active.focus && <> · <bdi>{active.focus}</bdi></>}</>
        ) : active ? `${formatTime(active.startsAt)}${active.focus ? ` · ${active.focus}` : ""}` : undefined}
        footer={
          <>
            <button type="button" onClick={closeModal} disabled={saving} className="rounded-md border border-subtle bg-card px-4 py-2 text-sm font-extrabold text-muted-strong hover:bg-surface disabled:opacity-50">{tc("actions.cancel")}</button>
            <button type="button" onClick={saveNote} disabled={saving || notes.trim().length === 0} className="rounded-sm bg-action px-4 py-2 text-sm font-extrabold text-action-fg hover:bg-action-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action disabled:opacity-50">{saving ? tc("states.loading") : tc("actions.save")}</button>
          </>
        }
      >
        {/* Recent adaptive-lesson summaries for this client (specs/05, Spec 4):
            the therapist reads the GENTLE projection — the server trims graded
            mastery numbers and itemized observations from the payload itself,
            and this section renders only the reduced fields (supports, breaks,
            confidence, honest per-session counts). */}
        {active?.learnerId && <GentleLessonShellSummariesSection learnerId={active.learnerId} className="mb-5 mt-0" />}
        <label htmlFor={educator ? "session-note" : undefined} className="mb-2 block text-sm font-extrabold text-slate-700">{t("note")}</label>
        <textarea
          id={educator ? "session-note" : undefined}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={5}
          disabled={saving}
          placeholder={activeUpcoming ? t("prepPlaceholder") : t("notePlaceholder")}
          className="w-full resize-none rounded-md border-[1.5px] border-default bg-card px-3.5 py-2.5 text-base text-ink outline-none placeholder:text-muted-faint focus-within:border-action focus-visible:border-action focus-visible:ring-4 focus-visible:ring-action/15 disabled:opacity-60"
        />
        {notesLoadFailed && (
          <p className="mt-3 text-xs font-bold text-rose-700">{t("notesLoadError")}</p>
        )}
        {existing.length > 0 && (
          <div className="mt-4 flex flex-col gap-2">
            {existing.map((n) => (
              <div key={n.id} className="rounded-md border border-subtle bg-surface px-3.5 py-2.5">
                <div className="mb-1 text-xs font-extrabold uppercase tracking-wide text-muted-faint">
                  {/* GL-F06: the canonical states. A draft is a working copy
                      (what "prep" meant); a filed note carries its version so
                      an amendment is visible as one. */}
                  {n.state === "draft"
                    ? t("prep")
                    : n.version > 1
                      ? t("noteVersion", { version: n.version })
                      : t("note")}{" "}
                  · {educator ? <SessionTime at={n.createdAt} /> : formatTime(n.createdAt)}
                </div>
                <div className="whitespace-pre-wrap text-sm text-ink">{n.body}</div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </CarePage>
  );
}
