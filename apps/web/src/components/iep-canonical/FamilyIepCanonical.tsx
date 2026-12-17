"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { PlanSections } from "@/components/family-iep/home/PlanSections";
import styles from "@/components/family-iep/home/PlanReading.module.css";
import { iepPresentation } from "@/app/(iep-workspace)/presentation";
import { NoticeReceipt } from "./NoticeReceipt";
import {
  decideConsent,
  getCanonicalFamilyOverview,
  isCanonicalNotEnabled,
  listConsents,
  onCanonicalAccessDenied,
  revokeConsent,
  type ConsentWire,
  type FamilyOverviewNoticeWire,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { useErrorText } from "@/lib/errors/useErrorText";
import { consentBindingView, refusalWarrantsReread, tagConsentsWithLearner, type LearnerConsents } from "@/lib/iep/consentBindingView";
import { Loading } from "@/components/states/Loading";
import { EmptyState } from "@/components/states/EmptyState";
// D01 §3 (C07) — this page is the "current record" the consent page's stale
// state returns to, so it renders the SAME binding chrome (base version,
// stale / unreadable notices, exact change) and the same refusal panel from
// the same server fields; a refused decision is never swallowed here.
import {
  BindingNotice,
  BindingPills,
  DecisionErrorPanel,
  consentVersionNumber,
  mergeConsentRow,
  type DecisionError,
} from "@/components/family-iep/decide/ConsentBindingChrome";
import { NotEnabledState } from "./NotEnabledState";
import { ConsentControl, consentStateVisual } from "./ConsentControl";
import { AmendmentChangeCard } from "./AmendmentChangeCard";
import { Pill } from "./Pill";
import { VersionBanner } from "./VersionBanner";
import { DELIVERY_STATE_META } from "./tokens";
import { FamilyAskAgent } from "./FamilyAskAgent";
import {
  FamilyCanonicalErrorState,
  FamilyPageHeader,
  GoalFreshnessMeta,
} from "@/components/family-iep/home/FamilyChrome";
import {
  DELIVERY_FAILED_EXPLANATION,
  derivePlanStatus,
  familyNoticeStatusLabel,
  filterReleasedFamilyNotices,
  formatFamilyDate,
  isAccessRevokedError,
  isNoPlanError,
} from "@/components/family-iep/home/familyHomeState";

/**
 * A consent that has already been decided (or expired) — rendered as an
 * EXPLICIT not-applicable row for anything new: prior consent is bound to
 * the change it was collected for (C7 `linkedRecommendationId` + version)
 * and never transfers to a new proposal. Dashed chrome per RT D2 screen 5.
 */
function PriorConsentRow({ consent }: { consent: ConsentWire }) {
  // The state word comes from the catalog (D01 fix round 3), like the pill
  // inside `ConsentControl`; the row's own sentence is pre-existing copy.
  const tControl = useTranslations("familyIep.decide.consent.control");
  const meta = consentStateVisual(consent.state, tControl);
  const decidedOn = consent.decidedAt ? consent.decidedAt.slice(0, 10) : null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-input border border-dashed border-default px-3.5 py-3" data-prior-consent={consent.id}>
      <p className="min-w-[200px] flex-1 text-sm leading-relaxed text-muted">
        {decidedOn ? `Consent you decided on ${decidedOn}` : "An earlier consent"} applied only to that
        specific change — it is not used for any new proposal.
      </p>
      <div className="flex items-center gap-1.5">
        <Pill visual={meta} />
        <Pill visual={{ glyph: "▧", label: "Not applicable to new changes", text: "#64748B", bg: "#F1F5F9", dashed: true }} />
      </div>
    </div>
  );
}

/**
 * Parent / family canonical IEP experience. Server-side projection only:
 * this renders EXACTLY what `GET /api/iep/family/:learnerId/overview`
 * returns — internal notes, draft sections, and clinical documentation are
 * excluded by iep-svc's read model itself, not hidden here with CSS
 * (02-roles-and-permissions.md "Parent projection").
 */
