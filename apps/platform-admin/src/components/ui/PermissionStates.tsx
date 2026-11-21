"use client";

import type { ReactNode } from "react";
import {
  Eye, Lock, RefreshCw, ShieldAlert, ShieldOff, TriangleAlert, Siren, UserCog,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import type { AdminStateId } from "@aivo/state-contract";
import { cn } from "@/lib/cn";

export type ConsoleReadFailure = "expired" | "denied" | "unavailable";

export function consoleReadFailure(code: string | undefined): ConsoleReadFailure {
  if (code === "HTTP_401") return "expired";
  if (code === "HTTP_403") return "denied";
  return "unavailable";
}

/** The BFF revoked or expired access while the console was already open. */
export function ConsoleReadAccessState({ expired }: { expired: boolean }) {
  const t = useTranslations("errors");
  const common = useTranslations("platformB.common");
  const pathname = usePathname();
  const search = useSearchParams()?.toString();
  const next = search ? `${pathname}?${search}` : pathname;
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border border-ws-border bg-white p-6 text-center">
      <ShieldOff className="h-6 w-6 text-perm-denied-fg" aria-hidden />
      <p className="text-sm font-bold text-ink">{expired ? common("readSessionExpired") : t("deniedTitle")}</p>
      {expired ? (
        <a
          href={`/login?next=${encodeURIComponent(next)}`}
          className="inline-flex min-h-8 items-center rounded-action px-3 text-sm font-bold text-action underline underline-offset-2"
        >
          {common("readSignInAgain")}
        </a>
      ) : <p className="max-w-md text-sm text-slate-600">{t("deniedBody")}</p>}
    </div>
  );
}

/**
 * Permission-transparency chrome (admin design docs 05 §A and 12; board 1c).
 *
 * The principle behind every component here: an operator's missing ability is
 * EXPLAINED, never mysterious. Read-only says who granted it and what Manage
 * would add; a revoked grant replaces cached sensitive content rather than
 * leaving it on screen; a 403 on a previously-allowed call disables the page's
 * controls and says why; a wrong-environment attempt blocks with an
 * explanation instead of no-oping.
 *
 * Each component is tagged with its `data-state-id` from @aivo/state-contract,
 * which is what the exhaustiveness fixtures and analytics key off.
 */

