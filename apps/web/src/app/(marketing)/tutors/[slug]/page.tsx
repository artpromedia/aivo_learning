import { Subjects, subjectMetadata } from "@/components/public-site/Subjects";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import Platform from "@/components/gate3/Platform";
import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, getLocale } from "next-intl/server";
import { Sparkles, Check, ChevronRight } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { TutorCard } from "@/components/marketing/TutorCard";
import { TutorAvatar } from "@/components/brand/TutorAvatar";
import { InnerCta } from "@/components/marketing/inner/InnerCta";
import { TUTOR_CARD_OVERRIDES as SHARED_TUTOR_CARD_OVERRIDES } from "@/components/marketing/inner/sharedOverrides";
import { TUTORS, TUTOR_COUNT } from "@/lib/tutors";
import { localizedTutor, localizedTutors } from "@/lib/tutors-i18n";
import { hreflang } from "@/i18n/config";
import {
  SITE_URL, organizationSchema, websiteSchema,
  softwareApplicationSchema, breadcrumbSchema, courseSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";
import { PLAN_CATALOG, isTutorKey } from "@aivo/billing-entitlements";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";
const TUTOR_CARD_OVERRIDES =
  SHARED_TUTOR_CARD_OVERRIDES;

export function generateStaticParams() {
  return TUTORS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tutor = await localizedTutor(slug);
  if (!tutor) return {};
  if (oneProductPublicSiteEnabled()) return subjectMetadata(await getLocale(), tutor);
  const t = await getTranslations("marketing.tutorDetail");
  const title = t("metaTitle", { name: tutor.name, subject: tutor.subject });
  const description = t("metaDescription", { summary: tutor.summary });
  const path = `/tutors/${tutor.slug}`;
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(path),
    openGraph: await marketingOpenGraph({ title, description, path }),
    twitter: { card: "summary_large_image", title, description},
  };
}

