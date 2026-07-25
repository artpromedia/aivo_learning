"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { GitCompareArrows, ShieldOff, UserX } from "lucide-react";
import type { StateId } from "@aivo/state-contract";
import { cn } from "@/lib/cn";

/**
 * States about who may see what, and about two people editing the same thing.
 * The taxonomy's hard rule applies to all of them: a section the role normally
 * has is never silently hidden — it renders in place with an explanation and,
 * where a flow exists, a way to ask for access.
 */

/**
 * `access.revoked` — a grant or relationship ended while the user was signed
 * in. The panel says so plainly and points at who can restore it; the surface
 * does not quietly swap in a different learner's data.
 */
export function AccessRevoked({
  learnerName,
  contact,
  onDismiss,
  className,
}: {
  learnerName?: string | null;
  /** Who can restore access — the inviting parent, usually. */
  contact?: string | null;
  onDismiss?: () => void;
  className?: string;
}) {
  const t = useTranslations("states.accessRevoked");
  return (
    <div
      className={cn("rounded-card border border-rose-200 bg-rose-50 p-4", className)}
      role="alert"
      data-state-id={"access.revoked" satisfies StateId}
    >
      <div className="flex items-start gap-3">
        <ShieldOff className="mt-0.5 size-[18px] shrink-0 text-rose-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-extrabold text-rose-900">
            {learnerName ? t("titleNamed", { learner: learnerName }) : t("title")}
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-rose-800">
            {contact ? t("bodyContact", { contact }) : t("body")}
          </p>
        </div>
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-pill border border-rose-300 bg-card px-3 py-1.5 text-[12.5px] font-extrabold text-rose-900 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("dismiss")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * `empty.noRelationship` — the account exists but no accepted relationship
 * does. Distinct from "no data": the user is not missing content, they are
 * missing a connection, and the fix is a person, not a retry.
 */
export function NoRelationship({
  pendingInviteFor,
  action,
  className,
}: {
  /** Name/email of a pending invite, when one is outstanding. */
  pendingInviteFor?: string | null;
  action?: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("states.noRelationship");
  return (
    <div
      className={cn("rounded-card border border-default bg-card p-6 text-center", className)}
      role="status"
      aria-live="polite"
      data-state-id={"empty.noRelationship" satisfies StateId}
    >
      <span className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-surface">
        <UserX className="size-5 text-muted" aria-hidden />
      </span>
      <div className="text-[15px] font-extrabold text-ink">{t("title")}</div>
      <p className="mx-auto mt-1.5 max-w-[42ch] text-[13.5px] leading-relaxed text-muted">
        {pendingInviteFor ? t("pending", { who: pendingInviteFor }) : t("body")}
      </p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

/**
 * `conflict` — someone else saved a newer version. Never resolved silently:
 * the user chooses, and "review the differences" is always available so the
 * choice is informed rather than a coin flip.
 */
export function ConflictPanel({
  savedBy,
  savedAt,
  onKeepMine,
  onTakeNewest,
  onReviewDiff,
  className,
}: {
  savedBy?: string | null;
  savedAt?: string | null;
  onKeepMine: () => void;
  onTakeNewest: () => void;
  onReviewDiff?: () => void;
  className?: string;
}) {
  const t = useTranslations("states.conflict");
  return (
    <div
      className={cn("rounded-card border border-amber-300 bg-amber-50 p-4", className)}
      role="alert"
      data-state-id={"conflict" satisfies StateId}
    >
      <div className="mb-1 flex items-center gap-2">
        <GitCompareArrows className="size-[18px] text-amber-700" aria-hidden />
        <span className="text-[14px] font-extrabold text-amber-900">{t("title")}</span>
      </div>
      <p className="text-[13px] leading-relaxed text-amber-900">
        {savedBy ? t("bodyBy", { who: savedBy, when: savedAt ?? "" }) : t("body")}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onKeepMine}
          className="rounded-pill border border-amber-300 bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("keepMine")}
        </button>
        <button
          type="button"
          onClick={onTakeNewest}
          className="rounded-pill border border-amber-300 bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("takeNewest")}
        </button>
        {onReviewDiff ? (
          <button
            type="button"
            onClick={onReviewDiff}
            className="rounded-pill bg-primary px-3.5 py-2 text-[12.5px] font-extrabold text-white hover:bg-primary-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("reviewDiff")}
          </button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * `perm.restricted` — a section the role has in general, but not for this
 * learner or this district policy. It renders IN PLACE: header kept, data
 * withheld, reason given, and a real "ask" where one exists. Hiding it would
 * leave the user thinking the feature does not exist.
 */
export function PermissionRestricted({
  title,
  reason,
  askAction,
  className,
}: {
  title: string;
  reason?: string;
  askAction?: React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("states.restricted");
  return (
    <section
      className={cn("rounded-card border border-dashed border-default bg-surface p-5", className)}
      aria-labelledby={`restricted-${slug(title)}`}
      data-state-id={"perm.restricted" satisfies StateId}
    >
      <h3 id={`restricted-${slug(title)}`} className="text-[14px] font-extrabold text-ink">
        {title}
      </h3>
      <p className="mt-1 text-[13px] leading-relaxed text-muted">{reason ?? t("body")}</p>
      {askAction ? <div className="mt-3">{askAction}</div> : null}
    </section>
  );
}

const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
