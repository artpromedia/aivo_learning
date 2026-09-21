"use client";

/**
 * W4 §7.2 — Consent (staff view), over the REAL canonical consent reads and
 * the one staff-side consent action that exists:
 *
 *   - `GET /learners/:id/consents` — every consent with its server state
 *     (`pending | granted | declined | revoked | expired`), the exact
 *     stored `consentText`, request/decision timestamps and method.
 *   - `POST /learners/:id/consents` — staff REQUEST a consent (kind + the
 *     exact text the guardian will decide on).
 *
 * Legal-state safeguards:
 *   - There is NO decide/grant/decline/revoke control here. Deciding is
 *     guardian-only (then eligible-student-only after rights transfer),
 *     enforced server-side — this screen states that instead of hiding it.
 *   - Consent states render only from the wire; a decline renders with the
 *     same weight as a grant; nothing is inferred from signatures.
 *   - D03 §2 (A08): an amendment consent is bound by PICKING a real
 *     outstanding recommendation, and the binding it sends is the one the
 *     server validates. A historical consent is never auto-linked — this
 *     screen only ever creates a NEW request.
 *
 * WHICH RECOMMENDATION READ, AND WHY IT MATTERS. The binding must be a
 * `sped_recommendations.id` uuid: iep-svc rejects a non-uuid with 400
 * `invalid_linked_recommendation` and then looks the id up in that table
 * (routes/consents.ts L71-78). Family-svc's recommendation inbox is a
 * DIFFERENT id space — it derives rows from `brain_states.masteryLevels` and
 * mints `rec-<subject>-<learnerId>` (routes/reports-recs.ts L187), which the
 * regex refuses — so this screen reads the canonical, staff-authorized
 * `listPlanRecommendations(planId)` (`RecommendationDetailWire`) instead.
 * That row also carries the `planId` and `baseVersionId` the consent must be
 * bound to; the server refuses a `planId`/`versionId` that disagrees with the
 * recommendation's own (consents.ts L84-87), so both are taken from the
 * picked row and never from the plan head.
 *
 * Not shipped from §7.2 (recorded): the reminder-scheduling controls
 * ("Adjust reminder") and the parent-question thread — no canonical
 * endpoint exists for either.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { IepPatch } from "@aivo/iep-contracts";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  isCanonicalNotEnabled,
  listConsents,
  listPlanRecommendations,
  type ConsentWire,
  type RecommendationDetailWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { Pill } from "@/components/iep-canonical/Pill";
import { AMENDMENT_DECISION_META, CONSENT_STATE_META } from "@/components/iep-canonical/tokens";
import { deriveAmendmentDecision } from "@/components/iep-canonical/AmendmentChangeCard";
import { editorSpecFor, readValue } from "@/components/iep-canonical/patch-editors";
import { isPermissionDenied, requestConsent, type RequestConsentInput } from "./canonicalWire";
import { usePlanVersions } from "./usePlanVersions";
import { StaffIepPermissionDenied } from "./StaffIepPermissionDenied";

const CONSENT_KINDS: RequestConsentInput["kind"][] = [
  "initial_evaluation",
  "reevaluation",
  "initial_services",
  "amendment",
  "records_release",
  "excusal",
  "medicaid_billing",
];

/** `sped_recommendations.state` values that are still outstanding — a decided/applied/expired row is history. */
const OUTSTANDING_STATES: RecommendationDetailWire["state"][] = ["open", "in_review"];

type LoadState =
  | { status: "loading" }
  | { status: "not_enabled" }
  | { status: "denied" }
  | { status: "error"; message?: string }
  | { status: "ready"; consents: ConsentWire[] };

const fieldClass =
  "w-full rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** One field of one typed patch, with the patch's OWN `from`/`to` values — never a re-derived guess. */
