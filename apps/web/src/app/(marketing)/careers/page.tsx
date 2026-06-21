import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, MapPin, Clock } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { SectionHead } from "@/components/marketing/SectionHead";
import {
  SITE_URL, SITE_NAME, organizationSchema, websiteSchema, softwareApplicationSchema, breadcrumbSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";

const PATH = "/careers";
const DOT = ["bg-primary", "bg-teal-500", "bg-sky-500"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.pages.careers.meta");
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
  };
}

export default async function CareersPage() {
  const t = await getTranslations("marketing.pages.careers");
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const perks = t.raw("perks") as { emoji: string; title: string; body: string }[];
  const departments = t.raw("departments") as { name: string; roles: { title: string; type: string; location: string }[] }[];
  const general = t.raw("general") as { title: string; body: string; cta: string };
  const applyLabel = t("apply");

  const graph = [
    organizationSchema(), websiteSchema(), softwareApplicationSchema(),
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#organization` },
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_70%_75%_at_50%_0%,#E3F5F0_0%,transparent_60%)]">
        <div className="mx-auto max-w-[900px] px-6 pb-12 pt-10 text-center">
          <nav aria-label="Breadcrumb" className="mb-6 text-[12.5px] font-bold text-[#8A82A0]">
            <Link href="/" className="hover:text-primary">{tc("home")}</Link><span className="px-1.5">/</span>
            <span className="text-[#5B5470]">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-teal-50 px-3.5 py-1.5 text-[12.5px] font-extrabold uppercase tracking-wide text-teal-700">🚀 {hero.eyebrow}</span>
          <h1 className="mx-auto mt-4 max-w-[680px] font-heading text-[40px] font-bold leading-[1.07] tracking-[-0.5px] text-[#1C1733] sm:text-[52px]">{hero.title}</h1>
          <p className="mx-auto mt-5 max-w-[640px] text-[17.5px] leading-relaxed text-[#5B5470]">{hero.sub}</p>
        </div>
      </section>

      {/* PERKS */}
      <section aria-labelledby="perks-h" className="bg-white">
        <div className="mx-auto max-w-[1100px] px-6 py-16">
          <SectionHead id="perks-h" title={t("perksTitle")} sub={t("perksSub")} />
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {perks.map((p) => (
              <div key={p.title} className="rounded-[20px] border border-[#EFEAF8] bg-[#FBFAFE] p-6 transition hover:-translate-y-0.5 hover:shadow-purple">
                <div className="grid size-12 place-items-center rounded-2xl bg-white text-2xl shadow-card">{p.emoji}</div>
                <h3 className="mt-4 font-heading text-lg font-bold text-ink">{p.title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-muted">{p.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* OPEN POSITIONS */}
      <section aria-labelledby="roles-h" className="bg-[#FBFAFE]">
        <div className="mx-auto max-w-[920px] px-6 py-16">
          <SectionHead id="roles-h" title={t("rolesTitle")} sub={t("rolesSub")} />
          <div className="mt-10 flex flex-col gap-8">
            {departments.map((dept, di) => (
              <div key={dept.name}>
                <div className="mb-4 flex items-center gap-3">
                  <span className={`size-3 rounded-full ${DOT[di % DOT.length]}`} aria-hidden />
                  <h3 className="font-heading text-lg font-bold text-ink">{dept.name}</h3>
                  <span className="text-sm text-muted">({dept.roles.length} open)</span>
                </div>
                <div className="flex flex-col gap-3">
                  {dept.roles.map((role) => (
                    <div key={role.title} className="flex flex-col gap-3 rounded-[16px] border border-[#EFEAF8] bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h4 className="font-heading text-[15.5px] font-bold text-ink">{role.title}</h4>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                          <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5" aria-hidden /> {role.type}</span>
                          <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5" aria-hidden /> {role.location}</span>
                        </div>
                      </div>
                      <a href={`mailto:careers@aivolearning.com?subject=Application: ${encodeURIComponent(role.title)}`} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-pill bg-[#F3EEFE] px-5 py-2.5 font-heading text-sm font-semibold text-primary transition hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">{applyLabel} <ArrowRight className="size-4" aria-hidden /></a>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* general application */}
          <div className="mt-12 rounded-[22px] border border-teal-100 bg-teal-50/60 p-8 text-center">
            <h3 className="font-heading text-xl font-bold text-ink">{general.title}</h3>
            <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-muted">{general.body}</p>
            <a href="mailto:careers@aivolearning.com?subject=General Application" className="mt-5 inline-flex items-center gap-2 rounded-pill bg-teal-600 px-7 py-3 font-heading text-[15px] font-semibold text-white shadow-card transition hover:bg-teal-700">{general.cta} <ArrowRight className="size-[18px]" aria-hidden /></a>
          </div>
        </div>
      </section>
    </>
  );
}