/** `perm.readOnly` — under the console title on every read-level console. */
export function ReadOnlyNotice({
  grantor,
  grantedOn,
  manageCould,
  className,
}: {
  grantor: string;
  grantedOn: string;
  /** What Manage access could do here — the "hidden actions" disclosure. */
  manageCould?: readonly string[];
  className?: string;
}) {
  const t = useTranslations("platformB.permissionStates");
  return (
    <div
      data-state-id={"perm.readOnly" satisfies AdminStateId}
      className={cn("rounded-xl border border-perm-readonly-fg/20 bg-perm-readonly-bg px-4 py-3", className)}
    >
      <div className="flex items-center gap-2 text-xs font-bold text-perm-readonly-fg">
        <Eye className="h-4 w-4 shrink-0" aria-hidden />
        {t("readOnlyBody", { grantor, grantedOn })}
      </div>
      {manageCould?.length ? (
        <details className="mt-1.5">
          <summary className="cursor-pointer text-xs font-extrabold text-perm-readonly-fg underline-offset-2 hover:underline">
            {t("readOnlyDisclosure")}
          </summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
            {manageCould.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/** `perm.narrowed` — sidebar/section chip for an explicitly narrowed grant. */
export function NarrowedAccessChip({ subtractedCount }: { subtractedCount: number }) {
  const t = useTranslations("platformB.permissionStates");
  return (
    <span
      data-state-id={"perm.narrowed" satisfies AdminStateId}
      title={t("narrowedBody", { count: subtractedCount })}
      className="inline-flex items-center gap-1 rounded-full border border-perm-narrowed-fg/25 bg-perm-narrowed-bg px-2 py-0.5 text-xs font-extrabold text-perm-narrowed-fg"
    >
      <Lock className="h-3 w-3" aria-hidden />
      {t("narrowedChip")}
    </span>
  );
}

/**
 * `grant.revoked` / `grant.expired` — the console's contents are REPLACED by
 * this panel (cached sensitive data must not stay visible), and the exit is a
 * renewal request, not a toast.
 */
export function AccessRevoked({
  expired,
  expiredOn,
  onRequestRenewal,
  className,
}: {
  expired?: boolean;
  expiredOn?: string;
  onRequestRenewal?: () => void;
  className?: string;
}) {
  const t = useTranslations("platformB.permissionStates");
  return (
    <div
      role="alert"
      data-state-id={(expired ? "grant.expired" : "grant.revoked") satisfies AdminStateId}
      className={cn("flex flex-col items-center gap-3 rounded-xl border border-plane-200 bg-white p-10 text-center", className)}
    >
      <ShieldOff className="h-7 w-7 text-perm-denied-fg" aria-hidden />
      <p className="text-sm font-extrabold text-ink">
        {expired ? t("expiredTitle") : t("revokedTitle")}
      </p>
      <p className="max-w-md text-sm text-slate-500">
        {expired && expiredOn ? t("expiredBody", { expiredOn }) : t("revokedBody")}
      </p>
      {onRequestRenewal ? (
        <button
          type="button"
          onClick={onRequestRenewal}
          className="rounded-md bg-aivo-primary px-4 py-2 text-xs font-bold text-white hover:bg-aivo-primary-dark"
        >
          {t("revokedAction")}
        </button>
      ) : null}
    </div>
  );
}

/**
 * `perm.changedWhileOpen` — the server refused a call this page had already
 * offered. Inline banner + the host disables controls; never just a toast.
 */
export function PermissionChangedBanner({ className }: { className?: string }) {
  const t = useTranslations("platformB.permissionStates");
  return (
    <div
      role="alert"
      data-state-id={"perm.changedWhileOpen" satisfies AdminStateId}
      className={cn(
        "flex flex-wrap items-center gap-2.5 rounded-xl border border-perm-readonly-fg/25 bg-perm-readonly-bg px-4 py-3",
        className,
      )}
    >
      <TriangleAlert className="h-4 w-4 shrink-0 text-perm-readonly-fg" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold text-perm-readonly-fg">{t("changedTitle")}</p>
        <p className="text-xs text-slate-600">{t("changedBody")}</p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-1.5 rounded-full border border-perm-readonly-fg/30 bg-white px-3 py-1.5 text-xs font-extrabold text-perm-readonly-fg hover:bg-white/70"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        {t("changedAction")}
      </button>
    </div>
  );
}

/**
 * `env.wrong` — a production-only operation attempted in staging (or the
 * reverse). A blocking panel, never a silent no-op: the operator must know the
 * action did nothing and why.
 */
export function WrongEnvironmentPanel({
  operation,
  required,
  current,
  className,
}: {
  operation: string;
  required: string;
  current: string;
  className?: string;
}) {
  const t = useTranslations("platformB.permissionStates");
  return (
    <div
      role="alert"
      data-state-id={"env.wrong" satisfies AdminStateId}
      className={cn("rounded-xl border border-plane-200 bg-white p-6", className)}
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-freshness-stale" aria-hidden />
        <div>
          <p className="text-sm font-extrabold text-ink">{t("wrongEnvironmentTitle")}</p>
          <p className="mt-1 max-w-lg text-sm text-slate-600">
            {t("wrongEnvironmentBody", { operation, required, current })}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5">
            <EnvChip env={current} active />
            <span className="text-xs text-slate-500">→</span>
            <EnvChip env={required} />
          </div>
        </div>
      </div>
    </div>
  );
}

function EnvChip({ env, active }: { env: string; active?: boolean }) {
  const t = useTranslations("platformB.permissionStates");
  const labels: Record<string, string> = {
    production: t("environments.production"),
    staging: t("environments.staging"),
    sandbox: t("environments.sandbox"),
  };
  const dot =
    env.toLowerCase() === "production" ? "bg-env-production"
    : env.toLowerCase() === "staging" ? "bg-env-staging"
    : "bg-env-sandbox";
  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-extrabold",
      active ? "border-plane-300 bg-plane-50 text-slate-600" : "border-plane-200 text-slate-500",
    )}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden />
      {labels[env.toLowerCase()] ?? t("unknown")}
    </span>
  );
}

/**
 * `breakGlass` — global amber band while emergency access is active. Every
 * receipt produced under it is tagged; the band never collapses at any width.
 */
export function BreakGlassBand({ expiresAt, incidentRef }: { expiresAt: string; incidentRef: string }) {
  const t = useTranslations("platformB.permissionStates");
  return (
    <div
      role="alert"
      data-state-id={"breakGlass" satisfies AdminStateId}
      className="flex items-center gap-2 bg-perm-breakglass-bg px-[18px] py-1.5 text-xs font-extrabold tracking-[0.02em] text-perm-breakglass-fg"
    >
      <Siren className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {t("breakGlassBand", { expiresAt, incidentRef })}
      <span className="ml-auto hidden font-semibold opacity-80 sm:inline">{t("breakGlassNote")}</span>
    </div>
  );
}

/**
 * `impersonating` — persistent red band while an impersonation session is
 * live, with the end action and time box in the band itself.
 */
export function ImpersonationBand({
  name,
  org,
  endsAt,
  onEnd,
}: {
  name: string;
  org: string;
  endsAt: string;
  onEnd: () => void;
}) {
  const t = useTranslations("platformB.permissionStates");
  return (
    <div
      role="alert"
      data-state-id={"impersonating" satisfies AdminStateId}
      className="flex items-center gap-2 bg-perm-impersonation-fg px-[18px] py-1.5 text-xs font-extrabold tracking-[0.02em] text-white"
    >
      <UserCog className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {t("impersonationBand", { name, organization: org, endsAt })}
      <button
        type="button"
        onClick={onEnd}
        className="ml-auto rounded-full border border-white/40 bg-white/10 px-2.5 py-0.5 text-xs font-extrabold hover:bg-white/20"
      >
        {t("endSession")}
      </button>
    </div>
  );
}

/**
 * PermissionBoundary — renders children per access level (doc 14). `readOnly`
 * strips the mutating slot entirely (absent, not disabled); `none` renders the
 * revoked panel. A 403 seen by the host flips `changed` and disables the tree.
 */
export function PermissionBoundary({
  access,
  changed,
  readOnlyNotice,
  children,
  mutatingControls,
}: {
  access: "manage" | "read" | "none";
  /** Set by the host when a previously-allowed call returned 403. */
  changed?: boolean;
  readOnlyNotice?: ReactNode;
  children: ReactNode;
  /** Slot for controls that mutate — rendered only at `manage`. */
  mutatingControls?: ReactNode;
}) {
  if (access === "none") return <AccessRevoked />;
  return (
    <div>
      {/* The banner (and its reload action) stays interactive while the
          console's own controls are disabled underneath it. */}
      {changed ? <PermissionChangedBanner className="mb-3" /> : null}
      <div className={cn(changed && "pointer-events-none select-none opacity-60")} aria-disabled={changed || undefined}>
        {access === "read" ? readOnlyNotice : null}
        {access === "manage" ? mutatingControls : null}
        {children}
      </div>
    </div>
  );
}
