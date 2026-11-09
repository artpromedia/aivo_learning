"use client";

/**
 * D01 §3 (contract C07) — the consent binding chrome shared by BOTH family
 * surfaces that offer a consent decision: the consent page
 * (`FamilyConsent`, `/family/:id/consent`) and the plan's current record
 * (`FamilyIepCanonical`, `/family/:id/iep`, the stale state's safe return).
 * One module so the two pages cannot drift: the same pills, the same
 * `role="status"` notices, the same `role="alert"` refusal panel, and the
 * same rule for which server field each of them reads.
 *
 *   - `BindingPills`       — base version (struck through once the plan has
 *                            moved past it) + where the request stands, from
 *                            `consent.binding` only.
 *   - `BindingNotice`      — the stale / unreadable explanation. The stale
 *                            notice's safe return is EITHER a link to the
 *                            current record (`returnHref`) OR, on the current
 *                            record itself, a re-read (`onRefresh`) — never a
 *                            link back to the page the reader is already on.
 *   - `DecisionErrorPanel` — the server's refusal, verbatim by catalog, code
 *                            in mono, focus on appearance; never softened.
 *   - `consentVersionNumber` / `mergeConsentRow` — the two small rules both
 *                            pages need to number a row honestly and to apply
 *                            a decision response without losing a field the
 *                            response omitted (`mergeConsentRow` is the pure
 *                            rule from `@/lib/iep/consentBindingView`, shared
 *                            with mobile, re-exported here).
 */
import * as React from "react";
import Link from "next/link";
import { ArrowRight, CircleDot, Clock3 } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ConsentWire } from "@/lib/api/iepCanonical";
import type { ConsentBindingView } from "@/lib/iep/consentBindingView";
import { consentVersionId, isPermissionDenied } from "./shared";

export interface DecisionError {
  consentId: string;
  code: string;
  message: string;
  ref?: string;
}

/**
 * The version number a row may honestly show. The server's own resolution
 * (`binding.versionNumber`) comes first whenever the field is on the wire —
 * `binding: null` means the reference did not resolve as this learner's, so
 * no number is shown for it. Only a service older than the field falls back
 * to the two server-numbered identities the page can read: the overview's
 * active version when the row's `versionId` IS it, or the bound change's
 * base version when the row binds to that same version. Otherwise omitted,
 * never guessed.
 */
export function consentVersionNumber(
  c: ConsentWire,
  activeVersion: { id: string; versionNumber: number } | null,
): number | null {
  if (c.binding !== undefined) return c.binding?.versionNumber ?? null;
  const vid = consentVersionId(c);
  if (!vid) return null;
  if (activeVersion && activeVersion.id === vid) return activeVersion.versionNumber;
  if (c.boundChange && c.boundChange.baseVersionId === vid) return c.boundChange.baseVersionNumber;
  return null;
}

/**
 * Apply a decision / revoke response row over the row already on screen,
 * keeping a `binding` / `boundChange` the response omitted. The rule itself
 * is pure and lives in `@/lib/iep/consentBindingView` (D01 fix round 2) so
 * the mobile consent row applies the same one; re-exported for both pages.
 */
export { mergeConsentRow } from "@/lib/iep/consentBindingView";

/**
 * C07 `binding` pills: the server-numbered BASE version (struck through — text
 * + line-through — once the plan has moved past it) and where the request
 * stands. With no verdict on the wire, the plain version pill the overview /
 * bound change can number, or nothing. Never a guessed number.
 */
export function BindingPills({
  view,
  fallbackVersion,
  pending,
}: {
  view: ConsentBindingView;
  fallbackVersion: number | null;
  pending: boolean;
}) {
  const t = useTranslations("familyIep.decide.consent");
  const pill = "rounded-sm px-2.5 py-0.5 text-xs font-extrabold";
  if (view.kind === "waiting") {
    return (
      <>
        {view.baseVersionNumber !== null && (
          <span className={`${pill} bg-surface text-ink`} data-binding-pill="base">
            {t("binding.basePill", { version: view.baseVersionNumber })}
          </span>
        )}
        {pending && (
          <span className={`${pill} bg-[#FEF7E6] text-[#B45309]`} data-binding-pill="waiting">
            <CircleDot className="mr-1 inline size-3" aria-hidden />
            {t("binding.waitingPill")}
          </span>
        )}
      </>
    );
  }
  if (view.kind === "stale") {
    return (
      <>
        {view.baseVersionNumber !== null && (
          <span className={`${pill} bg-surface text-muted-strong`} data-binding-pill="base-superseded">
            <s>{t("binding.basePill", { version: view.baseVersionNumber })}</s>
          </span>
        )}
        <span className={`${pill} bg-[#FEF7E6] text-[#B45309]`} data-binding-pill="moved">
          <Clock3 className="mr-1 inline size-3" aria-hidden />
          {view.activeVersionNumber !== null
            ? t("binding.movedPill", { version: view.activeVersionNumber })
            : t("binding.movedPillUnnumbered")}
        </span>
      </>
    );
  }
  // `unreadable`: no number is shown for a reference the server did not
  // resolve. `none`: the number the page can honestly read, if any.
  if (view.kind === "none" && fallbackVersion !== null) {
    return <span className={`${pill} bg-surface text-ink`}>{t("versionPill", { version: fallbackVersion })}</span>;
  }
  return null;
}

