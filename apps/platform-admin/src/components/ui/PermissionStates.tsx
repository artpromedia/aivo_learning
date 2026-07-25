"use client";

import type { ReactNode } from "react";
import {
  Eye, Lock, RefreshCw, ShieldAlert, ShieldOff, TriangleAlert, Siren, UserCog,
} from "lucide-react";
import type { AdminStateId } from "@aivo/state-contract";
import { COPY } from "@/copy";
import { cn } from "@/lib/cn";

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
  return (
    <div
      data-state-id={"perm.readOnly" satisfies AdminStateId}
      className={cn("rounded-xl border border-perm-readonly-fg/20 bg-perm-readonly-bg px-4 py-3", className)}
    >
      <div className="flex items-center gap-2 text-[12.5px] font-bold text-perm-readonly-fg">
        <Eye className="h-4 w-4 shrink-0" aria-hidden />
        {COPY.permission.readOnlyBody(grantor, grantedOn)}
      </div>
      {manageCould?.length ? (
        <details className="mt-1.5">
          <summary className="cursor-pointer text-[11.5px] font-extrabold text-perm-readonly-fg underline-offset-2 hover:underline">
            {COPY.permission.readOnlyDisclosure}
          </summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12px] text-slate-600">
            {manageCould.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/** `perm.narrowed` — sidebar/section chip for an explicitly narrowed grant. */
export function NarrowedAccessChip({ subtractedCount }: { subtractedCount: number }) {
  return (
    <span
      data-state-id={"perm.narrowed" satisfies AdminStateId}
      title={COPY.permission.narrowedBody(subtractedCount)}
      className="inline-flex items-center gap-1 rounded-full border border-perm-narrowed-fg/25 bg-perm-narrowed-bg px-2 py-0.5 text-[10.5px] font-extrabold text-perm-narrowed-fg"
    >
      <Lock className="h-3 w-3" aria-hidden />
      {COPY.permission.narrowedChip}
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
  return (
    <div
      role="alert"
      data-state-id={(expired ? "grant.expired" : "grant.revoked") satisfies AdminStateId}
      className={cn("flex flex-col items-center gap-3 rounded-2xl border border-plane-200 bg-white p-10 text-center", className)}
    >
      <ShieldOff className="h-7 w-7 text-perm-denied-fg" aria-hidden />
      <p className="text-[14.5px] font-extrabold text-ink">
        {expired ? COPY.permission.expiredTitle : COPY.permission.revokedTitle}
      </p>
      <p className="max-w-md text-[13px] text-slate-500">
        {expired && expiredOn ? COPY.permission.expiredBody(expiredOn) : COPY.permission.revokedBody}
      </p>
      {onRequestRenewal ? (
        <button
          type="button"
          onClick={onRequestRenewal}
          className="rounded-full bg-aivo-primary px-4 py-2 text-[12.5px] font-bold text-white shadow-purple hover:bg-aivo-primary-dark"
        >
          {COPY.permission.revokedAction}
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
        <p className="text-[13px] font-extrabold text-perm-readonly-fg">{COPY.permission.changedTitle}</p>
        <p className="text-[12px] text-slate-600">{COPY.permission.changedBody}</p>
      </div>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex items-center gap-1.5 rounded-full border border-perm-readonly-fg/30 bg-white px-3 py-1.5 text-[12px] font-extrabold text-perm-readonly-fg hover:bg-white/70"
      >
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        {COPY.permission.changedAction}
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
  return (
    <div
      role="alert"
      data-state-id={"env.wrong" satisfies AdminStateId}
      className={cn("rounded-2xl border border-plane-200 bg-white p-6", className)}
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-freshness-stale" aria-hidden />
        <div>
          <p className="text-[14px] font-extrabold text-ink">{COPY.env.wrongEnvironmentTitle}</p>
          <p className="mt-1 max-w-lg text-[13px] text-slate-600">
            {COPY.env.wrongEnvironmentBody(operation, required, current)}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5">
            <EnvChip env={current} active />
            <span className="text-[12px] text-slate-400">→</span>
            <EnvChip env={required} />
          </div>
        </div>
      </div>
    </div>
  );
}

function EnvChip({ env, active }: { env: string; active?: boolean }) {
  const dot =
    env.toLowerCase() === "production" ? "bg-env-production"
    : env.toLowerCase() === "staging" ? "bg-env-staging"
    : "bg-env-sandbox";
  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold",
      active ? "border-plane-300 bg-plane-50 text-slate-600" : "border-plane-200 text-slate-400",
    )}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dot)} aria-hidden />
      {env}
    </span>
  );
}

/**
 * `breakGlass` — global amber band while emergency access is active. Every
 * receipt produced under it is tagged; the band never collapses at any width.
 */
export function BreakGlassBand({ expiresAt, incidentRef }: { expiresAt: string; incidentRef: string }) {
  return (
    <div
      role="alert"
      data-state-id={"breakGlass" satisfies AdminStateId}
      className="flex items-center gap-2 bg-perm-breakglass-bg px-[18px] py-1.5 text-[12px] font-extrabold tracking-[0.02em] text-perm-breakglass-fg"
    >
      <Siren className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {COPY.banner.breakGlass(expiresAt, incidentRef)}
      <span className="ml-auto hidden font-semibold opacity-80 sm:inline">{COPY.banner.breakGlassNote}</span>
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
  return (
    <div
      role="alert"
      data-state-id={"impersonating" satisfies AdminStateId}
      className="flex items-center gap-2 bg-perm-impersonation-fg px-[18px] py-1.5 text-[12px] font-extrabold tracking-[0.02em] text-white"
    >
      <UserCog className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {COPY.impersonation.band(name, org, endsAt)}
      <button
        type="button"
        onClick={onEnd}
        className="ml-auto rounded-full border border-white/40 bg-white/10 px-2.5 py-0.5 text-[11px] font-extrabold hover:bg-white/20"
      >
        {COPY.impersonation.end}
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
