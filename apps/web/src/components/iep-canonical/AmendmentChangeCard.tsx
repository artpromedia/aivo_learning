"use client";

/**
 * D03 §2 (A08) — "exactly what am I deciding?", for a consent BOUND to one
 * recommendation.
 *
 * WHAT A GUARDIAN CAN ACTUALLY READ (this shapes the whole card). The consent
 * row is guardian-readable; the recommendation it points at is NOT. Every
 * recommendation read on the canonical plane is `requireStaffOnLearner`
 * (iep-svc routes/recommendations.ts L318 `listPlanRecommendations`, L335
 * `getRecommendation`), the guardian family overview
 * (routes/read-models.ts L234) returns learner + version + goals + notices +
 * meetings and NO recommendation, and family-svc's own recommendation inbox
 * is a different id space entirely (it synthesizes `rec-<subject>-<learner>`
 * rows out of `brain_states.masteryLevels`, reports-recs.ts L187 — those ids
 * are not `sped_recommendations.id` and iep-svc rejects them).
 *
 * So this card does NOT show the recommendation's title, evidence or field
 * diff: no read on this surface carries them. It shows what the consent row
 * itself binds — which child, which plan, which version, which change
 * reference — says plainly that the change record is not openable here, and
 * points at the one place the full wording does exist: the verbatim
 * `consentText` that `ConsentControl` renders directly below.
 *
 * Reads behind the card:
 *   - `ConsentWire` — the `sped_consents` row (`GET /learners/:id/consents`,
 *     guardian-readable): `state`, `versionId`, `linkedRecommendationId`,
 *     `planId`, `requestedAt`.
 *   - `activeVersion` — `sped_iep_plans.active_version_id` resolved to
 *     `{ id, versionNumber }`, from the guardian family overview's `version`.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { Pill } from "./Pill";
import { AMENDMENT_DECISION_META, type AmendmentDecisionState } from "./tokens";
import type { ConsentWire, RecommendationDetailWire } from "@/lib/api/iepCanonical";

export interface AmendmentDecisionInput {
  /** The `sped_consents` row being decided. */
  consent: ConsentWire;
  /**
   * `sped_recommendations.state` for the recommendation this consent is bound
   * to (`RecommendationDetailWire.state`), or `null` when this surface has no
   * authorized read of it. The family surface always passes `null` — see the
   * file header — so `waiting` and `applied` are staff-only by construction,
   * not by omission.
   */
  recommendationState: RecommendationDetailWire["state"] | null;
  /** `sped_iep_plans.active_version_id` — the plan's current active version, or null when unknown. */
  activeVersionId: string | null;
}

/**
 * The ONE place the nine-state matrix is decided (AMENDMENT_DECISION_META
 * documents which wire field backs each). Order matters twice over: a
 * terminal consent decision outranks a version complaint the guardian could
 * not act on, and an APPLIED amendment outranks staleness — applying mints a
 * new active version, so the consent's `versionId` legitimately stops
 * matching and "plan changed" there would be a false alarm.
 */
export function deriveAmendmentDecision({
  consent,
  recommendationState,
  activeVersionId,
}: AmendmentDecisionInput): AmendmentDecisionState {
  if (consent.state === "declined") return "declined";
  if (consent.state === "revoked") return "revoked";
  if (consent.state === "expired") return "expired";

  // `sped_consents.version_id` vs the plan's current `active_version_id`.
  // Unknown on either side is NOT staleness — it is just unknown.
  const stale = Boolean(activeVersionId) && Boolean(consent.versionId) && consent.versionId !== activeVersionId;

  if (consent.state === "granted") {
    if (recommendationState === "applied") return "applied";
    if (stale) return "stale";
    // Granted, and the change is still live but unapplied: the school team
    // owes the next step. `expired`/`withdrawn` fall through to the weaker
    // `granted`, which reports the decision only and claims no outcome.
    if (recommendationState === "open" || recommendationState === "in_review" || recommendationState === "decided") {
      return "waiting";
    }
    return "granted";
  }
  return stale ? "stale" : "requested";
}

/** Next authorized action, per blocked state. `applied` and `requested` name none: nothing is blocked. */
const NEXT_ACTION_KEY: Partial<Record<AmendmentDecisionState, string>> = {
  stale: "change.actions.stale",
  expired: "change.actions.expired",
  revoked: "change.actions.revoked",
  declined: "change.actions.declined",
  granted: "change.actions.granted",
};

