import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { AssessmentCta } from "../AssessmentCta";
import { SyntheticBadge } from "../primitives/StatusChip";
import { CloudCoach, CoachBubble, Eyebrow, LilacWash, ProductFrame } from "../primitives/Editorial";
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
 * Editorial layer: a bright white / pale-lilac canvas with a layered product
 * stage — an assessment-question frame behind today's-plan frame — and the
 * existing Cloud Coach illustration as the companion in the corner. The whole
 * stage is one synthetic example (one SyntheticBadge + a visible caption);
 * the back frame is decorative on small screens and hidden below `sm`.
 *
 * `@container` is required: the type scale is container-relative (cqw), so the
 * H1 shrinks with the content column rather than the viewport — correct at 400%
 * zoom and inside the padded 1200px container alike.
 */
export async function HeroSection() {
  const t = await getTranslations("marketing.home.hero");
  const tc = await getTranslations("marketing.cta");

  return (
    <section data-testid="home-band-hero" className="@container relative overflow-hidden bg-card">
      <LilacWash />

      {/* min(300px,100%): a fixed 300px floor overflows the 272px content box at 320px (WCAG 1.4.10). */}
      <div className="relative mx-auto grid max-w-marketing-home grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-center gap-[clamp(32px,5cqw,64px)] px-6 py-hero-y">
        <div className="max-w-[640px]">
          <Eyebrow>{t("eyebrow")}</Eyebrow>
          <h1 className="mt-5 font-heading text-hero-h1 font-bold text-ink">{t("headline")}</h1>
          <p className="mt-5 max-w-[56ch] font-body text-hero-body text-pretty text-muted-strong">{t("body")}</p>

          {/* ONE primary action; the tour is a tertiary text link beside it. */}
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <AssessmentCta href={appHostUrl("/signup")} from="homepage_hero">
              {tc("startMyChildFreeAssessment")}
            </AssessmentCta>
            <Cta href="/platform/tour" variant="tertiary">
              {tc("seeFirstJourney")}
            </Cta>
          </div>

          {/* M01: the free offer and its boundary, directly under the action. */}
          <p className="mt-4 font-body text-[13.5px] font-bold text-muted-strong">{t("offerDetails")}</p>
          <p className="mt-1.5 font-body text-[13.5px] font-bold text-muted-strong">{t("scopeLine")}</p>

          {/* Separate routes for schools and partners: subordinate inline text
              links (WCAG 2.5.8 inline exception), never the parent signup. */}
          <p className="mt-6 font-body text-[13px] font-bold text-muted-strong">
            <Link
              href="/institutions/schools-districts"
              className="underline decoration-violet-300 underline-offset-4 transition hover:text-primary-dark"
            >
              {t("forSchools")}
            </Link>
            <span aria-hidden="true" className="mx-2.5">
              ·
            </span>
            <Link
              href="/partners/foundations"
              className="underline decoration-violet-300 underline-offset-4 transition hover:text-primary-dark"
            >
              {t("forPartners")}
            </Link>
          </p>
        </div>

        {/* Product stage. Synthetic until product captures are approved; the
            badge and the caption are mandatory, not decorative. */}
        <figure className="relative mx-auto w-full max-w-[460px] sm:pb-48">
          {/* Back frame — the assessment question that produced today's plan. */}
          <div className="absolute -top-6 end-0 hidden w-[78%] opacity-95 sm:block ltr:rotate-3 rtl:-rotate-3">
            <ProductFrame label={t("stage.questionLabel")}>
              <p className="font-heading text-[15px] font-semibold text-ink">{t("stage.question")}</p>
              <div aria-hidden className="mt-3 grid grid-cols-3 gap-2">
                {[3, 2, 4].map((filled, i) => (
                  <div key={i} className="flex gap-0.5 rounded-lg border border-violet-100 bg-violet-50/60 p-2">
                    {[0, 1, 2, 3].map((seg) => (
                      <span key={seg} className={`h-4 flex-1 rounded-sm ${seg < filled ? "bg-violet-400" : "bg-violet-100"}`} />
                    ))}
                  </div>
                ))}
              </div>
            </ProductFrame>
          </div>

          {/* Front frame — today's plan, the first-value proof card. */}
          <ProductFrame
            label={t("stage.planLabel")}
            badge={<SyntheticBadge />}
            className="mt-0 shadow-2xl sm:mt-[92px]"
          >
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
              <div className="min-w-0 flex-1">
                <p className="break-words font-body text-sm font-extrabold text-ink hyphens-auto">{t("card.lessonTitle")}</p>
                {/* muted-strong: plain muted is 4.33 on the violet-50 tile — under AA. */}
                <p className="font-body text-xs font-semibold text-muted-strong">{t("card.lessonMeta")}</p>
              </div>
              <span className="shrink-0 rounded-pill border border-violet-200 bg-violet-50 px-3.5 py-2 font-body text-xs font-extrabold text-violet-800">
                {t("card.start")}
              </span>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <p className="font-body text-xs font-bold text-muted">{t("card.whyLabel")}</p>
              <p className="font-body text-[13px] leading-relaxed text-ink-2">{t("card.why")}</p>
              <p className="mt-1 font-body text-[11px] font-bold text-muted">{t("card.transparency")}</p>
            </div>
          </ProductFrame>

          <figcaption className="ms-auto mt-3 max-w-[70%] text-end font-body text-[11.5px] font-semibold leading-snug text-muted-strong sm:max-w-[52%]">
            {t("stage.caption")}
          </figcaption>

          {/* Cloud Coach — the companion, tucked into the stage's corner. */}
          <div className="-ms-3 mt-3 flex items-end gap-2 sm:absolute sm:bottom-0 sm:-start-10 sm:ms-0 sm:mt-0">
            <CloudCoach alt={t("coach.alt")} size="hero" float priority />
            <CoachBubble className="mb-10 max-w-[190px]">{t("coach.bubble")}</CoachBubble>
          </div>
        </figure>
      </div>
    </section>
  );
}