interface ChangeRow {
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
 * The proposed change, read straight out of `RecommendationDetailWire.patches`
 * via the canonical patch editor specs (`editorSpecFor` names the fields a
 * patch kind actually carries; `readValue` returns `undefined` for a path the
 * patch does not have). A patch kind this app cannot display field-by-field
 * falls back to the spec's own plain-language summary rather than raw JSON.
 */
function patchChangeRows(patch: IepPatch): ChangeRow[] {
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

export function StaffConsentView({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.author.consent");
  const errorText = useErrorText();
  const [state, setState] = React.useState<LoadState>({ status: "loading" });
  const [tick, setTick] = React.useState(0);
  const [showRequest, setShowRequest] = React.useState(false);
  const [kind, setKind] = React.useState<RequestConsentInput["kind"]>("initial_services");
  const [consentText, setConsentText] = React.useState("");
  /** The picked recommendation ROW — the binding carries its id, plan and base version together. */
  const [picked, setPicked] = React.useState<RecommendationDetailWire | null>(null);
  /** Fallback only: a recommendation id typed by hand when no list could be read. */
  const [manualId, setManualId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [requestError, setRequestError] = React.useState<string | null>(null);

  // The plan head names WHICH plan's recommendations to read, and its
  // `activeVersionId` is what a recommendation's base version is compared
  // against (a stale base is reported, never silently re-pointed).
  const { state: planState } = usePlanVersions(learnerId);
  const plan = planState.status === "ready" ? planState.plan : null;
  const versions = planState.status === "ready" ? planState.versions : [];
  const planId = plan?.id ?? "";
  // The canonical, staff-authorized recommendation read. Disabled until the
  // plan id is known — `useResult` reports `loading` and issues no request.
  const recsResult = useResult(() => listPlanRecommendations(planId), [planId], {
    enabled: Boolean(planId),
    identity: planId,
  });

  React.useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    void (async () => {
      const result = await listConsents(learnerId);
      if (!alive) return;
      if (result.status !== "success") {
        if (isCanonicalNotEnabled(result.error)) return setState({ status: "not_enabled" });
        if (isPermissionDenied(result.error)) return setState({ status: "denied" });
        return setState({ status: "error", message: result.error?.message });
      }
      setState({ status: "ready", consents: result.data ?? [] });
    })();
    return () => {
      alive = false;
    };
  }, [learnerId, tick]);

  const allRecommendations = React.useMemo(
    () => (recsResult.status === "success" ? (recsResult.data ?? []) : []),
    [recsResult.status, recsResult.data],
  );
  const recsById = React.useMemo(() => {
    const map = new Map<string, RecommendationDetailWire>();
    for (const r of allRecommendations) map.set(r.id, r);
    return map;
  }, [allRecommendations]);

  /**
   * The picker's own honest state. `loading` covers both reads in the chain;
   * `unavailable` separates "this learner has no canonical plan" from "the
   * recommendation read failed", because they need different words and both
   * fall back to manual entry.
   */
  const picker: { status: "loading" } | { status: "ready"; outstanding: RecommendationDetailWire[] } | { status: "unavailable"; reason: "no_plan" | "failed" } =
    planState.status === "loading"
      ? { status: "loading" }
      : planState.status === "no_plan"
        ? { status: "unavailable", reason: "no_plan" }
        : planState.status !== "ready"
          ? { status: "unavailable", reason: "failed" }
          : recsResult.status === "loading"
            ? { status: "loading" }
            : recsResult.status === "error"
              ? { status: "unavailable", reason: "failed" }
              : { status: "ready", outstanding: allRecommendations.filter((r) => OUTSTANDING_STATES.includes(r.state)) };

  const manualEntry = picker.status === "unavailable" || (picker.status === "ready" && picker.outstanding.length === 0);
  const boundId = picked?.id ?? manualId.trim();
  // `sped_iep_plans.active_version_id`, cross-checked against the one version
  // row whose `sped_iep_versions.state` is `active`.
  const activeVersionId = plan?.activeVersionId ?? versions.find((v) => v.state === "active")?.id ?? null;
  const pickedBaseVersionNumber = picked ? (versions.find((v) => v.id === picked.baseVersionId)?.versionNumber ?? null) : null;
  const activeVersionNumber = versions.find((v) => v.id === activeVersionId)?.versionNumber ?? null;
  // A recommendation drafted against a version the plan has moved past: a real
  // comparison of two real ids, reported rather than corrected.
  const pickedBaseIsStale = Boolean(picked && activeVersionId && picked.baseVersionId && picked.baseVersionId !== activeVersionId);

  if (state.status === "loading") return <div className="p-6"><Loading label={t("loading")} /></div>;
  if (state.status === "not_enabled") return <NotEnabledState backHref={`/learners/${encodeURIComponent(learnerId)}/iep`} />;
  if (state.status === "denied") return <StaffIepPermissionDenied />;
  if (state.status === "error") {
    return <div className="p-6"><ErrorState title={t("loadFailed")} body={state.message} onRetry={() => setTick((n) => n + 1)} /></div>;
  }

  const submitRequest = async () => {
    setRequestError(null);
    if (!consentText.trim()) {
      setRequestError(t("textRequired"));
      return;
    }
    // A08 — an amendment consent MUST be bound to the exact recommendation it
    // decides. Without the binding the guardian would grant a generic consent
    // that can never advance the intended change (the server also refuses to
    // apply an amendment whose consent is not tied to the recommendation and
    // its base version), so block it here with clear guidance.
    if (kind === "amendment" && !boundId) {
      setRequestError(t("amendmentBindingRequired"));
      return;
    }
    setBusy(true);
    const input: RequestConsentInput = { kind, consentText: consentText.trim() };
    if (kind === "amendment") {
      input.linkedRecommendationId = boundId;
      if (picked) {
        // The recommendation's OWN plan and base version. iep-svc 400s when
        // either disagrees with the recommendation row (consents.ts L84-87),
        // so the plan head's current active version is never substituted here.
        input.planId = picked.planId;
        input.versionId = picked.baseVersionId;
      }
      // Manual path: the id goes alone and the server fills plan + version
      // from the recommendation row itself (consents.ts L89-90). Typing them
      // here could only produce the mismatch 400.
    }
    const result = await requestConsent(learnerId, input);
    setBusy(false);
    if (result.status === "success") {
      setShowRequest(false);
      setConsentText("");
      setPicked(null);
      setManualId("");
      setTick((n) => n + 1); // re-read the server list; never append optimistically
      return;
    }
    setRequestError(errorText(result.error, t("requestFailed")));
  };

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4 p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl font-extrabold text-ink">{t("title")}</h1>
          <p className="mt-1 text-[13px] text-muted">{t("subtitle")}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowRequest((v) => !v)}
          className="inline-flex min-h-[40px] items-center rounded-pill border border-[#DDD6FE] bg-card px-4 text-[12.5px] font-extrabold text-primary-dark hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          aria-expanded={showRequest}
        >
          {t("requestCta")}
        </button>
      </header>

      {showRequest && (
        <div className="rounded-[14px] border border-default bg-card p-4">
          <h2 className="text-[13.5px] font-extrabold text-ink">{t("requestTitle")}</h2>
          <p className="mt-1 text-[12px] text-muted">{t("requestHint")}</p>
          <label className="mt-3 block">
            <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("kindLabel")}</span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as RequestConsentInput["kind"])}
              className={fieldClass}
            >
              {CONSENT_KINDS.map((k) => (
                <option key={k} value={k}>{t(`kinds.${k}`)}</option>
              ))}
            </select>
          </label>
          {kind === "amendment" && (
            <div className="mt-3 rounded-[10px] border border-[#DDD6FE] bg-primary/5 p-3">
              <p className="text-[12px] font-semibold text-primary-dark">{t("amendmentBindingHint")}</p>

              {picker.status === "loading" && <p className="mt-2 text-[12px] text-muted">{t("picker.loading")}</p>}

              {picker.status === "ready" && picker.outstanding.length > 0 && (
                <fieldset className="mt-3">
                  <legend className="text-[11.5px] font-bold text-muted">{t("picker.title")}</legend>
                  <p className="mb-2 mt-0.5 text-[12px] text-muted">{t("picker.hint")}</p>
                  <div className="flex flex-col gap-2">
                    {picker.outstanding.map((r) => (
                      <label
                        key={r.id}
                        className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-subtle bg-card p-3 hover:border-[#DDD6FE] has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                      >
                        <input
                          type="radio"
                          name="amendment-recommendation"
                          value={r.id}
                          checked={picked?.id === r.id}
                          onChange={() => {
                            setPicked(r);
                            setRequestError(null);
                          }}
                          className="mt-1 size-4 accent-[#7C3AED] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        />
                        <span className="flex-1">
                          <span className="block text-[13px] font-extrabold text-ink">{r.title}</span>
                          <span className="mt-0.5 block text-[11px] font-extrabold uppercase tracking-wide text-muted">
                            {t(`picker.states.${r.state}`)} · {t(`picker.origins.${r.origin}`)}
                          </span>
                          <span className="mt-1.5 block text-[11px] font-extrabold uppercase tracking-wide text-primary-dark">
                            {t("picker.change")}
                          </span>
                          {r.patches.flatMap((patch, i) =>
                            patchChangeRows(patch).map((row, j) => (
                              <span key={`${i}-${j}`} className="mt-0.5 block text-[12.5px] text-ink-2">
                                <span className="font-bold">{row.label}: </span>
                                <span className="font-semibold">
                                  {row.from === null
                                    ? t("picker.changeNew", { to: row.to })
                                    : t("picker.changeValue", { from: row.from, to: row.to })}
                                </span>
                              </span>
                            )),
                          )}
                          {r.patches.length === 0 && (
                            <span className="mt-0.5 block text-[12.5px] font-semibold text-muted">{t("picker.changeNone")}</span>
                          )}
                          <span className="mt-1.5 block text-[11px] font-extrabold uppercase tracking-wide text-muted">
                            {t("picker.impact")}
                          </span>
                          <span className="block text-[12px] text-muted">{r.impact}</span>
                          <span className="mt-1.5 block text-[11px] font-extrabold uppercase tracking-wide text-muted">
                            {t("picker.evidence")}
                          </span>
                          {/* `RecommendationDetailWire.evidence` is a list of citations
                              (id + store), not readable prose — the count is the honest claim. */}
                          <span className="block text-[12px] text-muted">
                            {r.evidence.length > 0 ? t("picker.evidenceCount", { count: r.evidence.length }) : t("picker.evidenceNone")}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              {manualEntry && (
                <div className="mt-3">
                  <p className="text-[12px] font-bold text-[#B45309]">
                    {picker.status === "unavailable"
                      ? picker.reason === "no_plan"
                        ? t("picker.noPlan")
                        : t("picker.loadFailed")
                      : t("picker.empty")}
                  </p>
                  <p className="mt-0.5 text-[12px] text-muted">{t("picker.manualFallback")}</p>
                  <label className="mt-2 block">
                    <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("recommendationIdLabel")}</span>
                    <input value={manualId} onChange={(e) => setManualId(e.target.value)} className={fieldClass} />
                  </label>
                </div>
              )}

              <div className="mt-3" data-base-version-id={picked?.baseVersionId ?? ""}>
                <span className="block text-[11.5px] font-bold text-muted">{t("picker.baseVersion")}</span>
                {!picked && (
                  <p className="mt-0.5 text-[12px] text-muted">
                    {manualEntry ? t("picker.baseVersionServerDerived") : t("picker.baseVersionUnpicked")}
                  </p>
                )}
                {picked && (
                  <>
                    <p className="mt-0.5 text-[12.5px] font-semibold text-ink-2">
                      {pickedBaseVersionNumber !== null
                        ? t("picker.baseVersionValue", { version: pickedBaseVersionNumber })
                        : t("picker.baseVersionValueUnnumbered")}
                    </p>
                    {pickedBaseIsStale && (
                      <p className="mt-1 text-[12px] font-bold text-[#B45309]">
                        {activeVersionNumber !== null
                          ? t("picker.baseVersionStale", { version: activeVersionNumber })
                          : t("picker.baseVersionStaleUnnumbered")}
                      </p>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
          <label className="mt-3 block">
            <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("textLabel")}</span>
            <textarea
              rows={4}
              value={consentText}
              onChange={(e) => setConsentText(e.target.value)}
              className="w-full resize-y rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            />
          </label>
          {requestError && <p role="alert" className="mt-2 text-[12.5px] font-bold text-[#B91C1C]">{requestError}</p>}
          <button
            type="button"
            disabled={busy}
            onClick={() => void submitRequest()}
            className="mt-3 inline-flex min-h-[44px] items-center rounded-pill bg-primary px-5 text-[13px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            {busy ? t("requesting") : t("requestSubmit")}
          </button>
        </div>
      )}

      <div className="flex flex-col gap-2.5" aria-live="polite">
        {state.consents.length === 0 && <EmptyState title={t("empty")} body={t("emptyBody")} />}
        {state.consents.map((c) => (
          <div key={c.id} className="rounded-[14px] border border-default bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[13.5px] font-extrabold text-ink">{t(`kinds.${c.kind}`)}</div>
              <Pill visual={CONSENT_STATE_META[c.state] ?? { glyph: "•", label: c.state, text: "#475569", bg: "#F1F5F9" }} />
            </div>
            <p className="mt-2 whitespace-pre-wrap rounded-[10px] bg-surface px-3 py-2 text-[12.5px] leading-relaxed text-ink-2">{c.consentText}</p>
            {c.linkedRecommendationId && (
              <BoundChangeSummary
                consent={c}
                recommendation={recsById.get(c.linkedRecommendationId) ?? null}
                listState={picker.status}
                activeVersionId={activeVersionId}
              />
            )}
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-muted">
              <span>{t("requestedAt", { date: new Date(c.requestedAt).toLocaleDateString() })}</span>
              {c.decidedAt && <span>{t("decidedAt", { date: new Date(c.decidedAt).toLocaleDateString() })}</span>}
              {c.decisionMethod && <span>{t("decisionMethod", { method: c.decisionMethod })}</span>}
              {c.revokedAt && <span>{t("revokedAt", { date: new Date(c.revokedAt).toLocaleDateString() })}</span>}
            </div>
          </div>
        ))}
      </div>

      <p className="text-[12px] font-semibold text-muted">{t("staffCannotDecide")}</p>
      <p className="text-[11.5px] font-bold text-[#B91C1C]">{t("noOverride")}</p>
    </div>
  );
}

/** Next authorized action for the states a case manager can actually act on. */
const STAFF_NEXT_ACTION: Record<string, string> = {
  stale: "bound.actions.stale",
  waiting: "bound.actions.waiting",
  declined: "bound.actions.terminal",
  revoked: "bound.actions.terminal",
  expired: "bound.actions.terminal",
};

/**
 * D03 §2 on the staff side: WHICH change this consent is bound to and where
 * that chain has got to. This is the surface authorized to read
 * `sped_recommendations`, so it is the surface where `waiting` and `applied`
 * are derivable at all — the family card passes `recommendationState: null`
 * and renders neither.
 */
function BoundChangeSummary({
  consent,
  recommendation,
  listState,
  activeVersionId,
}: {
  consent: ConsentWire;
  recommendation: RecommendationDetailWire | null;
  /** How the recommendation read ended — an unread list never reports a missing row. */
  listState: "loading" | "ready" | "unavailable";
  activeVersionId: string | null;
}) {
  const t = useTranslations("staffIep.author.consent");
  // Matched by id only: a recommendation row that is not the bound one can
  // never report on this consent's chain.
  const bound = recommendation && recommendation.id === consent.linkedRecommendationId ? recommendation : null;
  const decision = deriveAmendmentDecision({
    consent,
    recommendationState: bound?.state ?? null,
    activeVersionId,
  });
  const nextKey = STAFF_NEXT_ACTION[decision];

  return (
    <div className="mt-2 rounded-[10px] border border-subtle bg-surface px-3 py-2.5" data-amendment-decision={decision}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{t("bound.heading")}</span>
        <Pill visual={{ ...AMENDMENT_DECISION_META[decision], label: t(`bound.status.${decision}`) }} />
      </div>
      <p className="mt-1 text-[12.5px] font-semibold text-ink-2">
        {bound
          ? bound.title
          : listState === "loading"
            ? t("bound.resolving")
            : // A list that could not be read proves nothing about this
              // binding, so absence is reported as unread, not as missing.
              t(listState === "unavailable" ? "bound.listUnavailable" : "bound.unreadable", {
                ref: consent.linkedRecommendationId ?? "",
              })}
      </p>
      {nextKey && <p className="mt-1 text-[12px] font-bold text-muted">{t("bound.next", { action: t(nextKey) })}</p>}
    </div>
  );
}
