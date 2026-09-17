"use client";

/**
 * D05 — RequestDetail + ContributionResponse + CompletionReceipt for an
 * observation request (B12).
 *
 * Truths this component keeps:
 *  - the request is readable only while the server still lists it for the
 *    viewer (current-grant recheck lives server-side); anything else is the
 *    SAFE not-available state — no child data, no error dump;
 *  - submit is response-then-completion: the observation saves first, then
 *    completion references it as evidence. A failure after the save shows
 *    the honest partial ("your observation is safe") and Retry re-attempts
 *    ONLY completion — never a second observation;
 *  - a withdrawn request keeps the draft private and says so calmly;
 *  - the draft is keyed to THIS request id, never another child's request.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import { ChevronLeft } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";

type Phase =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "completing"; observationId: string }
  | { kind: "saved_not_completed"; observationId: string }
  | { kind: "withdrawn" }
  | { kind: "failed" }
  | { kind: "done"; deduped: boolean };

const draftKey = (requestId: string) => `aivo.task-request-draft.${requestId}`;

export function RequestRespondClient({ requestId }: { requestId: string }) {
  const t = useTranslations("careTeam.respond");
  const format = useFormatter();
  const requests = useResult(() => api.listTaskRequests("received"), []);
  const [notes, setNotes] = React.useState("");
  const [phase, setPhase] = React.useState<Phase>({ kind: "idle" });

  // Draft keyed to THIS request — restored on mount, cleared on completion.
  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem(draftKey(requestId));
      if (stored) setNotes(stored);
    } catch {
      /* storage unavailable — drafting still works in memory */
    }
  }, [requestId]);
  React.useEffect(() => {
    try {
      if (notes) window.localStorage.setItem(draftKey(requestId), notes);
    } catch {
      /* best-effort */
    }
  }, [notes, requestId]);

  if (requests.status === "loading") return <Loading label={t("title")} />;

  const request =
    requests.status === "success"
      ? (requests.data ?? []).find((r) => String(r.id) === requestId)
      : undefined;

  // B12 safe denial: not listed for this viewer (revoked access, withdrawn
  // by the requester, or never theirs) — one calm state, no child data.
  if (!request || request.status === "WITHDRAWN") {
    const withdrawn = request?.status === "WITHDRAWN" || phase.kind === "withdrawn";
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          title={withdrawn ? t("withdrawnTitle") : t("notAvailableTitle")}
          body={withdrawn ? t("withdrawnBody") : t("notAvailableBody")}
        />
        <div className="mt-4 text-center">
          <Link href="/caregiver" className="text-[13px] font-extrabold text-primary">
            {t("backHome")}
          </Link>
        </div>
      </div>
    );
  }

  if (request.status === "COMPLETED" || phase.kind === "done") {
    return (
      <div className="mx-auto max-w-xl py-8">
        <div role="status" className="rounded-card border border-emerald-200 bg-emerald-50 p-5">
          <p className="text-[15px] font-bold text-emerald-800">✓ {t("doneTitle")}</p>
          <p className="mt-1 text-[13px] leading-5 text-emerald-800">{t("doneBody")}</p>
          <Link
            href="/caregiver"
            className="mt-3 inline-flex min-h-[44px] items-center rounded-input border border-emerald-300 bg-card px-4 text-[13px] font-bold text-emerald-800"
          >
            {t("backHome")}
          </Link>
        </div>
      </div>
    );
  }

  async function completeWith(observationId: string) {
    setPhase({ kind: "completing", observationId });
    const completed = await api.completeTaskRequest(requestId, {
      kind: "observation",
      id: observationId,
    });
    if (completed.status === "success") {
      try {
        window.localStorage.removeItem(draftKey(requestId));
      } catch {
        /* best-effort */
      }
      setPhase({ kind: "done", deduped: completed.data?.deduped === true });
      return;
    }
    // 409 on a WITHDRAWN request: the note stays a private draft.
    if (completed.status === "error" && completed.error?.code === "SVC_409") {
      setPhase({ kind: "withdrawn" });
      return;
    }
    // The observation IS saved — only completion is unfinished. Retry
    // re-attempts ONLY this step; it can never duplicate the observation.
    setPhase({ kind: "saved_not_completed", observationId });
  }

  async function submit() {
    if (phase.kind === "saving" || phase.kind === "completing") return;
    if (phase.kind === "saved_not_completed") {
      await completeWith(phase.observationId);
      return;
    }
    if (!notes.trim()) return;
    setPhase({ kind: "saving" });
    const saved = await api.createObservation({
      learnerId: request!.learnerId,
      notes: notes.trim(),
    });
    if (saved.status !== "success" || !saved.data?.id) {
      setPhase({ kind: "failed" });
      return;
    }
    await completeWith(String(saved.data.id));
  }

  const busy = phase.kind === "saving" || phase.kind === "completing";
  const retrying = phase.kind === "saved_not_completed";

  return (
    <div className="mx-auto max-w-xl space-y-4 py-6">
      <Link
        href="/caregiver"
        className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-muted-strong hover:text-ink"
      >
        <ChevronLeft className="size-4" aria-hidden /> {t("backHome")}
      </Link>

      <section aria-labelledby="request-title" className="rounded-card border border-default bg-card p-5">
        <h1 id="request-title" className="text-[17px] font-bold text-ink">
          {t("title")}
        </h1>
        {request.dueAt && (
          <p className="mt-0.5 text-[12px] font-bold text-muted-strong">
            {t("dueBy", {
              date: format.dateTime(new Date(request.dueAt), { month: "short", day: "numeric" }),
            })}
          </p>
        )}
        {request.note && (
          <blockquote className="mt-3 rounded-input border border-default bg-slate-50 px-3 py-2 text-[13px] leading-5 text-ink">
            “{request.note}”
          </blockquote>
        )}

        <label className="mt-4 block">
          <span className="text-[12px] font-bold text-muted-strong">{t("yourObservation")}</span>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={5}
            placeholder={t("placeholder")}
            disabled={retrying}
            className="mt-1 w-full rounded-input border border-default bg-card px-3 py-2 text-[13px] leading-5 text-ink disabled:bg-slate-50"
          />
          <span className="mt-0.5 block text-[11px] text-muted-faint">{t("draftNote")}</span>
        </label>

        {phase.kind === "failed" && (
          <p role="alert" className="mt-2 text-[12px] font-bold text-rose-700">
            {t("saveFailed")}
          </p>
        )}
        {retrying && (
          <p role="alert" className="mt-2 rounded-input border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] font-bold text-amber-900">
            ◐ {t("savedNotCompleted")}
          </p>
        )}

        <button
          type="button"
          disabled={busy || (!retrying && !notes.trim())}
          onClick={() => void submit()}
          className="mt-3 min-h-[44px] rounded-input bg-primary px-5 text-[13px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-50"
        >
          {busy ? t("sending") : retrying ? t("retryCompletion") : t("submitAndComplete")}
        </button>
      </section>
    </div>
  );
}
