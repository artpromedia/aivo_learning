"use client";

import { CaseFrame } from "@/app/(iep-workspace)/CaseFrame";
import type { IepPresentation } from "@/app/(iep-workspace)/presentation";
import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Sparkles, Microscope } from "lucide-react";
import {
  getCanonicalLearnerOverview,
  getLearnerImplementation,
  isCanonicalNotEnabled,
  isCanonicalRetired,
  isSupportReasonRequired,
  setAccommodationConfirmation,
  type AccommodationConfirmationDecision,
  type AccommodationConfirmationWire,
  type CanonicalLearnerOverview,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { EmptyState } from "@/components/states/EmptyState";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { StaffNotice, StaffPage, StaffPageHeader, StaffSection, StaffStateBlock, STAFF_PRIMARY_BUTTON, STAFF_SECONDARY_BUTTON } from "@/components/staff-iep/ui/StaffPage";
import { NotEnabledState } from "./NotEnabledState";
import { VersionBanner } from "./VersionBanner";
import { GoalProgressStatusCard } from "./GoalProgress";
import { Pill } from "./Pill";
import { AgentCheckedBadge } from "./AgentCheckedBadge";
import { CONSENT_STATE_META, DELIVERY_STATE_META, PLAN_TYPE_META } from "./tokens";
import {
  classifyAccommodationMapping,
  isCanonicalPlanType,
  type CanonicalPlanType,
} from "@/lib/iep/accommodationMapping";

function isUnauthorizedError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  return (
    error.code === "SVC_401" ||
    error.code === "UNAUTHENTICATED" ||
    error.code === "UNAUTHORIZED" ||
    error.ref === "AIVO-IEP-CANONICAL-401"
  );
}

function isForbiddenError(error?: { code: string; ref?: string }): boolean {
  if (!error) return false;
  if (isSupportReasonRequired(error)) return false;
  return (
    error.code === "SVC_403" ||
    error.code === "FORBIDDEN" ||
    error.code === "IEP_CAPABILITY_REQUIRED" ||
    error.ref === "AIVO-IEP-CANONICAL-403"
  );
}

/** The version that amends/supersedes the rendered one, if the wire data names one. */
function successorNumber(overview: CanonicalLearnerOverview): number | null {
  if (!overview.renderedVersion) return null;
  const next = overview.versions.find((v) => v.amendmentOfVersionId === overview.renderedVersion!.id);
  return next?.versionNumber ?? null;
}

