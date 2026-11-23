import * as React from "react";
import Link from "next/link";
import type { PublicFamilyExperiencesProjection } from "@aivo/case-study-kit/publicProjection";
import { appHostUrl } from "@/lib/marketing-links";
import { Cta } from "@/components/marketing/primitives/Cta";
import { Eyebrow } from "@/components/marketing/primitives/Editorial";
import { ModeledProgressCharts } from "./ModeledProgressCharts";

/**
 * Shared public Family Experiences view for `/testimonials` and `/case-study`.
 *
 * Receives ONLY the strict allowlisted `PublicFamilyExperiencesProjection`
 * (zero learner IDs, zero consent hashes, zero diagnostic profile joins,
 * zero NDA partner names, zero links to internal `/investor-teaser` or
 * `/console/pilot-monitor` tools).
 */
export function FamilyExperiencesView({
  projection,
}: {
  projection: PublicFamilyExperiencesProjection;
}) {
  return (
    <div data-testid="family-experiences-page" data-projection-version={projection.version}>
      {/* Hero */}
      <section className="border-b border-subtle bg-card">
        <div className="mx-auto max-w-marketing-home px-6 py-section-y">
          <Eyebrow>{projection.testimonialSourceLabel}</Eyebrow>
          <h1 className="mt-4 max-w-[26ch] font-heading text-hero-h1 font-bold text-ink">
            {projection.heading}
          </h1>
          <p className="mt-4 max-w-[66ch] font-body text-hero-body text-pretty text-muted-strong">
            {projection.intro}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Cta href={appHostUrl("/signup")} external variant="primary">
              Start my child&apos;s free assessment
            </Cta>
            <Cta href="/pricing" variant="secondary">
              Compare family plans
            </Cta>
          </div>
        </div>
      </section>

      {/* De-identified pilot parent testimonials (or clean fallback when all are withdrawn) */}
      <section aria-labelledby="pilot-testimonials-heading" className="bg-surface">
        <div className="mx-auto max-w-marketing-home px-6 py-section-y">
          <div className="max-w-[70ch]">
            <h2
              id="pilot-testimonials-heading"
              className="font-heading text-section-h2 font-bold text-ink"
            >
              What parents shared during the Aivo pilot
            </h2>
            <p className="mt-2 font-body text-sm leading-relaxed text-muted-strong">
              Every quote below comes from a parent who took part in the Aivo pilot. Names, schools, grade levels, and other identifying details are removed to protect children&apos;s privacy. Individual experiences vary.
            </p>
          </div>

          {projection.fallbackToReportingExample ? (
            <div
              data-testid="testimonials-empty-fallback"
              className="mt-8 rounded-2xl border border-subtle bg-card p-6"
            >
              <p className="font-body text-sm leading-relaxed text-ink-2">
                Parent testimonials are currently being updated. Below you can review our modeled reporting example to see how Aivo summarizes independent work and assisted practice for families.
              </p>
            </div>
          ) : (
            <div
              data-testid="public-testimonials-grid"
              className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
            >
              {projection.testimonials.map((item) => (
                <article
                  key={item.id}
                  data-testid={`public-testimonial-${item.id}`}
                  className="flex flex-col justify-between rounded-2xl border border-subtle bg-card p-6 shadow-sm"
                >
                  <div>
                    <span className="inline-block rounded-full border border-subtle bg-surface px-3 py-1 font-body text-xs font-bold text-ink">
                      {item.theme}
                    </span>
                    <blockquote className="mt-4 font-body text-sm leading-relaxed text-ink-2">
                      &ldquo;{item.quote}&rdquo;
                    </blockquote>
                  </div>

                  <footer className="mt-5 border-t border-subtle pt-3">
                    <p className="font-body text-xs font-bold text-ink">
                      — {item.attribution}
                    </p>
                    {item.materialConnectionDisclosure ? (
                      <p className="mt-1 font-body text-xs text-muted">
                        {item.materialConnectionDisclosure}
                      </p>
                    ) : null}
                  </footer>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Modeled reporting example (clearly separated from real pilot parent testimonials) */}
      <section aria-labelledby="modeled-reporting-heading" className="border-t border-subtle bg-card">
        <div className="mx-auto max-w-marketing-home px-6 py-section-y">
          <div className="max-w-[74ch]">
            <Eyebrow>Modeled reporting illustration</Eyebrow>
            <h2
              id="modeled-reporting-heading"
              className="mt-3 font-heading text-section-h2 font-bold text-ink"
            >
              {projection.reportingExample.heading}
            </h2>
            <div
              data-testid="modeled-reporting-disclosure"
              className="mt-4 rounded-xl border border-subtle bg-surface px-4 py-3 font-body text-sm font-medium leading-relaxed text-ink-2"
            >
              {projection.reportingExample.disclosure}
            </div>
          </div>

          <ModeledProgressCharts example={projection.reportingExample} />

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-subtle bg-surface px-6 py-5">
            <div className="max-w-[62ch]">
              <h3 className="font-heading text-lg font-bold text-ink">
                Ready to see how Aivo fits your child&apos;s week?
              </h3>
              <p className="mt-1 font-body text-sm text-muted-strong">
                Start with a free assessment with no card required, or review Aivo Pro and Aivo Premium side by side.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/pricing"
                className="inline-flex min-h-11 items-center rounded-xl border border-default bg-card px-4 py-2.5 font-body text-sm font-bold text-ink transition hover:bg-surface-hover"
              >
                Compare plans
              </Link>
              <Cta href={appHostUrl("/signup")} external variant="primary">
                Start free
              </Cta>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
