"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import {
  destroySchoolSafetyRecord,
  type CustodianDestructionOutcome,
} from "@/lib/safety/retention";

/**
 * D14 / DV19 / 0500 / AG19: School records officer destruction instruction.
 *
 * Calls POST /api/comms/safety-records/:alertId/destroy with
 * `{ parentNoticeConfirmed }` when confirmed by the officer. Only an active,
 * unrevoked records officer of the creating school can succeed. Never sends
 * notice itself and never displays a child's words.
 */
export function CustodianDestructionAction({
  fixedAlertId,
}: {
  /** When bound to a specific school safety record row, pre-fills and locks the alert ID. */
  fixedAlertId?: string;
}) {
  const t = useTranslations("admin.custodianDestroy");
  const [alertId, setAlertId] = React.useState(fixedAlertId ?? "");
  const [parentNoticeConfirmed, setParentNoticeConfirmed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [outcome, setOutcome] = React.useState<CustodianDestructionOutcome | null>(null);

  const effectiveAlertId = (fixedAlertId ?? alertId).trim();

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!effectiveAlertId || busy) return;
    setBusy(true);
    setOutcome(null);
    const res = await destroySchoolSafetyRecord(effectiveAlertId, {
      parentNoticeConfirmed,
    });
    setBusy(false);
    setOutcome(res);
  };

  return (
    <section
      aria-labelledby="custodian-destroy-title"
      data-testid="custodian-destroy-section"
      className="rounded-lg border border-default bg-card p-4 min-[834px]:p-5"
    >
      <div className="flex items-start gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-red-50 text-red-700">
          <Trash2 className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id="custodian-destroy-title" className="font-heading text-base font-bold text-ink">
            {t("title")}
          </h2>
          <p className="text-xs leading-relaxed text-muted">{t("body")}</p>
        </div>
      </div>

      <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3">
        {!fixedAlertId && (
          <div className="max-w-md">
            <Label htmlFor="custodian-destroy-alert-id">{t("alertIdLabel")}</Label>
            <Input
              id="custodian-destroy-alert-id"
              data-testid="custodian-destroy-alert-id"
              value={alertId}
              disabled={busy}
              autoComplete="off"
              placeholder={t("alertIdPlaceholder")}
              onChange={(event) => {
                setAlertId(event.target.value);
                setOutcome(null);
              }}
            />
          </div>
        )}

        <label className="flex items-start gap-2.5 text-xs text-ink">
          <input
            type="checkbox"
            data-testid="custodian-destroy-notice-checkbox"
            checked={parentNoticeConfirmed}
            disabled={busy}
            onChange={(event) => {
              setParentNoticeConfirmed(event.target.checked);
              if (outcome?.status === "notice_required") setOutcome(null);
            }}
            className="mt-0.5 size-4 rounded border-default"
          />
          <span>{t("noticeCheckbox")}</span>
        </label>

        <div>
          <Button
            type="submit"
            variant="danger"
            size="md"
            disabled={!effectiveAlertId || busy}
            data-testid="custodian-destroy-submit"
          >
            {busy ? t("submitting") : t("submit")}
          </Button>
        </div>
      </form>

      {outcome?.status === "destroyed" && (
        <div
          role="status"
          data-testid="custodian-destroy-receipt"
          className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950"
        >
          <div className="font-bold">{t("destroyedTitle")}</div>
          <div className="mt-0.5 font-mono">{t("receiptId", { id: outcome.destructionId })}</div>
        </div>
      )}

      {outcome?.status === "notice_required" && (
        <div
          role="alert"
          data-testid="custodian-destroy-notice-required"
          className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
        >
          {t("noticeRequired")}
        </div>
      )}

      {outcome?.status === "retained" && (
        <div
          role="alert"
          data-testid="custodian-destroy-retained"
          className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
        >
          {t("retained")}
        </div>
      )}

      {(outcome?.status === "not_found" || outcome?.status === "forbidden") && (
        <div
          role="alert"
          data-testid="custodian-destroy-denied"
          className="mt-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
        >
          {t("notFoundOrDenied")}
        </div>
      )}

      {outcome?.status === "error" && (
        <div
          role="alert"
          data-testid="custodian-destroy-error"
          className="mt-3 rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
        >
          {t("error")}
        </div>
      )}
    </section>
  );
}
