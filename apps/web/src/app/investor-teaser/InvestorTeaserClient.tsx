"use client";

import React, { useState } from "react";
import Link from "next/link";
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

  const {
    governance_notice,
    headline_metrics,
    before_after_cohort_overview,
    disability_profile_outcomes,
    pilot_footprint_summary_cards,
    domain_lift_comparison,
  } = payload;

  return (
    <div className="min-h-screen bg-surface-hover py-4 text-ink print:min-h-0 print:bg-card print:py-0">
      <style>{`
        @media print {
          @page {
            size: letter portrait;
            margin: 0.3in;
          }
          .investor-admin-toolbar {
            display: none !important;
          }
        }
      `}</style>

      {/* ADMIN TOOLBAR — STRIPPED AUTOMATICALLY IN @media print */}
      <div className="investor-admin-toolbar mx-auto mb-3 flex max-w-5xl flex-wrap items-center justify-between gap-3 rounded-xl border border-default bg-surface-dark px-4 py-2.5 text-ink-inverse shadow-sm print:hidden">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded bg-primary/25 px-2 py-0.5 font-bold text-violet-200">
            Executive Print Gate
          </span>
          <Link href="/case-study" className="text-slate-300 hover:text-ink-inverse">
            Public Case Study
          </Link>
          <span className="text-muted">•</span>
          <Link href="/console/pilot-monitor" className="text-slate-300 hover:text-ink-inverse">
            Console Monitor
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNdaPartnerMode((prev) => !prev)}
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 hover:bg-slate-700"
          >
            {ndaPartnerMode
              ? "Mode: NDA MOU Partner Named"
              : "Mode: Public Anonymized"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-action px-3.5 py-1.5 text-xs font-extrabold text-action-fg hover:bg-action-hover print:hidden"
          >
            Export 1-Page PDF
          </button>
        </div>
      </div>

      {/* SINGLE US LETTER SHEET (<article> BOUNDING BOX <= 1010px) */}
      <article className="mx-auto max-w-5xl rounded-xl border border-default bg-card p-4 shadow-sm print:rounded-none print:border-0 print:p-1.5 print:shadow-none">
        {/* MASTHEAD */}
        <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-2">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-violet-950 px-2 py-0.5 text-xs font-extrabold uppercase tracking-wider text-ink-inverse">
                AIVO Learning • Multi-Site Efficacy Brief
              </span>
              <span className="text-xs font-semibold text-muted">
                {ndaPartnerMode
                  ? "Confidential — Under Mutual NDA / MOU"
                  : "External Distribution — FERPA Safe Harbor k ≥ 5"}
              </span>
            </div>
            <h1 className="font-heading mt-1 text-lg font-extrabold tracking-tight text-ink">
              Neurodiverse &amp; Bilingual Virtual Brain: 12-Week Before &amp; After Pilot Outcomes
            </h1>
          </div>
          <div className="text-right font-mono text-xs">
            <span className="block text-xs font-bold uppercase text-muted">
              Verified Cohort
            </span>
            <span className="text-base font-extrabold text-primary">
              N={headline_metrics.total_learners} Learners
            </span>
          </div>
        </header>

        {/* 4 EXECUTIVE KPI TILES */}
        <section className="mt-2 grid grid-cols-4 gap-2">
          <div className="rounded-lg border border-default bg-surface px-2.5 py-1.5">
            <span className="block text-xs font-bold uppercase text-muted">
              Unassisted Mastery Lift
            </span>
            <span className="font-mono text-base font-extrabold text-primary">
              +{headline_metrics.mean_grade_mastery_lift_pts} pts
            </span>
            <span className="block font-mono text-xs text-muted">
              {before_after_cohort_overview.before_mastery_mean} →{" "}
              {before_after_cohort_overview.after_mastery_mean} pts
            </span>
          </div>

          <div className="rounded-lg border border-default bg-surface px-2.5 py-1.5">
            <span className="block text-xs font-bold uppercase text-muted">
              Significant Responders
            </span>
            <span className="font-mono text-base font-extrabold text-journey-status-complete-fg">
              {headline_metrics.learners_with_significant_gain_pct}%
            </span>
            <span className="block text-xs text-muted">
              Gained ≥ +11.0 mastery pts
            </span>
          </div>

          <div className="rounded-lg border border-default bg-surface px-2.5 py-1.5">
            <span className="block text-xs font-bold uppercase text-muted">
              Grade Deficit Closed
            </span>
            <span className="font-mono text-base font-extrabold text-ink">
              +{headline_metrics.mean_gle_closed} GLE
            </span>
            <span className="block font-mono text-xs text-journey-status-decision-fg">
              Scaffold {before_after_cohort_overview.before_scaffolding_gle_mean}G →{" "}
              {before_after_cohort_overview.after_scaffolding_gle_mean}G
            </span>
          </div>

          <div className="rounded-lg border border-default bg-surface px-2.5 py-1.5">
            <span className="block text-xs font-bold uppercase text-muted">
              Adult Monitoring Burden
            </span>
            <span className="font-mono text-base font-extrabold text-ink">
              {headline_metrics.median_weekly_monitoring_seconds}s / wk
            </span>
            <span className="block font-mono text-xs text-journey-status-complete-fg">
              +{headline_metrics.mean_post_checkin_4wk_lift_pts} pts post-check-in
            </span>
          </div>
        </section>

        {/* 3 MULTI-SITE PILOT CHANNELS (27 + 14 + 6) */}
        <section className="mt-2">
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
                  className="rounded-lg border border-default px-2.5 py-1.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <strong className="leading-tight text-ink">{displayTitle}</strong>
                    <span className="shrink-0 rounded bg-surface-dark px-1.5 py-0.5 font-mono text-xs font-bold text-ink-inverse">
                      n={card.learners_count}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-ink-2">
                    {card.before_mastery_mean} →{" "}
                    <strong className="text-primary">{card.after_mastery_mean} pts</strong>{" "}
                    <span className="font-bold text-journey-status-complete-fg">
                      (+{card.mean_mastery_lift_pts})
                    </span>{" "}
                    • {card.mean_gle_gap_closed}G
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs leading-tight text-muted">
                    {card.primary_strength_observed}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5 IEP & ELL DISABILITY ARCHITECTURE MATRIX */}
        <section className="mt-2">
          <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-muted">
            2. Before &amp; After Outcomes by IEP Disability &amp; Bilingual Profile
          </h2>
          <table className="mt-1 min-w-full divide-y divide-default border border-default text-left text-xs">
            <thead className="bg-surface font-bold text-ink-2">
              <tr>
                <th className="px-2 py-1">IEP / ELL Profile</th>
                <th className="px-2 py-1">n</th>
                <th className="px-2 py-1">Virtual Brain Calibration</th>
                <th className="px-2 py-1">Mastery (Wk1→Wk12)</th>
                <th className="px-2 py-1">GLE Closed</th>
                <th className="px-2 py-1">Scaffold Fade</th>
                <th className="px-2 py-1">Completion</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {disability_profile_outcomes.map((p) => (
                <tr key={p.learning_profile}>
                  <td className="px-2 py-1 font-bold leading-tight text-ink">
                    {p.learning_profile}
                  </td>
                  <td className="px-2 py-1 font-mono font-semibold text-ink-2">
                    {p.learners_count}
                  </td>
                  <td className="px-2 py-1 text-xs leading-tight text-muted">
                    {p.accommodation_summary}
                  </td>
                  <td className="px-2 py-1 font-mono whitespace-nowrap">
                    {p.before_mastery} →{" "}
                    <strong className="text-primary">{p.after_mastery}</strong>{" "}
                    <span className="font-bold text-journey-status-complete-fg">(+{p.net_mastery_gain})</span>
                  </td>
                  <td className="px-2 py-1 font-mono text-journey-status-complete-fg">
                    +{p.gle_gap_closed}G
                  </td>
                  <td className="px-2 py-1 font-mono whitespace-nowrap text-journey-status-decision-fg">
                    {p.before_scaffolding_gle}G → {p.after_scaffolding_gle}G
                  </td>
                  <td className="px-2 py-1 font-mono whitespace-nowrap">
                    {p.before_completion_pct}% →{" "}
                    <strong className="text-journey-status-complete-fg">{p.after_completion_pct}%</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 5-DOMAIN SHIFT STRIP */}
        <section className="mt-2">
          <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-muted">
            3. Cross-Curricular 5-Domain Unassisted Mastery Shift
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
                    {d.before_mastery} → <strong className="text-primary">{d.after_mastery}</strong>{" "}
                    <span className="font-bold text-journey-status-complete-fg">(+{gain})</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* GOVERNANCE ATTESTATION FOOTER */}
        <footer className="mt-2 border-t border-default pt-1.5 text-xs leading-tight text-muted">
          {governance_notice.disclosure_badge} • Minimum joint equivalence class k=
          {governance_notice.safety_verification.minimum_joint_k} (profile floor k=
          {governance_notice.safety_verification.minimum_disability_profile_k}) • Anti-count-matching
          verified against {"{6, 14, 27}"}.
        </footer>
      </article>
    </div>
  );
}
