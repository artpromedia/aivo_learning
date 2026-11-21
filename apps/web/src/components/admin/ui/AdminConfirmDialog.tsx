"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { ShieldCheck, TriangleAlert } from "lucide-react";
import { StepUpDialog } from "@/components/admin/StepUpDialog";
import { useFocusTrap } from "@/lib/a11y/useFocusTrap";
import { cn } from "@/lib/cn";

export type AdminConfirmResult = { ok: true } | { ok: false; error: string };

/**
 * Confirm + step-up pattern for privileged customer-admin actions (R4).
 *
 *  1. The dialog states WHAT changes (details list + consequence copy).
 *  2. Confirm → when `stepUp` is set, the real identity-svc step-up dialog
 *     runs first and its five-minute token is passed to `onConfirm`.
 *  3. `onConfirm` performs the mutation and returns the server's verdict.
 *     Failure keeps the dialog open with the error; success closes it and the
 *     caller shows the server receipt (OperationReceipt) — the dialog itself
 *     never claims success.
 *
 * Only wire `stepUp` where the backend enforces it (today: `org.export`,
 * `org.scim`); a client-only step-up would be theatre.
 */
export function AdminConfirmDialog({
  title,
  body,
  details,
  confirmLabel,
  tone = "default",
  stepUp,
  onConfirm,
  onClose,
}: {
  title: string;
  /** Consequence copy ("Access stops immediately."). */
  body?: React.ReactNode;
  details?: readonly { label: string; value: React.ReactNode }[];
  confirmLabel: string;
  tone?: "default" | "danger";
  /** Step-up scope + the action label the step-up dialog names. */
  stepUp?: { scope: string; action: string };
  onConfirm: (stepUpToken: string | null) => Promise<AdminConfirmResult>;
  onClose: () => void;
}) {
  const t = useTranslations("admin.confirm");
  const titleId = React.useId();
  const bodyId = React.useId();
  const [phase, setPhase] = React.useState<"confirm" | "stepUp" | "submitting">("confirm");
  const [error, setError] = React.useState<string | null>(null);
  const ref = useFocusTrap<HTMLDivElement>({ active: phase !== "stepUp", onClose });

  const run = async (token: string | null) => {
    setPhase("submitting");
    setError(null);
    const result = await onConfirm(token);
    if (result.ok) {
      onClose();
      return;
    }
    setPhase("confirm");
    setError(result.error || t("failed"));
  };

  if (phase === "stepUp" && stepUp) {
    return (
      <StepUpDialog
        action={stepUp.action}
        scope={stepUp.scope}
        onClose={() => setPhase("confirm")}
        onVerified={(token) => void run(token)}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-[125] flex items-center justify-center">
      <div className="absolute inset-0 bg-ink/30" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={bodyId}
        className="relative m-4 flex w-full max-w-lg flex-col gap-3 rounded-lg bg-canvas p-5 shadow-modal"
      >
        <h2 id={titleId} className="flex items-center gap-2 font-heading text-lg font-bold text-ink">
          {tone === "danger" ? <TriangleAlert className="size-5 shrink-0 text-red-700" aria-hidden /> : null}
          {title}
        </h2>
        <div id={bodyId} className="flex flex-col gap-3 text-sm text-ink-2">
          {details?.length ? (
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
              {details.map((d) => (
                <div key={d.label}>
                  <dt className="text-xs font-bold text-muted">{d.label}</dt>
                  <dd className="mt-0.5 text-sm text-ink">{d.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {body ? <div>{body}</div> : null}
          {stepUp ? (
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <ShieldCheck className="size-3.5 shrink-0" aria-hidden />
              {t("stepUpNote")}
            </p>
          ) : null}
        </div>
        {error ? (
          <p role="alert" className="rounded-sm bg-red-50 px-3 py-2 text-sm font-bold text-red-800">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[36px] items-center rounded-sm border border-default bg-canvas px-3 text-sm font-semibold text-ink hover:bg-ws-panel focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            disabled={phase === "submitting"}
            onClick={() => (stepUp ? setPhase("stepUp") : void run(null))}
            className={cn(
              "inline-flex min-h-[36px] items-center gap-1.5 rounded-sm px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60",
              tone === "danger" ? "bg-red-700 text-white hover:bg-red-800" : "admin-primary-action bg-action text-action-fg hover:bg-action-hover",
            )}
          >
            {stepUp ? <ShieldCheck className="size-4" aria-hidden /> : null}
            {phase === "submitting" ? t("working") : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
