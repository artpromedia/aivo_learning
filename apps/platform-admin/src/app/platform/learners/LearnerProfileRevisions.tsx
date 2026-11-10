"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, Button } from "@/components/primitives";
import type { ConfirmConfig, ConfirmOutcome } from "@/components/ui/ConfirmDialog";
import type { StepUpRun } from "@/components/auth/useStepUp";
import { getLearnerProfileRevisions, reviewLearnerProfileRevision } from "@/lib/platform-api";
import type { Result } from "@/lib/platform-api/types";
import {
  REVIEW_NOTE_MAX,
  SUPPORT_REASON_MAX,
  type LearnerProfileRevisionDetail,
  type LearnerProfileRevisions as Revisions,
  type ProfileReviewAction,
} from "@/lib/platform-api/learner-profile-revisions";

const STATUS: Record<string, { key: string; tone: "warn" | "ok" | "neutral" }> = {
  pending_review: { key: "status.pending_review", tone: "warn" },
  approved: { key: "status.approved", tone: "ok" },
  superseded: { key: "status.superseded", tone: "neutral" },
};
const REASONS = new Set(["baseline", "evidence_synthesis", "recommendation_effect"]);

const ERRORS: Record<string, string> = {
  SUPPORT_REASON_REQUIRED: "errors.reasonRequired",
  FORBIDDEN: "errors.forbidden",
  FORBIDDEN_UPSTREAM: "errors.forbidden",
  NOT_FOUND: "errors.notFound",
  ALREADY_REVIEWED: "errors.alreadyReviewed",
  NOTE_REQUIRED: "errors.noteRequired",
  INVALID_ACTION: "errors.noteRequired",
  SESSION_EXPIRED: "errors.sessionExpired",
  UNAUTHORIZED: "errors.sessionExpired",
  HTTP_401: "errors.sessionExpired",
};

/**
 * Platform placement review of a learner's adaptive-profile revisions. A
 * consumer-family learner has no school reviewer, so a platform admin is the
 * only possible approver. Every read needs the operator's need-to-know reason
 * (sent as the audited x-support-reason) and each approve / reject needs a
 * note, a confirmation and a fresh MFA step-up (`learner.profile_review`).
 */
