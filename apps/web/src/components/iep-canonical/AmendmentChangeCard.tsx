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
import type { IepPatch } from "@aivo/iep-contracts";
import { Pill } from "./Pill";
import { AMENDMENT_DECISION_META, type AmendmentDecisionState } from "./tokens";
import { editorSpecFor, readValue } from "./patch-editors";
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

  // The version the change binds to — `sped_recommendations.base_version_id`
  // when the wire carries the bound change (the exact version its patches
  // were computed against), else `sped_consents.version_id` (the request
  // route pins the two equal) — against the plan's current
  // `active_version_id`. Unknown on either side is NOT staleness.
  const boundVersionId = consent.boundChange?.baseVersionId ?? consent.versionId;
  const stale = Boolean(activeVersionId) && Boolean(boundVersionId) && boundVersionId !== activeVersionId;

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

/** One field of one typed patch, with the patch's OWN `from`/`to` values — never a re-derived guess. */
export interface ChangeRow {
  label: string;
  from: string | null;
  to: string;
}

function fmtPatchValue(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/**
 * The proposed change, read straight out of a recommendation's `patches`
 * via the canonical patch editor specs (`editorSpecFor` names the fields a
 * patch kind actually carries; `readValue` returns `undefined` for a path the
 * patch does not have). A patch kind this app cannot display field-by-field
 * falls back to the spec's own plain-language summary rather than raw JSON.
 * Shared by the family card and the staff picker so both print the same rows.
 */
export function patchChangeRows(patch: IepPatch): ChangeRow[] {
  const spec = editorSpecFor(patch);
  if (spec.kind === "unsupported") return [{ label: spec.label, from: null, to: spec.summary }];
  const paired: ChangeRow[] = [];
  const unpaired: ChangeRow[] = [];
  for (const field of spec.fields) {
    const to = fmtPatchValue(readValue(patch, field.path));
    if (to === null) continue;
    if (field.path.startsWith("to.")) {
      paired.push({ label: field.label, from: fmtPatchValue(readValue(patch, `from.${field.path.slice(3)}`)), to });
    } else {
      // An add_* patch has no prior value: it is reported as a new value, not
      // as a change away from something that never existed.
      unpaired.push({ label: field.label, from: null, to });
    }
  }
  const rows = paired.length > 0 ? paired : unpaired;
  return rows.length > 0 ? rows : [{ label: spec.label, from: null, to: spec.label }];
}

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

  // The version this consent binds to, and what this page can call it:
  // `boundChange.baseVersionId` (else the consent row's own `versionId`)
  // against the overview's active version; the NUMBER comes from
  // `boundChange.baseVersionNumber`, or from the overview when the bound
  // version IS the active one. Never a guess in between.
  const boundVersionId = boundChange?.baseVersionId ?? (consent.versionId || null);
  const isCurrentVersion = Boolean(boundVersionId && activeVersion && boundVersionId === activeVersion.id);
  const boundVersionNumber = isCurrentVersion ? activeVersion!.versionNumber : (boundChange?.baseVersionNumber ?? null);

  const scopeVersion =
    boundVersionNumber === null
      ? t("change.versionUnknown")
      : isCurrentVersion
        ? t("change.versionCurrent", { version: boundVersionNumber })
        : t("change.versionNumbered", { version: boundVersionNumber });
  const appliesTo = isCurrentVersion
    ? t("change.appliesToCurrent", { version: activeVersion!.versionNumber })
    : boundVersionNumber !== null && activeVersion
      ? t("change.appliesToSupersededVersion", { n: boundVersionNumber, current: activeVersion.versionNumber })
      : boundVersionNumber !== null
        ? t("change.appliesToVersion", { n: boundVersionNumber })
        : boundVersionId && activeVersion
          ? t("change.appliesToSuperseded", { version: activeVersion.versionNumber })
          : boundVersionId
            ? t("change.appliesToUnnumbered")
            : t("change.appliesToUnknown");

  const nextKey = nextActionKey(decision, boundChange?.state ?? null);
  const proposedOn = boundChange ? fmtDate(boundChange.createdAt) : null;
  const recommendationStateKey = boundChange ? (RECOMMENDATION_STATE_KEY[boundChange.state] ?? null) : null;

  const rows: [string, string][] = [
    ...(learnerName ? ([[t("change.learner"), learnerName]] as [string, string][]) : []),
    ...(consent.planId ? ([[t("change.plan"), t("change.planValue", { ref: shortRef(consent.planId) })]] as [string, string][]) : []),
    [t("change.appliesTo"), appliesTo],
    // `boundChange.origin` is the responsible source the wire records; with no
    // bound change readable, the row says so instead of naming someone.
    [t("change.proposedBy"), boundChange ? t(ORIGIN_LABEL_KEY[boundChange.origin] ?? "change.proposedByUnknown") : t("change.proposedByUnknown")],
    ...(proposedOn ? ([[t("change.proposedOn"), proposedOn]] as [string, string][]) : []),
    // `boundChange.state` — where the school's own record says the change stands.
    ...(recommendationStateKey ? ([[t("change.changeStatus"), t(recommendationStateKey)]] as [string, string][]) : []),
    // `sped_consents.linked_recommendation_id` — the one handle on the change
    // record a guardian can quote back to the team.
    [t("change.reference"), t("change.referenceValue", { ref: shortRef(consent.linkedRecommendationId ?? "") })],
  ];

  return (
    <section
      className="rounded-[16px] border border-default bg-card p-4"
      data-amendment-decision={decision}
      data-amendment-recommendation={consent.linkedRecommendationId ?? ""}
      data-amendment-change={boundChange ? "bound" : "unreadable"}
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
                      <dd className="inline font-semibold">
                        {row.from === null ? t("change.changeNew", { to: row.to }) : t("change.changeValue", { from: row.from, to: row.to })}
                      </dd>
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
          <p className="mt-2.5 rounded-input border border-subtle bg-surface px-3.5 py-2.5 text-[12.5px] leading-relaxed text-ink-2">
            {t("change.notReadable")}
          </p>
          <p className="mt-1.5 text-[12.5px] font-bold leading-relaxed text-muted">{t("change.askTeam")}</p>
        </>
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

/** `boundChange.createdAt` as a local date; an unparseable value omits the row rather than printing "Invalid Date". */
function fmtDate(iso: string): string | null {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d.toLocaleDateString();
}