export function LearnerOverviewCanonical({ learnerId, presentation }: { learnerId: string; presentation?: IepPresentation }) {
  const tAcc = useTranslations("staffIep.author.edit.accommodations");
  const tSupports = useTranslations("staffIep.supportTokens");
  const r = useResult(() => getCanonicalLearnerOverview(learnerId), [learnerId], { identity: learnerId });
  const implR = useResult(() => getLearnerImplementation(learnerId), [learnerId], { identity: learnerId });
  const [decisions, setDecisions] = React.useState<Record<string, AccommodationConfirmationWire>>({});
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [decisionError, setDecisionError] = React.useState<string | null>(null);

  if (r.status === "loading") return <StaffPage><StaffPageHeader title="IEP overview — canonical" /><StaffStateBlock kind="loading" title="Loading canonical IEP overview…" /></StaffPage>;

  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <StaffPage><NotEnabledState /></StaffPage>;
    if (isCanonicalRetired(r.error)) {
      return (
        <StaffPage>
          <StaffPageHeader title="IEP overview — canonical" />
          <StaffNotice role="alert" tone="warning">
            {r.error?.message || "This canonical IEP overview route has been retired."}
          </StaffNotice>
        </StaffPage>
      );
    }
    if (isSupportReasonRequired(r.error)) {
      return (
        <StaffPage>
          <StaffPageHeader title="IEP overview — canonical" />
          <PermissionDenied
            title="Audited support reason required"
            body="Viewing this learner's canonical IEP overview under an administrative or support role requires a recorded purpose."
            actionLabel="Back to caseload"
            actionHref="/staff/me/caseload"
          />
        </StaffPage>
      );
    }
    if (isUnauthorizedError(r.error)) {
      return (
        <StaffPage>
          <StaffPageHeader title="IEP overview — canonical" />
          <StaffNotice
            role="alert"
            tone="warning"
            action={
              <Link href="/signin" className={STAFF_PRIMARY_BUTTON}>
                Log in again
              </Link>
            }
          >
            Your session has expired. Please log in again to load this learner&apos;s IEP overview.
          </StaffNotice>
        </StaffPage>
      );
    }
    if (isForbiddenError(r.error)) {
      return (
        <StaffPage>
          <StaffPageHeader title="IEP overview — canonical" />
          <PermissionDenied
            title="You don't have access to this learner's IEP overview"
            body="Your account is not assigned to this learner's IEP team or authorized caseload. This access attempt was logged."
            actionLabel="Back to caseload"
            actionHref="/staff/me/caseload"
          />
        </StaffPage>
      );
    }
    if (r.error?.code === "IEP_CANONICAL_NO_PLAN") {
      return (
        <StaffPage>
          <StaffPageHeader title="IEP overview — canonical" />
          <StaffStateBlock kind="empty" title="No canonical IEP plan yet" body="This learner has no plan in the canonical IEP service yet." />
        </StaffPage>
      );
    }
    return (
      <StaffPage>
        <StaffPageHeader title="IEP overview — canonical" />
        <StaffStateBlock kind="unavailable" title="Could not load the IEP overview" retryLabel="Retry" onRetry={r.reload} />
      </StaffPage>
    );
  }

  const overview = r.data;
  if (!overview) return null;

  const impl = implR.status === "success" ? implR.data : null;
  const scheduledVersion = impl?.scheduledVersion ?? null;
  const planStatus = impl?.planStatus;
  const renderedSummary = overview.renderedVersion
    ? overview.versions.find((v) => v.id === overview.renderedVersion!.id)
    : undefined;

  const versionState = overview.renderedVersion
    ? scheduledVersion && overview.renderedVersion.id === scheduledVersion.id
      ? "scheduled"
      : planStatus === "scheduled_only"
        ? "scheduled"
        : planStatus === "lapsed" && overview.renderedVersion.id === overview.plan.activeVersionId
          ? "lapsed"
          : overview.renderedVersion.id === overview.plan.activeVersionId
            ? "active"
            : overview.renderedVersion.state
    : "historical";

  const unsigned = overview.signatureStatus?.required.filter((s) => !s.signed) ?? [];
  const pendingConsents = overview.consents.filter((c) => c.state === "pending");
  const planType: CanonicalPlanType = isCanonicalPlanType(overview.plan.planType) ? overview.plan.planType : "iep";
  const implAccommodations = impl?.accommodations ?? [];
  const unmappedFromRows = implAccommodations
    .filter((a) => classifyAccommodationMapping(a).unmapped)
    .map((a) => a.name || a.description);
  const unmappedAccommodations =
    impl?.unmappedAccommodations && impl.unmappedAccommodations.length > 0
      ? impl.unmappedAccommodations
      : unmappedFromRows;

  const meta = (
    <div className="flex flex-wrap items-center gap-2">
            <Pill visual={PLAN_TYPE_META[planType]} />
            {planStatus ? (
              <span
                className={
                  planStatus === "in_force"
                    ? "rounded-pill bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800"
                    : planStatus === "scheduled_only"
                      ? "rounded-pill bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold text-sky-900"
                      : "rounded-pill bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900"
                }
              >
                {planStatus === "in_force"
                  ? presentation?.words.inForce ?? "Plan status: In force"
                  : planStatus === "scheduled_only"
                    ? presentation?.words.scheduled ?? "Plan status: Scheduled only"
                    : planStatus === "lapsed"
                      ? presentation?.words.lapsed ?? "Plan status: Lapsed"
                      : `Plan status: ${planStatus.replace(/_/g, " ")}`}
              </span>
            ) : null}
          </div>
  );
  const banner = (
    <>
      {overview.renderedVersion ? (
        <VersionBanner
          presentation={presentation}
          state={versionState}
          versionNumber={overview.renderedVersion.versionNumber}
          effectiveStart={renderedSummary?.effectiveStart ?? overview.plan.effectiveStart}
          effectiveEnd={renderedSummary?.effectiveEnd ?? overview.plan.effectiveEnd}
          supersededByVersionNumber={successorNumber(overview)}
        />
      ) : (
        <div role="status" className="rounded-input border border-default bg-surface px-4 py-3 text-sm font-bold text-muted">
          No version has been created for this plan yet.
        </div>
      )}

      {scheduledVersion && scheduledVersion.id !== overview.renderedVersion?.id && (
        <VersionBanner
          presentation={presentation}
          state="scheduled"
          versionNumber={scheduledVersion.versionNumber}
          effectiveStart={scheduledVersion.effectiveStart}
          effectiveEnd={scheduledVersion.effectiveEnd}
        />
      )}
    </>
  );
  const supports = (implAccommodations.length > 0 || unmappedAccommodations.length > 0) && (
        <StaffSection headingId="accommodations-heading" title={presentation?.words.supports ?? "Accommodations"} bodyClassName="flex flex-col gap-2.5">
          {unmappedAccommodations.length > 0 && (
            <StaffNotice role="status" tone="warning">
              <strong>
                {unmappedAccommodations.length} unmapped accommodation{unmappedAccommodations.length === 1 ? "" : "s"}
              </strong>{" "}
              — kept on the legal record for classroom staff delivery (not mapped to an automatic lesson setting):{" "}
              <span className="font-semibold">{unmappedAccommodations.join("; ")}</span>
            </StaffNotice>
          )}
          {decisionError && (
            <StaffNotice role="alert" tone="warning">
              {decisionError}
            </StaffNotice>
          )}
          {implAccommodations.length > 0 && (
            <ul className="flex flex-col gap-2">
              {implAccommodations.map((acc) => {
                const baseMapping = classifyAccommodationMapping(acc);
                const confirmSource: "iep" | "section_504" | null =
                  planType === "iep" || planType === "section_504" ? planType : null;
                const accommodationText = (acc.name || acc.description || "").trim();
                const submitDecision = async (
                  supportToken: string,
                  decision: AccommodationConfirmationDecision,
                ) => {
                  if (!confirmSource || !accommodationText) return;
                  const key = `${acc.id}:${supportToken}`;
                  setBusyKey(key);
                  setDecisionError(null);
                  const res = await setAccommodationConfirmation(learnerId, {
                    source: confirmSource,
                    planId: overview.plan.id,
                    accommodationText,
                    supportToken,
                    decision,
                  });
                  setBusyKey(null);
                  if (res.status === "success" && res.data) {
                    setDecisions((prev) => ({ ...prev, [key]: res.data! }));
                  } else {
                    setDecisionError(tAcc("confirmError"));
                  }
                };
                return (
                  <li key={acc.id} className="rounded-input border border-default bg-card p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-ink">{acc.name || acc.description}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {baseMapping.mappedTokens.length > 0 ? (
                          baseMapping.mappedTokens.map((tok) => {
                            const key = `${acc.id}:${tok}`;
                            const live = decisions[key];
                            const tokMapping = live
                              ? classifyAccommodationMapping({
                                  ...acc,
                                  supportTokens: [tok],
                                  confirmationStatus: live.confirmationStatus,
                                  confirmedAt: live.confirmedAt,
                                  reviewedAt: live.reviewedAt,
                                  agentReviewedAt: live.agentReviewedAt,
                                })
                              : baseMapping;
                            const isBusy = busyKey === key;
                            if (tokMapping.status === "confirmed") {
                              return (
                                <React.Fragment key={tok}>
                                  <span
                                    data-mapping-status="confirmed"
                                    className="rounded-chip bg-emerald-50 px-2 py-0.5 font-bold text-emerald-800"
                                  >
                                    <span aria-hidden>✓ </span>
                                    {tAcc("confirmedBadge", { support: tSupports(tok) })}
                                  </span>
                                  <AgentCheckedBadge reviewOrigin={tokMapping.reviewOrigin} />
                                </React.Fragment>
                              );
                            }
                            if (tokMapping.status === "declined") {
                              return (
                                <span
                                  key={tok}
                                  data-mapping-status="declined"
                                  className="rounded-chip bg-surface px-2 py-0.5 font-bold text-muted"
                                >
                                  <span aria-hidden>✕ </span>
                                  {tAcc("declinedBadge")}
                                </span>
                              );
                            }
                            return (
                              <React.Fragment key={tok}>
                                <span
                                  data-mapping-status="suggested"
                                  className="rounded-chip border border-dashed border-sky-400 bg-sky-50 px-2 py-0.5 font-bold text-sky-900"
                                >
                                  <span aria-hidden>◌ </span>
                                  {tAcc("suggestedBadge", { support: tSupports(tok) })}
                                </span>
                                <AgentCheckedBadge reviewOrigin={tokMapping.reviewOrigin} />
                                {confirmSource && accommodationText && (
                                  <>
                                    <button
                                      type="button"
                                      data-testid={`confirm-accommodation-${acc.id}-${tok}`}
                                      disabled={isBusy}
                                      onClick={() => void submitDecision(tok, "confirmed")}
                                      className="rounded-input border border-emerald-600 bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50"
                                    >
                                      {isBusy ? tAcc("confirmSaving") : tAcc("confirmAction")}
                                    </button>
                                    <button
                                      type="button"
                                      data-testid={`decline-accommodation-${acc.id}-${tok}`}
                                      disabled={isBusy}
                                      onClick={() => void submitDecision(tok, "declined")}
                                      className="rounded-input border border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink-2 hover:bg-card disabled:opacity-50"
                                    >
                                      {tAcc("declineAction")}
                                    </button>
                                  </>
                                )}
                              </React.Fragment>
                            );
                          })
                        ) : baseMapping.status === "declined" ? (
                          <span
                            data-mapping-status="declined"
                            className="rounded-chip bg-surface px-2 py-0.5 font-bold text-muted"
                          >
                            <span aria-hidden>✕ </span>
                            {tAcc("declinedBadge")}
                          </span>
                        ) : (
                          <span
                            data-mapping-status="unmapped"
                            className="rounded-chip bg-amber-100 px-2 py-0.5 font-bold text-amber-900"
                          >
                            <span aria-hidden>◌ </span>
                            {tAcc("unmappedBadge")}
                          </span>
                        )}
                      </div>
                    </div>
                    {acc.name && acc.description && acc.description !== acc.name && (
                      <p className="mt-1 text-ink-2">{acc.description}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </StaffSection>
      );

  const goals = (
      <StaffSection headingId="goals-heading" title={presentation?.words.goals ?? "Goals"} bodyClassName="flex flex-col gap-2.5">
        {overview.renderedVersion && overview.renderedVersion.goals.length > 0 ? (
          overview.renderedVersion.goals.map((g) => (
            <GoalProgressStatusCard
              key={g.id}
              statement={g.statement}
              domain={g.domain}
              progress={g.progress}
              learnerId={learnerId}
              goalId={g.id}
              presentation={presentation}
            />
          ))
        ) : (
          <EmptyState title="No goals recorded" body="Goals for this version will appear here once they're authored." />
        )}
      </StaffSection>
  );

  const services = (
      <StaffSection headingId="services-heading" title={presentation?.words.services ?? "Services"} bodyClassName="flex flex-col gap-2.5">
        {overview.renderedVersion && overview.renderedVersion.servicePrescriptions.length > 0 ? (
          <div tabIndex={0} role="region" aria-labelledby="services-heading" className="overflow-x-auto rounded-input border border-default focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="bg-surface text-xs font-bold uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-3 py-2">Service</th>
                  <th className="px-3 py-2">Prescribed frequency</th>
                  <th className="px-3 py-2">Minutes/session</th>
                  <th className="px-3 py-2">Delivered / make-up ledger</th>
                </tr>
              </thead>
              <tbody>
                {overview.renderedVersion.servicePrescriptions.map((sp) => (
                  <tr key={sp.id} className="border-t border-default">
                    <td className="px-3 py-2 font-bold text-ink">{sp.serviceType}</td>
                    <td className="px-3 py-2 text-ink-2">{sp.frequency.count}× / {sp.frequency.period}</td>
                    <td className="px-3 py-2 text-ink-2">{sp.sessionMinutes}</td>
                    <td className="px-3 py-2 text-muted">
                      unavailable — delivery records are not exposed to this overview yet
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="No services prescribed" body="Prescribed services for this version will appear here." />
        )}
      </StaffSection>
  );

  const meetings = (
      <StaffSection headingId="open-items-heading" title={presentation?.words.meetings ?? "Open items"} bodyClassName="flex flex-col gap-2.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-input border border-default bg-card p-3.5">
            <div className="text-xs font-bold uppercase tracking-wide text-muted">Consents pending</div>
            <div className="mt-1 text-2xl font-bold text-ink">{pendingConsents.length}</div>
            <ul className="mt-1.5 space-y-1">
              {pendingConsents.map((c) => (
                <li key={c.id} className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
                  <Pill visual={CONSENT_STATE_META.pending} /> {c.kind.replace(/_/g, " ")}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-input border border-default bg-card p-3.5">
            <div className="text-xs font-bold uppercase tracking-wide text-muted">Unsigned</div>
            <div className="mt-1 text-2xl font-bold text-ink">
              {overview.signatureStatus ? unsigned.length : "unavailable"}
            </div>
            {overview.signatureStatus && unsigned.length > 0 && (
              <ul className="mt-1.5 space-y-1">
                {unsigned.map((s) => (
                  <li key={s.personId} className="text-xs font-semibold text-ink-2">{s.role}</li>
                ))}
              </ul>
            )}
          </div>
          <div className="rounded-input border border-default bg-card p-3.5">
            <div className="text-xs font-bold uppercase tracking-wide text-muted">Meetings</div>
            <div className="mt-1 text-2xl font-bold text-ink">{overview.meetings.length}</div>
            <ul className="mt-1.5 space-y-1">
              {overview.meetings.slice(0, 4).map((m) => (
                <li key={m.id} className="text-xs font-semibold text-ink-2">
                  <Link href={`/learners/${encodeURIComponent(learnerId)}/iep/meetings/${encodeURIComponent(m.id)}`} className="inline-flex min-h-[24px] items-center rounded-input underline underline-offset-2 hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
                    {m.meetingType.replace(/_/g, " ")} — {m.status}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </StaffSection>
  );

  const proposals = (
      <StaffSection headingId="recommendations-heading" title={presentation?.words.proposals ?? "Recommendations awaiting decision"} bodyClassName="flex flex-col gap-2.5">
        {overview.openRecommendations.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {overview.openRecommendations.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-input border border-default bg-card p-3">
                <span className="text-xs font-bold text-ink-2">{r.title}</span>
                <div className="flex items-center gap-2">
                  <Pill visual={{ glyph: r.materiality === "material" ? "⚡" : "◑", label: presentation && r.materiality === "material" ? presentation.words.material : r.materiality, text: r.materiality === "material" ? "#B91C1C" : "#075985", bg: r.materiality === "material" ? "#FEECEB" : "#E0F2FE" }} />
                  <Link href={`/learners/${encodeURIComponent(learnerId)}/iep/recommendations/${encodeURIComponent(r.id)}`} className="text-xs font-bold text-ink-2 underline underline-offset-2">
                    {presentation?.words.review ?? "Review"}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No recommendations awaiting decision" body="Open or in-review recommendations for this plan will appear here." variant="compact" />
        )}
      </StaffSection>
  );

  const notices = (
      <StaffSection headingId="notices-heading" title={presentation?.words.notices ?? "Notices"} bodyClassName="flex flex-col gap-2.5">
        {overview.recentNotices.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {overview.recentNotices.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-2 rounded-input border border-default bg-card p-3">
                <span className="text-xs font-bold text-ink-2">{n.noticeType.replace(/_/g, " ")}</span>
                <div className="flex items-center gap-2">
                  <Pill visual={DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.draft} />
                  {n.noticeType === "prior_written_notice" ? (
                    <Link href={`/learners/${encodeURIComponent(learnerId)}/iep/notices/${encodeURIComponent(n.id)}`} className="text-xs font-bold text-ink-2 underline underline-offset-2">
                      Open PWN builder
                    </Link>
                  ) : (
                    <span className="text-xs text-muted">not a PWN</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No notices yet" body="Notices issued for this learner will appear here." variant="compact" />
        )}
      </StaffSection>
  );
  if (presentation) {
    return <CaseFrame learnerId={learnerId} presentation={presentation} overview={overview}
      banner={<>{meta}{banner}</>} supports={supports} goals={goals} services={services}
      meetings={meetings} notices={notices} proposals={proposals} />;
  }

  return (
    <StaffPage width="wide">
      <StaffPageHeader
        title="IEP overview — canonical"
        meta={meta}
        actions={
          <>
          <Link
            href={`/learners/${encodeURIComponent(learnerId)}/iep/evidence`}
            className={STAFF_SECONDARY_BUTTON}
          >
            <Microscope className="size-4" aria-hidden /> Open Evidence Map
          </Link>
          <Link
            href={`/learners/${encodeURIComponent(learnerId)}/iep/agent`}
            className={STAFF_PRIMARY_BUTTON}
          >
            <Sparkles className="size-4" aria-hidden /> Open IEP Agent workspace
          </Link>
          </>
        }
      />

      {banner}
      {supports}
      {goals}
      {services}
      {meetings}
      {proposals}
      {notices}
    </StaffPage>
  );
}
