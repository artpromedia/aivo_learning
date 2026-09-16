"use client";

import * as React from "react";
import { ShieldCheck, AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import * as api from "@/lib/api";
import type { SafetyReview, TrustSafetyData } from "@/lib/contracts/types";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import { useToast } from "@/components/primitives/Toast";

/**
 * Trust & safety HITL review queue (/admin/safety). Surfaces the open
 * guardrail escalations/crises from GET /api/trust and lets an org admin
 * resolve each one via POST /api/trust/review/:id/resolve:
 *   clear    — closes the item (audited)
 *   escalate — notifies the counselor, keeps it open, raises a crisis signal
 * Both actions confirm first (a misclick on a crisis row must be impossible),
 * then re-fetch the queue so the list always reflects the durable state.
 */
export function SafetyReviewQueue() {
  const t = useTranslations("trust");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();

  const res = useResult<TrustSafetyData>(() => api.getTrustSafety(), []);
  const queue: SafetyReview[] = res.status === "success" && res.data ? res.data.reviewQueue : [];

  const [confirming, setConfirming] = React.useState<{ item: SafetyReview; decision: "clear" | "escalate" } | null>(null);
  const [busy, setBusy] = React.useState(false);

  const submit = async () => {
    if (!confirming || busy) return;
    setBusy(true);
    try {
      const r = await api.resolveSafetyReview(confirming.item.id, confirming.decision);
      if (r.status === "success") {
        toast(confirming.decision === "clear" ? t("toast.reviewCleared") : t("toast.reviewEscalated"), { tone: "success" });
        setConfirming(null);
        res.reload();
      } else {
        toast(errorText(r.error, t("review.actionFailed")), { tone: "error" });
      }
    } catch {
      toast(t("review.actionFailed"), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-5">
        <h1 className="flex items-center gap-3 font-heading text-[28px] font-bold text-ink">
          <ShieldCheck className="size-7 text-primary" aria-hidden />
          {t("review.queueTitle")}
        </h1>
        <p className="max-w-3xl text-sm text-muted-faint">{t("review.queueSub")}</p>
      </div>

      {res.status === "success" && res.data && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {res.data.ai.kpis.map((kpi) => (
            <div key={kpi.label} className="rounded-[18px] border border-default bg-card p-4 shadow-card">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{kpi.label}</div>
              <div className="mt-1 font-heading text-[22px] font-bold" style={{ color: kpi.color }}>
                {kpi.value}
              </div>
              <div className="text-[12px] text-muted-faint">{kpi.note}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        {res.status === "loading" && <Loading label={tc("states.loading")} card={false} />}
        {res.status === "error" && (
          <ErrorState onRetry={res.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {res.status === "success" &&
          (queue.length === 0 ? (
            <EmptyState title={t("review.queueTitle")} body={t("review.empty")} />
          ) : (
            queue.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center gap-3 border-b border-subtle py-3.5 last:border-0"
              >
                <span
                  className={
                    item.severity === "crisis"
                      ? "rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-red-700"
                      : "rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-amber-800"
                  }
                >
                  {item.severity === "crisis" ? t("review.crisis") : t("review.escalation")}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-extrabold text-ink">{item.learner}</div>
                  <div className="truncate text-[12.5px] text-muted-strong">{item.reason}</div>
                  <div className="mt-0.5 flex flex-wrap gap-2 text-[11.5px] text-muted-faint">
                    <span className="tabular-nums">{item.time}</span>
                    {item.notifiedGuardian && <span>· {t("review.notifiedGuardian")}</span>}
                    {item.notifiedCounselor && <span>· {t("review.notifiedCounselor")}</span>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirming({ item, decision: "clear" })}
                  >
                    {t("review.clear")}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={item.notifiedCounselor}
                    onClick={() => setConfirming({ item, decision: "escalate" })}
                  >
                    {t("review.escalate")}
                  </Button>
                </div>
              </div>
            ))
          ))}
      </div>

      {/* Confirmation — the body names the learner so a misclick is obvious
          before the (audited) decision goes out. */}
      <Modal
        open={confirming !== null}
        onClose={() => (busy ? undefined : setConfirming(null))}
        title={confirming?.decision === "escalate" ? t("review.confirmEscalateTitle") : t("review.confirmClearTitle")}
      >
        <p className="text-sm text-muted-strong">
          {confirming
            ? confirming.decision === "escalate"
              ? t("review.confirmEscalateBody", { learner: confirming.item.learner })
              : t("review.confirmClearBody", { learner: confirming.item.learner })
            : ""}
        </p>
        {confirming?.item.severity === "crisis" && (
          <div className="mt-4 flex items-start gap-2 rounded-[11px] border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertTriangle className="size-4 shrink-0" aria-hidden />
            <span>{confirming.item.reason}</span>
          </div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(null)}>
            {tc("actions.cancel")}
          </Button>
          <Button
            type="button"
            variant={confirming?.decision === "escalate" ? "danger" : "dark"}
            size="sm"
            disabled={busy}
            onClick={submit}
          >
            {busy
              ? t("review.working")
              : confirming?.decision === "escalate"
                ? t("review.escalate")
                : t("review.clear")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
