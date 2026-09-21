"use client";

/**
 * W5 §6.8 — Consent (`/family/:learnerId/consent`), parent/guardian register.
 *
 * Legal-state safeguards:
 *   - The pending request(s) come from the REAL guardian-readable read
 *     (`GET /learners/:id/consents`); the EXACT stored `consentText` renders
 *     verbatim inside `ConsentControl` — the plain-language explanation on
 *     this page is authored template copy AROUND it and never paraphrases or
 *     replaces the stored text.
 *   - Grant and decline go through the real `ConsentControl` machinery
 *     (composed, not re-implemented): two visually equal buttons, both
 *     calling the SAME server route (`POST /consents/:id/decision`) with
 *     only the decision word differing. No default, no extra friction on
 *     decline, no dark patterns.
 *   - Every state on this page comes from the server: a decision renders as
 *     made only from the decision call's response row, never optimistically.
 *   - Every claim in the authored copy is backed by real server behavior:
 *     "you can withdraw consent later, in writing" exists because
 *     `POST /consents/:id/revoke` exists and requires a written reason;
 *     "a signature never gives consent by itself" is iep-svc's
 *     `consentEstablishing` / `linkedSignatureIssues` rule.
 *   - A denied decision (e.g. after decision rights transferred to the
 *     eligible student, 34 CFR 300.520) renders the server's refusal
 *     verbatim plus a careful, non-asserting hint — this page cannot read
 *     which case applies, so it never claims to know.
 *   - D03 §2 (A08): a consent carrying `linkedRecommendationId` is an
 *     amendment decision about ONE change, so `AmendmentChangeCard` renders
 *     the exact change ABOVE the verbatim text, from the ONE
 *     guardian-authorized read that carries it: the consent row's own
 *     `boundChange` (iep-svc routes/consents.ts `attachBoundChanges` — the
 *     bound recommendation's title, its own from → to patches, rationale,
 *     impact, origin, state, base version number and evidence count,
 *     serialized only when the recommendation is this learner's).
 *     `listPlanRecommendations`/`getRecommendation` stay
 *     `requireStaffOnLearner`, so nothing here reads a recommendation
 *     directly, and a consent whose `boundChange` is null (unbound, foreign,
 *     or an older service) keeps the honest "not readable here" card. The
 *     decision states `waiting` / `applied` / `stale` derive from
 *     `boundChange.state` and `boundChange.baseVersionId` against the
 *     overview's active version; `failed` is never derived (no read backs
 *     it). A decision re-reads the consent chain; it never advances
 *     optimistically. The decision's own response row carries the same
 *     `boundChange` (serialized after the server's saga re-trigger), so the
 *     card never drops the change between the click and the re-read.
 *
 * Not shipped from the §6.8 prototype (recorded, with reasons):
 *   - "Read the full plan first" link — no guardian-readable full-plan read
 *     exists on the canonical plane yet (`GET /versions/:id` is staff-only).
 *   - The service-by-service "You're consenting to" row — the services are
 *     whatever the stored consentText says; restating them from template
 *     copy could contradict the legal text, so the exact text carries them.
 *   - "the team follows up within N days" reassurances — no server behavior
 *     backs a follow-up promise.
 */
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  decideConsent,
  getCanonicalFamilyOverview,
  isCanonicalNotEnabled,
  listConsents,
  revokeConsent,
  type ConsentWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { ConsentControl } from "@/components/iep-canonical/ConsentControl";
import { AmendmentChangeCard } from "@/components/iep-canonical/AmendmentChangeCard";
import { consentVersionId, fmtDateTime, isPermissionDenied, newestFirst } from "./shared";

interface DecisionError {
  consentId: string;
  code: string;
  message: string;
}

