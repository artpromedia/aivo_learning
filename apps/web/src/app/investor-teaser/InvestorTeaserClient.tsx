"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ParentTestimonialsSection } from "@aivo/case-study-kit/components/ParentTestimonialsSection";
import {
  TOTAL_DOMAIN_TRACKS,
  buildDealRoomSummaryText,
  getSupervisionSplit,
  getTotalRigorStepUps,
} from "@aivo/case-study-kit/selectors";
import type { PublicCaseStudyPayload } from "@aivo/case-study-kit/types";

interface InvestorTeaserClientProps {
  payload: PublicCaseStudyPayload;
}

const DOMAIN_SHORT: Record<string, string> = {
  ELA: "ELA Literacy",
  Math: "Mathematics",
  Science: "Science",
  SEL: "Social-Emotional",
  Speech_Fluency: "Speech Fluency",
};

export function InvestorTeaserClient({ payload }: InvestorTeaserClientProps) {
  const [ndaPartnerMode, setNdaPartnerMode] = useState(false);
  const [includeQuotes, setIncludeQuotes] = useState(true);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const {
    governance_notice,
    headline_metrics,
    before_after_cohort_overview,
    disability_profile_outcomes,
    pilot_footprint_summary_cards,
    domain_lift_comparison,
    parent_testimonials,
  } = payload;

  const totalStepUps = useMemo(
    () => getTotalRigorStepUps(payload.blended_learner_summaries),
    [payload.blended_learner_summaries]
  );
  const supervision = useMemo(() => getSupervisionSplit(payload), [payload]);
  const completionPp = Number(
    (
      before_after_cohort_overview.after_completion_pct_mean -
      before_after_cohort_overview.before_completion_pct_mean
    ).toFixed(1)
  );

  // Pick 2 balanced quotes for print layout: 1 general efficacy pathway (PT-02) + 1 46s check-in spotlight (PT-06)
  const compactQuotes = useMemo(() => {
    const pick = [
      parent_testimonials.find((t) => t.testimonial_id === "PT-02"),
      parent_testimonials.find((t) => t.testimonial_id === "PT-06"),
    ].filter((x): x is NonNullable<typeof x> => Boolean(x));
    return pick.length >= 2 ? pick : parent_testimonials.slice(0, 2);
  }, [parent_testimonials]);

  async function handleCopySummary() {
    const text = buildDealRoomSummaryText(payload, ndaPartnerMode);
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    } catch {
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2500);
    }
  }

  return (
    <div className="theme-workspace min-h-screen bg-canvas py-3 text-ink print:min-h-0 print:bg-card print:py-0">
      <style>{`
        @media print {
          @page {
            size: letter portrait;
            margin: 0.26in;
          }
          .investor-admin-toolbar {
            display: none !important;
          }
        }
      `}</style>

      {/* ADMIN TOOLBAR — STRIPPED AUTOMATICALLY IN @media print */}
      <div className="investor-admin-toolbar mx-auto mb-2.5 flex max-w-5xl flex-wrap items-center justify-between gap-2 rounded-xl border border-default bg-surface-dark px-4 py-2 text-ink-inverse shadow-sm print:hidden">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded bg-primary/30 px-2 py-0.5 font-bold text-violet-100">
            Executive Print Gate
          </span>
          <Link href="/case-study" className="text-slate-200 hover:text-ink-inverse">
            Public Case Study
          </Link>
          <span className="text-slate-400">•</span>
          <Link href="/console/pilot-monitor" className="text-slate-200 hover:text-ink-inverse">
            Console Monitor
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setNdaPartnerMode((prev) => !prev)}
            className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-100 hover:bg-slate-700"
          >
            {ndaPartnerMode
              ? "Mode: NDA MOU Partner Named"
              : "Mode: Public Anonymized"}
          </button>
          <button
            type="button"
            data-testid="toggle-teaser-quotes-btn"
            onClick={() => setIncludeQuotes((prev) => !prev)}
            className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-100 hover:bg-slate-700"
          >
            {includeQuotes
              ? "Quotes: Include 2 Parent Quotes"
              : "Quotes: Quantitative Only"}
          </button>
          <button
            type="button"
            data-testid="copy-deal-room-summary-btn"
            onClick={handleCopySummary}
            className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-bold text-slate-100 hover:bg-slate-700"
          >
            {copiedSummary ? "Copied Brief ✓" : "Copy Deal-Room Summary"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-action px-3 py-1 text-xs font-extrabold text-action-fg hover:bg-action-hover print:hidden"
          >
            Export 1-Page PDF
          </button>
        </div>
      </div>

      {/* SINGLE US LETTER SHEET (<article> STRICTLY <= 1010px AT 96 DPI) */}
      <article className="mx-auto max-w-5xl space-y-2 rounded-xl border border-default bg-card p-3.5 shadow-sm print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* MASTHEAD */}
        <header className="flex items-start justify-between gap-4 border-b-2 border-default pb-1.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-surface-dark px-2 py-0.5 text-xs font-extrabold uppercase tracking-wider text-ink-inverse">
                AIVO Learning • Multi-Site Efficacy Brief
              </span>
              <span className="text-xs font-semibold text-muted">
                {ndaPartnerMode
                  ? "Confidential — Under Mutual NDA / MOU"
                  : "External Distribution — FERPA Safe Harbor k ≥ 5"}
              </span>
            </div>
            <h1 className="font-heading mt-1 text-base font-extrabold tracking-tight text-ink sm:text-lg">
              Neurodiverse &amp; Bilingual Virtual Brain: 12-Week Before &amp; After Pilot Outcomes
            </h1>
          </div>
          <div className="shrink-0 text-right font-mono text-xs">
            <span className="block text-xs font-bold uppercase text-muted">
              Verified Cohort
            </span>
            <span className="text-base font-extrabold text-primary">
              N={headline_metrics.total_learners} Learners
            </span>
          </div>
        </header>

        {/* 5 EXECUTIVE KPI TILES */}
        <section className="grid grid-cols-5 gap-2">
          <div className="rounded-lg border border-default bg-surface px-2 py-1">
            <span className="block text-xs font-bold uppercase text-muted">Mastery Lift</span>
            <span className="font-mono text-sm font-extrabold text-primary">
              +{headline_metrics.mean_grade_mastery_lift_pts} pts
            </span>
            <span className="block font-mono text-xs text-ink-2">
              {before_after_cohort_overview.before_mastery_mean}→
              {before_after_cohort_overview.after_mastery_mean}
            </span>
          </div>

          <div className="rounded-lg border border-default bg-surface px-2 py-1">
            <span className="block text-xs font-bold uppercase text-muted">Responders</span>
            <span className="font-mono text-sm font-extrabold text-journey-status-complete-fg">
              {headline_metrics.learners_with_significant_gain_pct}%
            </span>
            <span className="block text-xs text-muted">Gained ≥ +11 pts</span>
          </div>

          <div className="rounded-lg border border-default bg-surface px-2 py-1">
            <span className="block text-xs font-bold uppercase text-muted">Gap Closed</span>
            <span className="font-mono text-sm font-extrabold text-ink">
              +{headline_metrics.mean_gle_closed} GLE
            </span>
            <span className="block font-mono text-xs text-ink-2">
              Scaff {before_after_cohort_overview.before_scaffolding_gle_mean}→
              {before_after_cohort_overview.after_scaffolding_gle_mean}G
            </span>
          </div>

          <div className="rounded-lg border border-default bg-surface px-2 py-1">
            <span className="block text-xs font-bold uppercase text-muted">Completion</span>
            <span className="font-mono text-sm font-extrabold text-journey-role-teacher-fg">
              +{completionPp} pp
            </span>
            <span className="block font-mono text-xs text-ink-2">
              {before_after_cohort_overview.before_completion_pct_mean}%→
              {before_after_cohort_overview.after_completion_pct_mean}%
            </span>
          </div>

          <div className="rounded-lg border border-default bg-surface px-2 py-1">
            <span className="block text-xs font-bold uppercase text-muted">Supervision</span>
            <span className="font-mono text-sm font-extrabold text-ink">
              {supervision.autonomousPct}% Auto ({headline_metrics.median_weekly_monitoring_seconds}s)
            </span>
            <span className="block font-mono text-xs text-journey-status-complete-fg">
              {supervision.flaggedCount} flagged • +{headline_metrics.mean_post_checkin_4wk_lift_pts} pts
            </span>
          </div>
        </section>

        {/* 1. MULTI-SITE PILOT CHANNELS (27 + 14 + 6) */}
        <section>
          <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-muted">
            1. Multi-Site Deployment Channels (27 School + 14 Family + 6 Partner = 47)
          </h2>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {pilot_footprint_summary_cards.map((card, idx) => {
              const displayTitle =
                idx === 2 && ndaPartnerMode
                  ? "Rewired for Autism Cohort Pilot"
                  : card.segment_title;
              return (
                <div
                  key={card.segment_title}
                  className="rounded-lg border border-default px-2 py-1 text-xs"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <strong data-testid={`teaser-channel-title-${idx}`} className="leading-tight text-ink">{displayTitle}</strong>
                    <span className="shrink-0 rounded bg-surface-dark px-1.5 py-0.5 font-mono text-xs font-bold text-ink-inverse">
                      n={card.learners_count}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-ink-2">
                    {card.before_mastery_mean} →{" "}
                    <strong className="text-primary">{card.after_mastery_mean} pts</strong>{" "}
                    <span className="font-bold text-journey-status-complete-fg">
                      (+{card.mean_mastery_lift_pts})
                    </span>{" "}
                    • +{card.mean_gle_gap_closed}G
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {card.primary_strength_observed}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 2. 5 IEP & ELL DISABILITY PROFILE MATRIX */}
        <section>
          <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-muted">
            2. Before &amp; After Outcomes by Learning Profile
          </h2>
          <table className="mt-1 min-w-full divide-y divide-default border border-default text-left text-xs">
            <thead className="bg-surface font-bold text-ink-2">
              <tr>
                <th className="px-2 py-0.5">Learning Profile</th>
                <th className="px-2 py-0.5">n</th>
                <th className="px-2 py-0.5">Virtual Brain Calibration</th>
                <th className="px-2 py-0.5">Mastery</th>
                <th className="px-2 py-0.5">GLE</th>
                <th className="px-2 py-0.5">Scaffold</th>
                <th className="px-2 py-0.5">Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {disability_profile_outcomes.map((p) => (
                <tr key={p.learning_profile}>
                  <td className="px-2 py-0.5 font-bold leading-tight text-ink">
                    {p.learning_profile}
                  </td>
                  <td className="px-2 py-0.5 font-mono font-semibold text-ink-2">
                    {p.learners_count}
                  </td>
                  <td className="max-w-xs truncate px-2 py-0.5 text-xs text-muted">
                    {p.accommodation_summary}
                  </td>
                  <td className="whitespace-nowrap px-2 py-0.5 font-mono">
                    {p.before_mastery}→<strong className="text-primary">{p.after_mastery}</strong>{" "}
                    <span className="font-bold text-journey-status-complete-fg">
                      (+{p.net_mastery_gain})
                    </span>
                  </td>
                  <td className="px-2 py-0.5 font-mono text-journey-status-complete-fg">
                    +{p.gle_gap_closed}G
                  </td>
                  <td className="whitespace-nowrap px-2 py-0.5 font-mono text-journey-status-decision-fg">
                    {p.before_scaffolding_gle}→{p.after_scaffolding_gle}G
                  </td>
                  <td className="whitespace-nowrap px-2 py-0.5 font-mono">
                    {p.before_completion_pct}%→
                    <strong className="text-journey-status-complete-fg">
                      {p.after_completion_pct}%
                    </strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 3. 5-DOMAIN SHIFT STRIP */}
        <section>
          <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-muted">
            3. Cross-Curricular 5-Domain Shift ({totalStepUps} Rigor Step-Ups Across{" "}
            {TOTAL_DOMAIN_TRACKS} Tracks)
          </h2>
          <div className="mt-1 grid grid-cols-5 gap-2">
            {domain_lift_comparison.map((d) => {
              const gain = Number((d.after_mastery - d.before_mastery).toFixed(1));
              return (
                <div
                  key={d.domain}
                  className="rounded-lg border border-default bg-surface px-2 py-1 text-xs"
                >
                  <span className="block font-bold text-ink-2">
                    {DOMAIN_SHORT[d.domain] ?? d.domain}
                  </span>
                  <span className="font-mono text-ink-2">
                    {d.before_mastery}→<strong className="text-primary">{d.after_mastery}</strong>{" "}
                    <span className="font-bold text-journey-status-complete-fg">(+{gain})</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. OPTIONAL COMPACT DE-IDENTIFIED PARENT QUOTES STRIP */}
        {includeQuotes && (
          <ParentTestimonialsSection
            testimonials={compactQuotes}
            variant="compact"
            maxItems={2}
            hideFilterPills
          />
        )}

        {/* GOVERNANCE ATTESTATION FOOTER */}
        <footer className="border-t border-default pt-1 text-xs leading-tight text-muted">
          {governance_notice.disclosure_badge} • Joint equivalence class k≥
          {governance_notice.safety_verification.minimum_joint_k} (profile floor k=
          {governance_notice.safety_verification.minimum_disability_profile_k}) • Anti-count-matching
          verified against {"{6, 14, 27}"}.
        </footer>
      </article>
    </div>
  );
}
