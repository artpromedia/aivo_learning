"use client";

import * as React from "react";
import { Scale, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { SafetyRetentionBadge } from "@/components/admin/SafetyRetentionBadge";
import {
  destroyAbuseDisclosureAtDecision,
  keepAbuseDisclosureRecord,
  listSafetyRecordDecisions,
  type SafetyRecordDecisionItem,
} from "@/lib/safety/retention";

function minReviewDateIso(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function maxReviewDateIso(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 365);
  return d.toISOString().slice(0, 10);
}

function defaultReviewDateIso(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 180);
  return d.toISOString().slice(0, 10);
}

/**
 * 0510 custodian decision queue for abuse-disclosure records.
 *
 * Shows decisionDueAt, overdue state, and last keep review date by record ID
 * only — NEVER displays the child's name or words.
 * - Both school records officers and granted safety moderators can record a
 *   keep decision (reason 1–500 chars + review date strictly after today and
 *   at most 1 year away).
 * - Only a granted safety moderator acting on a family record (when
 *   `canModeratorDestroy` and `tenantId` are supplied) sees the decision-date
 *   destroy action (`POST /api/comms/safety-records/:alertId/decision-destroy`),
 *   behind an explicit two-step confirmation.
 */
export function SafetyRecordDecisionsPanel({
  tenantId,
  canModeratorDestroy = false,
}: {
  /** Required for a granted PLATFORM_ADMIN safety moderator viewing family records. */
  tenantId?: string | null;
  /** True only when the current viewer is a granted safety moderator. */
  canModeratorDestroy?: boolean;
}) {
  const t = useTranslations("trust.retention");
  const [loading, setLoading] = React.useState(true);
  const [items, setItems] = React.useState<SafetyRecordDecisionItem[]>([]);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [openKeepId, setOpenKeepId] = React.useState<string | null>(null);
  const [confirmDestroyId, setConfirmDestroyId] = React.useState<string | null>(null);
  const [reason, setReason] = React.useState("");
  const [reviewDate, setReviewDate] = React.useState(defaultReviewDateIso);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [statusByAlert, setStatusByAlert] = React.useState<Record<string, { kind: "ok" | "err"; text: string }>>({});
  const [destroyedNotice, setDestroyedNotice] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await listSafetyRecordDecisions(tenantId);
    if (res.status === "success" && res.data) {
      setItems(res.data);
    } else if (res.status === "error") {
      setLoadError(
        res.error?.code === "not_records_officer" || res.error?.code === "not_safety_moderator"
          ? t("decisionsForbidden")
          : res.error?.code === "tenant_required"
            ? t("decisionDestroyInvalid")
            : t("decisionsError"),
      );
    }
    setLoading(false);
  }, [tenantId, t]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleKeepSubmit = async (alertId: string) => {
    setBusyId(alertId);
    const iso = reviewDate.includes("T") ? reviewDate : `${reviewDate}T00:00:00.000Z`;
    const outcome = await keepAbuseDisclosureRecord(alertId, {
      reason,
      reviewAt: iso,
      tenantId,
    });
    setBusyId(null);
    if (outcome.status === "kept") {
      setItems((prev) =>
        prev.map((item) =>
          item.alertId === alertId
            ? {
                ...item,
                decisionDueAt: outcome.decisionDueAt ?? item.decisionDueAt,
                overdue: outcome.decisionDueAt
                  ? new Date(outcome.decisionDueAt).getTime() <= Date.now()
                  : false,
                lastKeep: {
                  decidedAt: new Date().toISOString(),
                  reviewAt: iso,
                  deciderRole: canModeratorDestroy ? "safety_moderator" : "records_officer",
                },
              }
            : item,
        ),
      );
      setStatusByAlert((prev) => ({
        ...prev,
        [alertId]: { kind: "ok", text: t("keepSaved") },
      }));
      setOpenKeepId(null);
      setReason("");
      return;
    }
    setStatusByAlert((prev) => ({
      ...prev,
      [alertId]: {
        kind: "err",
        text:
          outcome.status === "invalid"
            ? t("keepInvalid")
            : outcome.status === "conflict"
              ? t("keepConflict")
              : outcome.status === "not_found"
                ? t("decisionNotFound")
                : outcome.status === "forbidden"
                  ? t("decisionsForbidden")
                  : t("decisionsError"),
      },
    }));
  };

  const handleModeratorDestroy = async (alertId: string) => {
    if (!canModeratorDestroy || !tenantId?.trim()) return;
    setBusyId(alertId);
    const outcome = await destroyAbuseDisclosureAtDecision(alertId, { tenantId: tenantId.trim() });
    setBusyId(null);
    setConfirmDestroyId(null);
    if (outcome.status === "destroyed") {
      setItems((prev) => prev.filter((item) => item.alertId !== alertId));
      setDestroyedNotice(t("decisionDestroyed", { id: outcome.destructionId }));
      return;
    }
    setStatusByAlert((prev) => ({
      ...prev,
      [alertId]: {
        kind: "err",
        text:
          outcome.status === "retained"
            ? t("decisionDestroyRefused")
            : outcome.status === "invalid"
              ? t("decisionDestroyInvalid")
              : outcome.status === "not_found"
                ? t("decisionNotFound")
                : outcome.status === "forbidden"
                  ? t("decisionsForbidden")
                  : t("decisionsError"),
      },
    }));
  };

  return (
    <section
      aria-label={t("decisionsHeading")}
      data-testid="safety-record-decisions-panel"
      className="space-y-3 rounded-lg border border-default bg-card p-4 min-[834px]:p-5"
    >
      <div className="flex items-start gap-2.5">
        <Scale className="mt-0.5 size-4 shrink-0 text-action" aria-hidden />
        <div className="space-y-1">
          <h2 className="text-base font-bold text-ink">{t("decisionsHeading")}</h2>
          <p className="text-xs leading-relaxed text-muted-strong">{t("decisionsBody")}</p>
        </div>
      </div>

      {destroyedNotice && (
        <p
          role="status"
          data-testid="safety-decision-destroyed-receipt"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-950"
        >
          {destroyedNotice}
        </p>
      )}

      {loading && <p className="text-xs text-muted">{t("decisionsLoading")}</p>}
      {!loading && loadError && (
        <p role="alert" data-testid="safety-decisions-error" className="text-xs font-semibold text-amber-900">
          {loadError}
        </p>
      )}
      {!loading && !loadError && items.length === 0 && (
        <p data-testid="safety-decisions-empty" className="text-xs text-muted">
          {t("decisionsEmpty")}
        </p>
      )}

      {!loading && items.length > 0 && (
        <ul className="space-y-3" data-testid="safety-decisions-list">
          {items.map((item) => {
            const alertStatus = statusByAlert[item.alertId];
            const isKeepOpen = openKeepId === item.alertId;
            const isConfirmDestroyOpen = confirmDestroyId === item.alertId;
            const showModeratorDestroy =
              canModeratorDestroy && Boolean(tenantId?.trim()) && item.serviceContext === "family";
            return (
              <li
                key={item.alertId}
                data-testid={`safety-decision-row-${item.alertId}`}
                className="space-y-2 rounded-md border border-subtle bg-surface p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-ink">
                    {t("decisionRecordId", { id: item.alertId })}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busyId === item.alertId}
                      data-testid={`safety-decision-keep-toggle-${item.alertId}`}
                      onClick={() => {
                        setConfirmDestroyId(null);
                        setOpenKeepId(isKeepOpen ? null : item.alertId);
                        setReason("");
                        setReviewDate(defaultReviewDateIso());
                      }}
                    >
                      {t("keepButton")}
                    </Button>
                    {showModeratorDestroy && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busyId === item.alertId || !item.overdue}
                        data-testid={`safety-decision-destroy-${item.alertId}`}
                        onClick={() => {
                          setOpenKeepId(null);
                          setConfirmDestroyId(isConfirmDestroyOpen ? null : item.alertId);
                        }}
                      >
                        <Trash2 className="mr-1 size-3.5" aria-hidden />
                        {t("decisionDestroyButton")}
                      </Button>
                    )}
                  </div>
                </div>

                <SafetyRetentionBadge
                  retention={{
                    alertId: item.alertId,
                    serviceContext: item.serviceContext,
                    safetyCategory: item.safetyCategory,
                    retentionRuleId: item.retentionRuleIds[0] ?? null,
                    decisionDueAt: item.decisionDueAt,
                    overdue: item.overdue,
                    lastKeepReviewAt: item.lastKeep?.reviewAt ?? null,
                  }}
                />

                {showModeratorDestroy && isConfirmDestroyOpen && (
                  <div
                    role="alertdialog"
                    aria-label={t("destroyConfirmPrompt", { id: item.alertId })}
                    data-testid={`safety-decision-destroy-confirm-${item.alertId}`}
                    className="space-y-2 rounded-md border border-red-200 bg-red-50/70 p-3 text-xs text-red-950"
                  >
                    <p className="font-semibold">{t("destroyConfirmPrompt", { id: item.alertId })}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={busyId === item.alertId}
                        data-testid={`safety-decision-destroy-confirm-yes-${item.alertId}`}
                        onClick={() => void handleModeratorDestroy(item.alertId)}
                      >
                        {t("destroyConfirmButton")}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busyId === item.alertId}
                        data-testid={`safety-decision-destroy-confirm-cancel-${item.alertId}`}
                        onClick={() => setConfirmDestroyId(null)}
                      >
                        {t("destroyCancelButton")}
                      </Button>
                    </div>
                  </div>
                )}

                {isKeepOpen && (
                  <form
                    className="space-y-2 rounded-md border border-default bg-card p-3"
                    data-testid={`safety-decision-keep-form-${item.alertId}`}
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleKeepSubmit(item.alertId);
                    }}
                  >
                    <label className="block space-y-1 text-xs font-semibold text-ink">
                      <span>{t("keepReasonLabel")}</span>
                      <textarea
                        rows={2}
                        maxLength={500}
                        required
                        data-testid={`safety-decision-keep-reason-${item.alertId}`}
                        value={reason}
                        onChange={(e) => setReason(e.currentTarget.value)}
                        className="w-full rounded-md border border-default bg-surface px-2.5 py-1.5 text-xs text-ink"
                      />
                    </label>
                    <label className="block space-y-1 text-xs font-semibold text-ink">
                      <span>{t("keepReviewDateLabel")}</span>
                      <input
                        type="date"
                        required
                        min={minReviewDateIso()}
                        max={maxReviewDateIso()}
                        data-testid={`safety-decision-keep-date-${item.alertId}`}
                        value={reviewDate}
                        onChange={(e) => setReviewDate(e.currentTarget.value)}
                        className="rounded-md border border-default bg-surface px-2.5 py-1.5 text-xs text-ink"
                      />
                    </label>
                    <div className="flex items-center gap-2">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={busyId === item.alertId || !reason.trim() || !reviewDate}
                        data-testid={`safety-decision-keep-submit-${item.alertId}`}
                      >
                        {t("keepSubmitButton")}
                      </Button>
                    </div>
                  </form>
                )}

                {alertStatus && (
                  <p
                    role="status"
                    data-testid={`safety-decision-status-${item.alertId}`}
                    className={
                      alertStatus.kind === "ok"
                        ? "text-xs font-semibold text-emerald-800"
                        : "text-xs font-semibold text-red-800"
                    }
                  >
                    {alertStatus.text}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
