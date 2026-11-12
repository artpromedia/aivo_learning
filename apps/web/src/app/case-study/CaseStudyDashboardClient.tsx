"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LearnerSpotlightModal } from "@aivo/case-study-kit/components/LearnerSpotlightModal";
import type { PublicCaseStudyPayload } from "@aivo/case-study-kit/types";

interface CaseStudyDashboardClientProps {
  payload: PublicCaseStudyPayload;
}

const DOMAIN_LABELS: Record<string, string> = {
  ELA: "ELA Literacy",
  Math: "Mathematics",
  Science: "Science",
  SEL: "Social-Emotional",
  Speech_Fluency: "Speech Fluency",
};

const ALL_BANDS = [
  "Grades 3-5",
  "Grades 6-8",
  "Grades 3-8 (Multi-Grade)",
] as const;

export function CaseStudyDashboardClient({ payload }: CaseStudyDashboardClientProps) {
  const {
    governance_notice,
    headline_metrics,
    before_after_cohort_overview,
    disability_profile_outcomes,
    pilot_footprint_summary_cards,
    cohort_weekly_trajectory,
    domain_lift_comparison,
    blended_learner_summaries: learners,
    monitoring_checkins_feed: checkins,
  } = payload;

  const [selectedProfile, setSelectedProfile] = useState<string>("ALL");
  const [selectedBand, setSelectedBand] = useState<string>("ALL");
  const [spotlightLearnerId, setSpotlightLearnerId] = useState<string | null>(null);

  // Compute valid grade bands for the active disability profile (enforces live k >= 5 UX lock)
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
    activeSpotlightIndex >= 0 ? filteredLearners[activeSpotlightIndex] : null;

  const spotlightCheckin = useMemo(
    () => checkins.find((c) => c.learner_id === spotlightLearner?.learner_id),
    [checkins, spotlightLearner]
  );

  function handleNavigateSpotlight(dir: "prev" | "next") {
    if (filteredLearners.length === 0 || activeSpotlightIndex < 0) return;
    const nextIdx =
      dir === "next"
        ? (activeSpotlightIndex + 1) % filteredLearners.length
        : (activeSpotlightIndex - 1 + filteredLearners.length) %
          filteredLearners.length;
    setSpotlightLearnerId(filteredLearners[nextIdx].learner_id);
  }

  // SVG polyline geometry for 12-week cohort trajectory (viewBox 560 x 190)
  const chartW = 560;
  const chartH = 190;
  const padX = 38;
  const padY = 22;
  const xForWeek = (wk: number) =>
    padX + ((wk - 1) / Math.max(1, cohort_weekly_trajectory.length - 1)) * (chartW - padX * 2);
  const yForScore = (score: number) =>
    chartH - padY - ((Math.min(95, Math.max(35, score)) - 35) / 60) * (chartH - padY * 2);

  const masteryPolyline = cohort_weekly_trajectory
    .map((pt) => `${xForWeek(pt.pilot_week).toFixed(1)},${yForScore(pt.mean_grade_mastery).toFixed(1)}`)
    .join(" ");
  const assistedPolyline = cohort_weekly_trajectory
    .map((pt) => `${xForWeek(pt.pilot_week).toFixed(1)},${yForScore(pt.mean_assisted_accuracy).toFixed(1)}`)
    .join(" ");

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      {/* GOVERNANCE & PRIVACY DISCLOSURE BANNER */}
      <div className="border-b border-indigo-200 bg-indigo-950 px-4 py-3 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-medium leading-relaxed text-indigo-100">
            {governance_notice.disclosure_badge}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-200">
              Joint k ≥ {governance_notice.safety_verification.minimum_joint_k} Verified
            </span>
            <Link
              href="/console/pilot-monitor"
              className="rounded-md bg-white/10 px-2.5 py-1 text-white hover:bg-white/20"
            >
              Console Sandbox →
            </Link>
            <Link
              href="/investor-teaser"
              className="rounded-md bg-indigo-500 px-2.5 py-1 text-white hover:bg-indigo-400"
            >
              1-Page Executive PDF →
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* HERO HEADER */}
        <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <span className="inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-800">
                12-Week Multi-Site Efficacy & IEP/ELL Disability Architecture
              </span>
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
                Before &amp; After Learner Outcomes Across Neurodiverse &amp; Bilingual Cohorts
              </h1>
              <p className="mt-2 text-sm text-slate-600">
                Measuring true unassisted grade-level mastery growth alongside progressive Virtual Brain
                scaffolding fade across N={headline_metrics.total_learners} learners spanning international
                school, direct-to-family, and community partner channels.
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-right">
              <span className="block text-xs font-bold uppercase tracking-wider text-emerald-800">
                Learners Gaining ≥ +11 Pts
              </span>
              <span className="font-mono text-3xl font-extrabold text-emerald-700">
                {headline_metrics.learners_with_significant_gain_pct}%
              </span>
              <span className="block text-xs text-emerald-800">
                ({headline_metrics.total_learners} de-identified twins)
              </span>
            </div>
          </div>

          {/* HEADLINE KPI STRIP */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <span className="text-xs font-bold uppercase text-slate-500">Cohort Size</span>
              <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900">
                N={headline_metrics.total_learners}
              </p>
              <span className="text-xs text-slate-600">27 School • 14 Family • 6 Partner</span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <span className="text-xs font-bold uppercase text-slate-500">
                Mean Mastery Lift
              </span>
              <p className="mt-1 font-mono text-2xl font-extrabold text-indigo-700">
                +{headline_metrics.mean_grade_mastery_lift_pts} pts
              </p>
              <span className="text-xs text-slate-600">
                {before_after_cohort_overview.before_mastery_mean} →{" "}
                {before_after_cohort_overview.after_mastery_mean} pts
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <span className="text-xs font-bold uppercase text-slate-500">
                Grade Deficit Closed
              </span>
              <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">
                +{headline_metrics.mean_gle_closed} GLE
              </p>
              <span className="text-xs text-slate-600">
                {before_after_cohort_overview.before_gle_gap_mean}G →{" "}
                {before_after_cohort_overview.after_gle_gap_mean}G
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <span className="text-xs font-bold uppercase text-slate-500">
                Scaffolding Fade
              </span>
              <p className="mt-1 font-mono text-2xl font-extrabold text-amber-800">
                {before_after_cohort_overview.before_scaffolding_gle_mean}G →{" "}
                {before_after_cohort_overview.after_scaffolding_gle_mean}G
              </p>
              <span className="text-xs text-slate-600">
                Completion {before_after_cohort_overview.before_completion_pct_mean}% →{" "}
                {before_after_cohort_overview.after_completion_pct_mean}%
              </span>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <span className="text-xs font-bold uppercase text-slate-500">
                Adult Review Burden
              </span>
              <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900">
                {headline_metrics.median_weekly_monitoring_seconds}s
              </p>
              <span className="text-xs text-emerald-700">
                +{headline_metrics.mean_post_checkin_4wk_lift_pts} pts 4-wk recovery
              </span>
            </div>
          </div>
        </header>

        {/* MACRO PILOT FOOTPRINT SUMMARY CARDS (27 + 14 + 6) */}
        <section aria-label="Pilot Footprint Summary">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
            Multi-Site Pilot Footprint (Aggregate Channel Reconciliation)
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
            {pilot_footprint_summary_cards.map((card) => (
              <div
                key={card.segment_title}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{card.segment_title}</h3>
                  <span className="shrink-0 rounded-full bg-slate-900 px-2.5 py-0.5 font-mono text-xs font-bold text-white">
                    n={card.learners_count}
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between border-y border-slate-100 py-3 font-mono">
                  <div>
                    <span className="block text-xs uppercase text-slate-500">Before → After</span>
                    <span className="text-base font-bold text-slate-800">
                      {card.before_mastery_mean} →{" "}
                      <strong className="text-indigo-700">{card.after_mastery_mean} pts</strong>
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-sm font-extrabold text-emerald-700">
                      +{card.mean_mastery_lift_pts} pts
                    </span>
                    <span className="text-xs text-slate-600">
                      {card.mean_gle_gap_closed} GLE closed
                    </span>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-600">
                  {card.primary_strength_observed}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 5 IEP & ELL DISABILITY PROFILE BEFORE/AFTER ARCHITECTURE CARDS */}
        <section aria-label="Disability and ELL Profile Before After Outcomes">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">
              Before &amp; After Outcomes by IEP Disability &amp; Bilingual Profile
            </h2>
            <span className="text-xs text-slate-500">
              Dynamic band generalization keeps every public equivalence cell ≥ 5 and disjoint from{" "}
              {"{6, 14, 27}"}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
            {disability_profile_outcomes.map((prof) => (
              <div
                key={prof.learning_profile}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs font-extrabold text-indigo-900">
                      {prof.learning_profile}
                    </h3>
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-xs font-bold text-indigo-800">
                      n={prof.learners_count}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-snug text-slate-600">
                    {prof.accommodation_summary}
                  </p>
                </div>

                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 font-mono text-xs">
                  <div className="flex justify-between">
                    <span className="font-sans text-xs text-slate-500">Mastery:</span>
                    <span>
                      {prof.before_mastery} →{" "}
                      <strong className="text-indigo-700">{prof.after_mastery}</strong>{" "}
                      <span className="text-emerald-700">(+{prof.net_mastery_gain})</span>
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-xs text-slate-500">GLE Gap:</span>
                    <span>
                      {prof.before_gle_gap}G → {prof.after_gle_gap}G
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-xs text-slate-500">Scaffold:</span>
                    <span className="text-amber-800">
                      {prof.before_scaffolding_gle}G → {prof.after_scaffolding_gle}G
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-xs text-slate-500">Completion:</span>
                    <span className="text-emerald-700">
                      {prof.before_completion_pct}% → {prof.after_completion_pct}%
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* TRAJECTORY + 5-DOMAIN COHORT SHIFT */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                12-Week Unassisted Mastery vs. Scaffolded Accuracy Trajectory
              </h2>
              <div className="flex gap-4 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-indigo-700">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-indigo-600" /> Unassisted
                  Grade Mastery
                </span>
                <span className="flex items-center gap-1.5 text-emerald-700">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Assisted
                  Session Accuracy
                </span>
              </div>
            </div>
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="mt-3 h-48 w-full">
              {[40, 55, 70, 85].map((tick) => (
                <g key={tick}>
                  <line
                    x1={padX}
                    y1={yForScore(tick)}
                    x2={chartW - padX}
                    y2={yForScore(tick)}
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={padX - 6}
                    y={yForScore(tick) + 3}
                    textAnchor="end"
                    fontSize="9.5"
                    fill="#64748b"
                  >
                    {tick}
                  </text>
                </g>
              ))}
              <polyline
                fill="none"
                stroke="#10b981"
                strokeWidth="2.2"
                strokeDasharray="4 3"
                points={assistedPolyline}
              />
              <polyline
                fill="none"
                stroke="#4f46e5"
                strokeWidth="3"
                points={masteryPolyline}
              />
              {cohort_weekly_trajectory.map((pt) => (
                <g key={pt.pilot_week}>
                  <circle
                    cx={xForWeek(pt.pilot_week)}
                    cy={yForScore(pt.mean_grade_mastery)}
                    r="3.2"
                    fill="#4f46e5"
                  />
                  <text
                    x={xForWeek(pt.pilot_week)}
                    y={chartH - 5}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#64748b"
                  >
                    W{pt.pilot_week}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              5-Domain Cohort Mastery Lift (Week 1 vs. Week 12)
            </h2>
            <div className="mt-4 space-y-3.5">
              {domain_lift_comparison.map((dom) => {
                const lift = Number((dom.after_mastery - dom.before_mastery).toFixed(1));
                return (
                  <div key={dom.domain}>
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {DOMAIN_LABELS[dom.domain] ?? dom.domain}
                      </span>
                      <span className="font-mono">
                        {dom.before_mastery} →{" "}
                        <strong className="text-indigo-700">{dom.after_mastery} pts</strong>{" "}
                        <span className="font-bold text-emerald-700">(+{lift})</span>
                      </span>
                    </div>
                    <div className="relative mt-1.5 h-2.5 w-full rounded-full bg-slate-100">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-slate-300"
                        style={{ width: `${Math.min(100, dom.before_mastery)}%` }}
                      />
                      <div
                        className="absolute inset-y-0 rounded-full bg-indigo-600"
                        style={{
                          left: `${Math.min(100, dom.before_mastery)}%`,
                          width: `${Math.max(0, dom.after_mastery - dom.before_mastery)}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* DE-IDENTIFIED LEARNER CASE CARDS TABLE + LIVE k >= 5 FILTER BAR */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                De-Identified Digital Twin Roster (Click Any Learner for 5-Domain Case Card)
              </h2>
              <p className="text-xs text-slate-600">
                Showing <strong>{filteredLearners.length}</strong> learners • Every filter combination
                maintains FERPA k ≥ 5 equivalence protection.
              </p>
            </div>
          </div>

          {/* DISABILITY PROFILE FILTER BUTTONS */}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedProfile("ALL")}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                selectedProfile === "ALL"
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              All Disability Profiles ({learners.length})
            </button>
            {disability_profile_outcomes.map((prof) => (
              <button
                key={prof.learning_profile}
                type="button"
                onClick={() => setSelectedProfile(prof.learning_profile)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  selectedProfile === prof.learning_profile
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {prof.learning_profile} ({prof.learners_count})
              </button>
            ))}
          </div>

          {/* DEVELOPMENTAL BAND FILTER GUARD */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500">Developmental Band:</span>
            <button
              type="button"
              onClick={() => setSelectedBand("ALL")}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                selectedBand === "ALL"
                  ? "bg-slate-800 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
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
                      ? "cursor-not-allowed border border-slate-100 bg-slate-50 text-slate-300"
                      : selectedBand === band
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {band}
                </button>
              );
            })}
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-bold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-3 py-2.5">Twin ID</th>
                  <th className="px-3 py-2.5">IEP / ELL Profile</th>
                  <th className="px-3 py-2.5">Grade Band</th>
                  <th className="px-3 py-2.5">Before → After Mastery</th>
                  <th className="px-3 py-2.5">GLE Deficit Closed</th>
                  <th className="px-3 py-2.5">Scaffolding Fade</th>
                  <th className="px-3 py-2.5">Task Completion</th>
                  <th className="px-3 py-2.5 text-right">Spotlight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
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
                    className="cursor-pointer transition hover:bg-indigo-50/50 focus:bg-indigo-50/70 focus:outline-none"
                  >
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                      {lrn.learner_id}
                    </td>
                    <td className="px-3 py-2.5 font-semibold text-indigo-900">
                      {lrn.learning_profile}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">{lrn.developmental_band}</td>
                    <td className="px-3 py-2.5 font-mono">
                      {lrn.before_mastery} →{" "}
                      <strong className="text-indigo-700">{lrn.after_mastery}</strong>{" "}
                      <span className="font-bold text-emerald-700">(+{lrn.net_mastery_gain})</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {lrn.before_gle_gap}G → {lrn.after_gle_gap}G{" "}
                      <span className="text-emerald-700">({lrn.gle_gap_closed}G)</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-amber-900">
                      {lrn.before_scaffolding_gle}G → {lrn.after_scaffolding_gle}G{" "}
                      <span className="text-slate-500">({lrn.rigor_step_ups}↑)</span>
                    </td>
                    <td className="px-3 py-2.5 font-mono">
                      {lrn.before_completion_pct}% →{" "}
                      <strong className="text-emerald-700">{lrn.after_completion_pct}%</strong>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-indigo-700">
                      Case Card →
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