export interface AmendmentChangeCardProps {
  /** The `sped_consents` row being decided. */
  consent: ConsentWire;
  /**
   * The plan's current active version (`sped_iep_plans.active_version_id`
   * resolved to id + number), `null` when the overview read has not answered.
   */
  activeVersion: { id: string; versionNumber: number } | null;
  /** From the same overview read; `null` renders honestly rather than a placeholder name. */
  learnerName: string | null;
  /** Re-reads the consent chain. Offered on `stale` (D03 §2: a plan changed during review). */
  onRefresh?: () => void;
}

export function AmendmentChangeCard({ consent, activeVersion, learnerName, onRefresh }: AmendmentChangeCardProps) {
  const t = useTranslations("familyIep.decide.consent");
  const decision = deriveAmendmentDecision({
    consent,
    // No guardian-authorized recommendation read exists (file header), so the
    // recommendation-backed states are never claimed on this surface.
    recommendationState: null,
    activeVersionId: activeVersion?.id ?? null,
  });

  const isCurrentVersion = Boolean(consent.versionId && activeVersion && consent.versionId === activeVersion.id);
  // The scope sentence names the version only when this page can actually name
  // it: a guardian can resolve exactly one version identity (the active one).
  const scopeVersion = isCurrentVersion
    ? t("change.versionCurrent", { version: activeVersion!.versionNumber })
    : t("change.versionUnknown");
  const appliesTo = isCurrentVersion
    ? t("change.appliesToCurrent", { version: activeVersion!.versionNumber })
    : activeVersion && consent.versionId
      ? t("change.appliesToSuperseded", { version: activeVersion.versionNumber })
      : t("change.appliesToUnknown");

  const nextKey = NEXT_ACTION_KEY[decision];

  const rows: [string, string][] = [
    ...(learnerName ? ([[t("change.learner"), learnerName]] as [string, string][]) : []),
    ...(consent.planId ? ([[t("change.plan"), t("change.planValue", { ref: shortRef(consent.planId) })]] as [string, string][]) : []),
    [t("change.appliesTo"), appliesTo],
    // `sped_consents.linked_recommendation_id` — the one handle on the change
    // record a guardian can quote back to the team when asking for it.
    [t("change.reference"), t("change.referenceValue", { ref: shortRef(consent.linkedRecommendationId ?? "") })],
    // No read on this surface records WHO proposed the change, so the row says
    // that instead of naming someone.
    [t("change.proposedBy"), t("change.proposedByUnknown")],
  ];

  return (
    <section
      className="rounded-[16px] border border-default bg-card p-4"
      data-amendment-decision={decision}
      data-amendment-recommendation={consent.linkedRecommendationId ?? ""}
      aria-label={t("change.title")}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-[14px] font-extrabold text-ink">{t("change.title")}</h3>
        <Pill visual={{ ...AMENDMENT_DECISION_META[decision], label: t(`status.${decision}`) }} />
      </div>

      <div className="mt-3 overflow-hidden rounded-input border border-subtle">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-3.5 py-3 text-[13px] text-start">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-bold text-muted">{k}</dt>
              <dd className="font-semibold text-ink-2">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Not an error panel and not a spinner: the school's change record is
          structurally unreadable from a family account, so the card states
          that as a standing fact and points at the text that IS shown. */}
      <p className="mt-2.5 rounded-input border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-2">
        {t("change.notReadable")}
      </p>
      <p className="mt-1.5 text-[12.5px] font-bold leading-relaxed text-muted">{t("change.askTeam")}</p>

      <p className="mt-3 rounded-input border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-2">
        {t("change.scope", { version: scopeVersion })}
      </p>

      {nextKey && (
        <p className="mt-2 text-[12.5px] font-bold leading-relaxed text-muted">
          {t("change.next", { action: t(nextKey) })}
        </p>
      )}

      {decision === "stale" && onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          className="mt-2.5 inline-flex min-h-[40px] items-center gap-1.5 rounded-pill border border-default bg-card px-4 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <RefreshCw className="size-3.5" aria-hidden /> {t("status.refresh")}
        </button>
      )}
    </section>
  );
}

/** Enough of an opaque id to quote back to the team, short enough to read aloud. */
function shortRef(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}
