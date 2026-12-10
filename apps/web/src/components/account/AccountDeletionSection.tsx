"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { Trash2, Clock } from "lucide-react";
import * as api from "@/lib/api";
import { canCancelAccountDeletion } from "@/lib/api/account-deletion";
import { useResult } from "@/lib/api/useResult";
import { formatDate } from "@/lib/time";
import { useToast } from "@/components/primitives/Toast";
import { DestructiveDialog } from "@/components/primitives/DestructiveDialog";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

/**
 * Self-serve account deletion (Apple 5.1.1(v) + Play account-deletion policy).
 * Shared by parent Settings → Account → Delete and /parent/privacy/delete.
 *
 * Honest by construction: the pending card renders ONLY from a (re-)read of
 * GET /api/account/deletion-request — never from an optimistic flip after the
 * POST. Creating a request deletes nothing; it queues the account for the
 * verified erasure workflow (30-day SLA), and the owner can cancel while the
 * request is still pending. Type-to-confirm via DestructiveDialog.
 */
export function AccountDeletionSection({ onCancelSubscription }: { onCancelSubscription?: () => void }) {
  const t = useTranslations("common.accountDeletion");
  const lifecycle = useTranslations("parent.privacy.childDeletion");
  const errorText = useErrorText();
  const tc = useTranslations("common");
  const { toast } = useToast();
  const request = useResult(() => api.getAccountDeletionRequest(), []);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [dialogError, setDialogError] = React.useState<string | null>(null);
  const [cancelling, setCancelling] = React.useState(false);

  const covers = t.raw("covers") as string[];
  const confirmWord = t("confirmWord");

  const submitRequest = async () => {
    if (submitting) return;
    setSubmitting(true);
    setDialogError(null);
    const r = await api.requestAccountDeletion();
    setSubmitting(false);
    if (r.status === "success") {
      setDialogOpen(false);
      toast(t("requestedToast"), { tone: "success" });
      // Pending state renders from the re-read, never from this response.
      request.reload();
    } else {
      setDialogError(errorText(r.error, tc("states.errorToast")));
    }
  };

  const cancelRequest = async () => {
    if (cancelling) return;
    setCancelling(true);
    const r = await api.cancelAccountDeletionRequest();
    setCancelling(false);
    if (r.status === "success") {
      toast(t("cancelledToast"), { tone: "success" });
      request.reload();
    } else {
      toast(errorText(r.error, tc("states.errorToast")), { tone: "error" });
    }
  };

  if (request.status === "loading") {
    return (
      <div className="rounded-lg border border-default bg-card p-[22px] shadow-card">
        <Loading label={tc("states.loading")} />
      </div>
    );
  }
  if (request.status === "error") {
    return (
      <div className="rounded-lg border border-default bg-card p-[22px] shadow-card">
        <ErrorState onRetry={request.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
      </div>
    );
  }

  const open = request.data;
  if (open) {
    const cancellable = canCancelAccountDeletion(open);
    return (
      <div className="rounded-lg border-[1.5px] border-amber-200 bg-card p-[22px] shadow-card">
        <div className="mb-1.5 flex items-center gap-2.5">
          <span className="grid size-[38px] place-items-center rounded-md bg-amber-50">
            <Clock className="size-5 text-amber-600" aria-hidden />
          </span>
          <div className="font-heading text-lg font-bold text-ink">{t(open.status === "pending" ? "pendingTitle" : "title")}</div>
        </div>
        <p className="mb-3.5 text-sm leading-relaxed text-muted">
          {open.status === "pending"
            ? open.eligibleAt
              ? lifecycle("eligible", { date: formatDate(open.eligibleAt) })
              : t("pendingBody", { date: formatDate(open.requestedAt) })
            : lifecycle(open.status)}
        </p>
        {open.status === "completed" && open.receipt && (
          <p className="break-all text-sm text-muted">{lifecycle("receipt", { id: open.receipt })}</p>
        )}
        {open.status === "processing" && (
          // The cancel control is gone once processing starts — say why.
          <p className="mb-3.5 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3 text-xs leading-relaxed text-amber-800">
            {t("processingNote")}
          </p>
        )}
        {cancellable && (
          <button
            type="button"
            disabled={cancelling}
            onClick={() => void cancelRequest()}
            className="rounded-xl border border-subtle bg-card px-5 py-3 text-sm font-extrabold text-muted-strong hover:bg-surface disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {cancelling ? t("cancelling") : t("cancelRequest")}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border-[1.5px] border-red-200 bg-card p-[22px] shadow-card">
      <div className="mb-1.5 flex items-center gap-2.5">
        <span className="grid size-[38px] place-items-center rounded-md bg-red-50">
          <Trash2 className="size-5 text-error" aria-hidden />
        </span>
        <div className="font-heading text-lg font-bold text-ink">{t("title")}</div>
      </div>
      <p className="mb-3.5 text-sm leading-relaxed text-muted">{t("body")}</p>
      <div className="mb-3.5 rounded-xl border border-red-200 bg-red-50/50 px-4 py-3.5">
        <div className="mb-1.5 text-xs font-extrabold text-red-700">{t("coversTitle")}</div>
        <div className="flex flex-col gap-1.5 text-xs text-red-900/80">
          {covers.map((item) => (
            <div key={item}>• {item}</div>
          ))}
        </div>
      </div>
      <p className="mb-4 text-xs leading-relaxed text-muted-faint">
        {t("retention")}{" "}
        <Link href="/delete-account" className="font-bold text-primary hover:underline">
          {t("policyLink")}
        </Link>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setDialogError(null);
            setDialogOpen(true);
          }}
          className="rounded-xl bg-error px-5 py-3 text-sm font-extrabold text-white hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error focus-visible:ring-offset-2"
        >
          {t("requestButton")}
        </button>
        {onCancelSubscription && (
          <button type="button" onClick={onCancelSubscription} className="text-sm font-extrabold text-primary hover:underline">
            {t("cancelSubscriptionInstead")}
          </button>
        )}
      </div>

      <DestructiveDialog
        open={dialogOpen}
        onClose={() => {
          if (!submitting) setDialogOpen(false);
        }}
        onConfirm={() => void submitRequest()}
        title={t("dialogTitle")}
        description={t("dialogBody")}
        confirmMode="type-to-confirm"
        confirmText={confirmWord}
        typeLabel={t("typeLabel", { word: confirmWord })}
        confirmLabel={t("confirmLabel")}
        pendingLabel={t("pendingLabel")}
        pending={submitting}
        error={dialogError}
      />
    </div>
  );
}
