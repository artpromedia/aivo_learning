"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LearnerSpotlightModal } from "@aivo/case-study-kit/components/LearnerSpotlightModal";
import {
  PINNED_FEATURED_LEARNER_ID,
  formatTestimonialAttribution,
  getFeaturedLearner,
  getSpotlightTestimonialForLearner,
  getSupervisionSplit,
  getSupervisionSpotlightTestimonial,
  getTestimonialProvenanceState,
} from "@aivo/case-study-kit/selectors";
import type { PublicCaseStudyPayload } from "@aivo/case-study-kit/types";

interface ConsolePilotMonitorClientProps {
  payload: PublicCaseStudyPayload;
}

const ALL_BANDS = [
  "Grades 3-5",
  "Grades 6-8",
  "Grades 3-8 (Multi-Grade)",
] as const;

type QueueFilter = "FLAGGED" | "AUTONOMOUS" | "ALL";
type InspectorTab = "INSPECTOR" | "PARENT_PREVIEW";

export function ConsolePilotMonitorClient({ payload }: ConsolePilotMonitorClientProps) {
  const {
    headline_metrics,
    disability_profile_outcomes,
    blended_learner_summaries: learners,
    monitoring_checkins_feed: checkins,
    parent_testimonials: testimonials,
  } = payload;

  const [queueFilter, setQueueFilter] = useState<QueueFilter>("FLAGGED");
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("INSPECTOR");
  const [selectedQueueLearnerId, setSelectedQueueLearnerId] = useState<string>(
    checkins[0]?.learner_id ?? learners[0]?.learner_id ?? ""
  );
  const [approvedIds, setApprovedIds] = useState<Record<string, boolean>>({});
  const [parentCheckinApprovedIds, setParentCheckinApprovedIds] = useState<
    Record<string, boolean>
  >({});
  const [selectedProfile, setSelectedProfile] = useState<string>("ALL");
  const [selectedBand, setSelectedBand] = useState<string>("ALL");
  const [spotlightLearnerId, setSpotlightLearnerId] = useState<string | null>(null);

  const supervision = useMemo(() => getSupervisionSplit(payload), [payload]);
  const featuredLearner = useMemo(() => getFeaturedLearner(payload), [payload]);
  const checkinMap = useMemo(
    () => new Map(checkins.map((c) => [c.learner_id, c])),
    [checkins]
  );
  const provenance = useMemo(
    () => getTestimonialProvenanceState(testimonials),
    [testimonials]
  );
  const supervisionQuote = useMemo(
    () => getSupervisionSpotlightTestimonial(testimonials),
    [testimonials]
  );

  const queueItems = useMemo(() => {
    if (queueFilter === "FLAGGED") {
      return checkins.map((c) => ({
        learner_id: c.learner_id,
        learning_profile: c.learning_profile,
        learner: learners.find((l) => l.learner_id === c.learner_id),
        checkin: c,
      }));
    }
    if (queueFilter === "AUTONOMOUS") {
      return learners
        .filter((l) => !checkinMap.has(l.learner_id))
        .map((l) => ({
          learner_id: l.learner_id,
          learning_profile: l.learning_profile,
          learner: l,
          checkin: undefined,
        }));
    }
    return learners.map((l) => ({
      learner_id: l.learner_id,
      learning_profile: l.learning_profile,
      learner: l,
      checkin: checkinMap.get(l.learner_id),
    }));
  }, [queueFilter, checkins, learners, checkinMap]);

  const activeQueueItem = useMemo(
    () =>
      queueItems.find((item) => item.learner_id === selectedQueueLearnerId) ??
      queueItems[0],
    [queueItems, selectedQueueLearnerId]
  );

  // Live k >= 5 developmental band lock
  const availableBandsForProfile = useMemo(() => {
    const base =
      selectedProfile === "ALL"
        ? learners
        : learners.filter((l) => l.learning_profile === selectedProfile);
    return new Set(["ALL", ...base.map((l) => l.developmental_band)]);
  }, [learners, selectedProfile]);

  useEffect(() => {
    if (!availableBandsForProfile.has(selectedBand)) {
      setSelectedBand("ALL");
    }
  }, [availableBandsForProfile, selectedBand]);

  const filteredLearners = useMemo(() => {
    return learners.filter((l) => {
      const matchProfile =
        selectedProfile === "ALL" || l.learning_profile === selectedProfile;
      const matchBand =
        selectedBand === "ALL" || l.developmental_band === selectedBand;
      return matchProfile && matchBand;
    });
  }, [learners, selectedProfile, selectedBand]);

  const activeSpotlightIndex = useMemo(
    () => filteredLearners.findIndex((l) => l.learner_id === spotlightLearnerId),
    [filteredLearners, spotlightLearnerId]
  );

  const spotlightLearner =
    activeSpotlightIndex >= 0
      ? filteredLearners[activeSpotlightIndex]
      : learners.find((l) => l.learner_id === spotlightLearnerId) ?? null;

  const spotlightCheckin = useMemo(
    () => (spotlightLearner ? checkinMap.get(spotlightLearner.learner_id) : undefined),
    [checkinMap, spotlightLearner]
  );

  const spotlightTestimonial = useMemo(
    () =>
      spotlightLearner
        ? getSpotlightTestimonialForLearner(testimonials, spotlightLearner)
        : undefined,
    [testimonials, spotlightLearner]
  );

  function handleNavigateSpotlight(dir: "prev" | "next") {
    if (filteredLearners.length === 0) return;
    const baseIdx = activeSpotlightIndex >= 0 ? activeSpotlightIndex : 0;
    const nextIdx =
      dir === "next"
        ? (baseIdx + 1) % filteredLearners.length
        : (baseIdx - 1 + filteredLearners.length) % filteredLearners.length;
    setSpotlightLearnerId(filteredLearners[nextIdx].learner_id);
  }

  const activeLearnerId = activeQueueItem?.learner_id ?? "";
  const isActiveApproved = Boolean(approvedIds[activeLearnerId]);
  const isParentPreviewApproved = Boolean(parentCheckinApprovedIds[activeLearnerId]);

  return (
    <main className="min-h-screen bg-surface text-ink">
      {/* TOP SANDBOX HEADER */}
      <header className="border-b border-default bg-card px-4 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span data-testid="pilot-monitor-sandbox-badge" className="rounded-full border border-journey-status-complete-border bg-journey-status-complete-bg px-3 py-0.5 text-xs font-bold text-journey-status-complete-fg">
                Sandbox Safe • Zero Live PII
              </span>
              <span className="rounded-md bg-surface-hover px-2.5 py-0.5 font-mono text-xs text-ink-2">
                Median Review: {headline_metrics.median_weekly_monitoring_seconds}s •{" "}
                {supervision.autonomousCount} ({supervision.autonomousPct}%) Auto /{" "}
                {supervision.flaggedCount} ({supervision.flaggedPct}%) Flagged
              </span>
            </div>
            <h1 className="font-heading mt-2 text-xl font-extrabold text-ink sm:text-2xl">
              AIVO Platform Console — Virtual Brain Pilot Monitor
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSpotlightLearnerId(featuredLearner.learner_id)}
              className="rounded-lg border border-primary/30 bg-brand-wash px-3 py-1.5 font-bold text-primary-dark hover:bg-surface-hover"
            >
              Spotlight {PINNED_FEATURED_LEARNER_ID} →
            </button>
            <Link
              href="/case-study"
              className="rounded-lg border border-default bg-surface-hover px-3 py-1.5 text-ink hover:bg-surface"
            >
              ← Public Case Study
            </Link>
            <Link
              href="/investor-teaser"
              className="rounded-lg bg-action px-3 py-1.5 text-action-fg hover:bg-action-hover"
            >
              1-Page Investor PDF →
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* SUPERVISION QUEUE + INSPECTOR WORKBENCH */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT 5 COLS: SUPERVISION QUEUE (13 FLAGGED / 34 AUTONOMOUS / 47 ALL) */}
          <div className="rounded-2xl border border-default bg-card p-5 lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-muted">
                Supervision Queue (N={supervision.totalCount})
              </h2>
              <span className="font-mono text-xs text-journey-status-complete-fg">
                +{supervision.post4WkLiftPts} pts 4-wk recovery
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl border border-default bg-surface p-1 text-xs font-bold">
              <button
                type="button"
                data-testid="queue-tab-flagged"
                onClick={() => {
                  setQueueFilter("FLAGGED");
                  if (checkins[0]) setSelectedQueueLearnerId(checkins[0].learner_id);
                }}
                className={`rounded-lg py-1.5 transition ${
                  queueFilter === "FLAGGED" ? "bg-action text-action-fg" : "text-ink-2"
                }`}
              >
                {supervision.flaggedCount} Flagged
              </button>
              <button
                type="button"
                data-testid="queue-tab-autonomous"
                onClick={() => {
                  setQueueFilter("AUTONOMOUS");
                  const firstAuto = learners.find((l) => !checkinMap.has(l.learner_id));
                  if (firstAuto) setSelectedQueueLearnerId(firstAuto.learner_id);
                }}
                className={`rounded-lg py-1.5 transition ${
                  queueFilter === "AUTONOMOUS" ? "bg-action text-action-fg" : "text-ink-2"
                }`}
              >
                {supervision.autonomousCount} Autonomous
              </button>
              <button
                type="button"
                data-testid="queue-tab-all"
                onClick={() => setQueueFilter("ALL")}
                className={`rounded-lg py-1.5 transition ${
                  queueFilter === "ALL" ? "bg-action text-action-fg" : "text-ink-2"
                }`}
              >
                {supervision.totalCount} All
              </button>
            </div>

            <div className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">
              {queueItems.map((item) => {
                const selected = activeLearnerId === item.learner_id;
                const approved = Boolean(approvedIds[item.learner_id]);
                const ev = item.checkin;
                return (
                  <button
                    key={item.learner_id}
                    type="button"
                    onClick={() => setSelectedQueueLearnerId(item.learner_id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                      selected
                        ? "border-primary bg-brand-wash text-ink"
                        : "border-default bg-surface text-ink-2 hover:bg-surface-hover"
                    }`}
                  >
                    <div>
                      <span className="font-mono font-bold">{item.learner_id}</span>
                      <span className="ml-2 text-xs text-muted">
                        {ev
                          ? `Wk ${ev.pilot_week} • ${ev.prompt_type.replace(/_/g, " ")}`
                          : `Autonomous • ${item.learner?.rigor_step_ups ?? 0} step-ups`}
                      </span>
                    </div>
                    {ev ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          approved
                            ? "bg-journey-status-complete-bg text-journey-status-complete-fg"
                            : "bg-journey-status-decision-bg text-journey-status-decision-fg"
                        }`}
                      >
                        {approved ? "Approved" : `${ev.review_time_seconds}s`}
                      </span>
                    ) : (
                      <span className="rounded-full bg-journey-status-complete-bg px-2 py-0.5 text-xs font-bold text-journey-status-complete-fg">
                        +{item.learner?.net_mastery_gain ?? 0} pts
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT 7 COLS: VIRTUAL BRAIN INSPECTOR + PARENT MICRO-CHECK-IN PREVIEW */}
          <div className="rounded-2xl border border-default bg-card p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-default pb-4">
              <div className="inline-flex rounded-xl border border-default bg-surface p-1 text-xs font-bold">
                <button
                  type="button"
                  data-testid="inspector-tab-vb"
                  onClick={() => setInspectorTab("INSPECTOR")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    inspectorTab === "INSPECTOR" ? "bg-action text-action-fg" : "text-ink-2"
                  }`}
                >
                  Virtual Brain Inspector
                </button>
                <button
                  type="button"
                  data-testid="inspector-tab-parent"
                  onClick={() => setInspectorTab("PARENT_PREVIEW")}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    inspectorTab === "PARENT_PREVIEW"
                      ? "bg-action text-action-fg"
                      : "text-ink-2"
                  }`}
                >
                  Parent Micro-Check-In Preview
                </button>
              </div>
              <span className="font-mono text-xs text-muted">
                Selected Twin: <strong className="text-ink">{activeLearnerId}</strong>
              </span>
            </div>

            {inspectorTab === "INSPECTOR" && activeQueueItem && (
              <div className="mt-5 flex flex-col justify-between space-y-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-wash px-3 py-0.5 text-xs font-bold text-primary-dark">
                      {activeQueueItem.learning_profile}
                    </span>
                    <span className="font-mono text-xs text-muted">
                      {activeQueueItem.checkin
                        ? `Pilot Week ${activeQueueItem.checkin.pilot_week} Exception Review`
                        : "Autonomous ZPD Rigor Progression"}
                    </span>
                  </div>

                  <h3 className="font-mono mt-3 text-xl font-extrabold text-ink sm:text-2xl">
                    Virtual Brain Recommendation — {activeQueueItem.learner_id}
                  </h3>

                  {activeQueueItem.checkin ? (
                    <p className="mt-1.5 text-sm text-ink-2">
                      Trigger:{" "}
                      <strong>{activeQueueItem.checkin.prompt_type.replace(/_/g, " ")}</strong> at
                      baseline{" "}
                      <span className="font-mono font-bold text-ink">
                        {activeQueueItem.checkin.baseline_at_prompt} pts
                      </span>
                      . Historical 4-week post-approval lift:{" "}
                      <span className="font-mono font-bold text-journey-status-complete-fg">
                        +{activeQueueItem.checkin.post_4wk_lift_pts} pts
                      </span>{" "}
                      (median adult review {activeQueueItem.checkin.review_time_seconds}s).
                    </p>
                  ) : (
                    <p data-testid="pilot-monitor-autonomous-pathway" className="mt-1.5 text-sm text-ink-2">
                      Autonomous pathway: cleared{" "}
                      <strong className="font-mono">
                        {activeQueueItem.learner?.rigor_step_ups ?? 0}
                      </strong>{" "}
                      0.50-GLE rigor step-ups without stalling, lifting mastery{" "}
                      <span className="font-mono font-bold text-primary">
                        {activeQueueItem.learner?.before_mastery} →{" "}
                        {activeQueueItem.learner?.after_mastery} pts
                      </span>
                      .
                    </p>
                  )}

                  {activeQueueItem.learner && (
                    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                      {activeQueueItem.learner.domain_before_after.map((d) => (
                        <div
                          key={d.domain}
                          className="rounded-lg border border-default bg-surface p-2 text-xs"
                        >
                          <span className="block font-bold text-ink-2">
                            {d.domain.replace("_", " ")}
                          </span>
                          <span className="font-mono text-xs text-primary">
                            {d.before_mastery}→{d.after_mastery}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-default pt-4">
                  {activeQueueItem.checkin &&
                    (isActiveApproved ? (
                      <span data-testid="pilot-monitor-adjustment-approved" className="inline-flex items-center gap-2 rounded-xl border border-journey-status-complete-border bg-journey-status-complete-bg px-4 py-2.5 text-xs font-extrabold text-journey-status-complete-fg">
                        ✓ Approved in Demo — Virtual Brain Scaffolding Recalibrated
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setApprovedIds((prev) => ({
                            ...prev,
                            [activeQueueItem.learner_id]: true,
                          }))
                        }
                        className="rounded-xl bg-success px-4 py-2.5 text-xs font-extrabold text-ink hover:bg-success/90"
                      >
                        Approve 1-Click Adjustment
                      </button>
                    ))}

                  <button
                    type="button"
                    onClick={() => setSpotlightLearnerId(activeQueueItem.learner_id)}
                    className="rounded-xl border border-default bg-surface-hover px-4 py-2.5 text-xs font-bold text-ink hover:bg-surface"
                  >
                    Inspect 5-Domain Case Card
                  </button>
                </div>
              </div>
            )}

            {inspectorTab === "PARENT_PREVIEW" && (
              <div
                data-testid="parent-checkin-preview-panel"
                className="mt-5 space-y-4"
              >
                {/* SIMULATED 46-SECOND PARENT MOBILE APPROVAL CARD */}
                <div className="rounded-xl border border-default bg-surface p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-journey-role-parent-bg px-2.5 py-0.5 text-xs font-bold text-journey-role-parent-fg">
                      46-Second Parent Mobile Micro-Check-In Preview
                    </span>
                    <span className="font-mono text-xs text-muted">
                      Avg decision window: {headline_metrics.median_weekly_monitoring_seconds}s
                    </span>
                  </div>
                  <h3 className="font-heading mt-2 text-sm font-extrabold text-ink">
                    Quick Pacing Check-In for {activeLearnerId} ({activeQueueItem?.learning_profile})
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-ink-2">
                    The Virtual Brain noticed slower stamina during Week 5 extended passages and
                    recommends shifting to shorter visual warm-up sprints while keeping difficulty
                    within the Zone of Proximal Development (expected 4-week recovery benchmark: +
                    {supervision.post4WkLiftPts} pts).
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {isParentPreviewApproved ? (
                      <span data-testid="pilot-monitor-checkin-confirmed" className="rounded-lg border border-journey-status-complete-border bg-journey-status-complete-bg px-3 py-1.5 text-xs font-bold text-journey-status-complete-fg">
                        ✓ Mobile Check-In Confirmed in Preview
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setParentCheckinApprovedIds((prev) => ({
                            ...prev,
                            [activeLearnerId]: true,
                          }))
                        }
                        className="rounded-lg bg-action px-3.5 py-1.5 text-xs font-bold text-action-fg hover:bg-action-hover"
                      >
                        Approve Mobile Warm-Up Adjustment
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setInspectorTab("INSPECTOR")}
                      className="rounded-lg border border-default bg-card px-3 py-1.5 text-xs font-semibold text-ink-2 hover:bg-surface-hover"
                    >
                      Back to Telemetry Inspector
                    </button>
                  </div>
                </div>

                {/* UNLINKED PT-06 PARENT VOICE CARD + FTC PROVENANCE BADGE */}
                {supervisionQuote && (
                  <div
                    data-testid="supervision-parent-quote-card"
                    className="rounded-xl border border-journey-role-teacher-border bg-journey-role-teacher-bg/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-journey-role-teacher-fg">
                        Parent Experience • {supervisionQuote.outcome_theme} ({supervisionQuote.testimonial_id})
                      </span>
                      <span className="rounded-full border border-default bg-card px-2 py-0.5 text-xs font-semibold text-muted-strong">
                        Unlinked • Not tied to {activeLearnerId}
                      </span>
                    </div>
                    <blockquote className="mt-2 text-xs leading-relaxed text-ink">
                      &ldquo;{supervisionQuote.redacted_quote}&rdquo;
                    </blockquote>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span className="font-bold text-primary-dark">
                        — {formatTestimonialAttribution(supervisionQuote)}
                      </span>
                      <span>{provenance.badgeLabel}</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* COHORT ROSTER WITH DYNAMIC k >= 5 BAND FILTER GUARD */}
        <section className="rounded-2xl border border-default bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-base font-extrabold text-ink">
                De-Identified Twin Cohort Telemetry ({filteredLearners.length} Learners)
              </h2>
              <p className="text-xs text-muted">
                Select any IEP/ELL slice or inspect individual 5-Domain Before/After Case Cards.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedProfile("ALL")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                selectedProfile === "ALL"
                  ? "bg-action text-action-fg"
                  : "border border-default bg-surface text-ink-2 hover:bg-surface-hover"
              }`}
            >
              All Profiles ({learners.length})
            </button>
            {disability_profile_outcomes.map((prof) => (
              <button
                key={prof.learning_profile}
                type="button"
                onClick={() => setSelectedProfile(prof.learning_profile)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  selectedProfile === prof.learning_profile
                    ? "bg-action text-action-fg"
                    : "border border-default bg-surface text-ink-2 hover:bg-surface-hover"
                }`}
              >
                {prof.learning_profile} ({prof.learners_count})
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted">Grade Band:</span>
            <button
              type="button"
              onClick={() => setSelectedBand("ALL")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                selectedBand === "ALL"
                  ? "bg-action text-action-fg"
                  : "border border-default bg-surface text-ink-2"
              }`}
            >
              All Bands
            </button>
            {ALL_BANDS.map((band) => {
              const enabled = availableBandsForProfile.has(band);
              return (
                <button
                  key={band}
                  type="button"
                  disabled={!enabled}
                  onClick={() => enabled && setSelectedBand(band)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    !enabled
                      ? "cursor-not-allowed border border-default bg-surface text-muted"
                      : selectedBand === band
                        ? "bg-action text-action-fg"
                        : "border border-default bg-surface text-ink-2"
                  }`}
                >
                  {band}
                </button>
              );
            })}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full divide-y divide-default text-left text-xs">
              <thead className="bg-surface font-bold uppercase text-muted">
                <tr>
                  <th className="px-3 py-2.5">Twin ID</th>
                  <th className="px-3 py-2.5">Profile</th>
                  <th className="px-3 py-2.5">Band</th>
                  <th className="px-3 py-2.5">Before → After</th>
                  <th className="px-3 py-2.5">Scaffolding</th>
                  <th className="px-3 py-2.5 text-right">Case Card</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {filteredLearners.map((lrn) => (
                  <tr
                    key={lrn.learner_id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Inspect Before and After Case Card for ${lrn.learner_id}`}
                    onClick={() => setSpotlightLearnerId(lrn.learner_id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSpotlightLearnerId(lrn.learner_id);
                      }
                    }}
                    className="cursor-pointer outline-action hover:outline hover:outline-1 hover:-outline-offset-1 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
                  >
                    <td className="px-3 py-2.5 font-mono font-bold text-ink">
                      {lrn.learner_id}
                    </td>
                    <td className="px-3 py-2.5 text-ink">{lrn.learning_profile}</td>
                    <td className="px-3 py-2.5 text-muted">{lrn.developmental_band}</td>
                    <td className="px-3 py-2.5 font-mono">
                      {lrn.before_mastery} →{" "}
                      <strong className="text-primary-dark">{lrn.after_mastery}</strong>{" "}
                      <span className="text-journey-status-complete-fg">
                        (+{lrn.net_mastery_gain})
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-journey-status-decision-fg">
                      {lrn.before_scaffolding_gle}G → {lrn.after_scaffolding_gle}G
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-primary">
                      Inspect →
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <LearnerSpotlightModal
        learner={spotlightLearner}
        checkinEvent={spotlightCheckin}
        pathwayTestimonial={spotlightTestimonial}
        onClose={() => setSpotlightLearnerId(null)}
        onNavigate={handleNavigateSpotlight}
      />
    </main>
  );
}
