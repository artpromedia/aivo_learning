import * as React from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { NotYetMeasured, SyntheticBadge } from "../primitives/StatusChip";
import { CloudCoach, CoachBubble, Eyebrow, JourneyRail, ProductFrame } from "../primitives/Editorial";

/**
 * Band 3 of 7 — ONE labeled example (D01 §1 "Homepage").
 *
 * A labeled synthetic walkthrough told as one journey: assessment question →
 * learner-profile insight → why the lesson adapts → a help moment in the
 * lesson → what adults see (M08). Every frame that shows synthetic learner
 * data carries the mandatory SyntheticBadge (the assessment/result frame and
 * the lesson frame); the rationale card and the adult strip explain rather
 * than show data. The evidence markers (✓ demonstrated / ◦ reported / ? not
 * assessed) are never collapsed into one undifferentiated list — that
 * distinction is the point of the whole section.
 *
 * Cloud Coach appears in the lesson as the companion (encouragement, a
 * break) — the subject tutor still teaches the subject.
 *
 * The one measure the example does not have (writing stamina) renders the
 * honest NotYetMeasured label — never a 0% bar. The former FirstOutcomeSection
 * ("visible progress in the first week" / "by Friday") is retired; its only
 * legitimate content, the walkthrough itself, lives on /platform/tour and is
 * linked from here.
 */
const RESULT_ROWS = [
  { mark: "✓", cls: "text-emerald-600", key: "demonstrated" },
  { mark: "◦", cls: "text-indigo-600", key: "reported" },
  { mark: "?", cls: "text-slate-400", key: "notAssessed" },
] as const;

const JOURNEY = ["question", "profile", "reason", "help", "adults"] as const;

export async function ProfileToLessonExample() {
  const t = await getTranslations("marketing.home.freeAssessment.example");

  return (
    <section id="example" data-testid="home-band-example" className="@container relative scroll-mt-24 overflow-hidden bg-card">
      <div aria-hidden className="pointer-events-none absolute -top-40 -end-40 size-[520px] rounded-full bg-violet-100/70 blur-[90px]" />
      <div className="relative mx-auto max-w-marketing-home px-6 py-section-y">
        <Eyebrow>{t("eyebrow")}</Eyebrow>
        <h2 className="mt-4 max-w-[26ch] font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        <p className="mt-3 max-w-[68ch] font-body text-base leading-relaxed text-muted-strong">{t("body")}</p>

        <div className="mt-7">
          <JourneyRail label={t("journey.label")} steps={JOURNEY.map((k) => t(`journey.${k}`))} />
        </div>

        <div className="mt-9 grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] items-stretch gap-5">
          {/* 1 · Question → result — synthetic learner data → badge required */}
          <ProductFrame label={t("frames.assessment")} badge={<SyntheticBadge />}>
            <p className="font-body text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{t("question.label")}</p>
            <p className="mt-1.5 font-heading text-[15px] font-semibold text-ink">{t("question.prompt")}</p>
            <p className="mt-1 font-body text-[12.5px] font-semibold text-muted-strong">{t("question.answer")}</p>

            <div className="mt-4 border-t border-violet-100 pt-4">
              <p className="font-body text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{t("result.step")}</p>
              <h3 className="mt-2 font-heading text-[19px] font-semibold text-ink">{t("result.title")}</h3>
              <ul className="mt-3 flex flex-col gap-2">
                {RESULT_ROWS.map((row) => (
                  <li key={row.key} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 font-body text-sm leading-relaxed text-ink-2">
                    <span className={`font-extrabold ${row.cls}`} aria-hidden>{row.mark}</span>
                    <span>{t(`result.${row.key}`)}</span>
                    {/* A measure that does not exist yet says so. Never a 0% bar. */}
                    {row.key === "notAssessed" ? <NotYetMeasured /> : null}
                  </li>
                ))}
              </ul>
            </div>
          </ProductFrame>

          {/* 2 · The reason — adult-facing rationale, no synthetic data card */}
          <div className="rounded-[22px] border border-violet-100 bg-violet-50 p-6">
            <p className="font-body text-xs font-extrabold uppercase tracking-[0.08em] text-primary-dark">{t("reason.step")}</p>
            <h3 className="mt-2.5 font-heading text-[19px] font-semibold text-ink">{t("reason.title")}</h3>
            <p className="mt-3 font-body text-[14.5px] leading-relaxed text-ink-2">{t("reason.body")}</p>
            <p className="mt-3 font-body text-[12.5px] font-bold text-muted-strong">{t("reason.transparency")}</p>
          </div>

          {/* 3 · The adapted lesson + a help moment — synthetic → badge required */}
          <ProductFrame label={t("frames.lesson")} badge={<SyntheticBadge />}>
            <p className="font-body text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{t("lesson.step")}</p>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-violet-100 bg-violet-50 p-3.5">
              <Image src="/assets/tutors/nova.png" alt="Nova" width={44} height={44} className="size-11 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <p className="font-body text-sm font-extrabold text-ink">{t("lesson.title")}</p>
                <p className="mt-0.5 font-body text-xs font-bold text-muted-strong">{t("lesson.meta")}</p>
              </div>
              <span className="rounded-pill bg-gradient-primary-br px-3.5 py-2 font-body text-xs font-extrabold text-ink-inverse">
                {t("lesson.start")}
              </span>
            </div>
            <p className="mt-3.5 font-body text-[13.5px] leading-relaxed text-muted-strong">{t("lesson.body")}</p>

            <div className="mt-4 border-t border-violet-100 pt-4">
              <p className="font-body text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{t("help.label")}</p>
              <div className="mt-2 flex items-end gap-2">
                <CloudCoach alt="" size="small" />
                <CoachBubble>{t("help.bubble")}</CoachBubble>
              </div>
              <p className="mt-2.5 font-body text-[12.5px] font-semibold leading-relaxed text-muted-strong">{t("help.note")}</p>
            </div>
          </ProductFrame>
        </div>

        {/* 4 · What adults see — explanation, not data. */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-[22px] border border-violet-100 bg-gradient-to-r from-violet-50 to-sky-50 px-6 py-5 rtl:bg-gradient-to-l">
          <div className="max-w-[72ch]">
            <h3 className="font-heading text-[17px] font-semibold text-ink">{t("adults.title")}</h3>
            <p className="mt-1.5 font-body text-[14px] leading-relaxed text-ink-2">{t("adults.body")}</p>
          </div>
          {/* The full walkthrough is the product tour — a tertiary link, not another band. */}
          <Cta href="/platform/tour" variant="tertiary">
            {t("walkthrough")}
          </Cta>
        </div>
      </div>
    </section>
  );
}
