"use client";

/**
 * D03 §2 (A08) — "exactly what am I deciding?", for a consent BOUND to one
 * recommendation.
 *
 * WHAT A GUARDIAN CAN ACTUALLY READ (this shapes the whole card). The
 * recommendation routes are `requireStaffOnLearner` (iep-svc
 * routes/recommendations.ts `listPlanRecommendations` / `getRecommendation`),
 * so a family account never reads a recommendation directly. What it CAN
 * read is the consent row — and that row now carries `boundChange`
 * (routes/consents.ts `attachBoundChanges`, on `GET /learners/:id/consents`
 * and `GET /consents/:id`): the bound recommendation's title, rationale,
 * impact, origin, state, base version (id + number), its own patches and its
 * evidence count, serialized only when the recommendation is the consent's
 * own learner's. That is the exact-change view: every row below names the
 * wire field it renders, and the verbatim `consentText` that
 * `ConsentControl` renders underneath stays the legal text being decided.
 *
 * `boundChange` null — an unbound link, a foreign link the server refused
 * to expose, or a service older than the field (`undefined`, treated the
 * same) — keeps the honest fallback: the binding the consent row itself
 * carries, and a plain statement that the change record is not openable
 * here. Nothing is guessed in either branch.
 *
 * Reads behind the card:
 *   - `ConsentWire` — the `sped_consents` row (guardian-readable): `state`,
 *     `versionId`, `linkedRecommendationId`, `planId`, and `boundChange`.
 *   - `activeVersion` — `sped_iep_plans.active_version_id` resolved to
 *     `{ id, versionNumber }`, from the guardian family overview's `version`.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { RefreshCw } from "lucide-react";
import { Pill } from "./Pill";
import { AMENDMENT_DECISION_META, type AmendmentDecisionState } from "./tokens";
import { consentBindingView } from "@/lib/iep/consentBindingView";
import { patchChangeRows } from "@/lib/iep/patchChangeRows";
import type { BoundChangeWire, ConsentWire, RecommendationDetailWire } from "@/lib/api/iepCanonical";

export interface AmendmentDecisionInput {
  /** The `sped_consents` row being decided. */
  consent: ConsentWire;
  /**
   * `sped_recommendations.state` for the recommendation this consent is bound
   * to, from whichever authorized read the surface has: `boundChange.state`
   * on the consent wire itself (family and staff), or the staff
   * recommendation list. `null` when no read backs it — then `waiting` and
   * `applied` are unreachable by construction, not by omission.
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
 * new active version, so the bound version legitimately stops matching and
 * "plan changed" there would be a false alarm.
 */
export function deriveAmendmentDecision({
  consent,
  recommendationState,
  activeVersionId,
}: AmendmentDecisionInput): AmendmentDecisionState {
  if (consent.state === "declined") return "declined";
  if (consent.state === "revoked") return "revoked";
  if (consent.state === "expired") return "expired";

  // C07: when the wire carries the server's `binding` verdict, staleness is
  // ITS call (`binding.state === "stale"` — iep-svc describeConsentBinding:
  // the plan moved past the bound version, the version was retired, or the
  // pinned content drifted) and is never re-derived from ids here. A server
  // that sent `binding: null` could not resolve the stored reference inside
  // this learner's own record — that is "not readable", never "plan
  // changed". Only a service older than the field (`undefined`) leaves the
  // client comparison below in force.
  const stale =
    consent.binding !== undefined
      ? consent.binding !== null && consent.binding.state === "stale"
      : // The version the change binds to — `sped_recommendations.base_version_id`
        // when the wire carries the bound change (the exact version its patches
        // were computed against), else `sped_consents.version_id` (the request
        // route pins the two equal) — against the plan's current
        // `active_version_id`. Unknown on either side is NOT staleness.
        (() => {
          const boundVersionId = consent.boundChange?.baseVersionId ?? consent.versionId;
          return Boolean(activeVersionId) && Boolean(boundVersionId) && boundVersionId !== activeVersionId;
        })();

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
  waiting: "change.actions.waiting",
};

/**
 * A consent the guardian has already closed (declined / revoked) or that
 * lapsed (expired) reports that; the recommendation's own end-state —
 * `sped_recommendations.state` expired / withdrawn — is the next action only
 * while the consent still stands, because then it is what stops the change.
 */
