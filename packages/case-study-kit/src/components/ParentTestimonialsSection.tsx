"use client";

import React from "react";
import {
  formatTestimonialAttribution,
  getTestimonialProvenanceState,
  getTestimonialsForProfile,
} from "../selectors";
import type {
  DisabilityProfileOutcome,
  ParentTestimonial,
} from "../types";

export interface ParentTestimonialsSectionProps {
  testimonials: ParentTestimonial[];
  activeProfile?: string;
  onSelectProfile?: (profile: string) => void;
  profileOutcome?: DisabilityProfileOutcome;
  profileList?: string[];
  variant?: "full" | "compact";
  maxItems?: number;
  hideFilterPills?: boolean;
}

export function ParentTestimonialsSection({
  testimonials,
  activeProfile = "ALL",
  onSelectProfile,
  profileOutcome,
  profileList,
  variant = "full",
  maxItems,
  hideFilterPills = false,
}: ParentTestimonialsSectionProps) {
  const provenance = getTestimonialProvenanceState(testimonials);
  const filtered = getTestimonialsForProfile(testimonials, activeProfile);
  const visible =
    typeof maxItems === "number" ? filtered.slice(0, maxItems) : filtered;

  const availableProfiles =
    profileList ??
    Array.from(new Set(testimonials.map((t) => t.learning_profile)));

  if (variant === "compact") {
    const compactItems = visible.slice(0, maxItems ?? 2);
    return (
      <section
        aria-label="De-identified Parent Feedback Highlights"
        data-testid="parent-testimonials-compact"
        className="rounded-lg border border-default bg-surface px-2.5 py-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-ink">
              4. De-Identified Parent Feedback ({provenance.isAllVerifiedConsent ? "Guardian Consent Verified" : "Pilot Check-In Themes Preview"})
            </h2>
          </div>
          <span className="text-xs text-muted">
            {provenance.isAllVerifiedConsent
              ? "PII redacted • Written consent on file"
              : "Synthesized check-in themes • Signed verbatim releases in NDA data room"}
          </span>
        </div>

        <div className="mt-1 grid grid-cols-2 gap-2">
          {compactItems.map((item) => (
            <div
              key={item.testimonial_id}
              className="rounded border border-subtle bg-card px-2 py-1 text-xs"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold text-journey-role-teacher-fg">
                  {item.outcome_theme}
                </span>
                <span className="font-mono text-xs text-muted">
                  {item.before_snapshot.split(" ").slice(0, 3).join(" ")} →{" "}
                  <strong className="text-journey-status-complete-fg">
                    {item.after_snapshot.split(" ").slice(0, 3).join(" ")}
                  </strong>
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs leading-tight text-ink-2">
                &ldquo;{item.redacted_quote}&rdquo;
              </p>
              <p className="mt-0.5 truncate text-xs font-semibold text-primary-dark">
                — {formatTestimonialAttribution(item)}
              </p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Voices from Home: De-Identified Parent Testimonials"
      data-testid="parent-testimonials-section"
      className="rounded-2xl border border-default bg-card p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-journey-role-teacher-bg px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-journey-role-teacher-fg">
              Voices from Home • Pathway Unlinked
            </span>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                provenance.isAllVerifiedConsent
                  ? "border-journey-status-complete-border bg-journey-status-complete-bg text-journey-status-complete-fg"
                  : "border-journey-status-decision-border bg-journey-status-decision-bg text-journey-status-decision-fg"
              }`}
            >
              {provenance.badgeLabel}
            </span>
          </div>
          <h2 className="font-heading mt-2 text-base font-extrabold text-ink sm:text-lg">
            De-Identified Parent Perspectives Across Neurodiverse &amp; Bilingual Pathways
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Zero foreign-key link to learner twins, geography, or partner clinics (FERPA, COPPA, FTC 16 CFR Part 255 &amp; Qatar PDPPL compliant).
          </p>
        </div>
      </div>

      {/* FTC & CONSENT PROVENANCE DISCLOSURE BANNER */}
      <div
        data-testid="testimonial-provenance-banner"
        className={`mt-4 rounded-xl border px-4 py-2.5 text-xs font-medium ${
          provenance.isAllVerifiedConsent
            ? "border-journey-status-complete-border bg-journey-status-complete-bg/60 text-journey-status-complete-fg"
            : "border-journey-status-decision-border bg-journey-status-decision-bg/70 text-journey-status-decision-fg"
        }`}
      >
        {provenance.bannerText}
      </div>

      {/* SYNCHRONIZED PROFILE FILTER PILLS */}
      {!hideFilterPills && onSelectProfile && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onSelectProfile("ALL")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              activeProfile === "ALL"
                ? "bg-action text-action-fg"
                : "border border-default bg-surface text-ink-2 hover:bg-surface-hover"
            }`}
          >
            All Pathways ({testimonials.length})
          </button>
          {availableProfiles.map((prof) => (
            <button
              key={prof}
              type="button"
              onClick={() => onSelectProfile(prof)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeProfile === prof
                  ? "bg-action text-action-fg"
                  : "border border-default bg-surface text-ink-2 hover:bg-surface-hover"
              }`}
            >
              {prof}
            </button>
          ))}
        </div>
      )}

      {/* SYNCHRONIZED QUANTITATIVE + QUALITATIVE CALLOUT WHEN A PROFILE IS SELECTED */}
      {activeProfile !== "ALL" && profileOutcome && (
        <div
          data-testid="synchronized-profile-callout"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-brand-wash/70 px-4 py-3 text-xs"
        >
          <div>
            <span className="font-bold uppercase tracking-wider text-primary-dark">
              Synchronized Pathway Telemetry • {profileOutcome.learning_profile}
            </span>
            <p className="mt-0.5 text-ink-2">{profileOutcome.accommodation_summary}</p>
          </div>
          <div className="flex flex-wrap gap-4 font-mono">
            <span>
              Mastery:{" "}
              <strong className="text-primary">
                {profileOutcome.before_mastery} → {profileOutcome.after_mastery} pts
              </strong>{" "}
              <span className="font-bold text-journey-status-complete-fg">
                (+{profileOutcome.net_mastery_gain})
              </span>
            </span>
            <span>
              Completion:{" "}
              <strong className="text-journey-status-complete-fg">
                {profileOutcome.before_completion_pct}% → {profileOutcome.after_completion_pct}%
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* TESTIMONIAL CARDS GRID */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((item) => (
          <article
            key={item.testimonial_id}
            data-testid={`testimonial-card-${item.testimonial_id}`}
            className="flex flex-col justify-between rounded-xl border border-default bg-surface p-4"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full border border-journey-role-teacher-border bg-journey-role-teacher-bg px-2.5 py-0.5 text-xs font-bold text-journey-role-teacher-fg">
                  {item.outcome_theme}
                </span>
                <span className="font-mono text-xs text-muted">
                  {item.testimonial_id} • {item.developmental_band_label}
                </span>
              </div>

              {/* BEFORE -> AFTER QUALITATIVE SHIFT PILLS */}
              <div className="mt-3 space-y-1.5 rounded-lg border border-default bg-card p-2.5 text-xs">
                <div className="flex items-start gap-2">
                  <span className="shrink-0 rounded bg-surface-hover px-1.5 py-0.5 font-mono text-xs font-bold uppercase text-muted-strong">
                    Before
                  </span>
                  <span className="text-ink-2">{item.before_snapshot}</span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="shrink-0 rounded bg-journey-status-complete-bg px-1.5 py-0.5 font-mono text-xs font-bold uppercase text-journey-status-complete-fg">
                    After
                  </span>
                  <span className="font-semibold text-ink">{item.after_snapshot}</span>
                </div>
              </div>

              <blockquote className="mt-3 text-xs leading-relaxed text-ink-2">
                &ldquo;{item.redacted_quote}&rdquo;
              </blockquote>
            </div>

            <footer className="mt-4 border-t border-default pt-2.5 text-xs">
              <p className="font-bold text-primary-dark">
                {formatTestimonialAttribution(item)}
              </p>
              <div className="mt-1 flex items-center justify-between text-xs text-muted">
                <span>
                  {item.verification_status === "COMPOSITE_PILOT_FEEDBACK_PREVIEW"
                    ? "Pilot Check-In Theme Preview"
                    : "Guardian Consent Verified"}
                </span>
                <span className="font-mono">{item.consent_record_hash}</span>
              </div>
            </footer>
          </article>
        ))}
      </div>
    </section>
  );
}
