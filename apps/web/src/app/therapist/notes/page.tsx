"use client";

/**
 * Therapist session notes (GL-F06).
 *
 * WHAT THIS PAGE USED TO DO
 *
 * It POSTed a COLLABORATION INSIGHT
 * (`/api/family/collaboration/:learnerId/insight`) with no sessionId at all.
 * Three consequences:
 *
 *   * the note could never clear the session's outstanding-note obligation,
 *     so a therapist saved successfully and was still told a note was due;
 *   * it never appeared in the mobile client's note history, which read
 *     caregiver observations, nor in the fourth path's own database;
 *   * the textarea state was NOT keyed to the active learner. Switching
 *     learners in the context switcher kept the typed text, and the next
 *     save filed it under the NEW learner — a clinical note about one child
 *     recorded against another.
 *
 * It now writes through the canonical session-note domain: a note belongs to
 * a SESSION, the draft is keyed by (learner, session) so a context switch
 * cannot carry text across, and the server re-verifies the learner and
 * refuses a mismatch rather than reassigning it.
 */

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Lock } from "lucide-react";
import { TherapistContextSwitcher, TherapistNameError } from "@/components/therapist/TherapistContextSwitcher";
import {
  useRequestedTherapistLearner,
  useTherapistExactRouteOverride,
} from "@/components/therapist/TherapistScope";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import type { SessionNote } from "@/lib/api";
import { versionConflictDetail } from "@/lib/api/wire/session-notes";
import type { Session } from "@/lib/contracts/types";
import { formatTimeRange } from "@/lib/time";
import { sessionNoteRequestFor, type SessionNoteRequestSlot } from "@/lib/therapy/sessionNoteRequest";
import { CarePage, CarePageHeader } from "@/components/care-workspace/CarePage";

type SaveState =
  | { kind: "idle" }
  | { kind: "saving"; state: "draft" | "final" }
  | { kind: "saved"; state: "draft" | "final"; clearedNotesDue: boolean }
  | { kind: "error"; message: string }
  | { kind: "conflict"; currentVersion: number; currentBody: string };

/** Drafts are keyed so a context switch can never carry text across. */
const draftKey = (learnerId: string, sessionId: string) => `${learnerId}::${sessionId}`;

