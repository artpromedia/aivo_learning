import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations, getLocale } from "next-intl/server";
import { Sparkles, ArrowRight, Check } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { TutorCard } from "@/components/marketing/TutorCard";
import { TUTORS, TUTOR_COUNT } from "@/lib/tutors";
import { localizedTutor, localizedTutors } from "@/lib/tutors-i18n";
import { hreflang } from "@/i18n/config";
import {
  SITE_URL, organizationSchema, websiteSchema,
  softwareApplicationSchema, breadcrumbSchema, courseSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";
import { PLAN_CATALOG, isTutorKey } from "@aivo/billing-entitlements";

export function generateStaticParams() {
  return TUTORS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tutor = await localizedTutor(slug);
  if (!tutor) return {};
  const t = await getTranslations("marketing.tutorDetail");
  const title = t("metaTitle", { name: tutor.name, subject: tutor.subject });
  const description = t("metaDescription", { summary: tutor.summary });
  const path = `/tutors/${tutor.slug}`;
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(path),
    openGraph: await marketingOpenGraph({ title, description, path }),
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
  };
}

export default async function TutorDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tutor = await localizedTutor(slug);
  if (!tutor) notFound();

  const t = await getTranslations("marketing.tutorDetail");
  const tc = await getTranslations("marketing.common");
  const locale = await getLocale();
  const path = `/tutors/${tutor.slug}`;
  const others = (await localizedTutors()).filter((x) => x.slug !== tutor.slug);
  const wash = `radial-gradient(ellipse 60% 75% at 85% 0%, ${tutor.bg} 0%, transparent 60%)`;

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

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden" style={{ backgroundImage: wash }}>
        <div className="mx-auto max-w-[1200px] px-6 pb-16 pt-10 lg:pb-20">
          <nav aria-label="Breadcrumb" className="mb-7 text-[12.5px] font-bold text-[#8A82A0]">
            <Link href="/" className="hover:text-primary">{tc("home")}</Link>
            <span className="px-1.5">/</span>
            <Link href="/tutors" className="hover:text-primary">{t("breadcrumbRoot")}</Link>
            <span className="px-1.5">/</span>
            <span className="text-[#5B5470]">{tutor.name}</span>
          </nav>

          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
            <div>
              <div className="flex items-center gap-4">
                <span className="grid size-[72px] shrink-0 place-items-center rounded-[20px] text-[38px] shadow-card" style={{ background: tutor.bg }}>{tutor.emoji}</span>
                <span className="inline-flex items-center gap-1.5 rounded-pill px-3 py-1.5 text-[12.5px] font-extrabold" style={{ background: tutor.bg, color: tutor.color }}>
                  <Sparkles className="size-3.5" aria-hidden /> {t("subjectTutor", { subject: tutor.subject })}
                </span>
              </div>
              <h1 className="mt-5 font-heading text-[42px] font-bold leading-[1.05] tracking-[-0.5px] text-[#1C1733] sm:text-[56px]">{tutor.name}</h1>
              <p className="mt-3 font-heading text-[19px] font-bold" style={{ color: tutor.color }}>{tutor.tagline}</p>
              <p className="mt-4 max-w-xl text-[16.5px] leading-[1.75] text-[#5B5470]">{tutor.summary}</p>
              <div className="mt-6 flex flex-wrap gap-2">
                {tutor.focus.map((f) => (
                  <span key={f} className="rounded-pill border px-3 py-1.5 text-[12.5px] font-bold" style={{ borderColor: `${tutor.color}33`, color: tutor.color, background: tutor.bg }}>{f}</span>
                ))}
              </div>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={t("ctaPrimaryHref")} className="inline-flex items-center gap-2 rounded-pill bg-gradient-primary px-6 py-3.5 font-heading text-base font-semibold text-white shadow-purple focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{t("ctaPrimary")} <ArrowRight className="size-[18px]" aria-hidden /></Link>
                <Link href={t("ctaSecondaryHref")} className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-[#E3D9F7] bg-white px-6 py-3.5 font-heading text-base font-semibold text-primary hover:bg-primary/5">{t("ctaSecondary")}</Link>
              </div>
            </div>

            {/* Example session card */}
            <div>
              <div className="rounded-[26px] border border-[#EFE7DB] bg-white/95 p-6 shadow-[0_24px_60px_-28px_rgba(124,58,237,0.34)] backdrop-blur sm:p-7">
                <p className="mb-4 text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#A8A2BC]">{t("exampleTitle")}</p>
                <div className="flex flex-col gap-3">
                  {/* learner */}
                  <div className="flex items-start justify-end gap-2.5">
                    <div className="max-w-[78%] rounded-[16px] rounded-br-sm bg-[#F1EEF8] px-4 py-2.5 text-[14px] leading-snug text-[#3A3553]">{tutor.example.prompt}</div>
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#E7E2F3] text-[12px] font-bold text-[#6B6383]" aria-hidden>{t("exampleChild").slice(0, 1)}</span>
                  </div>
                  {/* tutor */}
                  <div className="flex items-start gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full text-base" style={{ background: tutor.bg }} aria-hidden>{tutor.emoji}</span>
                    <div className="max-w-[82%] rounded-[16px] rounded-bl-sm px-4 py-2.5 text-[14px] leading-snug text-white" style={{ background: tutor.color }}>{tutor.example.reply}</div>
                  </div>
                </div>
                <p className="mt-4 border-t border-[#F0ECF8] pt-3 text-[12px] text-[#A8A2BC]">{t("exampleSub")}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW THIS TUTOR ADAPTS */}
      <section aria-labelledby="adapts-h" className="bg-white">
        <div className="mx-auto max-w-[900px] px-6 py-16">
          <h2 id="adapts-h" className="text-center font-heading text-[28px] font-bold text-ink sm:text-[32px]">{t("adaptsTitle", { name: tutor.name })}</h2>
          <ul className="mx-auto mt-9 flex max-w-[760px] flex-col gap-4">
            {tutor.adapts.map((a) => (
              <li key={a} className="flex items-start gap-4 rounded-[18px] border border-[#EFEAF8] bg-[#FBFAFE] p-5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: tutor.bg }}><Check className="size-5" strokeWidth={2.6} style={{ color: tutor.color }} aria-hidden /></span>
                <p className="mt-1 text-[15.5px] leading-[1.6] text-[#3A3553]">{a}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* REST OF THE TEAM */}
      <section aria-labelledby="team-h" className="bg-[#F4F1FB]">
        <div className="mx-auto max-w-[1200px] px-6 py-16">
          <div className="text-center">
            <h2 id="team-h" className="font-heading text-[28px] font-bold text-ink sm:text-[32px]">{t("teamTitle")}</h2>
            <p className="mx-auto mt-3 max-w-xl text-[16px] leading-relaxed text-muted">{t("teamSub", { count: TUTOR_COUNT })}</p>
          </div>
          <div className="mt-10 grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {others.map((tu) => <TutorCard key={tu.slug} tutor={tu} />)}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-gradient-to-r from-primary to-primary-dark">
        <div className="mx-auto max-w-[900px] px-6 py-16 text-center text-white">
          <h2 className="font-heading text-[32px] font-bold leading-tight text-white sm:text-[36px]">{t("ctaTitle", { name: tutor.name })}</h2>
          <p className="mx-auto mt-3 max-w-xl text-[17px] leading-relaxed text-white/85">{t("ctaBody")}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href={t("ctaPrimaryHref")} className="inline-flex items-center gap-2 rounded-pill bg-white px-7 py-3.5 font-heading text-[17px] font-semibold text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary">{t("ctaPrimary")} <ArrowRight className="size-[18px]" aria-hidden /></Link>
            <Link href="/tutors" className="inline-flex items-center gap-2 rounded-pill border-[1.5px] border-white/40 px-7 py-3.5 font-heading text-[17px] font-semibold text-white hover:bg-white/10">{tc("allTutors")}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
