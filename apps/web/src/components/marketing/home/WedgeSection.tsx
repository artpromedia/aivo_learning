import * as React from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { catalogFacts, getMarketingPricing } from "@/lib/marketing/pricing";
import { flag } from "@/lib/marketing/flags";

/**
 * Homepage section 5 — start with the wedge, expand into the platform.
 *
 * The whole point of this section is UNEQUAL hierarchy. The eight commercial
 * pieces are not peers: personalized daily support (Learner Profile + Tutors) is
 * the entry wedge and gets the large glass card; Teams, Insights and IEP Support
 * are the expansion tier; Focus and Pad are explicitly subordinate and
 * readiness-gated. Rendering all eight as an equal grid would undo the
 * positioning the rest of the page builds.
 *
 * The tutor count comes from the catalog (`catalogFacts.totalTutors`), never a
 * literal — and it appears here, in the expansion story, rather than in the hero.
 */

const EXPANSION = ["teams", "insights", "iep"] as const;
const TUTOR_FACES = ["nova", "sage", "spark", "echo", "harmony"] as const;

export async function WedgeSection() {
  const t = await getTranslations("marketing.home.wedge");
  const facts = catalogFacts(getMarketingPricing(["free", "pro", "premium"]));
  const focusReady = flag("focus.readiness");
  const padReadiness = flag("pad.readiness");

  return (
    <section className="@container relative overflow-hidden bg-platform-deep">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-[100px] -end-20 size-[420px] rounded-full bg-hero-glow-violet-light blur-[60px]"
      />
      <div className="relative mx-auto max-w-marketing-home px-6 py-section-y">
        <div className="mb-8 max-w-[680px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary-light">
            {t("eyebrow")}
          </p>
          <h2 className="mt-2.5 font-heading text-section-h2 font-bold text-ink-inverse">{t("title")}</h2>
          <p className="mt-2.5 font-body text-base leading-relaxed text-glass-fg-muted">{t("body")}</p>
        </div>

        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-stretch gap-[18px]">
          {/* The wedge — visually dominant by design */}
          <div className="rounded-card border border-glass bg-glass p-[26px] backdrop-blur-sm">
            <span className="rounded-pill bg-accent px-2.5 py-1 font-body text-[10px] font-extrabold uppercase tracking-[0.1em] text-hero">
              {t("wedgeBadge")}
            </span>
            <h3 className="mt-3.5 font-heading text-[22px] font-semibold text-ink-inverse">{t("wedgeTitle")}</h3>
            <p className="mt-2 font-body text-sm leading-relaxed text-glass-fg">{t("wedgeBody")}</p>

            <div className="mt-4 flex items-center">
              {TUTOR_FACES.map((slug, i) => (
                <Image
                  key={slug}
                  src={`/assets/tutors/${slug}.png`}
                  alt=""
                  width={34}
                  height={34}
                  className={`size-[34px] rounded-pill border-2 border-platform-deep ${i > 0 ? "-ms-3" : ""}`}
                />
              ))}
              {facts.totalTutors ? (
                <span className="ms-2 font-body text-xs font-extrabold text-glass-fg">
                  {t("moreSpecialists", { count: facts.totalTutors - TUTOR_FACES.length })}
                </span>
              ) : null}
            </div>
          </div>

          {/* Expansion tier + subordinate pieces */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
            {EXPANSION.map((key) => (
              <div key={key} className="rounded-2xl border border-glass-weak bg-glass-weak p-4">
                <h4 className="font-body text-sm font-extrabold text-ink-inverse">{t(`expansion.${key}.title`)}</h4>
                <p className="mt-1 font-body text-xs leading-relaxed text-glass-fg-muted">
                  {t(`expansion.${key}.body`)}
                </p>
              </div>
            ))}

            {/* Focus: optional and readiness-gated, always described as such. */}
            <div className="rounded-2xl border border-dashed border-glass-faint bg-glass-faint p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="font-body text-[13px] font-extrabold text-glass-fg">{t("focus.title")}</h4>
                <span className="rounded-pill border border-amber-200/40 px-1.5 py-px font-body text-[9px] font-extrabold text-amber-200">
                  {t(focusReady ? "focus.available" : "focus.gated")}
                </span>
              </div>
              <p className="mt-1.5 font-body text-xs leading-relaxed text-glass-fg-faint">{t("focus.body")}</p>
            </div>

            {/* Pad: an amplifier, never the acquisition device. Status, not a date. */}
            <div className="rounded-2xl border border-dashed border-glass-faint bg-glass-faint p-4">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="font-body text-[13px] font-extrabold text-glass-fg">{t("pad.title")}</h4>
                <span className="rounded-pill border border-cyan-200/40 px-1.5 py-px font-body text-[9px] font-extrabold text-cyan-200">
                  {t(`pad.status.${padReadiness}`)}
                </span>
              </div>
              <p className="mt-1.5 font-body text-xs leading-relaxed text-glass-fg-faint">{t("pad.body")}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