export function FamilyIepCanonical({ learnerId, familyTools, readingLocale }: {
  learnerId: string;
  readingLocale?: string;
  familyTools?: (hasSchoolPlan: boolean, versionId?: string) => React.ReactNode;
}) {
  const tc = useTranslations("familyIep.decide.consent");
  const home = useTranslations("familyIep.home");
  const plan = useTranslations("iep.parentReviewCanonical");
  const presentation = readingLocale ? iepPresentation(readingLocale) : undefined;
  const title = (name?: string | null) => readingLocale
    ? (name ? home("titleNamed", { name }) : home("titleNoName"))
    : (name ? `${name}'s IEP` : "Your child's IEP");
  const errorText = useErrorText();
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId], {
    identity: learnerId,
  });
  // The consent list is TAGGED with the learner it was read for, inside the
  // fetcher (D01 fix round 4, verify-3 F1). The App Router keeps this page's
  // instance across `/family/A/iep` → `/family/B/iep`: the first render for
  // B happens while `useResult` still holds A's answer, and the list then
  // drops back to `loading` while this local state still holds A's rows. A
  // child boundary must not depend on that timing, so `rows` below renders
  // ONLY a list whose tag is the learner being rendered — never the previous
  // child's consent text, exact change or decision buttons under the new
  // child's name. A `reload()` of the same learner keeps the tag, so the rows
  // stay mounted and a half-written revoke reason still survives a refresh.
  const consentsResult = useResult(
    () => Promise.resolve(listConsents(learnerId)).then((r) => tagConsentsWithLearner(learnerId, r)),
    [learnerId],
    { identity: learnerId },
  );
  const [consents, setConsents] = React.useState<LearnerConsents<ConsentWire> | null>(null);
  const [busyConsentId, setBusyConsentId] = React.useState<string | null>(null);
  const [decisionError, setDecisionError] = React.useState<DecisionError | null>(null);
  // In-flight lock (D01 fix round 2, verify-1 F4): checked and set
  // synchronously before the await, so two submissions in ONE React batch —
  // before `busyConsentId` re-renders — still make one request.
  const inFlight = React.useRef<string | null>(null);

  // Synced on the READ's own rows + tag (not the envelope object, which every
  // tagged read re-creates): a re-read that answers the same list keeps a
  // decision response already merged over a row, exactly as before.
  const readRows = consentsResult.status === "success" ? consentsResult.data?.rows : undefined;
  const readFor = consentsResult.status === "success" ? consentsResult.data?.learnerId : undefined;
  React.useEffect(() => {
    if (consentsResult.status === "error") {
      // Immediately purge cached consent rows on error (e.g. 403 revocation).
      setConsents(null);
      return;
    }
    if (readFor !== undefined && readRows !== undefined) setConsents({ learnerId: readFor, rows: readRows });
  }, [consentsResult.status, readFor, readRows]);

  React.useEffect(() => {
    if (overviewResult.status === "error" && isAccessRevokedError(overviewResult.error)) {
      setConsents(null);
    }
  }, [overviewResult.status, overviewResult.error]);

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

  const rows: ConsentWire[] | null =
    consentsResult.status !== "error" && consents !== null && consents.learnerId === learnerId ? consents.rows : null;

  // The safe return on THIS page is a re-read of the current record itself:
  // `useResult.reload` keeps the rows mounted (no drop back to `loading`), so
  // a half-written revoke reason inside `ConsentControl` survives.
  const { reload: reloadConsents } = consentsResult;
  const { reload: reloadOverview } = overviewResult;
  const refreshChain = React.useCallback(() => {
    reloadConsents();
    reloadOverview();
  }, [reloadConsents, reloadOverview]);

  if (readingLocale && overviewResult.status === "loading") return <Loading label={home("loading")} />;
  if (overviewResult.status === "loading") return <div className="mx-auto w-full max-w-[1080px] space-y-4 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]"><div aria-hidden className="space-y-3"><div className="h-8 w-2/3 animate-pulse rounded-md bg-slate-100" /><div className="h-40 animate-pulse rounded-md bg-slate-100" /><div className="h-56 animate-pulse rounded-md bg-slate-100" /></div><Loading label="Loading your IEP…" /></div>;

  const pageClass = readingLocale ? "space-y-5" : "mx-auto w-full max-w-[1080px] space-y-5 px-4 py-6 sm:px-6 lg:px-8 [--focus-ring-color:var(--action-bg)]";
  const renderNoPlan = (learnerName?: string | null, hasSchoolPlan = false, notices: FamilyOverviewNoticeWire[] = []) => (
    <div className={pageClass}>
      <FamilyPageHeader
        eyebrow={readingLocale ? plan("audienceParentGuardian") : learnerName ?? undefined}
        title={title(learnerName)}
        description={readingLocale ? undefined : "Viewing as: Parent / guardian"}
      />
      <div data-plan-status="no_plan">
        <EmptyState
          title={readingLocale ? home("noPlanTitle") : "No IEP on file"}
          body={readingLocale ? home("noPlanBody") : "There is no IEP plan recorded for your child yet. When the school team creates one, it will appear here."}
        />
      </div>
      {notices.length > 0 && <FamilyNoticesSection rebuilt={Boolean(readingLocale)} learnerId={learnerId} releasedNotices={notices} refresh={reloadOverview} />}
      {familyTools?.(hasSchoolPlan)}
    </div>
  );

  if (overviewResult.status === "error") {
    const errorClass = readingLocale ? undefined : "mx-auto w-full max-w-[1080px] p-4 py-6 [--focus-ring-color:var(--action-bg)]";
    if (isCanonicalNotEnabled(overviewResult.error)) return <div className={errorClass}><NotEnabledState /></div>;
    if (isNoPlanError(overviewResult.error)) return renderNoPlan(null);
    return (
      <div className={errorClass}>
        <section className="rounded-md border border-subtle bg-card p-5">
          <FamilyCanonicalErrorState
            error={overviewResult.error}
            fallbackTitle={readingLocale ? home("errorTitle") : "Could not load the IEP"}
            onRetry={overviewResult.reload}
          />
        </section>
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  const planStatus = derivePlanStatus(overview);
  if (planStatus === "no_plan") {
    return renderNoPlan(overview.learnerName, overview.hasSchoolPlan ?? true, filterReleasedFamilyNotices(overview.notices));
  }

  const activeVersion = overview.version ? { id: overview.version.id, versionNumber: overview.version.versionNumber } : null;
  const scheduled = overview.scheduledVersion ?? null;
  const scheduledStart = formatFamilyDate(scheduled?.effectiveStart ?? null, readingLocale ?? "en");
  const releasedNotices = filterReleasedFamilyNotices(overview.notices);

  // A decision renders as made ONLY from the server's response row (merged so
  // a field the response omits keeps the value already read); the chain is
  // then re-read. A refusal is shown as the server's answer — reviewed copy
  // for its code + the code — never softened into a recorded decision, and a
  // refusal that changed the row's standing (plan moved, reference
  // quarantined, another decision landed) re-reads the record too.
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
  const settle = (
    c: ConsentWire,
    result: Awaited<ReturnType<typeof decideConsent>> | Awaited<ReturnType<typeof revokeConsent>>,
  ) => {
    if (result.status === "success" && result.data) {
      applyServerRow(result.data);
      refreshChain();
      return;
    }
    const code = (result.status === "error" && result.error?.code) || "error";
    const ref = result.status === "error" ? result.error?.ref : undefined;
    setDecisionError({ consentId: c.id, code, ref, message: errorText(result.error, tc("decisionFailed")) });
    if (refusalWarrantsReread(code)) refreshChain();
  };
  /** Runs ONE decision / revoke request at a time; the lock is released before the response is settled. */
  async function submit<R>(c: ConsentWire, request: () => Promise<R>, onSettled: (result: R) => void) {
    if (inFlight.current) return; // one decision in flight at a time
    inFlight.current = c.id;
    setDecisionError(null);
    setBusyConsentId(c.id);
    let result: R;
    try {
      result = await request();
    } finally {
      inFlight.current = null;
      setBusyConsentId(null);
    }
    onSettled(result);
  }
  async function onDecide(c: ConsentWire, decision: "granted" | "declined") {
    await submit(c, () => decideConsent(c.id, decision), (result) => settle(c, result));
  }
  async function onRevoke(c: ConsentWire, reason: string) {
    await submit(c, () => revokeConsent(c.id, reason), (result) => settle(c, result));
  }

  const PlanBody = readingLocale ? "div" : "main";
  const pendingConsents = (rows ?? []).filter((c) => c.state === "pending");
  const priorConsents = (rows ?? []).filter((c) => c.state !== "pending");
  const hasReplacementUnderReview = overview.consentsPending.length > 0 || pendingConsents.length > 0;

  /** The exact change an amendment consent decides (D03 §2 / A08), above the verbatim text. */
  const boundChange = (c: ConsentWire) =>
    c.linkedRecommendationId ? (
      <AmendmentChangeCard consent={c} activeVersion={activeVersion} learnerName={overview.learnerName ?? null} onRefresh={refreshChain} />
    ) : null;

  return (
    <div className={pageClass}>
      <FamilyPageHeader
        eyebrow={readingLocale ? plan("audienceParentGuardian") : overview.learnerName ?? undefined}
        title={title(overview.learnerName)}
        description={readingLocale ? undefined : "Viewing as: Parent / guardian"}
      />

      {planStatus === "in_force" && overview.version ? (
        <VersionBanner
          presentation={presentation}
          state="active"
          versionNumber={overview.version.versionNumber}
          effectiveStart={overview.version.effectiveStart}
          effectiveEnd={overview.version.effectiveEnd}
          className="[&_.opacity-90]:text-ink"
        />
      ) : planStatus === "lapsed" && overview.version ? (
        <div
          role="status"
          data-plan-status="lapsed"
          className="rounded-input border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-extrabold tracking-wide">LAPSED / EXPIRED</span>
            <span className="text-sm font-bold">— Version {overview.version.versionNumber}</span>
            {overview.version.effectiveStart && (
              <span className="text-xs font-semibold">
                effective {overview.version.effectiveStart}
                {overview.version.effectiveEnd ? ` – ${overview.version.effectiveEnd}` : ""}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs font-semibold text-amber-900">
            This plan&apos;s effective period has ended. The plan record is shown below for reference while your school team completes a review.
          </p>
        </div>
      ) : planStatus === "scheduled_only" && scheduled ? (
        <div
          role="status"
          data-plan-status="scheduled_only"
          data-scheduled-version={scheduled.id}
          className="rounded-input border border-sky-200 bg-sky-50 px-4 py-3 text-sky-950"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-extrabold tracking-wide">UPCOMING SCHEDULED</span>
            <span className="text-sm font-bold">— Version {scheduled.versionNumber}</span>
            {scheduledStart && (
              <span className="text-xs font-semibold">starts {scheduledStart}</span>
            )}
          </div>
          <p className="mt-1 text-xs font-semibold text-sky-900">
            No version is in force yet. This agreed version is scheduled to take effect{" "}
            {scheduledStart ? `on ${scheduledStart}` : "on its effective start date"}.
          </p>
        </div>
      ) : (
        <EmptyState
          title={readingLocale ? plan("noActivePlanTitle") : "No active plan yet"}
          body={readingLocale ? plan("noActivePlanBody") : "Your child's IEP is being prepared and will appear here once the team shares an active version."}
        />
      )}
      {readingLocale && <PlanSections plane="canonical" />}
      {familyTools?.(true, overview.version?.id)}

      {planStatus === "in_force" && scheduled && (
        <div
          role="status"
          data-scheduled-version={scheduled.id}
          className="rounded-input border border-sky-200 bg-sky-50 px-4 py-3 text-sky-950"
        >
          <div className="text-sm font-extrabold">
            Upcoming scheduled replacement — Version {scheduled.versionNumber}
            {scheduledStart ? ` (starts ${scheduledStart})` : ""}
          </div>
          <p className="mt-1 text-xs font-semibold text-sky-900">
            This replacement is scheduled for a future start date and is not yet in force.
            {overview.version ? ` Version ${overview.version.versionNumber} remains the current plan.` : ""}
          </p>
        </div>
      )}

      {hasReplacementUnderReview && (
        <div
          role="status"
          data-replacement-under-review="true"
          className="rounded-input border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950"
        >
          Action needed — a proposed plan update or replacement is under review. Nothing changes until you decide in the consent center below.
        </div>
      )}

      <div className={readingLocale ? styles.columns : "grid gap-6 lg:grid-cols-12"}>
      <PlanBody className={readingLocale ? "space-y-5" : "space-y-5 lg:col-span-8"}>
      <section aria-labelledby="family-goals-heading" className="flex flex-col gap-2.5">
        <h2 id="family-goals-heading" className="text-lg font-bold text-ink sm:text-xl">{readingLocale ? plan("goalsHeading") : "Goals"}</h2>
        {overview.goals.length > 0 ? (
          overview.goals.map((g) => (
            <div key={g.id} className="rounded-input border border-default bg-card p-3.5">
              <div className="text-xs font-extrabold uppercase tracking-wide text-muted">{g.domain}</div>
              <div className="text-sm font-bold text-ink">{g.statement}</div>
              <p className="mt-1.5 text-sm font-semibold text-ink-2">{g.progress}</p>
              <GoalFreshnessMeta goal={g} locale={readingLocale} />
            </div>
          ))
        ) : (
          <EmptyState
            title={readingLocale ? home("progressEmptyNoGoalsTitle") : "No goals yet"}
            body={readingLocale ? plan("goalsEmpty") : "Goals will appear here in plain language once the team records them."}
          />
        )}
      </section>

      <section aria-labelledby="family-consent-heading" className="flex flex-col gap-2.5 rounded-md border border-subtle bg-card p-5 sm:p-6">
        <h2 id="family-consent-heading" className="text-lg font-bold text-ink sm:text-xl">{readingLocale ? plan("consentHeading") : "Consent center"}</h2>
        {consentsResult.status === "loading" && <Loading label={readingLocale ? tc("loading") : "Loading consent requests…"} card={false} />}
        {consentsResult.status === "error" && !isCanonicalNotEnabled(consentsResult.error) && (
          <FamilyCanonicalErrorState
            error={consentsResult.error}
            fallbackTitle={readingLocale ? home("docsConsentErrorTitle") : "Could not load consent requests"}
            onRetry={consentsResult.reload}
          />
        )}
        {rows && rows.length === 0 && (
          <EmptyState
            title={readingLocale ? home("docsConsentEmptyTitle") : "No consent requests"}
            body={readingLocale ? plan("consentEmpty") : "Any consent request from the team will appear here for your decision."}
          />
        )}
        {pendingConsents.length > 0 && (
          <p className="text-xs text-muted">
            Nothing changes until you decide. Take your time — a decision here applies only to the
            change it names.
          </p>
        )}
        {pendingConsents.map((c) => (
          <div key={c.id} className="flex flex-col gap-1.5" data-consent-row={c.id} data-consent-binding={consentBindingView(c).kind}>
            {/* C07 `binding` — base version + where the plan stands, from the server's verdict. */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-muted">
              <BindingPills view={consentBindingView(c)} fallbackVersion={consentVersionNumber(c, activeVersion)} pending />
            </div>
            {/* D01 §3 — a stale or unreadable reference is explained BEFORE the
                decision. This page IS the current record, so the safe return
                is a re-read, never a link back to itself. */}
            <BindingNotice view={consentBindingView(c)} hasChangeCard={Boolean(c.linkedRecommendationId)} pending onRefresh={refreshChain} />
            {boundChange(c)}
            {/* `busy` is page-wide (D01 fix round 3, verify-2 F2): every decision
                control disables while ANY request is in flight, so the lock
                is visible — a click on another row is never silently dropped. */}
            <ConsentControl
              consent={c}
              busy={busyConsentId !== null}
              onGrant={() => onDecide(c, "granted")}
              onDecline={() => onDecide(c, "declined")}
            />
            {decisionError?.consentId === c.id && <DecisionErrorPanel error={decisionError} />}
          </div>
        ))}
        {priorConsents.length > 0 && (
          <>
            <h3 className="mt-1 text-xs font-extrabold uppercase tracking-wide text-muted">
              Earlier consent decisions
            </h3>
            {priorConsents.map((c) =>
              c.state === "granted" ? (
                // A granted consent stays revocable — but it is still bound
                // to the one change it was collected for.
                <div key={c.id} className="flex flex-col gap-1.5" data-consent-row={c.id} data-consent-binding={consentBindingView(c).kind}>
                  {/* Already granted: the unreadable body is state-neutral (fix round 4). */}
                  <BindingNotice view={consentBindingView(c)} hasChangeCard={Boolean(c.linkedRecommendationId)} pending={false} onRefresh={refreshChain} />
                  {boundChange(c)}
                  <ConsentControl
                    consent={c}
                    busy={busyConsentId !== null}
                    onGrant={() => onDecide(c, "granted")}
                    onDecline={() => onDecide(c, "declined")}
                    onRevoke={(reason) => onRevoke(c, reason)}
                  />
                  {decisionError?.consentId === c.id && <DecisionErrorPanel error={decisionError} />}
                  <PriorConsentRow consent={c} />
                </div>
              ) : (
                <div key={c.id} className="flex flex-col gap-1.5" data-consent-row={c.id} data-consent-binding={consentBindingView(c).kind}>
                  <PriorConsentRow consent={c} />
                  {decisionError?.consentId === c.id && <DecisionErrorPanel error={decisionError} />}
                </div>
              ),
            )}
          </>
        )}
      </section>

      </PlanBody>
      <aside className={readingLocale ? "space-y-5" : "space-y-5 lg:col-span-4"}>
      <FamilyNoticesSection rebuilt={Boolean(readingLocale)} learnerId={learnerId} releasedNotices={releasedNotices} refresh={reloadOverview} />

      <section aria-labelledby="family-meetings-heading" className="flex flex-col gap-2.5">
        <h2 id="family-meetings-heading" className="text-lg font-bold text-ink sm:text-xl">{readingLocale ? plan("meetingsHeading") : "Meetings"}</h2>
        {overview.meetings.length > 0 ? (
          <ul className="space-y-1.5">
            {overview.meetings.map((m) => (
              <li key={m.id} className="rounded-input border border-default bg-card px-3 py-2 text-xs font-semibold text-ink-2">
                {m.meetingType.replace(/_/g, " ")} — {m.status}
                {m.agreedTime ? ` — ${m.agreedTime}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title={readingLocale ? home("docsMeetingsEmptyTitle") : "No meetings scheduled"}
            body={readingLocale ? plan("meetingsEmpty") : "Upcoming and past meetings will be listed here."}
          />
        )}
      </section>
      <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version?.id ?? null} />
      </aside>
      </div>

      {/* The ONLY family-facing product identity — never a model, provider
          or deployment identifier (fidelity check 9). */}
      <p className="text-center text-xs text-muted">Powered by the Aivo Adaptive Learning Engine</p>
    </div>
  );
}

function FamilyNoticesSection({ learnerId, releasedNotices, refresh, rebuilt }: {
  learnerId: string; releasedNotices: FamilyOverviewNoticeWire[]; refresh: () => void; rebuilt: boolean;
}) {
  const home = useTranslations("familyIep.home");
  const plan = useTranslations("iep.parentReviewCanonical");
  return (
      <section aria-labelledby="family-notices-heading" className="flex flex-col gap-2.5">
        <h2 id="family-notices-heading" className="text-lg font-bold text-ink sm:text-xl">{rebuilt ? plan("noticesHeading") : "Notices"}</h2>
        {releasedNotices.length > 0 ? (
          <ul className="space-y-1.5">
            {releasedNotices.map((n) => {
              const meta = DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.issued;
              return (
                <li
                  key={n.id}
                  data-notice-id={n.id}
                  className="flex flex-col gap-1.5 rounded-input border border-default bg-card px-3 py-2 text-xs font-semibold text-ink-2"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span>{n.noticeType.replace(/_/g, " ")}</span>
                    <Pill visual={{ ...meta, label: familyNoticeStatusLabel(n.deliveryState) }} />
                  </div>
                  <NoticeReceipt key={`${learnerId}:${n.id}`} learnerId={learnerId} notice={n} refresh={refresh} />
                  {n.deliveryState === "delivery_failed" && (
                    <p
                      role="note"
                      data-delivery-failed-note={n.id}
                      className="rounded-sm border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-950"
                    >
                      {DELIVERY_FAILED_EXPLANATION}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            title={rebuilt ? home("docsNoticesEmptyTitle") : "No notices yet"}
            body={rebuilt ? plan("noticesEmpty") : "Notices sent to you will be listed here with their delivery status."}
          />
        )}
      </section>
  );
}
