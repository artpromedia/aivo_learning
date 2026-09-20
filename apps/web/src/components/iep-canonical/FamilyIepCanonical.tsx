"use client";

import * as React from "react";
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
import { NotEnabledState } from "./NotEnabledState";
import { ConsentControl } from "./ConsentControl";
import { Pill } from "./Pill";
import { VersionBanner } from "./VersionBanner";
import { CONSENT_STATE_META, DELIVERY_STATE_META } from "./tokens";
import { FamilyAskAgent } from "./FamilyAskAgent";

/**
 * A consent that has already been decided (or expired) — rendered as an
 * EXPLICIT not-applicable row for anything new: prior consent is bound to
 * the change it was collected for (C7 `linkedRecommendationId` + version)
 * and never transfers to a new proposal. Dashed chrome per RT D2 screen 5.
 */
function PriorConsentRow({ consent }: { consent: ConsentWire }) {
  const meta = CONSENT_STATE_META[consent.state] ?? CONSENT_STATE_META.pending;
  const decidedOn = consent.decidedAt ? consent.decidedAt.slice(0, 10) : null;
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-input border border-dashed border-default px-3.5 py-3" data-prior-consent={consent.id}>
      <p className="min-w-[200px] flex-1 text-[13px] leading-relaxed text-muted">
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
export function FamilyIepCanonical({ learnerId }: { learnerId: string }) {
  const overviewResult = useResult(() => getCanonicalFamilyOverview(learnerId), [learnerId]);
  const consentsResult = useResult(() => listConsents(learnerId), [learnerId]);
  const [consents, setConsents] = React.useState<ConsentWire[] | null>(null);
  const [busyConsentId, setBusyConsentId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (consentsResult.status === "success") setConsents(consentsResult.data ?? []);
  }, [consentsResult.status, consentsResult.data]);

  if (overviewResult.status === "loading") return <div className="p-7"><Loading label="Loading your IEP…" /></div>;

  if (overviewResult.status === "error") {
    if (isCanonicalNotEnabled(overviewResult.error)) return <NotEnabledState />;
    return (
      <div className="p-7">
        <ErrorState title="Could not load the IEP" onRetry={overviewResult.reload} />
      </div>
    );
  }

  const overview = overviewResult.data;
  if (!overview) return null;

  async function onGrant(c: ConsentWire) {
    setBusyConsentId(c.id);
    const result = await decideConsent(c.id, "granted");
    setBusyConsentId(null);
    if (result.status === "success" && result.data) {
      setConsents((prev) => (prev ? prev.map((x) => (x.id === c.id ? result.data! : x)) : prev));
    }
  }
  async function onDecline(c: ConsentWire) {
    setBusyConsentId(c.id);
    const result = await decideConsent(c.id, "declined");
    setBusyConsentId(null);
    if (result.status === "success" && result.data) {
      setConsents((prev) => (prev ? prev.map((x) => (x.id === c.id ? result.data! : x)) : prev));
    }
  }
  async function onRevoke(c: ConsentWire, reason: string) {
    setBusyConsentId(c.id);
    const result = await revokeConsent(c.id, reason);
    setBusyConsentId(null);
    if (result.status === "success" && result.data) {
      setConsents((prev) => (prev ? prev.map((x) => (x.id === c.id ? result.data! : x)) : prev));
    }
  }

  const pendingConsents = (consents ?? []).filter((c) => c.state === "pending");
  const priorConsents = (consents ?? []).filter((c) => c.state !== "pending");

  return (
    <div className="mx-auto flex max-w-[860px] flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {/* Learner identity — mandatory on every RT D2 screen. */}
          <h1 className="font-heading text-xl font-bold text-ink">
            {overview.learnerName ? `${overview.learnerName}'s IEP` : "Your child's IEP"}
          </h1>
          <p className="mt-0.5 text-[12.5px] text-muted">Viewing as: Parent / guardian</p>
        </div>
        <FamilyAskAgent learnerId={learnerId} baseVersionId={overview.version?.id ?? null} />
      </div>

      {overview.version ? (
        // The family overview serves the plan's ACTIVE version only, so the
        // banner state is truthfully `active` (VERSION_BANNER_META).
        <VersionBanner
          state="active"
          versionNumber={overview.version.versionNumber}
          effectiveStart={overview.version.effectiveStart}
          effectiveEnd={overview.version.effectiveEnd}
        />
      ) : (
        <EmptyState title="No active plan yet" body="Your child's IEP will appear here once the team activates a version." />
      )}

      <section aria-labelledby="family-goals-heading" className="flex flex-col gap-2.5">
        <h2 id="family-goals-heading" className="text-[14px] font-extrabold text-ink">Goals</h2>
        {overview.goals.length > 0 ? (
          overview.goals.map((g) => (
            <div key={g.id} className="rounded-input border border-default bg-card p-3.5">
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted">{g.domain}</div>
              <div className="text-[14px] font-bold text-ink">{g.statement}</div>
              <p className="mt-1.5 text-[13px] font-semibold text-ink-2">{g.progress}</p>
            </div>
          ))
        ) : (
          <EmptyState title="No goals yet" body="Goals will appear here in plain language once the team records them." />
        )}
      </section>

      <section aria-labelledby="family-consent-heading" className="flex flex-col gap-2.5">
        <h2 id="family-consent-heading" className="text-[14px] font-extrabold text-ink">Consent center</h2>
        {consentsResult.status === "loading" && <Loading label="Loading consent requests…" card={false} />}
        {consentsResult.status === "error" && !isCanonicalNotEnabled(consentsResult.error) && (
          <ErrorState title="Could not load consent requests" onRetry={consentsResult.reload} />
        )}
        {consents && consents.length === 0 && (
          <EmptyState title="No consent requests" body="Any consent request from the team will appear here for your decision." />
        )}
        {pendingConsents.length > 0 && (
          <p className="text-[12.5px] text-muted">
            Nothing changes until you decide. Take your time — a decision here applies only to the
            change it names.
          </p>
        )}
        {pendingConsents.map((c) => (
          <ConsentControl
            key={c.id}
            consent={c}
            busy={busyConsentId === c.id}
            onGrant={() => onGrant(c)}
            onDecline={() => onDecline(c)}
            onRevoke={(reason) => onRevoke(c, reason)}
          />
        ))}
        {priorConsents.length > 0 && (
          <>
            <h3 className="mt-1 text-[12px] font-extrabold uppercase tracking-wide text-muted">
              Earlier consent decisions
            </h3>
            {priorConsents.map((c) =>
              c.state === "granted" ? (
                // A granted consent stays revocable — but it is still bound
                // to the one change it was collected for.
                <div key={c.id} className="flex flex-col gap-1.5">
                  <ConsentControl
                    consent={c}
                    busy={busyConsentId === c.id}
                    onGrant={() => onGrant(c)}
                    onDecline={() => onDecline(c)}
                    onRevoke={(reason) => onRevoke(c, reason)}
                  />
                  <PriorConsentRow consent={c} />
                </div>
              ) : (
                <PriorConsentRow key={c.id} consent={c} />
              ),
            )}
          </>
        )}
      </section>

      <section aria-labelledby="family-notices-heading" className="flex flex-col gap-2.5">
        <h2 id="family-notices-heading" className="text-[14px] font-extrabold text-ink">Notices</h2>
        {overview.notices.length > 0 ? (
          <ul className="space-y-1.5">
            {overview.notices.map((n) => (
              <li key={n.id} className="flex items-center justify-between gap-3 rounded-input border border-default bg-card px-3 py-2 text-[12.5px] font-semibold text-ink-2">
                <span>{n.noticeType.replace(/_/g, " ")}</span>
                <Pill visual={DELIVERY_STATE_META[n.deliveryState] ?? DELIVERY_STATE_META.draft} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No notices yet" body="Notices sent to you will be listed here with their delivery status." />
        )}
      </section>

      <section aria-labelledby="family-meetings-heading" className="flex flex-col gap-2.5">
        <h2 id="family-meetings-heading" className="text-[14px] font-extrabold text-ink">Meetings</h2>
        {overview.meetings.length > 0 ? (
          <ul className="space-y-1.5">
            {overview.meetings.map((m) => (
              <li key={m.id} className="rounded-input border border-default bg-card px-3 py-2 text-[12.5px] font-semibold text-ink-2">
                {m.meetingType.replace(/_/g, " ")} — {m.status}
                {m.agreedTime ? ` — ${m.agreedTime}` : ""}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No meetings scheduled" body="Upcoming and past meetings will be listed here." />
        )}
      </section>

      {/* The ONLY family-facing product identity — never a model, provider
          or deployment identifier (fidelity check 9). */}
      <p className="text-center text-[12px] text-muted">Powered by the Aivo Adaptive Learning Engine</p>
    </div>
  );
}
