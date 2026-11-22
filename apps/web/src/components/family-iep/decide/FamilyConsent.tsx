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
import { FamilyCanonicalErrorState, FamilyPageHeader } from "@/components/family-iep/home/FamilyChrome";
import { useErrorText } from "@/lib/errors/useErrorText";
import {
  decideConsent,
  getCanonicalFamilyOverview,
  isCanonicalNotEnabled,
  listConsents,
  onCanonicalAccessDenied,
  revokeConsent,
  type ConsentWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { consentBindingView, refusalWarrantsReread, tagConsentsWithLearner, type LearnerConsents } from "@/lib/iep/consentBindingView";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
import { NotEnabledState } from "@/components/iep-canonical/NotEnabledState";
import { ConsentControl } from "@/components/iep-canonical/ConsentControl";
import { AmendmentChangeCard } from "@/components/iep-canonical/AmendmentChangeCard";
import { fmtDateTime, newestFirst } from "./shared";
// D01 §3 — the binding pills / notices / refusal panel are shared with the
// plan's current record (`FamilyIepCanonical`, this page's stale-state safe
// return), so both family surfaces render the same states from the same
// server fields.
import {
  BindingNotice,
  BindingPills,
  DecisionErrorPanel,
  consentVersionNumber,
  mergeConsentRow,
  type DecisionError,
} from "./ConsentBindingChrome";

export function FamilyConsent({ learnerId }: { learnerId: string }) {
  const t = useTranslations("familyIep.decide.consent");
  const tc = useTranslations("familyIep.decide.common");
  const errorText = useErrorText();
  // The consent list is TAGGED with the learner it was read for, inside the
  // fetcher (D01 fix round 4, verify-3 F1 — the same rule as the plan's
  // current record, `FamilyIepCanonical`): the App Router keeps this page's
  // instance across a learner switch, and the `loading` gate below already
  // blanks the page while B's list is in flight, but the child boundary is
  // not left to that timing — `rows` renders only a list whose tag IS the
  // learner being rendered.
  const consentsResult = useResult(
    () => Promise.resolve(listConsents(learnerId)).then((r) => tagConsentsWithLearner(learnerId, r)),
    [learnerId],
    { identity: learnerId },
  );
  // Context only (learner name + active-version number); degrades independently.
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId], {
    identity: learnerId,
  });

  const [consents, setConsents] = React.useState<LearnerConsents<ConsentWire> | null>(null);
  const [busyConsentId, setBusyConsentId] = React.useState<string | null>(null);
  const [decisionError, setDecisionError] = React.useState<DecisionError | null>(null);
  // In-flight lock (D01 fix round 2, verify-1 F4): a ref, checked and set
  // SYNCHRONOUSLY before the await, so a second submission arriving in the
  // same React batch — before `busyConsentId` re-renders and disables the
  // buttons — is dropped too. `busyConsentId` stays the rendered state.
  const inFlight = React.useRef<string | null>(null);

  // Synced on the READ's own rows + tag (not the envelope object, which every
  // tagged read re-creates): a re-read that answers the same list keeps a
  // decision response already merged over a row, exactly as before.
  const readRows = consentsResult.status === "success" ? consentsResult.data?.rows : undefined;
  const readFor = consentsResult.status === "success" ? consentsResult.data?.learnerId : undefined;
  React.useEffect(() => {
    if (consentsResult.status === "error") {
      setConsents(null);
      return;
    }
    if (readFor !== undefined && readRows !== undefined) setConsents({ learnerId: readFor, rows: readRows });
  }, [consentsResult.status, readFor, readRows]);

  React.useEffect(() => {
    if (typeof onCanonicalAccessDenied !== "function") return;
    return onCanonicalAccessDenied((ev) => {
      if (ev.status === 403) {
        setConsents(null);
      }
    });
  }, []);

  // A refusal shown for one child's row is never carried to another child.
  React.useEffect(() => {
    setDecisionError(null);
  }, [learnerId]);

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

  if (
    consentsResult.status === "loading" ||
    (consentsResult.status === "success" && consents?.learnerId !== learnerId)
  ) {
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
        <FamilyCanonicalErrorState
          error={consentsResult.error}
          fallbackTitle={t("loadFailed")}
          onRetry={consentsResult.reload}
        />
      </div>
    );
  }

  const rows = consents !== null && consents.learnerId === learnerId ? consents.rows : [];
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

  // Version number: the server's `binding.versionNumber` first (C07), else one
  // of the two server-numbered identities this page can read; otherwise
  // honestly omitted, never guessed (`consentVersionNumber`).
  const versionNumberFor = (c: ConsentWire): number | null => consentVersionNumber(c, activeVersion);

  /** The bound change, for an amendment consent only — an unbound (legacy / plan-level) row claims no binding. */
  const boundChange = (c: ConsentWire) =>
    c.linkedRecommendationId ? (
      <AmendmentChangeCard consent={c} activeVersion={activeVersion} learnerName={learnerName} onRefresh={refreshChain} />
    ) : null;

  // The decision and revoke responses are the same consent-row shape the
  // reads carry, `boundChange` and `binding` included (iep-svc serializes all
  // four through `attachBoundChanges`). A response from a service older than
  // either field keeps the value already read for this row until the re-read
  // below replaces the whole row (`mergeConsentRow`) — dropping it would flip
  // the card to "not readable here" for a change it showed a moment ago.
  const applyServerRow = (row: ConsentWire) => {
    // Applied only to the list read for the learner the decision was made
    // on; a response landing after a learner switch never touches the new
    // child's rows.
    setConsents((prev) =>
      prev && prev.learnerId === learnerId
        ? { ...prev, rows: prev.rows.map((x) => (x.id === row.id ? mergeConsentRow(x, row) : x)) }
        : prev,
    );
  };

  async function onDecide(c: ConsentWire, decision: "granted" | "declined") {
    // One decision in flight at a time — never two submissions from one batch.
    // Every control renders `busy` while the lock is held (fix round 3), so
    // this early return only ever catches a click from the SAME React batch
    // as the first one, before the disabled state has rendered.
    if (inFlight.current) return;
    inFlight.current = c.id;
    setDecisionError(null);
    setBusyConsentId(c.id);
    let result: Awaited<ReturnType<typeof decideConsent>>;
    try {
      result = await decideConsent(c.id, decision);
    } finally {
      inFlight.current = null;
      setBusyConsentId(null);
    }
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
    const code = (result.status === "error" && result.error?.code) || "error";
    const ref = result.status === "error" ? result.error?.ref : undefined;
    setDecisionError({ consentId: c.id, code, ref, message: errorText(result.error, t("decisionFailed")) });
    // C07: a refusal that says the row's standing changed under the reader
    // (the plan moved → `CONSENT_BINDING_STALE`; the reference was
    // quarantined → `CONSENT_REFERENCE_INVALID`; another decision landed →
    // `already_decided`) is followed by a re-read of the chain, so the row
    // shows the server's current verdict — never a silent apply, never a
    // state guessed from the click. The rows stay mounted through the
    // reload, so in-progress draft work survives; the refusal stays shown.
    if (refusalWarrantsReread(code)) refreshChain();
  }

  async function onRevoke(c: ConsentWire, reason: string) {
    if (inFlight.current) return;
    inFlight.current = c.id;
    setDecisionError(null);
    setBusyConsentId(c.id);
    let result: Awaited<ReturnType<typeof revokeConsent>>;
    try {
      result = await revokeConsent(c.id, reason);
    } finally {
      inFlight.current = null;
      setBusyConsentId(null);
    }
    if (result.status === "success" && result.data) {
      applyServerRow(result.data);
      refreshChain(); // same rule as a decision: the chain is re-read, never inferred
      return;
    }
    const code = (result.status === "error" && result.error?.code) || "error";
    const ref = result.status === "error" ? result.error?.ref : undefined;
    setDecisionError({ consentId: c.id, code, ref, message: errorText(result.error, t("decisionFailed")) });
    if (refusalWarrantsReread(code)) refreshChain(); // same rule as a decision
  }

  return (
    <div className="mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]">
      <FamilyPageHeader
        backHref={`/family/${encodeURIComponent(learnerId)}/iep`}
        backLabel={tc("backToPlan")}
        title={t("title")}
        description={learnerName ? t("subtitleNamed", { name: learnerName }) : t("subtitle")}
      />

      <div className="grid gap-6 lg:grid-cols-12">
      <main className="space-y-5 lg:col-span-8">
      <section aria-labelledby="consent-pending-heading" className="flex flex-col gap-2.5">
        <h2 id="consent-pending-heading" className="text-sm font-extrabold text-ink">
          {t("pendingHeading")}
        </h2>
        {pending.length === 0 && <EmptyState title={t("noneTitle")} body={t("noneBody")} />}
        {pending.map((c) => (
          <div key={c.id} className="flex flex-col gap-1.5" data-consent-row={c.id} data-consent-binding={consentBindingView(c).kind}>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
              {/* C07 `binding` — base version + where the plan stands, from the
                  server's verdict; the plain version pill otherwise. */}
              <BindingPills view={consentBindingView(c)} fallbackVersion={versionNumberFor(c)} pending />
              {fmtDateTime(c.requestedAt) && <span>{t("requestedOn", { date: fmtDateTime(c.requestedAt)! })}</span>}
            </div>
            {/* D01 §3 — a stale or unreadable reference is explained BEFORE the
                decision, with a safe return to the current record. */}
            <BindingNotice
              view={consentBindingView(c)}
              hasChangeCard={Boolean(c.linkedRecommendationId)}
              pending
              returnHref={`/family/${encodeURIComponent(learnerId)}/iep`}
            />
            {/* D03 §2 — the exact change being decided, ABOVE the legal text. */}
            {boundChange(c)}
            {/* The exact stored consentText renders inside ConsentControl, verbatim.
                `busy` is page-wide (D01 fix round 3, verify-2 F2): while ANY
                decision / revoke request is in flight, every decision control
                on the page is disabled, so the in-flight lock below is visible
                — a click on another row is refused by a disabled button, never
                dropped without feedback. */}
            <ConsentControl
              consent={c}
              busy={busyConsentId !== null}
              onGrant={() => onDecide(c, "granted")}
              onDecline={() => onDecide(c, "declined")}
            />
            {decisionError?.consentId === c.id && <DecisionErrorPanel error={decisionError} />}
          </div>
        ))}
      </section>

      </main>
      <aside className="space-y-4 lg:col-span-4">
      <section aria-labelledby="consent-about-heading" className="rounded-md border border-subtle bg-card p-5 sm:p-6">
        <h2 id="consent-about-heading" className="text-xs font-extrabold uppercase tracking-wide text-muted">
          {t("aboutHeading")}
        </h2>
        <dl className="mt-2 flex flex-col gap-3">
          <ExplainRow k={t("rowRecordKey")} body={t("rowRecordBody")} />
          <ExplainRow k={t("rowMeaningKey")} body={t("rowMeaningBody")} />
          <ExplainRow k={t("rowUnsureKey")} body={t("rowUnsureBody")} />
          <ExplainRow k={t("rowDeclineKey")} body={t("rowDeclineBody")} />
        </dl>
        <p className="mt-3 text-xs font-bold text-muted">
          <Link
            href={`/family/${encodeURIComponent(learnerId)}/consent/decline`}
            className="underline decoration-dotted underline-offset-2 hover:text-ink"
          >
            {t("declineLink")}
          </Link>
        </p>
      </section>
      </aside>

      {decided.length > 0 && (
        <section aria-labelledby="consent-decided-heading" className="flex flex-col gap-2.5 lg:col-span-8">
          <h2 id="consent-decided-heading" className="text-sm font-extrabold text-ink">
            {t("decidedHeading")}
          </h2>
          {decided.map((c) => (
            <div key={c.id} className="flex flex-col gap-1.5" data-consent-row={c.id} data-consent-binding={consentBindingView(c).kind}>
              {/* A granted consent whose change is still outstanding carries the
                  server's binding verdict too: the plan moving past it is worth
                  saying before the revoke affordance, with the same safe return.
                  An unreadable reference on a row already decided gets the
                  state-neutral body (fix round 4): the decision stands. */}
              <BindingNotice
                view={consentBindingView(c)}
                hasChangeCard={Boolean(c.linkedRecommendationId)}
                pending={false}
                returnHref={`/family/${encodeURIComponent(learnerId)}/iep`}
              />
              {/* A decided amendment still shows WHICH change it decided, and whether
                  the plan has moved or the change has actually been applied. */}
              {boundChange(c)}
              {/* Non-pending states render read-only inside ConsentControl (state pill +
                  exact text); a granted consent keeps its real revoke affordance. */}
              <ConsentControl
                consent={c}
                busy={busyConsentId !== null}
                onGrant={() => onDecide(c, "granted")}
                onDecline={() => onDecide(c, "declined")}
                onRevoke={(reason) => onRevoke(c, reason)}
              />
              {fmtDateTime(c.decidedAt) && (
                <p className="text-xs font-bold text-muted">{t("decidedAt", { date: fmtDateTime(c.decidedAt)! })}</p>
              )}
              {decisionError?.consentId === c.id && <DecisionErrorPanel error={decisionError} />}
            </div>
          ))}
        </section>
      )}

      <p className="text-xs font-semibold leading-relaxed text-muted lg:col-start-9 lg:col-span-4" role="note">
        {t("footnote")}
      </p>
      </div>
    </div>
  );
}

function ExplainRow({ k, body }: { k: string; body: string }) {
  return (
    <div>
      <dt className="text-xs font-extrabold uppercase tracking-wide text-muted">{k}</dt>
      <dd className="mt-0.5 text-sm font-semibold leading-relaxed text-ink-2">{body}</dd>
    </div>
  );
}
