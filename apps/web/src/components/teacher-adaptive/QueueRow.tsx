"use client";
/**
 * InterventionQueueRow (TEACHER-QUEUE-02, component spec 16):
 * learner · type · urgency · reason summary · evidence (real check ids +
 * freshness, deep link to the learner) · proposed action · actions.
 *
 * Honesty contract:
 *   · type + urgency are chips with TEXT labels (tone never carries meaning
 *     alone; red is never used for learner performance);
 *   · Dismiss records a durable ledger event via the injected mutation — a
 *     typed `unavailable` result renders the designed honest-unavailable
 *     notice and the row STAYS OPEN (nothing fake-succeeds);
 *   · Approve is wired to a typed `unavailable` result until the platform
 *     action ledger exists — the button works, the outcome is honest.
 * All copy resolves through the `teacherAdaptive` catalog. Targets ≥44px.
 */
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ChipTone } from "@aivo/adaptive-states";
import { StateChip } from "@/components/adaptive/StateChip";
import type {
  QueueReasonCode,
  QueueRowType,
  QueueRowVM,
  QueueUrgency,
} from "@/server/services/adaptive-teacher/types";
import type { QueueMutationResult } from "./api";

const TYPE_TONE: Record<QueueRowType, ChipTone> = {
  "review-overdue": "supported",
  "fragile-retention": "checking",
  "stale-evidence": "early",
  "support-effective": "positive",
};
const TYPE_KEY: Record<QueueRowType, string> = {
  "review-overdue": "reviewOverdue",
  "fragile-retention": "fragileRetention",
  "stale-evidence": "staleEvidence",
  "support-effective": "supportEffective",
};
const URGENCY_TONE: Record<QueueUrgency, ChipTone> = {
  high: "checking",
  medium: "early",
  low: "unknown",
  info: "positive",
};

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export interface QueueRowProps {
  row: QueueRowVM;
  /** Records a durable dismissal; resolves honest unavailable when it cannot. */
  onDismiss: (reason: string) => Promise<QueueMutationResult>;
  /** Typed unavailable until the platform action ledger exists. */
  onApprove: () => QueueMutationResult;
  /** Called with the durable receipt id after a REAL recorded dismissal. */
  onRecorded?: (receiptId: string) => void;
}