function nextActionKey(decision: AmendmentDecisionState, recommendationState: RecommendationDetailWire["state"] | null): string | null {
  const consentClosed = decision === "declined" || decision === "revoked" || decision === "expired";
  if (!consentClosed && recommendationState === "expired") return "change.actions.recommendationExpired";
  if (!consentClosed && recommendationState === "withdrawn") return "change.actions.recommendationWithdrawn";
  return NEXT_ACTION_KEY[decision] ?? null;
}

/** `sped_recommendations.origin` → the responsible source, in family words. An unknown value falls back to "not recorded". */
const ORIGIN_LABEL_KEY: Record<BoundChangeWire["origin"], string> = {
  iep_agent: "change.origins.iep_agent",
  brain_engine: "change.origins.brain_engine",
  team_member: "change.origins.team_member",
  parent_request: "change.origins.parent_request",
};

/** `sped_recommendations.state` → where the change stands. An unknown value omits the row rather than mislabel it. */
const RECOMMENDATION_STATE_KEY: Record<BoundChangeWire["state"], string> = {
  open: "change.recommendationState.open",
  in_review: "change.recommendationState.in_review",
  decided: "change.recommendationState.decided",
  applied: "change.recommendationState.applied",
  expired: "change.recommendationState.expired",
  withdrawn: "change.recommendationState.withdrawn",
};

/**
 * The proposed change as from → to rows, read straight out of a
 * recommendation's `patches`. The rule lives in the pure, platform-neutral
 * `@/lib/iep/patchChangeRows` (D01 fix round 2) so the family card, the
 * staff picker AND the mobile consent row print the same rows from the same
 * wire field; re-exported here for the existing importers.
 */
