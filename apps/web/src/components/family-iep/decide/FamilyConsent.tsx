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
        <ErrorState title={t("loadFailed")} body={consentsResult.error?.message} onRetry={consentsResult.reload} />
      </div>
    );
  }

  const rows = consents ?? [];
  const pending = newestFirst(rows.filter((c) => c.state === "pending"), (c) => c.requestedAt);
  const decided = newestFirst(rows.filter((c) => c.state !== "pending"), (c) => c.decidedAt ?? c.requestedAt);
  const overview = overviewResult.status === "success" ? overviewResult.data : null;
  const learnerName = overview?.learnerName ?? null;

  // Version number is only known when the consent row's versionId matches
  // the overview's active version (the one guardian-readable version
  // identity) — otherwise the number is honestly omitted, never guessed.
  const versionNumberFor = (c: ConsentWire): number | null => {
    const vid = consentVersionId(c);
    if (vid && overview?.version && overview.version.id === vid) return overview.version.versionNumber;
    return null;
  };

  const applyServerRow = (row: ConsentWire) => {
    setConsents((prev) => (prev ? prev.map((x) => (x.id === row.id ? row : x)) : prev));
  };

  async function onDecide(c: ConsentWire, decision: "granted" | "declined") {
    setDecisionError(null);
    setBusyConsentId(c.id);
    const result = await decideConsent(c.id, decision);
    setBusyConsentId(null);
    if (result.status === "success" && result.data) {
      applyServerRow(result.data);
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
