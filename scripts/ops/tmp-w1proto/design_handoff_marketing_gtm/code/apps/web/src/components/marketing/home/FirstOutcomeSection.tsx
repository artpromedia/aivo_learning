import * as React from "react";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { SyntheticBadge, NotYetMeasured } from "../primitives/StatusChip";

/**
 * Homepage section 3 — the first unmistakable outcome.
 *
 * The GTM plan fixes this sequence: build the profile, get the first
 * recommendation, begin the first session, complete three sessions, see the
 * first parent summary. It is deliberately the FIRST WEEK, not a feature tour —
 * families convert on "this will work for my child by Friday", not on breadth.
 *
 * Every preview here is synthetic and labelled. Replace card-by-card with real
 * product captures as they are approved; keep the badge until the capture is
 * real, and never mix a real capture and synthetic data in one card.
 */

const STEPS = ["profile", "recommendation", "session", "threeSessions", "summary"] as const;

export async function FirstOutcomeSection() {
  const t = await getTranslations("marketing.home.firstOutcome");

  return (
    <section id="first-journey" className="@container bg-surface">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-9 max-w-[680px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
          <p className="mt-2.5 font-body text-base leading-relaxed text-muted">{t("body")}</p>
        </div>

        <ol className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5">
          {STEPS.map((step, i) => (
            <li key={step} className="relative rounded-2xl border border-subtle bg-card p-4">
              <SyntheticBadge compact />
              <span className="grid size-[26px] place-items-center rounded-pill bg-primary font-body text-[13px] font-extrabold text-ink-inverse">
                {i + 1}
              </span>
              <h3 className="mt-2.5 font-body text-sm font-extrabold text-ink">{t(`steps.${step}.title`)}</h3>

              {/* Per-step preview. Small, honest, and specific — a generic icon
                  here would make the whole sequence feel like stock content. */}
              <div className="my-2">
                {step === "profile" ? (
                  <ul className="flex flex-wrap gap-1">
                    {(["audio", "shortSessions", "fractions"] as const).map((tag) => (
                      <li
                        key={tag}
                        className="rounded-pill bg-violet-50 px-2 py-0.5 font-body text-[10px] font-bold text-primary-dark"
                      >
                        {t(`steps.profile.tags.${tag}`)}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {step === "recommendation" ? (
                  <div className="flex items-center gap-2 rounded-xl bg-violet-50 p-2.5">
                    <Image src="/assets/tutors/nova.png" alt="" width={28} height={28} className="size-7 rounded-lg" />
                    <span className="font-body text-[11px] font-bold text-ink-2">
                      {t("steps.recommendation.preview")}
                    </span>
                  </div>
                ) : null}

                {step === "session" ? (
                  <div className="flex items-start gap-2">
                    <Image
                      src="/assets/tutors/nova.png"
                      alt="Nova"
                      width={28}
                      height={28}
                      className="size-7 rounded-pill"
                    />
                    <p className="rounded-e-xl rounded-es-xl bg-surface p-2.5 font-body text-[11px] leading-snug text-ink-2">
                      {t("steps.session.quote")}
                    </p>
                  </div>
                ) : null}

                {step === "threeSessions" ? (
                  <ul className="flex flex-col gap-1.5">
                    {(["mon", "tue", "thu"] as const).map((day) => (
                      <li key={day} className="flex items-center gap-1.5 font-body text-[11px] font-bold text-ink-2">
                        <span className="grid size-4 place-items-center rounded-pill bg-emerald-100 text-[10px] text-emerald-700">
                          ✓
                        </span>
                        {t(`steps.threeSessions.${day}`)}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {step === "summary" ? (
                  <div className="flex flex-col gap-1.5">
                    <div>
                      <p className="font-body text-[10px] font-extrabold text-muted">
                        {t("steps.summary.engagement")}
                      </p>
                      <div className="mt-1 h-1.5 rounded-pill bg-slate-100">
                        <div className="h-1.5 w-[78%] rounded-pill bg-primary" />
                      </div>
                    </div>
                    <div>
                      <p className="font-body text-[10px] font-extrabold text-muted">{t("steps.summary.solo")}</p>
                      <div className="mt-1 h-1.5 rounded-pill bg-slate-100">
                        <div className="h-1.5 w-[46%] rounded-pill bg-secondary" />
                      </div>
                    </div>
                    {/* A measure that does not exist yet says so. Never a 0% bar. */}
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <p className="font-body text-[10px] font-extrabold text-muted">{t("steps.summary.writing")}</p>
                      <NotYetMeasured />
                    </div>
                  </div>
                ) : null}
              </div>

              <p className="font-body text-xs leading-relaxed text-muted">{t(`steps.${step}.body`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
