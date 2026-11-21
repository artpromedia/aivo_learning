"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { CircleSlash, Inbox, Lock, RotateCw, Settings2 } from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import { cn } from "@/lib/cn";

/**
 * Section-level honest states for customer-admin consoles (R4). Each panel
 * says WHY there is nothing to show; none of them is a zero.
 *
 *  · AdminUnavailablePanel      — the read failed (reason + Retry)
 *  · AdminEmptyPanel            — the server CONFIRMED there are no records
 *  · AdminNotConfiguredPanel    — the feature/source isn't set up for this org
 *  · AdminPermissionDeniedPanel — the role can't open this console/section
 *
 * Use AdminEmptyPanel only when the endpoint can tell "empty" from "failed"
 * or "not configured"; when it can't, render Unavailable and list the gap.
 */

const SHELL =
  "flex flex-col items-center gap-2 rounded-lg border border-default px-4 py-9 text-center text-ink-2";

const ACTION =
  "inline-flex min-h-[36px] items-center gap-1.5 rounded-sm border border-default bg-card px-3 text-sm font-bold text-ink hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function AdminUnavailablePanel({
  title,
  reason,
  reference,
  onRetry,
  className,
}: {
  /** Defaults to "This data could not be loaded." */
  title?: string;
  /** Localized reason (e.g. "The district service didn't answer."). */
  reason?: string;
  /** Support reference from the failed response, when one exists. */
  reference?: string;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useTranslations("admin.statePanels");
  return (
    <div role="status" data-state-id={"data.unavailable" satisfies AdminStateId} className={cn(SHELL, "admin-unavailable-panel bg-card", className)}>
      <CircleSlash className="size-6 text-muted" aria-hidden />
      <p className="text-sm font-bold text-ink">{title ?? t("unavailableTitle")}</p>
      <p className="max-w-md text-sm">{reason ?? t("unavailableBody")}</p>
      {reference ? <p className="text-xs text-muted">{t("reference", { reference })}</p> : null}
      {onRetry ? (
        <button type="button" onClick={onRetry} className={ACTION}>
          <RotateCw className="size-3.5" aria-hidden />
          {t("retry")}
        </button>
      ) : null}
    </div>
  );
}

export function AdminEmptyPanel({
  title,
  body,
  action,
  className,
}: {
  title: string;
  body?: string;
  /** Optional next step (a real destination). */
  action?: { label: string; href: string };
  className?: string;
}) {
  return (
    <div role="status" className={cn(SHELL, "border-dashed bg-card", className)}>
      <Inbox className="size-6 text-muted" aria-hidden />
      <p className="text-sm font-bold text-ink">{title}</p>
      {body ? <p className="max-w-md text-sm">{body}</p> : null}
      {action ? (
        <Link href={action.href} className={ACTION}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

export function AdminNotConfiguredPanel({
  title,
  body,
  action,
  className,
}: {
  title?: string;
  body?: string;
  action?: { label: string; href: string };
  className?: string;
}) {
  const t = useTranslations("admin.statePanels");
  return (
    <div role="status" className={cn(SHELL, "bg-ws-panel", className)}>
      <Settings2 className="size-6 text-muted" aria-hidden />
      <p className="text-sm font-bold text-ink">{title ?? t("notConfiguredTitle")}</p>
      <p className="max-w-md text-sm">{body ?? t("notConfiguredBody")}</p>
      {action ? (
        <Link href={action.href} className={ACTION}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

export function AdminPermissionDeniedPanel({
  title,
  body,
  backHref = "/admin",
  backLabel,
  className,
}: {
  title?: string;
  body?: string;
  backHref?: string;
  backLabel?: string;
  className?: string;
}) {
  const t = useTranslations("admin.statePanels");
  return (
    <div role="status" data-state-id={"perm.noConsole" satisfies AdminStateId} className={cn(SHELL, "admin-permission-panel bg-ws-panel py-12", className)}>
      <Lock className="size-6 text-muted" aria-hidden />
      <h2 className="font-heading text-lg font-bold text-ink">{title ?? t("deniedTitle")}</h2>
      <p className="max-w-md text-sm">{body ?? t("deniedBody")}</p>
      <Link href={backHref} className={ACTION}>
        {backLabel ?? t("deniedBack")}
      </Link>
    </div>
  );
}