export default async function TutorDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tutor = await localizedTutor(slug);
  if (!tutor) notFound();
  if (oneProductPublicSiteEnabled()) {
    return <Subjects locale={await getLocale()} subjects={await localizedTutors()} selected={tutor} />;
  }

  const t = await getTranslations("marketing.tutorDetail");
  const tc = await getTranslations("marketing.common");
  const locale = await getLocale();
  const path = `/tutors/${tutor.slug}`;
  const others = (await localizedTutors()).filter((x) => x.slug !== tutor.slug);

  const graph = [
    organizationSchema(),
    websiteSchema(),
    softwareApplicationSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}${path}#webpage`,
      url: `${SITE_URL}${path}`,
      name: t("metaTitle", { name: tutor.name, subject: tutor.subject }),
      description: tutor.summary,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
    },
    breadcrumbSchema([
      { name: tc("home"), path: "/" },
      { name: t("breadcrumbRoot"), path: "/tutors" },
      { name: tutor.name, path },
    ]),
    courseSchema({
      name: `${tutor.subject} with ${tutor.name}`,
      description: tutor.summary,
      subject: tutor.subject,
      // No educationalLevel: no launch-coverage slice qualifies a grade range
      // for any tutor (docs/release/launch-coverage-matrix.json, P11).
      path,
      inLanguage: hreflang[locale as keyof typeof hreflang] ?? "en",
      // M07: only tutors the Free plan actually includes (the core tutors) are
      // free-accessible; the rest are paid, so the flag is omitted for them
      // rather than falsely claimed.
      isAccessibleForFree: isTutorKey(tutor.slug)
        ? PLAN_CATALOG.free.includedTutors.includes(tutor.slug)
        : false,
    }),
  ];

  if (locale === "en") return <><JsonLd graph={graph} /><Platform path={path} locale={locale} /></>;
  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="bg-canvas">
        <div className="mx-auto max-w-[1200px] px-6 py-10 lg:py-16">
          <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-muted-strong">
            <Link href="/" className={`rounded-sm hover:text-ink ${FOCUS}`}>{tc("home")}</Link>
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
            <Link href="/tutors" className={`rounded-sm hover:text-ink ${FOCUS}`}>{t("breadcrumbRoot")}</Link>
            <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
            <span aria-current="page" className="font-semibold text-ink">{tutor.name}</span>
          </nav>

          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <div className="flex items-center gap-4">
                <span className="grid size-[72px] shrink-0 place-items-center rounded-card" style={{ background: tutor.bg }}><TutorAvatar slug={tutor.slug} size={68} /></span>
                <span className="inline-flex items-center gap-1.5 rounded-chip border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-ink-2">
                  <Sparkles className="size-3.5" aria-hidden /> {t("subjectTutor", { subject: tutor.subject })}
                </span>
              </div>
              <h1 className="mt-5 font-heading text-page-h1 font-bold leading-tight text-ink">{tutor.name}</h1>
              <p className="mt-3 font-heading text-lg font-bold text-ink-2">{tutor.tagline}</p>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-strong">{tutor.summary}</p>
              <div className="mt-6 flex flex-wrap gap-2">
                {tutor.focus.map((f) => (
                  <span key={f} className="rounded-chip border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-ink-2">{f}</span>
                ))}
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <InnerCta href={t("ctaPrimaryHref")} size="hero" arrow>{t("ctaPrimary")}</InnerCta>
                <InnerCta href={t("ctaSecondaryHref")} variant="secondary" size="hero">{t("ctaSecondary")}</InnerCta>
              </div>
            </div>

            {/* Example session card */}
            <div>
              <div className="rounded-panel border border-default bg-card p-5 sm:p-6">
                <p className="mb-4 text-xs font-semibold tracking-wide text-muted-strong">{t("exampleTitle")}</p>
                <div className="flex flex-col gap-3">
                  {/* learner */}
                  <div className="flex items-start justify-end gap-2.5">
                    <div className="max-w-[78%] rounded-card bg-slate-100 px-4 py-2.5 text-sm leading-snug text-ink-2">{tutor.example.prompt}</div>
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-surface text-xs font-bold text-muted-strong" aria-hidden>{t("exampleChild").slice(0, 1)}</span>
                  </div>
                  {/* tutor */}
                  <div className="flex items-start gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full" style={{ background: tutor.bg }} aria-hidden><TutorAvatar slug={tutor.slug} size={28} /></span>
                    <div className="max-w-[82%] rounded-card border border-default bg-action px-4 py-2.5 text-sm leading-snug text-action-fg">{tutor.example.reply}</div>
                  </div>
                </div>
                <p className="mt-4 border-t border-subtle pt-3 text-xs text-muted-strong">{t("exampleSub")}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW THIS TUTOR ADAPTS */}
      <section aria-labelledby="adapts-h" className="bg-card">
        <div className="mx-auto max-w-[900px] px-6 py-14 sm:py-16">
          <h2 id="adapts-h" className="text-center font-heading text-2xl font-bold text-ink sm:text-3xl">{t("adaptsTitle", { name: tutor.name })}</h2>
          <ul className="mx-auto mt-8 flex max-w-[760px] flex-col gap-4">
            {tutor.adapts.map((a) => (
              <li key={a} className="flex items-start gap-4 rounded-card border border-default bg-canvas p-5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface"><Check className="size-5 text-action" strokeWidth={2.6} aria-hidden /></span>
                <p className="mt-1 text-base leading-relaxed text-ink-2">{a}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* REST OF THE TEAM */}
      <section aria-labelledby="team-h" className="bg-canvas">
        <div className={`mx-auto max-w-[1200px] px-6 py-14 sm:py-16 ${TUTOR_CARD_OVERRIDES}`}>
          <div className="text-center">
            <h2 id="team-h" className="font-heading text-2xl font-bold text-ink sm:text-3xl">{t("teamTitle")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted-strong">{t("teamSub", { count: TUTOR_COUNT })}</p>
          </div>
          <div className="mt-10 grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {others.map((tu) => <TutorCard key={tu.slug} tutor={tu} />)}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-canvas">
        <div className="mx-auto max-w-[900px] px-6 py-12 sm:py-16">
          <div className="rounded-panel border border-default bg-slate-100 p-6 text-center sm:p-8">
            <h2 className="font-heading text-2xl font-bold leading-tight text-ink sm:text-3xl">{t("ctaTitle", { name: tutor.name })}</h2>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted-strong">{t("ctaBody")}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <InnerCta href={t("ctaPrimaryHref")} size="hero" arrow>{t("ctaPrimary")}</InnerCta>
              <InnerCta href="/tutors" variant="secondary" size="hero">{tc("allTutors")}</InnerCta>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