export { patchChangeRows, type ChangeRow } from "@/lib/iep/patchChangeRows";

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
  // `undefined` (a service older than the field) is the same as `null`: not readable here.
  const boundChange = consent.boundChange ?? null;
  const decision = deriveAmendmentDecision({
    consent,
    // `boundChange.state` is the family's only recommendation read (file header).
    recommendationState: boundChange?.state ?? null,
    activeVersionId: activeVersion?.id ?? null,
  });

  // C07 `binding` — the server's own resolution of the stored reference.
  // `unreadable`: the reference did not resolve inside this learner's record,
  // so no version number, plan reference or change handle is quoted from it
  // (a foreign record's metadata never reaches the page); the verbatim text
  // below still governs.
  const bindingView = consentBindingView(consent);
  const unreadable = bindingView.kind === "unreadable";
  // An unresolved plan / version the server refuses for BOTH outcomes, said
  // before the click — on a row still awaiting a decision only; a row
  // already decided gets the state-neutral sentence instead (fix round 4).
  const awaitingDecision = consent.state === "pending";
  const unreadableInvalidPending = unreadable && awaitingDecision && bindingView.reference === "invalid";
  const unreadableDecided = unreadable && !awaitingDecision;
  const binding = consent.binding ?? null;

  // The version this consent binds to, and what this page can call it. With
  // a server `binding`, its `versionId` / `versionNumber` / `activeVersion*`
  // are the numbers (the base version the server pinned, and the plan's
  // current one). Otherwise: `boundChange.baseVersionId` (else the consent
  // row's own `versionId`) against the overview's active version; the NUMBER
  // comes from `boundChange.baseVersionNumber`, or from the overview when
  // the bound version IS the active one. Never a guess in between.
  const boundVersionId = unreadable ? null : (binding?.versionId ?? boundChange?.baseVersionId ?? (consent.versionId || null));
  const currentVersion: { id: string; versionNumber: number } | null =
    binding?.activeVersionId && binding.activeVersionNumber !== null
      ? { id: binding.activeVersionId, versionNumber: binding.activeVersionNumber }
      : activeVersion;
  // A server `stale` verdict on the SAME version id means the pinned content
  // drifted in place (a draft edited after the request): the version is not
  // reported as "the plan's current version" then, only as the one the change
  // was written against.
  const driftedInPlace = Boolean(binding && binding.state === "stale" && boundVersionId && binding.activeVersionId === boundVersionId);
  const isCurrentVersion = !driftedInPlace && Boolean(boundVersionId && currentVersion && boundVersionId === currentVersion.id);
  const boundVersionNumber = unreadable
    ? null
    : (binding?.versionNumber ?? (isCurrentVersion ? currentVersion!.versionNumber : (boundChange?.baseVersionNumber ?? null)));
  // D01 fix round 2 (verify-1 F2): "not the current version; this plan is now
  // on version N" says the plan MOVED PAST the request. With a server
  // `binding` on the wire that sentence is used only when the server itself
  // said `stale`. A bound version that differs from the active one under a
  // `waiting` verdict (a later draft the request was written against, not yet
  // active) or `state: null` is reported as "the version this change was
  // written against" — the id comparison is never the client's call there.
  // Only a service older than the field (`binding` undefined) keeps the
  // client comparison, as in `deriveAmendmentDecision`.
  const supersededByServer = binding !== null ? binding.state === "stale" && !driftedInPlace : true;

  const scopeVersion =
    boundVersionNumber === null
      ? t("change.versionUnknown")
      : isCurrentVersion
        ? t("change.versionCurrent", { version: boundVersionNumber })
        : t("change.versionNumbered", { version: boundVersionNumber });
  const appliesTo = unreadable
    ? t("change.appliesToUnreadable")
    : isCurrentVersion
      ? t("change.appliesToCurrent", { version: currentVersion!.versionNumber })
      : boundVersionNumber !== null && supersededByServer && currentVersion
        ? t("change.appliesToSupersededVersion", { n: boundVersionNumber, current: currentVersion.versionNumber })
        : boundVersionNumber !== null
          ? t("change.appliesToVersion", { n: boundVersionNumber })
          : boundVersionId && supersededByServer && currentVersion
            ? t("change.appliesToSuperseded", { version: currentVersion.versionNumber })
            : boundVersionId
              ? t("change.appliesToUnnumbered")
              : t("change.appliesToUnknown");

  const nextKey = nextActionKey(decision, boundChange?.state ?? null);
  const proposedOn = boundChange ? fmtDate(boundChange.createdAt) : null;
  const recommendationStateKey = boundChange ? (RECOMMENDATION_STATE_KEY[boundChange.state] ?? null) : null;

  const rows: [string, string][] = [
    ...(learnerName ? ([[t("change.learner"), learnerName]] as [string, string][]) : []),
    // A plan reference the server could not resolve as this learner's own is
    // not quoted (`unreadable`): nothing from a foreign record is shown.
    ...(consent.planId && !unreadable
      ? ([[t("change.plan"), t("change.planValue", { ref: shortRef(consent.planId) })]] as [string, string][])
      : []),
    [t("change.appliesTo"), appliesTo],
    // `boundChange.origin` is the responsible source the wire records; with no
    // bound change readable, the row says so instead of naming someone.
    [t("change.proposedBy"), boundChange ? t(ORIGIN_LABEL_KEY[boundChange.origin] ?? "change.proposedByUnknown") : t("change.proposedByUnknown")],
    ...(proposedOn ? ([[t("change.proposedOn"), proposedOn]] as [string, string][]) : []),
    // `boundChange.state` — where the school's own record says the change stands.
    ...(recommendationStateKey ? ([[t("change.changeStatus"), t(recommendationStateKey)]] as [string, string][]) : []),
    // `sped_consents.linked_recommendation_id` — the one handle on the change
    // record a guardian can quote back to the team (not when the server could
    // not resolve the row's references as this learner's: `unreadable`).
    ...(!unreadable
      ? ([[t("change.reference"), t("change.referenceValue", { ref: shortRef(consent.linkedRecommendationId ?? "") })]] as [string, string][])
      : []),
  ];

  return (
    <section
      className="rounded-[16px] border border-default bg-card p-4"
      data-amendment-decision={decision}
      data-amendment-recommendation={consent.linkedRecommendationId ?? ""}
      data-amendment-change={boundChange ? "bound" : "unreadable"}
      data-consent-binding={bindingView.kind}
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

      {boundChange ? (
        <>
          {/* The exact change, from the school's own record: `boundChange.title`,
              each patch's own from → to values under its canonical field label,
              `rationale`, `impact` and `evidenceCount`. */}
          <section
            className="mt-2.5 rounded-input border border-subtle bg-surface px-3.5 py-3"
            data-amendment-change-state={boundChange.state}
            aria-label={t("change.proposedChange")}
          >
            <h4 className="text-[11px] font-extrabold uppercase tracking-wide text-primary-dark">{t("change.proposedChange")}</h4>
            <p className="mt-1 text-[13.5px] font-extrabold text-ink">{boundChange.title}</p>
            {boundChange.patches.length > 0 ? (
              <dl className="mt-1.5 flex flex-col gap-0.5 text-[12.5px] text-ink-2">
                {boundChange.patches.flatMap((patch, i) =>
                  patchChangeRows(patch).map((row, j) => (
                    <div key={`${i}-${j}`}>
                      <dt className="inline font-bold">{row.label}: </dt>
                      {row.from === null ? (
                        <dd className="inline font-semibold">{t("change.changeNew", { to: row.to })}</dd>
                      ) : (
                        // D01 §3: the exact from → to. The prior value is
                        // marked-up as deleted text (`<del>`, line-through) and
                        // the proposed one as inserted text (`<ins>`), with the
                        // arrow as literal text — meaning by structure and words,
                        // never by colour alone. The rendered text reads the same
                        // as the catalog's `change.changeValue` ("{from} → {to}").
                        <dd className="inline font-semibold" data-change-from={row.from} data-change-to={row.to}>
                          <del className="text-muted line-through decoration-[1.5px]">{row.from}</del>
                          <span> → </span>
                          <ins className="font-extrabold text-ink no-underline">{row.to}</ins>
                        </dd>
                      )}
                    </div>
                  )),
                )}
              </dl>
            ) : (
              <p className="mt-1.5 text-[12.5px] font-semibold text-muted">{t("change.changeNone")}</p>
            )}
            <p className="mt-2 text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("change.rationale")}</p>
            <p className="text-[12.5px] leading-relaxed text-ink-2">{boundChange.rationale}</p>
            <p className="mt-2 text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("change.impact")}</p>
            <p className="text-[12.5px] leading-relaxed text-ink-2">{boundChange.impact}</p>
            <p className="mt-2 text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("change.evidence")}</p>
            {/* The wire carries the COUNT of citations, not the citations — so the count is the claim. */}
            <p className="text-[12.5px] text-ink-2">
              {boundChange.evidenceCount > 0 ? t("change.evidenceCount", { count: boundChange.evidenceCount }) : t("change.evidenceNone")}
            </p>
          </section>
          <p className="mt-1.5 text-[12.5px] font-bold leading-relaxed text-muted">{t("change.fromRecord")}</p>
        </>
      ) : (
        <>
          {/* Not an error panel and not a spinner: with no bound change on the
              wire the school's change record is not readable from this account,
              so the card states that as a standing fact and points at the text
              that IS shown. */}
          <div className="mt-2.5 rounded-input border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-2">
            {/* C07 `binding: null` on a row that names a reference: the server
                could not resolve it as this learner's own record. Said plainly,
                with nothing quoted from that record. */}
            {unreadable && <p className="font-extrabold text-ink">{t("binding.unreadableTitle")}</p>}
            <p>{t("change.notReadable")}</p>
          </div>
          <p className="mt-1.5 text-[12.5px] font-bold leading-relaxed text-muted">{t("change.askTeam")}</p>
        </>
      )}

      {/* D01 fix round 3 (verify-2 F3): a plan / version the server could
          not resolve (`reference: "invalid"`) is refused for BOTH outcomes
          (409 `CONSENT_REFERENCE_INVALID`) until the team corrects the
          request — said before the click, never promised as decidable. The
          buttons stay; the server decides. Fix round 4 (verify-3 F3): this
          sits OUTSIDE the `boundChange` branch, because the server can
          serialize the change (the recommendation is this learner's) while
          still refusing the row's stored plan / version — the readable change
          above must not read as decidable then. Verify-3 F2: on a row already
          decided the sentence is state-neutral — the decision stands, and a
          written revoke is never blocked by the binding. */}
      {unreadableInvalidPending && (
        <p
          className="mt-1.5 rounded-input border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-2"
          data-consent-binding-reference="invalid"
          data-consent-binding-standing="pending"
        >
          {t("binding.unreadableCorrectionBody")}
        </p>
      )}
      {unreadableDecided && (
        <p
          className="mt-1.5 rounded-input border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-2"
          data-consent-binding-standing="decided"
        >
          {t("binding.unreadableDecidedBody")}
        </p>
      )}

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
          className="mt-2.5 inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-default bg-card px-4 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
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

/** `boundChange.createdAt` as a local date; an unparseable value omits the row rather than printing "Invalid Date". */
function fmtDate(iso: string): string | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString();
}
