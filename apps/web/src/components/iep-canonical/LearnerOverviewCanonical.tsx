"use client";

import * as React from "react";
import Link from "next/link";
import { Sparkles, Microscope } from "lucide-react";
import {
  getCanonicalLearnerOverview,
  isCanonicalNotEnabled,
  type CanonicalLearnerOverview,
} from "@/lib/api/iepCanonical";
import { useResult } from "@/lib/api/useResult";
import { EmptyState } from "@/components/states/EmptyState";
import { StaffPage, StaffPageHeader, StaffSection, StaffStateBlock, STAFF_PRIMARY_BUTTON, STAFF_SECONDARY_BUTTON } from "@/components/staff-iep/ui/StaffPage";
import { NotEnabledState } from "./NotEnabledState";
import { VersionBanner } from "./VersionBanner";
import { GoalProgressStatusCard } from "./GoalProgress";
import { Pill } from "./Pill";
import { CONSENT_STATE_META, DELIVERY_STATE_META } from "./tokens";

/** The version that amends/supersedes the rendered one, if the wire data names one. */
function successorNumber(overview: CanonicalLearnerOverview): number | null {
  if (!overview.renderedVersion) return null;
  const next = overview.versions.find((v) => v.amendmentOfVersionId === overview.renderedVersion!.id);
  return next?.versionNumber ?? null;
}

export function LearnerOverviewCanonical({ learnerId }: { learnerId: string }) {
  const r = useResult(() => getCanonicalLearnerOverview(learnerId), [learnerId]);

  if (r.status === "loading") return <StaffPage><StaffPageHeader title="IEP overview — canonical" /><StaffStateBlock kind="loading" title="Loading canonical IEP overview…" /></StaffPage>;

  if (r.status === "error") {
    if (isCanonicalNotEnabled(r.error)) return <StaffPage><NotEnabledState /></StaffPage>;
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

  const versionState = overview.renderedVersion
    ? overview.renderedVersion.id === overview.plan.activeVersionId
      ? "active"
      : "draft"
    : "historical";

  const unsigned = overview.signatureStatus?.required.filter((s) => !s.signed) ?? [];
  const pendingConsents = overview.consents.filter((c) => c.state === "pending");

  return (
    <StaffPage width="wide">
      <StaffPageHeader
        title="IEP overview — canonical"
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

      {overview.renderedVersion ? (
        <VersionBanner
          state={versionState}
          versionNumber={overview.renderedVersion.versionNumber}
          supersededByVersionNumber={successorNumber(overview)}
        />
      ) : (
        <div role="status" className="rounded-input border border-default bg-surface px-4 py-3 text-sm font-bold text-muted">
          No version has been created for this plan yet.
        </div>
      )}

      <StaffSection headingId="goals-heading" title="Goals" bodyClassName="flex flex-col gap-2.5">
        {overview.renderedVersion && overview.renderedVersion.goals.length > 0 ? (
          overview.renderedVersion.goals.map((g) => (
            <GoalProgressStatusCard
              key={g.id}
              statement={g.statement}
              domain={g.domain}
              progress={g.progress}
              learnerId={learnerId}
              goalId={g.id}
            />
          ))
        ) : (
          <EmptyState title="No goals recorded" body="Goals for this version will appear here once they're authored." />
        )}
      </StaffSection>

      <StaffSection headingId="services-heading" title="Services" bodyClassName="flex flex-col gap-2.5">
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

      <StaffSection headingId="open-items-heading" title="Open items" bodyClassName="flex flex-col gap-2.5">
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

      <StaffSection headingId="recommendations-heading" title="Recommendations awaiting decision" bodyClassName="flex flex-col gap-2.5">
        {overview.openRecommendations.length > 0 ? (
          <ul className="flex flex-col gap-1.5">
            {overview.openRecommendations.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2 rounded-input border border-default bg-card p-3">
                <span className="text-xs font-bold text-ink-2">{r.title}</span>
                <div className="flex items-center gap-2">
                  <Pill visual={{ glyph: r.materiality === "material" ? "⚡" : "◑", label: r.materiality, text: r.materiality === "material" ? "#B91C1C" : "#075985", bg: r.materiality === "material" ? "#FEECEB" : "#E0F2FE" }} />
                  <Link href={`/learners/${encodeURIComponent(learnerId)}/iep/recommendations/${encodeURIComponent(r.id)}`} className="text-xs font-bold text-ink-2 underline underline-offset-2">
                    Review
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No recommendations awaiting decision" body="Open or in-review recommendations for this plan will appear here." variant="compact" />
        )}
      </StaffSection>

      <StaffSection headingId="notices-heading" title="Notices" bodyClassName="flex flex-col gap-2.5">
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
    </StaffPage>
  );
}
