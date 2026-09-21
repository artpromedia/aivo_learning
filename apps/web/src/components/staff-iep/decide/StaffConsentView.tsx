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
 *
 * Not shipped from §7.2 (recorded): the reminder-scheduling controls
 * ("Adjust reminder") and the parent-question thread — no canonical
 * endpoint exists for either.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import { listConsents, type ConsentWire } from "@/lib/api/iepCanonical";
import { isCanonicalNotEnabled } from "@/lib/api/iepCanonical";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { Pill } from "@/components/iep-canonical/Pill";
import { CONSENT_STATE_META } from "@/components/iep-canonical/tokens";
import { isPermissionDenied, requestConsent, type RequestConsentInput } from "./canonicalWire";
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

type LoadState =
  | { status: "loading" }
  | { status: "not_enabled" }
  | { status: "denied" }
  | { status: "error"; message?: string }
  | { status: "ready"; consents: ConsentWire[] };

export function StaffConsentView({ learnerId }: { learnerId: string }) {
  const t = useTranslations("staffIep.author.consent");
  const errorText = useErrorText();
  const [state, setState] = React.useState<LoadState>({ status: "loading" });
  const [tick, setTick] = React.useState(0);
  const [showRequest, setShowRequest] = React.useState(false);
  const [kind, setKind] = React.useState<RequestConsentInput["kind"]>("initial_services");
  const [consentText, setConsentText] = React.useState("");
  const [linkedRecommendationId, setLinkedRecommendationId] = React.useState("");
  const [planId, setPlanId] = React.useState("");
  const [versionId, setVersionId] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [requestError, setRequestError] = React.useState<string | null>(null);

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
    if (kind === "amendment" && !linkedRecommendationId.trim()) {
      setRequestError(t("amendmentBindingRequired"));
      return;
    }
    setBusy(true);
    const input: RequestConsentInput = { kind, consentText: consentText.trim() };
    if (kind === "amendment") {
      input.linkedRecommendationId = linkedRecommendationId.trim();
      if (planId.trim()) input.planId = planId.trim();
      if (versionId.trim()) input.versionId = versionId.trim();
    }
    const result = await requestConsent(learnerId, input);
    setBusy(false);
    if (result.status === "success") {
      setShowRequest(false);
      setConsentText("");
      setLinkedRecommendationId("");
      setPlanId("");
      setVersionId("");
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
              className="w-full rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {CONSENT_KINDS.map((k) => (
                <option key={k} value={k}>{t(`kinds.${k}`)}</option>
              ))}
            </select>
          </label>
          {kind === "amendment" && (
            <div className="mt-3 rounded-[10px] border border-[#DDD6FE] bg-primary/5 p-3">
              <p className="text-[12px] font-semibold text-primary-dark">{t("amendmentBindingHint")}</p>
              <label className="mt-2 block">
                <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("recommendationIdLabel")}</span>
                <input
                  value={linkedRecommendationId}
                  onChange={(e) => setLinkedRecommendationId(e.target.value)}
                  className="w-full rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </label>
              <label className="mt-2 block">
                <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("baseVersionLabel")}</span>
                <input
                  value={versionId}
                  onChange={(e) => setVersionId(e.target.value)}
                  className="w-full rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </label>
              <label className="mt-2 block">
                <span className="mb-1 block text-[11.5px] font-bold text-muted">{t("planIdLabel")}</span>
                <input
                  value={planId}
                  onChange={(e) => setPlanId(e.target.value)}
                  className="w-full rounded-[10px] border border-subtle bg-surface px-3 py-2 text-[13.5px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary"
                />
              </label>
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