export function QueueRow({ row, onDismiss, onApprove, onRecorded }: QueueRowProps) {
  const t = useTranslations("teacherAdaptive.queue");
  const [dismissOpen, setDismissOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ title: string; body: string } | null>(null);
  const [recorded, setRecorded] = useState<string | null>(null);

  const reasonText = (code: QueueReasonCode): string => {
    switch (code) {
      case "reviews-due":
        return t("reason.reviewsDue", { count: row.evidence.dueCount ?? 0 });
      case "oldest-overdue-days":
        return t("reason.oldestOverdueDays", { days: row.evidence.overdueDays ?? 0 });
      case "restored-recent":
        return t("reason.restoredRecent", { count: row.evidence.restoredCount ?? 0 });
      case "no-sessions-yet":
        return t("reason.noSessionsYet");
      case "last-session-days-ago":
        return t("reason.lastSessionDaysAgo", { days: row.evidence.daysSinceLastSession ?? 0 });
      case "remembered-recent":
        return t("reason.rememberedRecent", { count: row.evidence.rememberedCount ?? 0 });
    }
  };

  const dismissed = row.status === "dismissed" || recorded != null;

  const runApprove = () => {
    const result = onApprove();
    if (!result.ok) {
      setNotice({ title: t("actions.approveUnavailableTitle"), body: t("actions.approveUnavailableBody") });
    }
  };

  const runDismiss = async () => {
    const trimmed = reason.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      const result = await onDismiss(trimmed);
      if (result.ok) {
        setRecorded(result.receipt.id);
        setDismissOpen(false);
        onRecorded?.(result.receipt.id);
      } else if (result.state === "unavailable" && result.reason === "no-durable-ledger") {
        setDismissOpen(false);
        setNotice({ title: t("actions.dismissUnavailableTitle"), body: t("actions.dismissUnavailableBody") });
      } else {
        setDismissOpen(false);
        setNotice({ title: t("actions.actionFailed"), body: t("actions.dismissUnavailableBody") });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <li
      data-testid="queue-row"
      data-row-id={row.id}
      className={
        "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm " + (dismissed ? "opacity-70" : "")
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[15px] font-extrabold text-slate-900">{row.learnerRef.name}</span>
        <span className="text-[12px] font-bold text-slate-500">
          {t("grade", { grade: row.learnerRef.grade })}
        </span>
        <StateChip tone={TYPE_TONE[row.type]}>{t("type." + TYPE_KEY[row.type])}</StateChip>
        <StateChip tone={URGENCY_TONE[row.urgency]}>{t("urgency." + row.urgency)}</StateChip>
        {dismissed ? <StateChip tone="unknown">{t("status.dismissed")}</StateChip> : null}
      </div>

      <ul className="mt-2 space-y-0.5 text-[13px] font-semibold text-slate-600">
        {row.reasonCodes.map((code) => (
          <li key={code}>{reasonText(code)}</li>
        ))}
      </ul>

      <p className="mt-2 text-[13px] font-semibold text-slate-700">
        {t("proposed." + row.proposedActionKey)}
      </p>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-bold text-slate-500">
        <span>
          {t("evidence.label")}
          {": "}
          {row.evidence.freshestAt
            ? t("evidence.freshest", { date: formatDay(row.evidence.freshestAt) })
            : t("evidence.noFreshness")}
        </span>
        {row.evidence.checkIds.length > 0 ? (
          <span className="font-mono text-[11px] text-slate-400" data-testid="evidence-check-ids">
            {t("evidence.checkIds")}: {row.evidence.checkIds.join(", ")}
          </span>
        ) : null}
        <a
          href={"/learners/" + encodeURIComponent(row.learnerRef.id) + "/progress"}
          className="inline-flex min-h-11 items-center font-extrabold text-violet-700 underline underline-offset-2"
        >
          {t("evidence.viewLearner")}
        </a>
      </div>

      {dismissed ? (
        <p className="mt-2 text-[12px] font-semibold text-slate-500" data-testid="dismissed-line">
          {recorded
            ? t("actions.dismissRecorded") + " · " + recorded
            : row.dismissedReason
              ? t("status.dismissedWithReason", { reason: row.dismissedReason })
              : t("status.dismissed")}
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={runApprove}
            className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 text-[13px] font-extrabold text-slate-700 hover:bg-slate-50"
          >
            {t("actions.approve")}
          </button>
          {dismissOpen ? (
            <span className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor={row.id + "-reason"}>
                {t("actions.dismissReasonLabel")}
              </label>
              <input
                id={row.id + "-reason"}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t("actions.dismissReasonPlaceholder")}
                className="min-h-11 rounded-xl border border-slate-300 px-3 text-[13px] font-semibold text-slate-800"
              />
              <button
                type="button"
                onClick={() => void runDismiss()}
                disabled={reason.trim().length === 0 || busy}
                className="inline-flex min-h-11 items-center rounded-full bg-slate-900 px-4 text-[13px] font-extrabold text-white disabled:opacity-40"
              >
                {t("actions.dismissConfirm")}
              </button>
              <button
                type="button"
                onClick={() => setDismissOpen(false)}
                className="inline-flex min-h-11 items-center rounded-full px-3 text-[13px] font-extrabold text-slate-500"
              >
                {t("actions.dismissCancel")}
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setDismissOpen(true)}
              className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-4 text-[13px] font-extrabold text-slate-700 hover:bg-slate-50"
            >
              {t("actions.dismiss")}
            </button>
          )}
        </div>
      )}

      {notice ? (
        <div
          role="status"
          data-testid="honest-unavailable"
          className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3"
        >
          <p className="text-[13px] font-extrabold text-amber-800">{notice.title}</p>
          <p className="mt-0.5 text-[12px] font-semibold text-amber-700">{notice.body}</p>
        </div>
      ) : null}
    </li>
  );
}
