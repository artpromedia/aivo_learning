import * as React from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { AssessmentCta } from "../AssessmentCta";
import { SyntheticBadge } from "../primitives/StatusChip";
import { CloudCoach, CoachBubble, Eyebrow, LilacWash, ProductFrame } from "../primitives/Editorial";
import { appHostUrl } from "@/lib/marketing-links";

/** Homepage hero and its primary family action plus school/district path. */
export async function HeroSection() {
  const t = await getTranslations("marketing.home.hero");
  const tc = await getTranslations("marketing.cta");

  return (
    <section data-testid="home-band-hero" className="@container marketing-home-hero relative overflow-hidden bg-card">
      <LilacWash />

      {/* min(300px,100%): a fixed 300px floor overflows the 272px content box at 320px (WCAG 1.4.10). */}
      <div className="relative mx-auto grid max-w-marketing-home grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-center gap-[clamp(32px,5cqw,64px)] px-6 py-hero-y">
        <div className="max-w-[640px]">
          <Eyebrow>{t("eyebrow")}</Eyebrow>
          <h1 className="mt-5 font-heading text-hero-h1 font-bold text-ink">{t("headline")}</h1>
          <p className="mt-5 max-w-[56ch] font-body text-hero-body text-pretty text-muted-strong">{t("body")}</p>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
            <AssessmentCta href={appHostUrl("/signup")} from="homepage_hero">
              {tc("startMyChildFreeAssessment")}
            </AssessmentCta>
            <Cta href="/institutions" variant="secondary">
              {t("forSchools")}
            </Cta>
          </div>

          {/* M01: the free offer and its boundary, directly under the action. */}
          <p className="mt-4 font-body text-sm font-bold text-muted-strong">{t("offerDetails")}</p>
          <p className="mt-1.5 font-body text-sm font-bold text-muted-strong">{t("scopeLine")}</p>

        </div>

        {/* Product stage. Synthetic until product captures are approved; the
            badge and the caption are mandatory, not decorative. */}
        <figure className="relative mx-auto w-full max-w-[460px] sm:pb-48">
          {/* Back frame — the assessment question that produced today's plan. */}
          <div className="absolute -top-6 end-0 hidden w-[78%] opacity-95 sm:block ltr:rotate-3 rtl:-rotate-3">
            <ProductFrame label={t("stage.questionLabel")}>
              <p className="font-heading text-base font-semibold text-ink">{t("stage.question")}</p>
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
        className="size-[38px] rounded-full object-cover"
              />
              <div>
                <p className="font-heading text-base font-semibold text-ink">{t("card.title")}</p>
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
              <span className="shrink-0 whitespace-nowrap rounded-md bg-violet-100 px-2 py-1 text-xs font-bold text-violet-800">
                {t("card.start")}
              </span>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <p className="font-body text-xs font-bold text-muted">{t("card.whyLabel")}</p>
              <p className="font-body text-sm leading-relaxed text-ink-2">{t("card.why")}</p>
              <p className="mt-1 font-body text-xs font-bold text-muted">{t("card.transparency")}</p>
            </div>
          </ProductFrame>

          <figcaption className="ms-auto mt-3 max-w-[70%] text-end font-body text-xs font-semibold leading-snug text-muted-strong sm:max-w-[52%]">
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