export function FamilyConsent({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.decide.consent");
  const errorText = useErrorText();
  const consentsResult = useResult(() => listConsents(learnerId), [learnerId]);
  // Context only (learner name + active-version number); degrades independently.
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);

  const [consents, setConsents] = React.useState<ConsentWire[] | null>(null);
  const [busyConsentId, setBusyConsentId] = React.useState<string | null>(null);
  const [decisionError, setDecisionError] = React.useState<DecisionError | null>(null);

  React.useEffect(() => {
    if (consentsResult.status === "success") setConsents(consentsResult.data ?? []);
  }, [consentsResult.status, consentsResult.data]);

  // D03 §2/§4 — "a plan changed during review requires a refresh without
  // losing appropriate draft work". `useResult.reload` keeps the data already
  // in hand instead of dropping back to `loading`, so the rows stay mounted
  // and a half-written revoke reason inside `ConsentControl` survives.
  const { reload: reloadConsents } = consentsResult;
  const { reload: reloadOverview } = overviewResult;
  const refreshChain = React.useCallback(() => {
    reloadConsents();
    reloadOverview();
  }, [reloadConsents, reloadOverview]);

  if (consentsResult.status === "loading") {
    return (
      <div className="p-7">
        <Loading label={t("loading")} />
      </div>
    );
  }
  if (consentsResult.status === "error") {
    if (isCanonicalNotEnabled(consentsResult.error)) return <NotEnabledState />;
    return (
      <div className="p-7">
        <ErrorState title={t("loadFailed")} onRetry={consentsResult.reload} />
      </div>
    );
  }

  const rows = consents ?? [];
  const pending = newestFirst(rows.filter((c) => c.state === "pending"), (c) => c.requestedAt);
  const decided = newestFirst(rows.filter((c) => c.state !== "pending"), (c) => c.decidedAt ?? c.requestedAt);
  const overview = overviewResult.status === "success" ? overviewResult.data : null;
  const learnerName = overview?.learnerName ?? null;
  // The plan's CURRENT active version: the overview read resolves
  // `sped_iep_plans.active_version_id` into this row, and it is the only
  // version identity a guardian can read — `listPlanVersions` is staff-gated.
  const activeVersion = overview?.version
    ? { id: overview.version.id, versionNumber: overview.version.versionNumber }
    : null;

  // Version number is known from one of two server-numbered identities: the
  // overview's active version when the consent row's versionId IS it, or
  // `boundChange.baseVersionNumber` when the row binds to that same base
  // version (the request route pins the two equal). Otherwise the number is
  // honestly omitted, never guessed.
  const versionNumberFor = (c: ConsentWire): number | null => {
    const vid = consentVersionId(c);
    if (!vid) return null;
    if (overview?.version && overview.version.id === vid) return overview.version.versionNumber;
    if (c.boundChange && c.boundChange.baseVersionId === vid) return c.boundChange.baseVersionNumber;
    return null;
  };

  /** The bound change, for an amendment consent only — an unbound (legacy / plan-level) row claims no binding. */
  const boundChange = (c: ConsentWire) =>
    c.linkedRecommendationId ? (
      <AmendmentChangeCard consent={c} activeVersion={activeVersion} learnerName={learnerName} onRefresh={refreshChain} />
    ) : null;

  // The decision and revoke responses are the same consent-row shape the
  // reads carry, `boundChange` included (iep-svc serializes all four through
  // `attachBoundChanges`). A service older than that field omits it —
  // `undefined`, never `null` — and then the row keeps the `boundChange` the
  // list read already returned for this same row (a real server field, not a
  // guess) until the re-read below replaces the whole row. Dropping it would
  // flip the card to "not readable here" for a change it showed a moment
  // ago. A server-sent `null` is honoured as-is.
  const applyServerRow = (row: ConsentWire) => {
    setConsents((prev) =>
      prev
        ? prev.map((x) => (x.id === row.id ? (row.boundChange === undefined ? { ...row, boundChange: x.boundChange } : row) : x))
        : prev,
    );
  };

  async function onDecide(c: ConsentWire, decision: "granted" | "declined") {
    setDecisionError(null);
    setBusyConsentId(c.id);
    const result = await decideConsent(c.id, decision);
    setBusyConsentId(null);
    if (result.status === "success" && result.data) {
      applyServerRow(result.data);
      // D03 §2 — after the decision, re-read the chain this surface can read:
      // the consent list and the plan's active version. The decided row above
      // is the server's own response; whether the amendment then advances is
      // the school's recommendation record to report, and this page says so
      // rather than assuming it.
      refreshChain();
      return;
    }
    setDecisionError({
      consentId: c.id,
      code: (result.status === "error" && result.error?.code) || "error",
      message: errorText(result.error, t("decisionFailed")),
    });
  }

  async function onRevoke(c: ConsentWire, reason: string) {
    setDecisionError(null);
    setBusyConsentId(c.id);
    const result = await revokeConsent(c.id, reason);
    setBusyConsentId(null);
    if (result.status === "success" && result.data) {
      applyServerRow(result.data);
      refreshChain(); // same rule as a decision: the chain is re-read, never inferred
      return;
    }
    setDecisionError({
      consentId: c.id,
      code: (result.status === "error" && result.error?.code) || "error",
      message: errorText(result.error, t("decisionFailed")),
    });
  }

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-4 p-5">
      <header>
        <h1 className="font-heading text-xl font-extrabold text-ink">{t("title")}</h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-muted">
          {learnerName ? t("subtitleNamed", { name: learnerName }) : t("subtitle")}
        </p>
      </header>

      <section aria-labelledby="consent-pending-heading" className="flex flex-col gap-2.5">
        <h2 id="consent-pending-heading" className="text-[14px] font-extrabold text-ink">
          {t("pendingHeading")}
        </h2>
        {pending.length === 0 && <EmptyState title={t("noneTitle")} body={t("noneBody")} />}
        {pending.map((c) => (
          <div key={c.id} className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold text-muted">
              {versionNumberFor(c) !== null && (
                <span className="rounded-pill bg-[#EDE9FE] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#5B21B6]">
                  {t("versionPill", { version: versionNumberFor(c)! })}
                </span>
              )}
              {fmtDateTime(c.requestedAt) && <span>{t("requestedOn", { date: fmtDateTime(c.requestedAt)! })}</span>}
            </div>
            {/* D03 §2 — the exact change being decided, ABOVE the legal text. */}
            {boundChange(c)}
            {/* The exact stored consentText renders inside ConsentControl, verbatim. */}
            <ConsentControl
              consent={c}
              busy={busyConsentId === c.id}
              onGrant={() => onDecide(c, "granted")}
              onDecline={() => onDecide(c, "declined")}
            />
            {decisionError?.consentId === c.id && <DecisionErrorPanel error={decisionError} />}
          </div>
        ))}
      </section>

      <section aria-labelledby="consent-about-heading" className="rounded-[16px] border border-default bg-card p-4">
        <h2 id="consent-about-heading" className="text-[12px] font-extrabold uppercase tracking-wide text-muted">
          {t("aboutHeading")}
        </h2>
        <dl className="mt-2 flex flex-col gap-3">
          <ExplainRow k={t("rowRecordKey")} body={t("rowRecordBody")} />
          <ExplainRow k={t("rowMeaningKey")} body={t("rowMeaningBody")} />
          <ExplainRow k={t("rowUnsureKey")} body={t("rowUnsureBody")} />
          <ExplainRow k={t("rowDeclineKey")} body={t("rowDeclineBody")} />
        </dl>
        <p className="mt-3 text-[12.5px] font-bold text-muted">
          <Link
            href={`/family/${encodeURIComponent(learnerId)}/consent/decline`}
            className="underline decoration-dotted underline-offset-2 hover:text-ink"
          >
            {t("declineLink")}
          </Link>
        </p>
      </section>

      {decided.length > 0 && (
        <section aria-labelledby="consent-decided-heading" className="flex flex-col gap-2.5">
          <h2 id="consent-decided-heading" className="text-[14px] font-extrabold text-ink">
            {t("decidedHeading")}
          </h2>
          {decided.map((c) => (
            <div key={c.id} className="flex flex-col gap-1.5">
              {/* A decided amendment still shows WHICH change it decided, and whether
                  the plan has moved or the change has actually been applied. */}
              {boundChange(c)}
              {/* Non-pending states render read-only inside ConsentControl (state pill +
                  exact text); a granted consent keeps its real revoke affordance. */}
              <ConsentControl
                consent={c}
                busy={busyConsentId === c.id}
                onGrant={() => onDecide(c, "granted")}
                onDecline={() => onDecide(c, "declined")}
                onRevoke={(reason) => onRevoke(c, reason)}
              />
              {fmtDateTime(c.decidedAt) && (
                <p className="text-[11.5px] font-bold text-muted">{t("decidedAt", { date: fmtDateTime(c.decidedAt)! })}</p>
              )}
              {decisionError?.consentId === c.id && <DecisionErrorPanel error={decisionError} />}
            </div>
          ))}
        </section>
      )}

      <p className="text-[12px] font-semibold leading-relaxed text-muted" role="note">
        {t("footnote")}
      </p>
    </div>
  );
}

function ExplainRow({ k, body }: { k: string; body: string }) {
  return (
    <div>
      <dt className="text-[12px] font-extrabold uppercase tracking-wide text-muted">{k}</dt>
      <dd className="mt-0.5 text-[13.5px] font-semibold leading-relaxed text-ink-2">{body}</dd>
    </div>
  );
}

function DecisionErrorPanel({ error }: { error: DecisionError }) {
  const t = useTranslations("familyIep.decide.consent");
  return (
    <div role="alert" className="rounded-[12px] border border-[#F6C6C2] bg-[#FEF5F4] px-4 py-3">
      {/* The server's refusal, verbatim — never softened into a fake success. */}
      <p className="text-[12.5px] font-bold text-[#B91C1C]">{error.message}</p>
      <p className="mt-0.5 font-mono text-[11px] text-[#7F1D1D]">{error.code}</p>
      {isPermissionDenied(error) && <p className="mt-1 text-[12px] leading-relaxed text-[#7F1D1D]">{t("decisionDeniedHint")}</p>}
    </div>
  );
}
