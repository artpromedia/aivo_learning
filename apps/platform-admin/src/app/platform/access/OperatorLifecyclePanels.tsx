"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge, Button } from "@/components/primitives";
import { DialogTrap } from "@aivo/overlay-kit";
import type {
  LifecycleAction,
  OperationReceipt,
  OperatorInvitation,
} from "@/lib/platform-api/operator-lifecycle";

const FIELD = "mt-1 w-full rounded-xl border border-plane-200 px-3.5 py-2.5 text-sm text-ink outline-none focus:border-aivo-primary-light focus:ring-[3px] focus:ring-aivo-primary/20";
const OVERLAY = "fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 sm:p-6";
const PANEL = "max-h-full w-[min(520px,100%)] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl";

export type DialogMessage = { tone: "error" | "notice"; text: string } | null;
export type PendingStatus = null | "not_found" | "receipt_unavailable" | "still_unknown";

function MessageLine({ message }: { message: DialogMessage }) {
  if (!message) return null;
  return message.tone === "error"
    ? <p role="alert" className="mt-3 text-sm font-semibold text-red-700">{message.text}</p>
    : <p role="status" className="mt-3 text-sm font-semibold text-amber-800">{message.text}</p>;
}

function DialogFooter({
  busy,
  canVerifyAgain,
  confirmLabel,
  onCancel,
  onConfirm,
  onVerifyAgain,
  confirmDisabled,
}: {
  busy: boolean;
  canVerifyAgain: boolean;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  onVerifyAgain: () => void;
  confirmDisabled?: boolean;
}) {
  const t = useTranslations("operatorLifecycle");
  return (
    <div className="mt-5 flex flex-wrap justify-end gap-2.5">
      <Button variant="ghost" onClick={onCancel} disabled={busy}>{t("dialog.cancel")}</Button>
      {canVerifyAgain ? (
        <Button disabled={busy} onClick={onVerifyAgain}>{busy ? t("dialog.working") : t("outcome.verifyAgain")}</Button>
      ) : (
        <Button disabled={busy || confirmDisabled} onClick={onConfirm}>{busy ? t("dialog.working") : confirmLabel}</Button>
      )}
    </div>
  );
}

export function LifecycleDialog({
  action,
  name,
  email,
  roleOptions,
  roleLabel,
  busy,
  message,
  canVerifyAgain,
  onVerifyAgain,
  onCancel,
  onConfirm,
}: {
  action: LifecycleAction;
  name: string;
  email: string;
  roleOptions: string[];
  roleLabel: (role: string) => string;
  busy: boolean;
  message: DialogMessage;
  canVerifyAgain: boolean;
  onVerifyAgain: () => void;
  onCancel: () => void;
  onConfirm: (input: { reason: string; role?: string }) => void;
}) {
  const t = useTranslations("operatorLifecycle");
  const [reason, setReason] = useState("");
  const [role, setRole] = useState(roleOptions[0] ?? "");
  const [validation, setValidation] = useState<string | null>(null);
  const needsRole = action === "role_change";
  return (
    <div className={OVERLAY}>
      <div role="dialog" aria-modal="true" aria-labelledby="operator-lifecycle-title" className={PANEL}>
        <DialogTrap onClose={onCancel} />
        <h2 id="operator-lifecycle-title" className="font-heading text-lg font-semibold text-ink">{t(`actions.${action}`)}</h2>
        <p className="mt-1.5 break-words text-sm text-slate-500">{name} · {email}</p>
        {needsRole ? (
          roleOptions.length > 0 ? (
            <label className="mt-4 block text-xs font-bold text-slate-600">
              {t("dialog.newRole")}
              <select className={FIELD} value={role} onChange={(event) => setRole(event.target.value)} disabled={busy || canVerifyAgain}>
                {roleOptions.map((option) => <option key={option} value={option}>{roleLabel(option)}</option>)}
              </select>
            </label>
          ) : (
            <p role="status" className="mt-4 text-sm text-slate-600">{t("dialog.noRoles")}</p>
          )
        ) : null}
        <label className="mt-4 block text-xs font-bold text-slate-600">
          {t("dialog.reason")}
          <textarea
            required
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            className={FIELD}
            disabled={busy || canVerifyAgain}
            aria-describedby={validation ? "operator-lifecycle-reason-error" : "operator-lifecycle-version-note"}
          />
        </label>
        <p id="operator-lifecycle-version-note" className="mt-1 text-xs text-slate-500">{t("dialog.versionNote")}</p>
        {validation ? <p id="operator-lifecycle-reason-error" role="alert" className="mt-2 text-sm font-semibold text-red-700">{validation}</p> : null}
        <MessageLine message={message} />
        <DialogFooter
          busy={busy}
          canVerifyAgain={canVerifyAgain}
          confirmLabel={t("dialog.confirm")}
          confirmDisabled={needsRole && roleOptions.length === 0}
          onCancel={onCancel}
          onVerifyAgain={onVerifyAgain}
          onConfirm={() => {
            if (!reason.trim()) {
              setValidation(t("dialog.reasonRequired"));
              return;
            }
            if (needsRole && !role) {
              setValidation(t("dialog.roleRequired"));
              return;
            }
            setValidation(null);
            onConfirm(needsRole ? { reason: reason.trim(), role } : { reason: reason.trim() });
          }}
        />
      </div>
    </div>
  );
}