const staleReturnClass =
  "mt-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-sm border border-default bg-card px-4 font-semibold text-ink hover:bg-canvas-cool focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

/**
 * D01 §3 — the two reference states a decision must not proceed past
 * unexplained. `role="status"`: a standing fact about the row, not an alert
 * fired by an action. The change card (linked rows) already states
 * "not readable"; the unreadable notice here covers rows without one.
 *
 * The stale notice's safe return: `returnHref` links to the plan's current
 * record from another page; `onRefresh` re-reads it when the reader is
 * already ON the current record (rows stay mounted through the reload, so a
 * half-written revoke reason survives). Pass exactly one.
 */
export function BindingNotice({
  view,
  hasChangeCard,
  pending,
  returnHref,
  onRefresh,
}: {
  view: ConsentBindingView;
  hasChangeCard: boolean;
  /**
   * Whether the row is still awaiting a decision. A row already decided
   * (granted / declined / revoked / expired) gets a state-neutral unreadable
   * body (D01 fix round 4, verify-3 F2): its decision stands as recorded,
   * and the only remaining action — a written revoke of a granted consent —
   * is never blocked by the binding (C07 `consentDecisionRefusal` covers
   * grant / decline only), so the "can't be decided until the team corrects
   * it" sentence is for pending rows only.
   */
  pending: boolean;
  returnHref?: string;
  onRefresh?: () => void;
}) {
  const t = useTranslations("familyIep.decide.consent");
  if (view.kind === "stale") {
    return (
      <div
        role="status"
        data-consent-binding-notice="stale"
        className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3"
      >
        <p className="text-sm font-extrabold text-[#92400E]">
          <span aria-hidden="true">◷ </span>
          {t("binding.staleTitle")}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[#78350F]">{t("binding.staleBody")}</p>
        {/* The safe return: the plan's current record. Nothing is applied,
            nothing is decided here. */}
        {returnHref ? (
          <Link href={returnHref} className={staleReturnClass} data-consent-binding-return="link">
            {t("binding.staleReturn")}
            <ArrowRight className="size-4 rtl:-scale-x-100" aria-hidden />
          </Link>
        ) : onRefresh ? (
          <button type="button" onClick={onRefresh} className={staleReturnClass} data-consent-binding-return="refresh">
            {t("binding.staleRefresh")}
            <span aria-hidden="true">↻</span>
          </button>
        ) : null}
      </div>
    );
  }
  if (view.kind === "unreadable" && !hasChangeCard) {
    return (
      <div
        role="status"
        data-consent-binding-notice="unreadable"
        data-consent-binding-reference={view.reference}
        data-consent-binding-standing={pending ? "pending" : "decided"}
        className="rounded-lg border border-default bg-surface px-4 py-3"
      >
        <p className="text-sm font-extrabold text-ink">{t("binding.unreadableTitle")}</p>
        {/* D01 fix round 3 (verify-2 F3): on a PENDING row the body follows
            the server's own classification. A plan / version the server could
            not resolve (`reference: "invalid"`) is refused for BOTH outcomes
            (409 `CONSENT_REFERENCE_INVALID`) until the team corrects it, so
            the notice says so instead of promising a decision; only a row
            that binds nothing (`"none"`) is decidable on its verbatim text.
            The buttons stay — the server remains the authority.
            Fix round 4 (verify-3 F2): a row ALREADY decided is neither
            "decidable" nor "not decidable until corrected" — its decision
            stands as recorded, so it gets the state-neutral body. */}
        <p className="mt-1 text-xs leading-relaxed text-ink-2">
          {!pending
            ? t("binding.unreadableDecidedBody")
            : view.reference === "invalid"
              ? t("binding.unreadableCorrectionBody")
              : t("binding.unreadableBody")}
        </p>
      </div>
    );
  }
  return null;
}

export function DecisionErrorPanel({ error }: { error: DecisionError }) {
  const t = useTranslations("familyIep.decide.consent");
  // Focus management on a refused decision: the alert receives focus once it
  // appears, so keyboard and screen-reader users land on the server's answer
  // rather than on a button that looks unchanged.
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    ref.current?.focus();
  }, [error]);
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role="alert"
      data-consent-refusal={error.code}
      className="rounded-lg border border-[#F6C6C2] bg-[#FEF5F4] px-4 py-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF4444] focus-visible:ring-offset-2"
    >
      {/* The server's refusal — the reviewed copy for its code (for the C07
          codes, the service's own sentence) — never softened into a fake
          success. The code itself is shown in mono for support. */}
      <p className="text-xs font-bold text-[#B91C1C]">{error.message}</p>
      <p className="mt-0.5 break-all font-mono text-xs text-[#7F1D1D]">{error.code}</p>
      {isPermissionDenied(error) && <p className="mt-1 text-xs leading-relaxed text-[#7F1D1D]">{t("decisionDeniedHint")}</p>}
    </div>
  );
}
