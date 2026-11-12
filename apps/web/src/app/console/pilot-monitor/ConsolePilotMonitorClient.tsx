"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LearnerSpotlightModal } from "@aivo/case-study-kit/components/LearnerSpotlightModal";
import type { PublicCaseStudyPayload } from "@aivo/case-study-kit/types";

interface ConsolePilotMonitorClientProps {
  payload: PublicCaseStudyPayload;
}

const ALL_BANDS = [
  "Grades 3-5",
  "Grades 6-8",
  "Grades 3-8 (Multi-Grade)",
] as const;

export function ConsolePilotMonitorClient({ payload }: ConsolePilotMonitorClientProps) {
  const {
    headline_metrics,
    disability_profile_outcomes,
    blended_learner_summaries: learners,
    monitoring_checkins_feed: checkins,
  } = payload;

  const [selectedCheckinId, setSelectedCheckinId] = useState<string>(
    checkins[0]?.learner_id ?? ""
  );
  const [approvedIds, setApprovedIds] = useState<Record<string, boolean>>({});
  const [selectedProfile, setSelectedProfile] = useState<string>("ALL");
  const [selectedBand, setSelectedBand] = useState<string>("ALL");
  const [spotlightLearnerId, setSpotlightLearnerId] = useState<string | null>(null);

  const activeCheckin = useMemo(
    () => checkins.find((c) => c.learner_id === selectedCheckinId) ?? checkins[0],
    [checkins, selectedCheckinId]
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
    () => checkins.find((c) => c.learner_id === spotlightLearner?.learner_id),
    [checkins, spotlightLearner]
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

  const isActiveApproved = activeCheckin ? Boolean(approvedIds[activeCheckin.learner_id]) : false;

  return (
    <main className="min-h-screen bg-surface text-ink">
      {/* TOP SANDBOX HEADER */}
      <header className="border-b border-default bg-card px-4 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-journey-status-complete-border bg-journey-status-complete-bg px-3 py-0.5 text-xs font-bold text-journey-status-complete-fg">
                Sandbox Safe • Zero Live PII
              </span>
              <span className="rounded-md bg-surface-hover px-2.5 py-0.5 font-mono text-xs text-ink-2">
                Median Review: {headline_metrics.median_weekly_monitoring_seconds}s
              </span>
            </div>
            <h1 className="font-heading mt-2 text-xl font-extrabold text-ink sm:text-2xl">
              AIVO Platform Console — Virtual Brain Pilot Monitor
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <Link
              href="/case-study"
              className="rounded-lg border border-default bg-surface-hover px-3 py-1.5 text-ink hover:bg-surface-hover"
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
        {/* 1-CLICK VIRTUAL BRAIN CHECK-IN WORKBENCH */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-default bg-card p-5 lg:col-span-5">
            <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-muted">
              Educator &amp; Parent Check-In Queue ({checkins.length} Triggered / 47 Learners)
            </h2>
            <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
              {checkins.map((ev) => {
                const selected = activeCheckin?.learner_id === ev.learner_id;
                const approved = Boolean(approvedIds[ev.learner_id]);
                return (
                  <button
                    key={ev.learner_id}
                    type="button"
                    onClick={() => setSelectedCheckinId(ev.learner_id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                      selected
                        ? "border-primary bg-brand-wash text-ink"
                        : "border-default bg-surface text-ink-2 hover:bg-surface-hover"
                    }`}
                  >
                    <div>
                      <span className="font-mono font-bold">{ev.learner_id}</span>
                      <span className="ml-2 text-xs text-muted">
                        Wk {ev.pilot_week} • {ev.prompt_type.replace(/_/g, " ")}
                      </span>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        approved
                          ? "bg-journey-status-complete-bg text-journey-status-complete-fg"
                          : "bg-journey-status-decision-bg text-journey-status-decision-fg"
                      }`}
                    >
                      {approved ? "Approved" : `${ev.review_time_seconds}s`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-default bg-card p-6 lg:col-span-7">
            {activeCheckin && (
              <div className="flex h-full flex-col justify-between space-y-5">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-wash px-3 py-0.5 text-xs font-bold text-primary-dark">
                      {activeCheckin.learning_profile}
                    </span>
                    <span className="font-mono text-xs text-muted">
                      Pilot Week {activeCheckin.pilot_week} Escalation
                    </span>
                  </div>

                  <h3 className="mt-3 font-mono text-2xl font-extrabold text-ink">
                    Virtual Brain Recommendation — {activeCheckin.learner_id}
                  </h3>
                  <p className="mt-1 text-sm text-ink-2">
                    Trigger:{" "}
                    <strong>{activeCheckin.prompt_type.replace(/_/g, " ")}</strong> at baseline{" "}
                    <span className="font-mono font-bold text-ink">
                      {activeCheckin.baseline_at_prompt} pts
                    </span>
                    . Historical 4-week post-approval lift:{" "}
                    <span className="font-mono font-bold text-journey-status-complete-fg">
                      +{activeCheckin.post_4wk_lift_pts} pts
                    </span>{" "}
                    (median adult review {activeCheckin.review_time_seconds}s).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 border-t border-default pt-4">
                  {isActiveApproved ? (
                    <span className="inline-flex items-center gap-2 rounded-xl border border-journey-status-complete-border bg-journey-status-complete-bg px-4 py-2.5 text-xs font-extrabold text-journey-status-complete-fg">
                      ✓ Approved in Demo — Virtual Brain Scaffolding Recalibrated
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setApprovedIds((prev) => ({
                          ...prev,
                          [activeCheckin.learner_id]: true,
                        }))
                      }
                      className="rounded-xl bg-success px-4 py-2.5 text-xs font-extrabold text-ink hover:bg-success/90"
                    >
                      Approve 1-Click Adjustment
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSpotlightLearnerId(activeCheckin.learner_id)}
                    className="rounded-xl border border-default bg-surface-hover px-4 py-2.5 text-xs font-bold text-ink hover:bg-surface-hover"
                  >
                    Inspect Case Card
                  </button>
                </div>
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
                    className="cursor-pointer hover:bg-surface focus:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action"
                  >
                    <td className="px-3 py-2.5 font-mono font-bold text-ink">
                      {lrn.learner_id}
                    </td>
                    <td className="px-3 py-2.5 text-ink">{lrn.learning_profile}</td>
                    <td className="px-3 py-2.5 text-muted">{lrn.developmental_band}</td>
                    <td className="px-3 py-2.5 font-mono">
                      {lrn.before_mastery} →{" "}
                      <strong className="text-primary-dark">{lrn.after_mastery}</strong>{" "}
                      <span className="text-journey-status-complete-fg">(+{lrn.net_mastery_gain})</span>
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
        onClose={() => setSpotlightLearnerId(null)}
        onNavigate={handleNavigateSpotlight}
      />
    </main>
  );
}
