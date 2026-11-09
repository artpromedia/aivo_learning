"use client";

/**
 * Round-2 SPED/school work-queue actions — each backed by a real, audited
 * endpoint with server read-back (never an optimistic echo):
 *
 *  - EscalateIepButton   POST /admin/schools/:id/iep/:learnerId/escalate
 *                        (admin-svc verifies the finalised IEP + review
 *                        date, fans out durable task-center rows to the
 *                        school's admins, appends the hash-chained audit).
 *  - ConsentGapPanel     the REAL gap set (unbounded count + bounded
 *                        preview) with per-learner resend through
 *                        POST .../consent/:learnerId/resend (comms-svc
 *                        in-app + push; honest 409/502/503 surfaced).
 *  - PolicyLocksCard     GET /api/assessments/baseline-policy-locks —
 *                        org-mandated non-waivable requirements for this
 *                        tenant, with the exception-request flow
 *                        (POST /api/assessments/baseline-policy-exceptions).
 *  - ReassignCaseloadButton
 *                        POST /api/access/caseload/:id/reassign — atomic
 *                        end+create in family-svc with a REQUIRED reason.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { AlertTriangle, ArrowUpRight, Lock, Send } from "lucide-react";
import * as api from "@/lib/api";
import type { BaselinePolicyLocks, SchoolOverview } from "@/lib/api";
import type { Result } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";

// ---------------------------------------------------------------------------
// Escalate an IEP review deadline
// ---------------------------------------------------------------------------

export function EscalateIepButton({ schoolId, learnerId }: { schoolId: string; learnerId: string }) {
  const t = useTranslations("admin.spedActions");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [busy, setBusy] = React.useState(false);
  const [receipt, setReceipt] = React.useState<"escalated" | "already" | null>(null);

  const escalate = async () => {
    if (busy || receipt) return;
    setBusy(true);
    const result = await api.escalateIepDeadline(schoolId, learnerId);
    setBusy(false);
    if (result.status === "success" && result.data) {
      // Server truth: escalated (rows created) vs already escalated (deduped).
      if (result.data.escalated) {
        setReceipt("escalated");
        toast(t("escalateDone", { count: result.data.notified.length }), { tone: "success" });
      } else {
        setReceipt("already");
        toast(t("escalateAlready"), { tone: "default" });
      }
    } else {
      toast(errorText(result.error, t("escalateFailed")), { tone: "error" });
    }
  };

  if (receipt) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted" role="status">
        {receipt === "escalated" ? t("escalatedChip") : t("escalateAlready")}
      </span>
    );
  }
  return (
    <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void escalate()}>
      <ArrowUpRight className="size-3.5" aria-hidden />
      {busy ? t("escalating") : t("escalate")}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Consent gaps: real preview rows + resend
// ---------------------------------------------------------------------------

export function ConsentGapPanel({
  schoolId,
  summary,
  onChanged,
}: {
  schoolId: string;
  summary: NonNullable<SchoolOverview["parentAcknowledgmentsSummary"]>;
  onChanged: () => void;
}) {
  const t = useTranslations("admin.spedActions");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [busyLearnerId, setBusyLearnerId] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState<Record<string, true>>({});
  const preview = summary.consentGapPreview ?? [];

  if (summary.consentGapCount === 0) return null;

  const resend = async (learnerId: string) => {
    if (busyLearnerId) return;
    setBusyLearnerId(learnerId);
    const result = await api.resendConsentRequest(schoolId, learnerId);
    setBusyLearnerId(null);
    if (result.status === "success") {
      setSent((s) => ({ ...s, [learnerId]: true }));
      toast(t("resendDone"), { tone: "success" });
      onChanged(); // re-read the overview — the gap set is server truth
    } else {
      // Honest failures pass through: already active, rate-limited, comms down.
      toast(errorText(result.error, t("resendFailed")), { tone: "error" });
    }
  };

  return (
    <div className="rounded-lg border border-warning/40 bg-warning/5 p-4">
      <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <AlertTriangle className="size-4 text-warning" aria-hidden />
        {t("consentGapsHeading", { count: summary.consentGapCount })}
      </h3>
      <p className="mt-1 text-xs text-muted">{t("consentGapsSub")}</p>
      {preview.length > 0 ? (
        <ul className="mt-3 divide-y divide-border">
          {preview.map((row) => (
            <li key={row.learnerId} className="flex items-center justify-between gap-3 py-2">
              <span className="truncate text-sm font-medium text-foreground">{row.learnerName}</span>
              {sent[row.learnerId] ? (
                <span className="text-xs font-semibold text-muted" role="status">
                  {t("resendSentChip")}
                </span>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busyLearnerId !== null}
                  onClick={() => void resend(row.learnerId)}
                >
                  <Send className="size-3.5" aria-hidden />
                  {busyLearnerId === row.learnerId ? t("resending") : t("resend")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        // The count is real but the preview read didn't include rows —
        // say so instead of showing an empty-but-implied-complete list.
        <p className="mt-3 text-xs text-muted" role="status">{t("consentGapsNoPreview")}</p>
      )}
      {summary.consentGapPreviewTruncated ? (
        <p className="mt-2 text-xs text-muted" role="status">
          {t("consentGapsTruncated", { shown: preview.length, total: summary.consentGapCount })}
        </p>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inherited policy locks + exception requests
// ---------------------------------------------------------------------------

export function PolicyLocksCard() {
  const t = useTranslations("admin.spedActions");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [requesting, setRequesting] = React.useState<{ requirementId: string; learnerName: string; evidenceType: string } | null>(null);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const locks = useResult<BaselinePolicyLocks>(() => api.getBaselinePolicyLocks({ includeRows: true }), []);

  // Absent-until-backed: an unreadable locks endpoint renders the honest
  // unavailable line; a tenant with zero org-mandated locks renders nothing.
  if (locks.status === "loading") return null;
  if (locks.status === "error") {
    return (
      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-xl font-semibold text-foreground">
          <Lock className="size-5 text-primary" aria-hidden />
          {t("locksTitle")}
        </h2>
        <p className="text-sm text-muted" role="status">{t("locksUnavailable")}</p>
      </section>
    );
  }
  const data = locks.data;
  if (!data || (data.lockedRequirements === 0 && data.pendingExceptions === 0)) return null;

  const submit = async () => {
    if (!requesting || busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      toast(t("exceptionReasonRequired"), { tone: "error" });
      return;
    }
    setBusy(true);
    const result = await api.requestPolicyException(requesting.requirementId, trimmed);
    setBusy(false);
    if (result.status === "success") {
      toast(t("exceptionRequested"), { tone: "success" });
      setRequesting(null);
      setReason("");
      locks.reload(); // read-back: the row now shows its pending exception
    } else {
      toast(errorText(result.error, t("exceptionFailed")), { tone: "error" });
    }
  };

  return (
    <section className="space-y-3">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold text-foreground">
          <Lock className="size-5 text-primary" aria-hidden />
          {t("locksTitle")}
        </h2>
        <p className="text-sm text-muted">
          {t("locksSub", {
            locked: data.lockedRequirements,
            learners: data.learnersUnderOrgPolicy,
            pending: data.pendingExceptions,
          })}
        </p>
      </div>
      {data.rows && data.rows.length > 0 ? (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/30 text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">{t("locksLearnerCol")}</th>
                <th className="px-4 py-3 font-medium">{t("locksRequirementCol")}</th>
                <th className="px-4 py-3 font-medium">{t("locksSourceCol")}</th>
                <th className="px-4 py-3 text-right font-medium">
                  <span className="sr-only">{t("locksActionsCol")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.rows.map((row) => (
                <tr key={row.requirementId} className="hover:bg-muted/10">
                  <td className="px-4 py-3 font-medium text-foreground">{row.learnerName}</td>
                  <td className="px-4 py-3 text-muted">{row.evidenceType}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-muted/20 px-2 py-0.5 text-xs font-medium text-muted-strong">
                      <Lock className="size-3" aria-hidden />
                      {t(`locksSource.${row.source === "programme" ? "programme" : "district"}`)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.pendingExceptionId ? (
                      <span className="text-xs font-semibold text-muted" role="status">
                        {t("exceptionPendingChip")}
                      </span>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setRequesting({
                            requirementId: row.requirementId,
                            learnerName: row.learnerName,
                            evidenceType: row.evidenceType,
                          })
                        }
                      >
                        {t("requestException")}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.rowsTruncated ? (
            <p className="border-t border-border bg-muted/20 px-4 py-2 text-xs text-muted" role="status">
              {t("locksTruncated", { shown: data.rows.length, total: data.lockedRequirements })}
            </p>
          ) : null}
        </div>
      ) : null}
      <Modal
        open={requesting !== null}
        onClose={() => {
          setRequesting(null);
          setReason("");
        }}
        title={requesting ? t("exceptionModalTitle", { learner: requesting.learnerName }) : ""}
      >
        {requesting ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              {t("exceptionModalBody", { requirement: requesting.evidenceType })}
            </p>
            <label htmlFor="exception-reason" className="block text-sm font-semibold text-foreground">
              {t("exceptionReasonLabel")}
            </label>
            <textarea
              id="exception-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full rounded-input border border-default bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setRequesting(null);
                  setReason("");
                }}
              >
                {t("cancel")}
              </Button>
              <Button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void submit()}>
                {busy ? t("exceptionSubmitting") : t("exceptionSubmit")}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Rebalance a caseload assignment
// ---------------------------------------------------------------------------

export function ReassignCaseloadButton({
  assignmentId,
  learnerName,
  currentTherapistId,
  onDone,
}: {
  assignmentId: string;
  learnerName: string;
  currentTherapistId: string;
  onDone: () => void;
}) {
  const t = useTranslations("admin.spedActions");
  const errorText = useErrorText();
  const { toast } = useToast();
  const [open, setOpen] = React.useState(false);
  const [target, setTarget] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  // The REAL tenant therapist directory (Round 3) — every therapist a
  // caseload could move to, not just those already carrying one. Loads
  // only when the modal opens; an unreadable directory renders its honest
  // state inside the modal, never a silently shorter list.
  const directory = useResult<api.SchoolTherapistRow[]>(
    () =>
      open
        ? api.listSchoolTherapists()
        : Promise.resolve({ status: "success", data: [] } satisfies Result<api.SchoolTherapistRow[]>),
    [open],
  );
  const candidates =
    directory.status === "success"
      ? (directory.data ?? []).filter((row) => row.id !== currentTherapistId && row.deactivatedAt === null)
      : [];

  const submit = async () => {
    if (busy || !target || reason.trim().length < 3) return;
    setBusy(true);
    const result = await api.reassignCaseload(assignmentId, target, reason.trim());
    setBusy(false);
    if (result.status === "success") {
      toast(t("reassignDone", { learner: learnerName }), { tone: "success" });
      setOpen(false);
      setTarget("");
      setReason("");
      onDone(); // server re-read: both caseloads refresh from the read-back
    } else {
      toast(errorText(result.error, t("reassignFailed")), { tone: "error" });
    }
  };

  return (
    <>
      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(true)}>
        {t("reassign")}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t("reassignModalTitle", { learner: learnerName })}
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">{t("reassignModalBody")}</p>
          <label htmlFor="reassign-target" className="block text-sm font-semibold text-foreground">
            {t("reassignTargetLabel")}
          </label>
          {directory.status === "loading" ? (
            <p className="text-sm text-muted" role="status">{t("reassignDirectoryLoading")}</p>
          ) : directory.status === "error" ? (
            <p className="text-sm text-muted" role="status">{t("reassignDirectoryUnavailable")}</p>
          ) : candidates.length === 0 ? (
            <p className="text-sm text-muted">{t("reassignNoOtherTherapists")}</p>
          ) : (
          <select
            id="reassign-target"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="w-full rounded-input border border-default bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">{t("reassignTargetPlaceholder")}</option>
            {candidates.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name || opt.email || opt.id}
              </option>
            ))}
          </select>
          )}
          <label htmlFor="reassign-reason" className="block text-sm font-semibold text-foreground">
            {t("reassignReasonLabel")}
          </label>
          <textarea
            id="reassign-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={500}
            className="w-full rounded-input border border-default bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button
              type="button"
              disabled={busy || !target || reason.trim().length < 3}
              onClick={() => void submit()}
            >
              {busy ? t("reassignSubmitting") : t("reassignSubmit")}
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
