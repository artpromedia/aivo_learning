"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import {
  CircleDot, Clock3, CircleSlash, Eye, Lock, RefreshCw, RotateCw, ShieldOff, Sigma, TriangleAlert,
} from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import { cn } from "@/lib/cn";

/**
 * Customer-side permission-transparency + data-honesty chrome — the enterprise
 * console's twin of the control plane's PermissionStates/FreshnessBadge
 * (admin design docs 05 §A/§B and 12; contract 14).
 *
 * Two deliberate differences from the platform twin, per design 04:
 *   · every string is a next-intl key under `admin.permission.*` /
 *     `admin.freshness.*` — the customer surface is fully localized;
 *   · the visual language is the warm customer system, not plane neutrals.
 * The SEMANTICS — what each state means and how it exits — are identical, and
 * both implementations tag the same `data-state-id`s.
 */

/** `perm.readOnly` — under the console title wherever access is read-level. */
export function ReadOnlyNotice({
  grantor,
  grantedOn,
  manageCould,
  className,
}: {
  grantor: string;
  grantedOn: string;
  manageCould?: readonly string[];
  className?: string;
}) {
  const t = useTranslations("admin.permission");
  return (
    <div
      data-state-id={"perm.readOnly" satisfies AdminStateId}
      className={cn("rounded-card border border-amber-200 bg-amber-50 px-4 py-3", className)}
    >
      <div className="flex items-center gap-2 text-[13px] font-bold text-amber-900">
        <Eye className="size-4 shrink-0" aria-hidden />
        {t("readOnlyBody", { grantor, date: grantedOn })}
      </div>
      {manageCould?.length ? (
        <details className="mt-1.5">
          <summary className="cursor-pointer text-[12px] font-extrabold text-amber-900 underline-offset-2 hover:underline">
            {t("readOnlyDisclosure")}
          </summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12.5px] text-amber-800">
            {manageCould.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/** `perm.narrowed` — chip for a grant that subtracts consoles from the role. */
export function NarrowedAccessChip({ subtractedCount }: { subtractedCount: number }) {
  const t = useTranslations("admin.permission");
  return (
    <span
      data-state-id={"perm.narrowed" satisfies AdminStateId}
      title={t("narrowedBody", { count: subtractedCount })}
      className="inline-flex items-center gap-1 rounded-pill border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-extrabold text-primary"
    >
      <Lock className="size-3" aria-hidden />
      {t("narrowedChip")}
    </span>
  );
}

/**
 * `grant.revoked` / `grant.expired` — REPLACES console content (cached
 * sensitive data must not stay on screen) and offers renewal, not a toast.
 */
export function AccessRevokedPanel({
  expired,
  onRequestRenewal,
  className,
}: {
  expired?: boolean;
  onRequestRenewal?: () => void;
  className?: string;
}) {
  const t = useTranslations("admin.permission");
  return (
    <div
      role="alert"
      data-state-id={(expired ? "grant.expired" : "grant.revoked") satisfies AdminStateId}
      className={cn("flex flex-col items-center gap-3 rounded-card border border-default bg-card p-10 text-center", className)}
    >
      <ShieldOff className="size-7 text-muted" aria-hidden />
      <p className="text-[15px] font-extrabold text-ink">
        {expired ? t("expiredTitle") : t("revokedTitle")}
      </p>
      <p className="max-w-md text-[13.5px] text-muted">{t("revokedBody")}</p>
      {onRequestRenewal ? (
        <button
          type="button"
          onClick={onRequestRenewal}
          className="rounded-pill bg-primary px-4 py-2 text-[13px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("revokedAction")}
        </button>
      ) : null}
    </div>
  );
}

/** `perm.changedWhileOpen` — inline banner; the host disables its controls. */
export function PermissionChangedBanner({ className }: { className?: string }) {
  const t = useTranslations("admin.permission");
  return (
    <div
      role="alert"
      data-state-id={"perm.changedWhileOpen" satisfies AdminStateId}
      className={cn("flex flex-wrap items-center gap-2.5 rounded-card border border-amber-200 bg-amber-50 px-4 py-3", className)}
    >
      <TriangleAlert className="size-4 shrink-0 text-amber-700" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-extrabold text-amber-900">{t("changedTitle")}</p>
        <p className="text-[12.5px] text-amber-800">{t("changedBody")}</p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-1.5 rounded-pill border border-amber-300 bg-card px-3 py-1.5 text-[12.5px] font-extrabold text-amber-900 hover:bg-amber-100"
      >
        <RefreshCw className="size-3.5" aria-hidden />
        {t("changedAction")}
      </button>
    </div>
  );
}

/**
 * PermissionBoundary — renders children per access level (contract 14).
 * `read` strips the mutating slot entirely (absent, not disabled); `none`
 * renders the revoked panel; a 403 mid-session disables the tree under an
 * explanatory banner that stays interactive.
 */
export function PermissionBoundary({
  access,
  changed,
  readOnlyNotice,
  children,
  mutatingControls,
}: {
  access: "manage" | "read" | "none";
  changed?: boolean;
  readOnlyNotice?: React.ReactNode;
  children: React.ReactNode;
  mutatingControls?: React.ReactNode;
}) {
  if (access === "none") return <AccessRevokedPanel />;
  return (
    <div>
      {changed ? <PermissionChangedBanner className="mb-3" /> : null}
      <div className={cn(changed && "pointer-events-none select-none opacity-60")} aria-disabled={changed || undefined}>
        {access === "read" ? readOnlyNotice : null}
        {access === "manage" ? mutatingControls : null}
        {children}
      </div>
    </div>
  );
}

// ── data honesty ─────────────────────────────────────────────────────────────

export type Freshness = "live" | "stale" | "partial" | "estimated" | "unavailable";

const GLYPHS: Record<Freshness, { icon: typeof CircleDot; cls: string }> = {
  live: { icon: CircleDot, cls: "text-emerald-700 bg-emerald-50" },
  stale: { icon: Clock3, cls: "text-amber-800 bg-amber-50" },
  partial: { icon: TriangleAlert, cls: "text-amber-700 bg-amber-50" },
  estimated: { icon: Sigma, cls: "text-violet-700 bg-violet-50" },
  unavailable: { icon: CircleSlash, cls: "text-muted bg-surface" },
};

const FRESHNESS_STATE: Record<Freshness, AdminStateId> = {
  live: "data.live",
  stale: "data.stale",
  partial: "data.partial",
  estimated: "data.estimated",
  unavailable: "data.unavailable",
};

/** Freshness badge — glyph + word, never colour alone (doc 11). */
export function FreshnessBadge({
  freshness,
  asOf,
  missing,
  className,
}: {
  freshness: Freshness;
  asOf?: string;
  missing?: string;
  className?: string;
}) {
  const t = useTranslations("admin.freshness");
  const { icon: Icon, cls } = GLYPHS[freshness];
  const label =
    freshness === "stale" ? t("stale", { asOf: asOf ?? "" })
    : freshness === "partial" ? t("partial", { missing: missing ?? "" })
    : t(freshness);
  return (
    <span
      data-state-id={FRESHNESS_STATE[freshness]}
      title={freshness === "unavailable" ? t("unavailableHint") : undefined}
      className={cn("inline-flex items-center gap-1 rounded-pill px-2 py-0.5 text-[11px] font-extrabold", cls, className)}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {label}
    </span>
  );
}

/**
 * The unavailable metric value — renders in place of a number when the read
 * failed. Explicitly not a zero, and always retryable.
 */
export function UnavailableValue({ onRetry, className }: { onRetry?: () => void; className?: string }) {
  const t = useTranslations("admin.freshness");
  return (
    <span data-state-id={"data.unavailable" satisfies AdminStateId} className={cn("inline-flex items-center gap-2", className)}>
      <span className="text-[15px] font-bold leading-none text-muted" title={t("unavailableHint")}>
        {t("unavailable")}
      </span>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-pill border border-default px-2 py-0.5 text-[11px] font-extrabold text-muted hover:bg-surface"
        >
          <RotateCw className="size-3" aria-hidden />
          {t("retry")}
        </button>
      ) : null}
    </span>
  );
}
