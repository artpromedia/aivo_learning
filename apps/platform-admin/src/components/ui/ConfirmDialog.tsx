"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { Result } from "@/lib/platform-api/types";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/primitives";
import { DialogTrap } from "@aivo/overlay-kit";

export type ConfirmOutcome =
  | { status: "succeeded" }
  | { status: "failed"; message: string }
  | { status: "step_up_cancelled" }
  | { status: "pending"; message: string };

export interface ConfirmConfig {
  operationKey: string;
  title: string;
  body?: string;
  confirmLabel?: string;
  tone?: "danger" | "neutral";
  /** Require a reason recorded in the audit log (suspend / refund / impersonate / revoke). */
  needReason?: boolean;
  reasonPlaceholder?: string;
  onConfirm: (reason?: string) => Promise<ConfirmOutcome>;
}

function safeMessage(
  message: string,
  fallbackMessage: string,
  formatSupportReference: (requestId: string) => string,
): string {
  const trimmed = message.trim();
  const supportReference = /\b(?:support\s+(?:reference|ref)|reference)\s*[:#]?\s*([A-Z0-9-]{4,})\b/i.exec(trimmed)?.[1];
  if (supportReference) return `${fallbackMessage} ${formatSupportReference(supportReference)}`;
  if (
    !trimmed ||
    trimmed.length > 500 ||
    /(?:^|\n)\s*at\s+[\w.$]+\s*\(/.test(trimmed) ||
    /^(?:Error|TypeError|RangeError|ReferenceError|SyntaxError):/.test(trimmed) ||
    /^[A-Z][A-Z0-9_]{2,}$/.test(trimmed)
  ) {
    return fallbackMessage;
  }
  return trimmed;
}

export function outcomeFromResult(
  res: Result<unknown>,
  fallbackMessage: string,
  formatSupportReference: (requestId: string) => string,
): ConfirmOutcome {
  if (res.status === "success") return { status: "succeeded" };
  if (res.status === "error") {
    return { status: "failed", message: safeMessage(res.error, fallbackMessage, formatSupportReference) };
  }
  return { status: "failed", message: fallbackMessage };
}

export function outcomeFromThrownError(
  error: unknown,
  fallbackMessage: string,
  formatSupportReference: (requestId: string) => string,
): ConfirmOutcome {
  const message = error instanceof Error ? error.message : "";
  return { status: "failed", message: safeMessage(message, fallbackMessage, formatSupportReference) };
}

export function ConfirmDialog({
  config,
  onClose,
}: {
  config: ConfirmConfig | null;
  onClose: () => void;
}) {
  if (!config) return null;
  return <ConfirmDialogBody key={config.operationKey} config={config} onClose={onClose} />;
}

function ConfirmDialogBody({
  config,
  onClose,
}: {
  config: ConfirmConfig;
  onClose: () => void;
}) {
  const t = useTranslations("confirmDialog");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ConfirmOutcome | null>(null);
  const inFlight = useRef(false);
  const danger = config.tone !== "neutral";
  const reasonOk = !config.needReason || reason.trim().length > 2;
  const description = config.body ?? t("auditDescription");

  const closeWhenIdle = () => {
    if (!inFlight.current) onClose();
  };

  async function confirm() {
    if (!reasonOk || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setOutcome(null);
    try {
      const result = await config.onConfirm(config.needReason ? reason : undefined);
      setOutcome(result);
      if (result.status === "succeeded") onClose();
    } catch (error) {
      setOutcome(outcomeFromThrownError(error, t("failedFallback"), (requestId) => t("supportReference", { requestId })));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) closeWhenIdle();
      }}
    >
      <div
        className="max-h-full w-[min(520px,100%)] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        aria-busy={busy}
        onClick={(event) => event.stopPropagation()}
      >
        <DialogTrap onClose={closeWhenIdle} />
        <div className="mb-4 flex items-start gap-3">
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${danger ? "border-red-200 bg-red-50 text-red-700" : "border-amber-200 bg-amber-50 text-amber-700"}`}>
            <AlertTriangle className="h-5 w-5" />
          </span>
          <div className="min-w-0 break-words">
            <h2 id="confirm-dialog-title" className="font-heading text-lg font-semibold text-ink">{config.title}</h2>
            <p id="confirm-dialog-description" className="mt-1 text-sm leading-snug text-slate-500">{description}</p>
          </div>
        </div>

        {config.needReason ? (
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600">{t("reasonLabel")}</span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              placeholder={config.reasonPlaceholder ?? t("reasonPlaceholder")}
              className="platform-field w-full resize-y rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20"
            />
          </label>
        ) : null}

        {outcome?.status === "failed" ? (
          <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-semibold text-red-700">
            {outcome.message}
          </p>
        ) : outcome?.status === "step_up_cancelled" ? (
          <p role="status" className="mt-3 rounded-xl border border-plane-200 bg-plane-50 px-3.5 py-2.5 text-sm font-semibold text-slate-600">
            {t("verificationCancelled")}
          </p>
        ) : outcome?.status === "pending" ? (
          <p role="status" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-800">
            {outcome.message || t("pendingFallback")}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <Button variant="ghost" disabled={busy} onClick={closeWhenIdle}>{t("cancel")}</Button>
          <Button variant={danger ? "danger" : "primary"} disabled={!reasonOk || busy} onClick={confirm}>
            {busy ? t("working") : config.confirmLabel ?? t("confirm")}
          </Button>
        </div>
      </div>
    </div>
  );
}
