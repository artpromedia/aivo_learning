"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Check, Copy, Eye, KeySquare, ShieldAlert, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Secret-handling primitives for the org identity consoles (admin design
 * docs 09 + 14; boards 1e/1f).
 *
 *   SecretField          write-only: a stored secret is never displayed; the
 *                        only affordance is Replace.
 *   OneTimeSecretDisplay the single moment a token plaintext exists in the
 *                        UI — blurred until revealed, copy-confirmed before
 *                        the flow may continue, never rendered again.
 *   CertificateStatus    subject/expiry with tiered urgency glyphs.
 */

/** Write-only secret. `set` says whether one is stored; it is never echoed. */
export function SecretField({
  label,
  isSet,
  onReplace,
  disabled,
  className,
}: {
  label: string;
  isSet: boolean;
  onReplace: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  const t = useTranslations("admin.sso");
  const [editing, setEditing] = React.useState(false);
  const [value, setValue] = React.useState("");
  return (
    <div className={className}>
      <span className="mb-1 block text-[12.5px] font-extrabold text-ink-2">{label}</span>
      {editing ? (
        <div className="flex gap-2">
          <input
            type="password"
            autoComplete="new-password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full rounded-xl border border-default px-3.5 py-2 font-mono text-[13px] text-ink outline-none focus:border-primary"
          />
          <button
            type="button"
            disabled={!value}
            onClick={() => { onReplace(value); setValue(""); setEditing(false); }}
            className="rounded-pill bg-primary px-3.5 py-1.5 text-[12.5px] font-extrabold text-white disabled:opacity-40"
          >
            {t("save")}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-default bg-surface px-3.5 py-2 font-mono text-[13px] text-muted">
            <KeySquare className="size-3.5" aria-hidden />
            {isSet ? "••••••••••••" : "—"}
          </span>
          {!disabled ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-pill border border-default px-3 py-1.5 text-[12px] font-extrabold text-ink-2 hover:bg-surface"
            >
              {t("replaceSecret")}
            </button>
          ) : null}
        </div>
      )}
      <p className="mt-1 text-[11.5px] text-muted">{t("secretWriteOnly")}</p>
    </div>
  );
}

/**
 * The one-time token display (board 1f; flow #15). Blurred until deliberately
 * revealed; the continue button stays disabled until the copy is confirmed;
 * the caller never renders the plaintext again anywhere.
 */
export function OneTimeSecretDisplay({
  plaintext,
  onDone,
}: {
  plaintext: string;
  onDone: () => void;
}) {
  const t = useTranslations("admin.scim");
  const [revealed, setRevealed] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  return (
    <div className="rounded-card border border-amber-200 bg-amber-50 p-4">
      <p className="flex items-center gap-2 text-[13px] font-extrabold text-amber-900">
        <ShieldAlert className="size-4 shrink-0" aria-hidden />
        {t("oneTimeWarning")}
      </p>
      <div className="mt-3 flex items-center gap-2">
        <code
          aria-label={revealed ? undefined : "hidden token"}
          className={cn(
            "min-w-0 flex-1 overflow-x-auto rounded-xl border border-amber-300 bg-card px-3.5 py-2.5 font-mono text-[13px] text-ink",
            !revealed && "select-none blur-[6px]",
          )}
        >
          {plaintext}
        </code>
        {!revealed ? (
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="inline-flex items-center gap-1.5 rounded-pill border border-amber-300 bg-card px-3 py-1.5 text-[12.5px] font-extrabold text-amber-900 hover:bg-amber-100"
          >
            <Eye className="size-3.5" aria-hidden /> {t("reveal")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(plaintext).then(() => setCopied(true));
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-[12.5px] font-extrabold",
              copied ? "bg-emerald-50 text-emerald-700" : "bg-primary text-white hover:bg-primary-dark",
            )}
          >
            {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copied ? t("copyConfirm") : t("copy")}
          </button>
        )}
      </div>
      <p className="mt-2 text-[11.5px] font-semibold text-amber-800">{t("neverAgain")}</p>
      <div className="mt-3 flex justify-end">
        <button
          type="button"
          disabled={!copied}
          title={copied ? undefined : t("copyToContinue")}
          onClick={onDone}
          className="rounded-pill bg-primary px-4 py-1.5 text-[12.5px] font-extrabold text-white disabled:opacity-40"
        >
          {t("done")}
        </button>
      </div>
    </div>
  );
}

/** Certificate row with tiered urgency: ok / ≤30d warning / ≤7d danger. */
export function CertificateStatus({
  subject,
  expiresAt,
  daysLeft,
  className,
}: {
  subject: string;
  expiresAt: string;
  daysLeft: number;
  className?: string;
}) {
  const t = useTranslations("admin.sso");
  const tier = daysLeft <= 7 ? "danger" : daysLeft <= 30 ? "warning" : "ok";
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5",
        tier === "danger" ? "border-red-200 bg-red-50"
        : tier === "warning" ? "border-amber-200 bg-amber-50"
        : "border-default bg-card",
        className,
      )}
    >
      {tier === "ok"
        ? <ShieldCheck className="size-4 shrink-0 text-emerald-600" aria-hidden />
        : <ShieldAlert className={cn("size-4 shrink-0", tier === "danger" ? "text-error" : "text-amber-700")} aria-hidden />}
      <span className="font-mono text-[12px] font-bold text-ink">{subject}</span>
      <span className={cn(
        "text-[12px] font-bold",
        tier === "danger" ? "text-error" : tier === "warning" ? "text-amber-800" : "text-muted",
      )}>
        {t("certExpires", { date: expiresAt, days: Math.max(0, daysLeft) })}
      </span>
      {tier !== "ok" ? (
        <span className="w-full text-[11.5px] font-semibold text-amber-800">
          {tier === "danger" ? t("certDanger") : t("certWarning")}
        </span>
      ) : null}
    </div>
  );
}

/** Copy chip for URLs/identifiers the IdP side needs (ACS URL, entity ID…). */
export function CopyChip({ label, value }: { label: string; value: string }) {
  const t = useTranslations("admin.sso");
  const [copied, setCopied] = React.useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
      className="inline-flex max-w-full items-center gap-1.5 rounded-pill border border-default bg-surface px-3 py-1 text-[12px] font-bold text-ink-2 hover:bg-card"
    >
      <span className="shrink-0 font-extrabold text-muted">{label}</span>
      <span className="truncate font-mono">{value}</span>
      {copied ? <Check className="size-3 shrink-0 text-emerald-600" aria-hidden /> : <Copy className="size-3 shrink-0" aria-hidden />}
      <span className="sr-only">{copied ? t("copied") : t("copy")}</span>
    </button>
  );
}
