import * as React from "react";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Cta } from "../primitives/Cta";
import { NotYetMeasured, SyntheticBadge } from "../primitives/StatusChip";

/**
 * Band 3 of 7 — ONE labeled example (D01 §1 "Homepage").
 *
 * A labeled synthetic walkthrough: result → reason → adapted lesson (M08).
 * Every card that shows synthetic learner data carries the mandatory
 * SyntheticBadge. The evidence markers (✓ demonstrated / ◦ reported / ?
 * not assessed) are never collapsed into one undifferentiated list — that
 * distinction is the point of the whole section.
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

export async function ProfileToLessonExample() {
  const t = await getTranslations("marketing.home.freeAssessment.example");

  return (
    <section id="example" data-testid="home-band-example" className="@container scroll-mt-24 bg-card">
      <div className="mx-auto max-w-marketing-home px-6 py-section-y">
        <p className="font-body text-[13px] font-extrabold uppercase tracking-[0.12em] text-primary">{t("eyebrow")}</p>
        <h2 className="mt-3 max-w-[26ch] font-heading text-section-h2 font-bold text-ink">{t("title")}</h2>
        <p className="mt-3 max-w-[68ch] font-body text-base leading-relaxed text-muted">{t("body")}</p>

        <div className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] items-stretch gap-5">
          {/* 1 · The result — synthetic learner data → badge required */}
          <div className="relative rounded-card border border-subtle bg-card p-6 shadow-sm">
            <SyntheticBadge />
            <p className="font-body text-xs font-extrabold uppercase tracking-[0.08em] text-muted">{t("result.step")}</p>
            <h3 className="mt-2.5 font-heading text-[19px] font-semibold text-ink">{t("result.title")}</h3>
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

          {/* 2 · The reason — adult-facing rationale, no synthetic data card */}
          <div className="rounded-card border border-violet-100 bg-violet-50 p-6">
            <p className="font-body text-xs font-extrabold uppercase tracking-[0.08em] text-primary-dark">{t("reason.step")}</p>
            <h3 className="mt-2.5 font-heading text-[19px] font-semibold text-ink">{t("reason.title")}</h3>
            <p className="mt-3 font-body text-[14.5px] leading-relaxed text-ink-2">{t("reason.body")}</p>
            <p className="mt-3 font-body text-[12.5px] font-bold text-muted-strong">{t("reason.transparency")}</p>
          </div>

          {/* 3 · The adapted lesson — synthetic → badge required */}
          <div className="relative rounded-card border border-subtle bg-card p-6 shadow-sm">
            <SyntheticBadge />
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
            <p className="mt-3.5 font-body text-[13.5px] leading-relaxed text-muted">{t("lesson.body")}</p>
          </div>
        </div>

        {/* The full walkthrough is the product tour — a tertiary link, not another band. */}
        <div className="mt-6">
          <Cta href="/platform/tour" variant="tertiary">
            {t("walkthrough")}
          </Cta>
        </div>
      </div>
    </section>
  );
}