export function InvitationDialog({
  roleOptions,
  roleLabel,
  describeRole,
  busy,
  message,
  canVerifyAgain,
  onVerifyAgain,
  onCancel,
  onConfirm,
}: {
  roleOptions: string[];
  roleLabel: (role: string) => string;
  describeRole: (role: string) => string | null;
  busy: boolean;
  message: DialogMessage;
  canVerifyAgain: boolean;
  onVerifyAgain: () => void;
  onCancel: () => void;
  onConfirm: (input: { name: string; email: string; role: string }) => void;
}) {
  const t = useTranslations("operatorLifecycle");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState(roleOptions[0] ?? "");
  const [validation, setValidation] = useState<string | null>(null);
  const description = role ? describeRole(role) : null;
  const locked = busy || canVerifyAgain;
  return (
    <div className={OVERLAY}>
      <div role="dialog" aria-modal="true" aria-labelledby="operator-invite-title" className={PANEL}>
        <DialogTrap onClose={onCancel} />
        <h2 id="operator-invite-title" className="font-heading text-lg font-semibold text-ink">{t("create.title")}</h2>
        <p className="mt-1.5 text-sm text-slate-500">{t("create.body")}</p>
        <label className="mt-4 block text-xs font-bold text-slate-600">
          {t("create.name")}
          <input required className={FIELD} value={name} onChange={(event) => setName(event.target.value)} disabled={locked} />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          {t("create.email")}
          <input required type="email" className={FIELD} value={email} onChange={(event) => setEmail(event.target.value)} disabled={locked} />
        </label>
        <label className="mt-3 block text-xs font-bold text-slate-600">
          {t("create.role")}
          <select
            className={FIELD}
            value={role}
            onChange={(event) => setRole(event.target.value)}
            disabled={locked}
            aria-describedby={description ? "operator-invite-role-description" : undefined}
          >
            {roleOptions.map((option) => <option key={option} value={option}>{roleLabel(option)}</option>)}
          </select>
        </label>
        {description ? <p id="operator-invite-role-description" className="mt-1 text-xs text-slate-500">{description}</p> : null}
        {validation ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{validation}</p> : null}
        <MessageLine message={message} />
        <DialogFooter
          busy={busy}
          canVerifyAgain={canVerifyAgain}
          confirmLabel={t("create.submit")}
          confirmDisabled={!name.trim() || !email.trim() || !role}
          onCancel={onCancel}
          onVerifyAgain={onVerifyAgain}
          onConfirm={() => {
            if (!/.+@.+\..+/.test(email.trim())) {
              setValidation(t("create.emailInvalid"));
              return;
            }
            setValidation(null);
            onConfirm({ name: name.trim(), email: email.trim().toLowerCase(), role });
          }}
        />
      </div>
    </div>
  );
}