export default function TherapistNotesPage() {
  const t = useTranslations("therapist.notes");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const search = useSearchParams();
  const exactRoute = useTherapistExactRouteOverride();
  const requestedLearnerId = exactRoute.unpinned ? null : search.get("learner");
  const requestedSessionId = exactRoute.unpinned ? null : search.get("session");
  const { scope, selectionLoading, unavailable } =
    useRequestedTherapistLearner(requestedLearnerId);
  const { status, has, activeLearner, nameFor } = scope;
  const hasExactQuery = Boolean(requestedLearnerId || requestedSessionId);
  const pageTitle = activeLearner
    ? `${t("title")} · ${nameFor(activeLearner.learnerId) ?? tc("nameUnavailable")}`
    : t("title");
  const pageDescription = activeLearner
    ? t("forLearner", { learner: nameFor(activeLearner.learnerId) ?? tc("nameUnavailable") })
    : t("selectLearner");
  const learnerId = requestedLearnerId ?? activeLearner?.learnerId ?? null;
  const exactLearnerReadEnabled =
    status === "ready" &&
    (!requestedLearnerId || (!selectionLoading && !unavailable));

  const sessions = useResult<Session[]>(
    () =>
      requestedLearnerId && !exactLearnerReadEnabled
        ? Promise.resolve({ status: "success", data: [] } as never)
        : status !== "ready"
          ? Promise.resolve({ status: "success", data: [] } as never)
          : api.listTherapySessions(),
    [requestedLearnerId, exactLearnerReadEnabled, status, scope.activeLearnerId],
  );
  const [sessionId, setSessionId] = React.useState<string | null>(null);

  /**
   * One draft per (learner, session). Keeping a map rather than a single
   * string is the fix: the pre-fix page held ONE `note` string, so switching
   * learners carried the text to the next save.
   */
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [save, setSave] = React.useState<SaveState>({ kind: "idle" });
  const clearRoute = exactRoute.clearExactRoute;
  const clearExactRoute = React.useCallback(() => {
    setSessionId(null);
    setSave({ kind: "idle" });
    clearRoute();
  }, [clearRoute]);
  /**
   * The idempotency key of the submission in flight: a retry of the SAME
   * submission reuses it (one note, never two); edited text or another state
   * mints a fresh one (lib/therapy/sessionNoteRequest.ts, P05).
   */
  const requestRef = React.useRef<SessionNoteRequestSlot | null>(null);

  // Sessions for the ACTIVE learner only. A session belonging to another
  // learner must never be selectable here.
  const learnerSessions = React.useMemo(
    () => (sessions.data ?? []).filter((s) => s.learnerId === learnerId && (!requestedSessionId || s.id === requestedSessionId)),
    [sessions.data, learnerId, requestedSessionId],
  );

  // When the learner changes, the selected session is no longer theirs.
  React.useEffect(() => {
    setSessionId((current) =>
      current && learnerSessions.some((s) => s.id === current) ? current : (learnerSessions[0]?.id ?? null),
    );
    setSave({ kind: "idle" });
  }, [learnerId, learnerSessions]);

  const notes = useResult<SessionNote[]>(
    () =>
      sessionId && exactLearnerReadEnabled
        ? api.listSessionNotes({ sessionId })
        : Promise.resolve({ status: "success", data: [] } as never),
    [sessionId, exactLearnerReadEnabled],
  );

  const key = learnerId && sessionId ? draftKey(learnerId, sessionId) : null;
  const body = key ? (drafts[key] ?? "") : "";
  const filed = (notes.data ?? []).find((n) => n.state !== "draft") ?? null;

  if (status === "loading" || selectionLoading) {
    return (
      <CarePage width="narrow">
        <CarePageHeader title={pageTitle} description={pageDescription} />
        <Loading label={tc("states.loading")} card />
      </CarePage>
    );
  }
  if (status === "error") {
    return (
      <CarePage width="narrow">
        <CarePageHeader title={pageTitle} description={pageDescription} />
        <ErrorState
          title={t("sessionsError")}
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
        <TherapistContextSwitcher onContextChange={clearExactRoute} />
        <CarePageHeader title={pageTitle} description={pageDescription} />
        <EmptyState
          title={tc("states.notFoundTitle")}
          body={tc("states.notFoundBody")}
          variant="compact"
        />
      </CarePage>
    );
  }
  if (status === "ready" && scope.learners.length === 0) {
    return (
      <CarePage width="narrow">
        <CarePageHeader title={pageTitle} description={pageDescription} />
        <TherapistContextSwitcher onContextChange={clearExactRoute} />
      </CarePage>
    );
  }
  const allowed = has("therapist.notes.write");

  async function submit(state: "draft" | "final") {
    if (!learnerId || !sessionId || !body.trim()) return;
    // The key is captured HERE, before the await: if the learner changes
    // mid-flight, the response must not be applied to the new context.
    const submittedKey = draftKey(learnerId, sessionId);
    const request = sessionNoteRequestFor(requestRef.current, { learnerId, sessionId, state, body });
    requestRef.current = request;
    setSave({ kind: "saving", state });
    const res = await api.saveSessionNote({
      sessionId,
      // Sent for VERIFICATION, not as authority: the service checks it
      // against the session's own learner and refuses a mismatch.
      learnerId,
      body,
      state,
      clientRequestId: request.id,
      ...(state === "final" && filed ? { baseVersion: filed.version } : {}),
    });

    if (res.status === "success" && res.data) {
      requestRef.current = null;
      setSave({
        kind: "saved",
        state,
        clearedNotesDue: res.data.clearedNotesDue,
      });
      if (state === "final") {
        setDrafts((d) => {
          const next = { ...d };
          delete next[submittedKey];
          return next;
        });
      }
      notes.reload();
      return;
    }

    const code = res.error?.code ?? "";
    const conflict = versionConflictDetail(res.error);
    if (conflict) {
      // The server's current note travels in the typed error's details.
      setSave({ kind: "conflict", ...conflict });
      notes.reload();
      return;
    }
    // A key that already names a different write: nothing was saved, and a
    // fresh key lets the author re-submit this text as its own write.
    if (code === "idempotency_key_conflict") requestRef.current = null;
    setSave({
      kind: "error",
      message:
        code === "learner_mismatch"
          ? t("learnerMismatch")
          : (errorText(res.error, t("saveFailed"))),
    });
  }

  return (
    <CarePage width="narrow">
      <TherapistContextSwitcher onContextChange={clearExactRoute} />
      <CarePageHeader
        title={pageTitle}
        description={pageDescription}
      />

      {activeLearner && <TherapistNameError />}
      {!allowed ? (
        <div className="mt-5 rounded-lg border border-default bg-card p-5">
          <div className="mb-2 flex items-center gap-2 text-sm font-extrabold text-muted">
            <Lock className="size-4" aria-hidden /> {t("lockedTitle")}
          </div>
          <p className="text-sm text-muted">{t("lockedBody")}</p>
        </div>
      ) : !learnerId ? (
        <EmptyState title={t("selectLearner")} variant="compact" />
      ) : (
        <>
          {sessions.status === "loading" && <Loading label={tc("states.loading")} card />}
          {sessions.status === "error" && (
            <ErrorState
              title={t("sessionsError")}
              code={sessions.error?.code}
              onRetry={sessions.reload}
              retryLabel={tc("actions.tryAgain")}
              helpLabel={tc("actions.getHelp")}
            />
          )}
          {sessions.status === "success" && learnerSessions.length === 0 && (
            <EmptyState title={hasExactQuery ? tc("states.notFoundTitle") : t("noSessions")} body={hasExactQuery ? tc("states.notFoundBody") : t("noSessionsBody")} variant="compact" />
          )}

          {learnerSessions.length > 0 && (
            <form
              className="mt-5 rounded-lg border border-default bg-card p-5 "
              onSubmit={(e) => {
                e.preventDefault();
                void submit("final");
              }}
            >
              {/* A note belongs to a SESSION. The pre-fix page had no session
                  at all, which is why it could not clear the obligation. */}
              <label
                htmlFor="therapy-session"
                className="block text-xs font-extrabold uppercase tracking-[0.08em] text-muted"
              >
                {t("sessionLabel")}
              </label>
              <select
                id="therapy-session"
                value={sessionId ?? ""}
                onChange={(e) => {
                  setSessionId(e.target.value || null);
                  setSave({ kind: "idle" });
                  requestRef.current = null;
                }}
                className="mt-2 w-full rounded-sm border border-default bg-card p-2.5 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
              >
                {learnerSessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {new Date(s.startsAt).toLocaleDateString()} ·{" "}
                    {formatTimeRange(s.startsAt, s.endsAt)}
                    {s.discipline ? ` · ${s.discipline}` : ""}
                    {s.hasNote ? ` · ${t("hasNote")}` : ` · ${t("noteDue")}`}
                  </option>
                ))}
              </select>

              <label
                htmlFor="therapy-note"
                className="mt-4 block text-xs font-extrabold uppercase tracking-[0.08em] text-muted"
              >
                {t("noteLabel")}
              </label>
              <textarea
                id="therapy-note"
                value={body}
                onChange={(e) => {
                  if (!key) return;
                  setDrafts((d) => ({ ...d, [key]: e.target.value }));
                  setSave({ kind: "idle" });
                }}
                className="mt-2 h-40 w-full rounded-sm border border-default bg-card p-3 text-sm text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                placeholder={t("placeholder")}
                required
              />

              {filed && (
                <p className="mt-2 text-xs font-bold text-amber-700">
                  {t("amendWarning", { version: filed.version })}
                </p>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={save.kind === "saving" || !body.trim()}
                  className="rounded-md bg-action px-4 py-2 text-sm font-extrabold text-white disabled:opacity-50"
                >
                  {save.kind === "saving" && save.state === "final"
                    ? t("saving")
                    : filed
                      ? t("fileAmendment")
                      : t("fileNote")}
                </button>
                <button
                  type="button"
                  onClick={() => void submit("draft")}
                  disabled={save.kind === "saving" || !body.trim()}
                  className="rounded-md border border-default px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-50"
                >
                  {save.kind === "saving" && save.state === "draft" ? t("saving") : t("saveDraft")}
                </button>

                {save.kind === "saved" && (
                  <span className="text-xs font-extrabold text-emerald-600" role="status">
                    {save.state === "draft"
                      ? t("draftSaved")
                      : save.clearedNotesDue
                        ? t("filedAndCleared")
                        : t("saved")}
                  </span>
                )}
                {save.kind === "error" && (
                  <span className="text-xs font-extrabold text-rose-700" role="alert">
                    {save.message}
                  </span>
                )}
              </div>

              {save.kind === "conflict" && (
                <div
                  className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3"
                  role="alert"
                >
                  <p className="text-xs font-extrabold text-amber-800">
                    {t("conflictTitle", { version: save.currentVersion })}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs text-amber-900">
                    {save.currentBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      notes.reload();
                      setSave({ kind: "idle" });
                    }}
                    className="mt-2 rounded-md border border-amber-300 px-3 py-1.5 text-xs font-extrabold text-amber-900"
                  >
                    {t("conflictReload")}
                  </button>
                </div>
              )}
            </form>
          )}

          {/* The SHARED history — the same rows the mobile client reads. */}
          {sessionId && (notes.data ?? []).length > 0 && (
            <section className="mt-5">
              <h2 className="text-sm font-extrabold uppercase tracking-[0.08em] text-muted">
                {t("historyTitle")}
              </h2>
              <ul className="mt-2 flex flex-col gap-2">
                {(notes.data ?? []).map((n) => (
                  <li key={n.id} className="rounded-lg border border-default bg-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-muted">
                      <span>{t("versionLabel", { version: n.version })}</span>
                      <span>{new Date(n.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-sm text-ink">{n.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </CarePage>
  );
}