export function LearnerProfileRevisions({
  learnerId,
  learnerName,
  onConfirm,
  run,
}: {
  learnerId: string;
  learnerName: string;
  onConfirm: (c: ConfirmConfig) => void;
  run: StepUpRun;
}) {
  const t = useTranslations("platformB.learners.profileRevisions");
  const format = useFormatter();
  const ids = useId();
  const [reasonDraft, setReasonDraft] = useState("");
  const [reason, setReason] = useState<string | null>(null);
  const [data, setData] = useState<Result<Revisions> | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const errorText = useCallback((code: string) => t(ERRORS[code] ?? "errors.unavailable"), [t]);
  const when = (iso: string | null) =>
    iso ? format.dateTime(new Date(iso), { dateStyle: "medium", timeStyle: "short" }) : "—";

  const load = useCallback(
    async (why: string) => {
      setData(null);
      setData(await getLearnerProfileRevisions(learnerId, why));
    },
    [learnerId],
  );

  useEffect(() => {
    setReason(null);
    setReasonDraft("");
    setData(null);
    setNote("");
    setNotice(null);
  }, [learnerId]);

  useEffect(() => {
    if (reason) void load(reason);
  }, [reason, load]);

  const submitReason = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = reasonDraft.trim();
    if (trimmed.length < 3) return;
    setNotice(null);
    setReason(trimmed);
  };

  const review = (pending: LearnerProfileRevisionDetail, action: ProfileReviewAction) => {
    const trimmedNote = note.trim();
    if (!reason || !trimmedNote) return;
    const version = pending.profileVersion;
    onConfirm({
      operationKey: `learner.profile_review:${pending.id}:${action}`,
      title: t(action === "approve" ? "approveTitle" : "rejectTitle", { version, name: learnerName }),
      body: t(action === "approve" ? "approveBody" : "rejectBody", { version, name: learnerName }),
      confirmLabel: t(action === "approve" ? "approve" : "reject"),
      tone: action === "approve" ? "danger" : "neutral",
      onConfirm: async (): Promise<ConfirmOutcome> => {
        setBusy(true);
        let stale = false;
        try {
          const outcome = await run(
            "learner.profile_review",
            t(action === "approve" ? "approveAction" : "rejectAction", { version, name: learnerName }),
            async (stepUpToken) => {
              const res = await reviewLearnerProfileRevision(
                learnerId,
                pending.id,
                { action, note: trimmedNote, reason },
                stepUpToken,
              );
              if (res.status !== "error" || res.error === "step_up_required") return res;
              if (res.error === "ALREADY_REVIEWED") stale = true;
              return { ...res, error: errorText(res.error) };
            },
          );
          if (outcome.status === "succeeded") {
            setNotice(t(action === "approve" ? "approvedNotice" : "rejectedNotice", { version }));
            setNote("");
          }
          if (outcome.status === "succeeded" || stale) void load(reason);
          return outcome;
        } finally {
          setBusy(false);
        }
      },
    });
  };

  if (!reason) {
    return (
      <form onSubmit={submitReason} className="flex flex-col gap-2.5" aria-describedby={`${ids}-gate`}>
        <p id={`${ids}-gate`} className="text-xs leading-snug text-slate-500">{t("reasonIntro")}</p>
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-slate-600">{t("reasonLabel")}</span>
          <textarea
            value={reasonDraft}
            onChange={(event) => setReasonDraft(event.target.value)}
            rows={2}
            maxLength={SUPPORT_REASON_MAX}
            required
            placeholder={t("reasonPlaceholder")}
            className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
          />
        </label>
        <div>
          <Button type="submit" variant="secondary" disabled={reasonDraft.trim().length < 3}>
            {t("viewRevisions")}
          </Button>
        </div>
      </form>
    );
  }

  const changeReason = (
    <Button
      variant="ghost"
      className="min-h-8 px-3 py-1 text-xs"
      onClick={() => {
        setReason(null);
        setData(null);
        setNotice(null);
      }}
    >
      {t("changeReason")}
    </Button>
  );

  if (!data) {
    return <p role="status" className="text-xs text-slate-500">{t("loading")}</p>;
  }
  if (data.status !== "success") {
    return (
      <div className="flex flex-col items-start gap-2">
        <p role="alert" className="text-sm text-red-700">
          {data.status === "error" ? errorText(data.error) : t("errors.unavailable")}
        </p>
        {changeReason}
      </div>
    );
  }

  const { revisions, pending, governing } = data.data;
  const hasNote = note.trim().length > 0;
  const sections: Array<[string, string[]]> = pending
    ? [
        [t("strengths"), pending.strengths],
        [t("interests"), pending.interests],
        [t("regulationSupports"), pending.regulationSupports],
        [t("sensoryAccessNeeds"), pending.sensoryAccessNeeds],
        [
          t("accommodations"),
          pending.accommodations.map((a) => (a.required ? t("requiredAccommodation", { name: a.accommodation }) : a.accommodation)),
        ],
        [t("contradictions"), pending.contradictions],
        [t("hypotheses"), pending.hypotheses],
        [t("limitations"), pending.limitations],
      ]
    : [];
  const filled = sections.filter(([, items]) => items.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-500">{t("accessReason", { reason })}</span>
        {changeReason}
      </div>

      {notice ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">
          {notice}
        </p>
      ) : null}

      <p className="text-sm text-slate-600">
        {governing
          ? t("governing", { version: governing.profileVersion, effectiveAt: when(governing.effectiveAt) })
          : t("noGoverning")}
      </p>

      {revisions.length === 0 ? (
        <p className="text-xs text-slate-500">{t("empty")}</p>
      ) : (
        <ul className="overflow-hidden rounded-2xl border border-plane-100" aria-label={t("listLabel")}>
          {revisions.map((r) => {
            const status = STATUS[r.reviewStatus];
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-2 border-b border-plane-50 px-[15px] py-2.5 last:border-b-0">
                <span className="font-mono text-xs font-bold text-ink">{t("version", { version: r.profileVersion })}</span>
                <Badge tone={status?.tone ?? "neutral"}>{t(status?.key ?? "status.unknown")}</Badge>
                {governing?.id === r.id ? <Badge tone="info">{t("governsPlacement")}</Badge> : null}
                <span className="text-xs text-slate-500">
                  {t(REASONS.has(r.revisionReason) ? `reason.${r.revisionReason}` : "reason.other")}
                </span>
                <span className="ml-auto text-xs text-slate-500">
                  {r.reviewedAt
                    ? t("createdReviewed", { created: when(r.createdAt), reviewed: when(r.reviewedAt) })
                    : t("created", { created: when(r.createdAt) })}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {pending ? (
        <section aria-labelledby={`${ids}-pending`} className="flex flex-col gap-3 rounded-2xl border border-amber-200 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id={`${ids}-pending`} className="text-sm font-bold text-ink">
              {t("pendingTitle", { version: pending.profileVersion })}
            </h3>
            <Badge tone="warn">{t("status.pending_review")}</Badge>
            <span className="ml-auto text-xs text-slate-500">{t("created", { created: when(pending.createdAt) })}</span>
          </div>
          {filled.length === 0 ? (
            <p className="text-xs text-slate-500">{t("pendingEmpty")}</p>
          ) : (
            <dl className="flex flex-col gap-2">
              {filled.map(([label, items]) => (
                <div key={label}>
                  <dt className="text-xs font-extrabold text-slate-500">{label}</dt>
                  <dd>
                    <ul className="list-disc ps-5 text-sm text-ink">
                      {items.map((item, i) => <li key={`${label}-${i}`}>{item}</li>)}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
          )}
          <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold leading-snug text-amber-800">
            {t("approveGoverns")}
          </p>
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">{t("noteLabel")}</span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={REVIEW_NOTE_MAX}
              required
              aria-describedby={`${ids}-note-hint`}
              placeholder={t("notePlaceholder")}
              className="w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
            />
            <span id={`${ids}-note-hint`} className="mt-1 block text-xs text-slate-500">{t("noteHint")}</span>
          </label>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="primary" disabled={!hasNote || busy} onClick={() => review(pending, "approve")}>
              {busy ? t("working") : t("approve")}
            </Button>
            <Button variant="danger" disabled={!hasNote || busy} onClick={() => review(pending, "reject")}>
              {t("reject")}
            </Button>
          </div>
        </section>
      ) : (
        <p className="text-xs text-slate-500">{t("noPending")}</p>
      )}
    </div>
  );
}