export function PendingOperationPanel({
  label,
  status,
  busy,
  onCheck,
  onRetry,
}: {
  label: string;
  status: PendingStatus;
  busy: boolean;
  onCheck: () => void;
  onRetry: () => void;
}) {
  const t = useTranslations("operatorLifecycle");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  const statusLine = status === "not_found"
    ? t("pending.notFound")
    : status === "receipt_unavailable"
      ? t("pending.receiptUnavailable")
      : status === "still_unknown"
        ? t("pending.stillUnknown")
        : null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      aria-labelledby="pending-operation-title"
      className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 outline-none focus-visible:ring-[3px] focus-visible:ring-amber-400"
    >
      <p id="pending-operation-title" className="font-semibold">{t("pending.title")}</p>
      <p className="mt-1 break-words">{t("pending.body", { label })}</p>
      {statusLine ? <p className="mt-2 font-semibold">{statusLine}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={onCheck} disabled={busy}>{busy ? t("dialog.working") : t("pending.check")}</Button>
        {status === "not_found" || status === "receipt_unavailable" ? (
          <Button variant="ghost" onClick={onRetry} disabled={busy}>{t("pending.retrySame")}</Button>
        ) : null}
      </div>
    </div>
  );
}

export function InvitationBadge({ invitation }: { invitation: OperatorInvitation }) {
  const t = useTranslations("operatorLifecycle");
  const locale = useLocale();
  const tone = invitation.state === "email_failed" || invitation.state === "expired" || invitation.state === "revoked"
    ? "danger"
    : invitation.state === "accepted" || invitation.state === "email_delivered"
      ? "ok"
      : "warn";
  const showExpiry = Boolean(invitation.expiresAt) && invitation.state !== "accepted" && invitation.state !== "revoked";
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge tone={tone}>{t(`invitation.${invitation.state}`)}</Badge>
      {invitation.expiresAt && showExpiry ? (
        <span className="text-xs text-slate-500">
          {t("invitation.expires", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(invitation.expiresAt)) })}
        </span>
      ) : null}
    </span>
  );
}

/** Email delivery failure codes (identity-svc staff routes) → reviewed copy. */
const DELIVERY_REASON_KEYS: Record<string, string> = {
  comms_timeout: "timeout",
  comms_unreachable: "unreachable",
  comms_svc_url_unset: "providerNotConfigured",
  internal_service_key_unset: "providerNotConfigured",
};

function deliveryReasonLabel(reason: string | null, t: (key: string) => string): string {
  const key = reason
    ? DELIVERY_REASON_KEYS[reason] ?? (reason.startsWith("comms_http_") ? "providerError" : null)
    : null;
  return key ? t(`receipt.delivery.reasons.${key}`) : t("receipt.delivery.unknownReason");
}

export function ReceiptPanel({
  receipt,
  label,
  onDismiss,
}: {
  receipt: OperationReceipt;
  label: string;
  onDismiss: () => void;
}) {
  const t = useTranslations("operatorLifecycle");
  const failed = receipt.persistence === "rolled_back" || receipt.delivery.state === "failed" || receipt.sessions.state === "failed";
  const lines: string[] = [
    receipt.persistence === "committed"
      ? t("receipt.committed")
      : receipt.persistence === "queued"
        ? t("receipt.queued")
        : t("receipt.rolledBack"),
  ];
  if (receipt.replayed) lines.push(t("receipt.replayed"));
  if (receipt.invitation) lines.push(t(`invitation.${receipt.invitation.state}`));
  if (receipt.delivery.state === "failed") {
    lines.push(t("receipt.delivery.failed", { reason: deliveryReasonLabel(receipt.delivery.reason, t) }));
    if (receipt.delivery.retryable) lines.push(t("receipt.delivery.retry"));
  } else if (receipt.delivery.state !== "none") {
    lines.push(t(`receipt.delivery.${receipt.delivery.state}`));
  }
  if (receipt.sessions.state === "revoked") lines.push(t("receipt.sessions.revoked", { count: receipt.sessions.count ?? 0 }));
  else if (receipt.sessions.state === "queued") lines.push(t("receipt.sessions.queued"));
  else if (receipt.sessions.state === "failed") lines.push(t("receipt.sessions.failed"));
  return (
    <div
      role={failed ? "alert" : "status"}
      className={failed
        ? "rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        : "rounded-xl border border-plane-200 bg-plane-50 px-4 py-3 text-sm text-slate-700"}
    >
      <p className="break-words font-semibold">{label}</p>
      <ul className="mt-1 space-y-0.5">
        {lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <p className="mt-1 text-xs text-slate-500">{t("receipt.reference", { operationId: receipt.operationId })}</p>
      <Button variant="ghost" className="mt-2" onClick={onDismiss}>{t("receipt.dismiss")}</Button>
    </div>
  );
}
