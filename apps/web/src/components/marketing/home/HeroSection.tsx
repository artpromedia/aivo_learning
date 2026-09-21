import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { AssessmentCta } from "../AssessmentCta";
import { SyntheticBadge } from "../primitives/StatusChip";
import { appHostUrl } from "@/lib/marketing-links";

/**
 * Band 1 of 7 — hero (D01 §1 "Homepage").
 *
 * Fixed by the GTM plan, not by taste:
 *  - the eyebrow states the CATEGORY (neurodiverse-first adaptive learning and
 *    learner support), because "AI tutor" is a functional descriptor only
 *  - the H1 is the positioning line, verbatim, and it is the page's only h1
 *  - Aivo Pad does not appear here, and we do not lead with "14 AI tutors"
 *
 * D01 hierarchy: ONE parent benefit and ONE primary action ("Start my child's
 * free assessment", instrumented as family_signup_started{from:homepage_hero}
 * and pointing at the same app-host /signup every other CTA uses), with the
 * honesty line directly under it. The first-journey tour is a tertiary text
 * link. Schools and partners get their own routes as visibly subordinate
 * inline text links — they never compete equally with the parent action in
 * the hero, and they never point at parent signup.
 *
 * `@container` is required: the type scale is container-relative (cqw), so the
 * H1 shrinks with the content column rather than the viewport — correct at 400%
 * zoom and inside the padded 1200px container alike.
 */
export async function HeroSection() {
  const t = await getTranslations("marketing.home.hero");
  const tc = await getTranslations("marketing.cta");

  return (
    <section data-testid="home-band-hero" className="@container relative overflow-hidden bg-hero">
      {/* Glow field. Positioned with logical inset so it mirrors under RTL. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-[120px] -start-20 size-[480px] rounded-full bg-hero-glow-violet blur-[70px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-[140px] -end-[60px] size-[460px] rounded-full bg-hero-glow-cyan blur-[70px]"
      />

      {/* min(300px,100%): a fixed 300px floor overflows the 272px content box at 320px (WCAG 1.4.10). */}
      <div className="relative mx-auto grid max-w-marketing-home grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-center gap-[clamp(28px,4cqw,56px)] px-6 py-hero-y">
        <div className="max-w-[640px]">
          <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary-light">
            {t("eyebrow")}
          </p>
          <h1 className="mt-4 font-heading text-hero-h1 font-bold text-ink-inverse">{t("headline")}</h1>
          <p className="mt-4 max-w-[56ch] font-body text-hero-body text-pretty text-glass-fg">{t("body")}</p>

          {/* ONE primary action; the tour is a tertiary text link beside it. */}
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            <AssessmentCta href={appHostUrl("/signup")} from="homepage_hero" surface="dark">
              {tc("startMyChildFreeAssessment")}
            </AssessmentCta>
            <Cta href="/platform/tour" variant="tertiary" surface="dark">
              {tc("seeFirstJourney")}
            </Cta>
          </div>

          {/* M01: the free offer and its boundary, directly under the action. */}
          <p className="mt-4 font-body text-[13.5px] font-bold text-glass-fg-muted">{t("offerDetails")}</p>
          <p className="mt-1.5 font-body text-[13.5px] font-bold text-glass-fg-muted">{t("scopeLine")}</p>

          {/* Separate routes for schools and partners: subordinate inline text
              links (WCAG 2.5.8 inline exception), never the parent signup. */}
          <p className="mt-5 font-body text-[13px] font-bold text-glass-fg-muted">
            <Link
              href="/institutions/schools-districts"
              className="underline decoration-glass-fg-muted/60 underline-offset-4 transition hover:text-ink-inverse"
            >
              {t("forSchools")}
            </Link>
            <span aria-hidden="true" className="mx-2.5">
              ·
            </span>
            <Link
              href="/partners/foundations"
              className="underline decoration-glass-fg-muted/60 underline-offset-4 transition hover:text-ink-inverse"
            >
              {t("forPartners")}
            </Link>
          </p>
        </div>

        {/* First-value proof card. Synthetic until product captures are approved;
            the badge is mandatory, not decorative. */}
        <div className="flex justify-center">
          <div className="relative w-full max-w-[380px] rounded-card border border-subtle bg-card p-5 shadow-2xl">
            <SyntheticBadge />
            <div className="flex items-center gap-2.5">
              <Image
                src="/assets/avatar-maya.png"
                alt=""
                width={38}
                height={38}
                className="size-[38px] rounded-pill object-cover"
              />
              <div>
                <p className="font-heading text-[15px] font-semibold text-ink">{t("card.title")}</p>
                <p className="font-body text-xs font-semibold text-muted">{t("card.subtitle")}</p>
              </div>
            </div>

            <div className="mt-3.5 flex items-center gap-3 rounded-xl border border-violet-100 bg-violet-50 p-3.5">
              <Image
                src="/assets/tutors/nova.png"
                alt="Nova"
                width={44}
                height={44}
                className="size-11 rounded-xl object-cover"
              />
              <div className="flex-1">
                <p className="font-body text-sm font-extrabold text-ink">{t("card.lessonTitle")}</p>
                {/* muted-strong: plain muted is 4.33 on the violet-50 tile — under AA. */}
                <p className="font-body text-xs font-semibold text-muted-strong">{t("card.lessonMeta")}</p>
              </div>
              <span className="rounded-pill bg-gradient-primary-br px-3.5 py-2 font-body text-xs font-extrabold text-ink-inverse">
                {t("card.start")}
              </span>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <p className="font-body text-xs font-bold text-muted">{t("card.whyLabel")}</p>
              <p className="font-body text-[13px] leading-relaxed text-ink-2">{t("card.why")}</p>
              <p className="mt-1 font-body text-[11px] font-bold text-muted">{t("card.transparency")}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
