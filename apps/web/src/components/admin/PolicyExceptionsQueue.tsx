"use client";

/**
 * District policy-exception queue (Round 2; doc 03: "Policy exception
 * approve — district admin, reason yes, ticket = exception id").
 *
 * Lists the tenant's REAL baseline_policy_exceptions rows. Approval runs
 * under a fresh step-up grant (`config:update`, same scope as every other
 * baseline-policy mutation) and — server-side, in one transaction —
 * applies the waiver on the locked requirement row; denial records the
 * decision with a required reason. Every outcome shown here is the
 * server's read-back of the decided row, never a local echo.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { ShieldQuestion } from "lucide-react";
import * as api from "@/lib/api";
import type { PolicyExceptionRow } from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { isStepUpRequired, BASELINE_POLICY_STEP_UP_SCOPE } from "@/lib/api/baseline-policies-admin";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { Modal } from "@/components/primitives/Modal";
import { Button } from "@/components/primitives/Button";
import { useToast } from "@/components/primitives/Toast";

type PendingDecision = { exception: PolicyExceptionRow; decision: "approve" | "deny" };

export function PolicyExceptionsQueue() {
  const t = useTranslations("admin.policyExceptions");
  const errorText = useErrorText();
  const { toast } = useToast();
  const res = useResult<PolicyExceptionRow[]>(() => api.listPolicyExceptions(), []);
  const [decide, setDecide] = React.useState<PendingDecision | null>(null);
  const [reason, setReason] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [stepUpOpen, setStepUpOpen] = React.useState(false);

  const rows = res.status === "success" ? res.data ?? [] : [];
  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status !== "pending").slice(0, 5);

  const submit = async (stepUpToken?: string) => {
    if (!decide || busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      toast(t("reasonRequired"), { tone: "error" });
      return;
    }
    setBusy(true);
    const result =
      decide.decision === "approve"
        ? await api.approvePolicyException(decide.exception.id, trimmed, stepUpToken)
        : await api.denyPolicyException(decide.exception.id, trimmed);
    setBusy(false);
    if (result.status === "success") {
      toast(decide.decision === "approve" ? t("approved") : t("denied"), { tone: "success" });
      setDecide(null);
      setReason("");
      res.reload(); // read-back: the queue re-reads the decided rows
      return;
    }
    // Approve is step-up gated server-side — challenge, then retry with the
    // fresh single-use grant.
    if (isStepUpRequired(result)) {
      setStepUpOpen(true);
      return;
    }
    toast(errorText(result.error, t("decisionFailed")), { tone: "error" });
  };

  // Empty queue AND no history: render nothing (no vaporware section).
  if (res.status === "success" && rows.length === 0) return null;

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2.5">
        <ShieldQuestion className="size-5 text-primary" aria-hidden />
        <div>
          <h2 className="text-base font-extrabold text-ink">{t("title")}</h2>
          <p className="text-[12px] text-muted">{t("subtitle")}</p>
        </div>
      </div>
      {res.status === "loading" ? (
        <p className="text-[13px] text-muted" role="status">{t("loading")}</p>
      ) : res.status === "error" ? (
        <p className="text-[13px] text-muted" role="status">{t("unavailable")}</p>
      ) : (
        <>
          {pending.length === 0 ? (
            <p className="text-[13px] text-muted">{t("nonePending")}</p>
          ) : (
            <ul className="divide-y divide-subtle rounded-[16px] border border-default bg-card">
              {pending.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-extrabold text-ink">
                      {t("rowTitle", { learner: row.learnerName, requirement: row.evidenceType })}
                    </div>
                    <div className="text-[12px] text-muted">
                      {t("rowMeta", {
                        role: row.requestedRole.toLowerCase(),
                        template: row.templateName ?? t("noTemplate"),
                      })}
                    </div>
                    <div className="mt-0.5 text-[12.5px] text-muted-strong">“{row.reason}”</div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setDecide({ exception: row, decision: "deny" });
                        setReason("");
                      }}
                    >
                      {t("deny")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setDecide({ exception: row, decision: "approve" });
                        setReason("");
                      }}
                    >
                      {t("approve")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {decided.length > 0 ? (
            <ul className="space-y-1">
              {decided.map((row) => (
                <li key={row.id} className="flex flex-wrap items-baseline gap-2 text-[12.5px] text-muted">
                  <span className={`font-extrabold ${row.status === "approved" ? "text-success" : "text-muted-strong"}`}>
                    {t(`status.${row.status}`)}
                  </span>
                  <span className="text-ink">{row.learnerName}</span>
                  <span>· {row.evidenceType}</span>
                  {row.decisionReason ? <span>· “{row.decisionReason}”</span> : null}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}

      <Modal
        open={decide !== null}
        onClose={() => setDecide(null)}
        title={
          decide
            ? t(decide.decision === "approve" ? "approveModalTitle" : "denyModalTitle", {
                learner: decide.exception.learnerName,
              })
            : ""
        }
      >
        {decide ? (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              {t(decide.decision === "approve" ? "approveModalBody" : "denyModalBody", {
                requirement: decide.exception.evidenceType,
              })}
            </p>
            <label htmlFor="exception-decision-reason" className="block text-sm font-semibold text-ink">
              {t("decisionReasonLabel")}
            </label>
            <textarea
              id="exception-decision-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              className="w-full rounded-input border border-default bg-surface px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-primary"
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setDecide(null)}>
                {t("cancel")}
              </Button>
              <Button
                type="button"
                disabled={busy || reason.trim().length < 3}
                onClick={() => void submit()}
              >
                {busy
                  ? t("deciding")
                  : decide.decision === "approve"
                    ? t("approveConfirm")
                    : t("denyConfirm")}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {stepUpOpen && decide ? (
        <StepUpDialog
          action={t("stepUpAction")}
          scope={BASELINE_POLICY_STEP_UP_SCOPE}
          onClose={() => setStepUpOpen(false)}
          onVerified={(token) => {
            setStepUpOpen(false);
            void submit(token);
          }}
        />
      ) : null}
    </section>
  );
}
