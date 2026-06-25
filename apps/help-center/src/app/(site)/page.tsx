import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Activity, ShieldCheck, Accessibility as A11yIcon } from "lucide-react";
import { Container } from "@/components/ui";
import { SearchBox } from "@/components/SearchBox";
import { CategoryCard, ArticleListItem } from "@/components/Cards";
import { JsonLd } from "@/components/JsonLd";
import { TrackView } from "@/components/Analytics";
import { CATEGORIES, FEATURED_CATEGORIES } from "@/content/categories";
import {
  POPULAR_QUESTIONS, ROLE_SHORTCUTS, countArticlesByCategory, getArticleBySlug,
  getRecentlyUpdated, getCategory,
} from "@/content/source";
import { localizedAlternates, helpOpenGraph, organizationSchema, websiteSchema, faqSchema } from "@/lib/seo";
import { STATUS_URL } from "@/lib/site";
import { formatDate } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help.meta");
  return {
    title: { absolute: t("homeTitle") },
    description: t("description"),
    alternates: await localizedAlternates("/"),
    openGraph: await helpOpenGraph({ title: t("homeTitle"), description: t("description"), path: "/" }),
  };
}

export default async function HomePage() {
  const t = await getTranslations("help.home");
  const tc = await getTranslations("help.common");
  const additional = CATEGORIES.filter((c) => !c.featured);
  const recent = getRecentlyUpdated(6);

  // FAQ structured data — only the questions actually visible below (with linked answers).
  const popular = POPULAR_QUESTIONS.map((q) => ({ ...q, article: getArticleBySlug(q.slug) })).filter((q) => q.article);
  const faqLd = faqSchema(popular.slice(0, 8).map((q) => ({ q: q.q, a: q.article!.summary })));

  return (
    <>
      <JsonLd graph={[organizationSchema(), websiteSchema(), faqLd]} />
      <TrackView event={{ type: "homepage_view" }} />

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-[#F0ECF9]">
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse 70% 60% at 50% 0%, #F1ECFD 0%, transparent 70%)" }} aria-hidden />
        <Container className="relative py-14 text-center sm:py-20">
          <span className="inline-flex items-center rounded-pill bg-[#F3EEFE] px-3.5 py-1.5 text-[13px] font-bold text-primary">{tc("helpCenter")}</span>
          <h1 className="mx-auto mt-4 max-w-2xl font-heading text-[34px] font-bold leading-[1.1] text-[#1C1733] sm:text-[44px]">{t("heroTitle")}</h1>
          <p className="mx-auto mt-3 max-w-xl text-[16px] leading-relaxed text-[#5B5470]">{t("heroSubtitle")}</p>
          <div className="mx-auto mt-7 max-w-2xl">
            <SearchBox size="lg" />
          </div>
          <p className="mt-3 text-[13px] text-[#6B6485]">
            {t("popularLabel")}{" "}
            {popular.slice(0, 4).map((q, i) => (
              <React.Fragment key={q.slug}>
                {i > 0 ? " · " : ""}
                <Link href={`/articles/${q.slug}`} className="font-semibold text-primary hover:underline">{q.q.replace(/\?$/, "")}</Link>
              </React.Fragment>
            ))}
          </p>
        </Container>
      </section>

      <Container className="py-12">
        {/* Featured categories */}
        <h2 id="categories" className="mb-1 font-heading text-2xl font-bold text-[#1C1733]">{t("browseTitle")}</h2>
        <p className="mb-5 text-[15px] text-[#5B5470]">{t("browseSubtitle")}</p>
        <div className="grid gap-[18px] md:grid-cols-2 lg:grid-cols-3">
          {FEATURED_CATEGORIES.map((c) => (
            <CategoryCard key={c.id} category={c} count={countArticlesByCategory(c.id)} articlesLabel={tc("articles")} />
          ))}
        </div>

        {/* Additional categories */}
        <h2 className="mb-1 mt-12 font-heading text-2xl font-bold text-[#1C1733]">{t("moreTitle")}</h2>
        <p className="mb-5 text-[15px] text-[#5B5470]">{t("moreSubtitle")}</p>
        <div className="grid gap-[18px] md:grid-cols-2 lg:grid-cols-3">
          {additional.map((c) => (
            <CategoryCard key={c.id} category={c} count={countArticlesByCategory(c.id)} articlesLabel={tc("articles")} />
          ))}
          {/* System status card — a real link (to the status page/service). */}
          <a
            href={STATUS_URL}
            className="group flex flex-col rounded-[18px] border border-[#EFEAF8] bg-[#FBFAFE] p-6 transition hover:-translate-y-0.5 hover:border-[#E0D6F7] hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
            {...(STATUS_URL.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
          >
            <div className="mb-3 flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-[14px] bg-[#E9FBF1] text-[22px]" aria-hidden>📈</span>
              <Activity className="size-5 text-[#22C55E]" aria-hidden />
            </div>
            <h3 className="font-heading text-lg font-bold text-[#1C1733]">{t("statusTitle")}</h3>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-[#5B5470]">{t("statusDesc")}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-primary">{t("statusCta")} <ArrowRight className="size-3.5" aria-hidden /></span>
          </a>
        </div>

        {/* Popular questions */}
        <h2 className="mb-1 mt-12 font-heading text-2xl font-bold text-[#1C1733]">{t("popularTitle")}</h2>
        <p className="mb-5 text-[15px] text-[#5B5470]">{t("popularSubtitle")}</p>
        <div className="grid gap-2.5 md:grid-cols-2">
          {popular.map((q) => (
            <ArticleListItem key={q.slug} article={{ slug: q.slug, title: q.q, summary: q.article!.summary }} />
          ))}
        </div>

        {/* Role shortcuts */}
        <h2 className="mb-1 mt-12 font-heading text-2xl font-bold text-[#1C1733]">{t("rolesTitle")}</h2>
        <p className="mb-5 text-[15px] text-[#5B5470]">{t("rolesSubtitle")}</p>
        <div className="grid gap-[18px] sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_SHORTCUTS.map((role) => (
            <div key={role.audience} className="rounded-[18px] border border-[#EFEAF8] bg-white p-5">
              <h3 className="mb-2.5 font-heading text-[16px] font-bold text-[#1C1733]">{role.label}</h3>
              <ul className="flex flex-col gap-1.5">
                {role.categorySlugs.map((slug) => {
                  const c = getCategory(slug);
                  if (!c) return null;
                  return (
                    <li key={slug}>
                      <Link href={`/${slug}`} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#5B5470] hover:text-primary">
                        <ArrowRight className="size-3.5 text-[#B7AFD0]" aria-hidden /> {c.shortTitle ?? c.title}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Recently updated */}
        <h2 className="mb-1 mt-12 font-heading text-2xl font-bold text-[#1C1733]">{t("recentTitle")}</h2>
        <p className="mb-5 text-[15px] text-[#5B5470]">{t("recentSubtitle")}</p>
        <div className="grid gap-2.5 md:grid-cols-2">
          {recent.map((a) => (
            <ArticleListItem key={a.slug} article={a} badge={formatDate(a.updatedAt)} />
          ))}
        </div>

        {/* Footer utility links */}
        <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[16px] border border-[#EAE4F7] bg-[#F8F5FD] px-6 py-5 text-[14px]">
          <span className="font-bold text-[#1C1733]">{t("helpfulLinks")}</span>
          <a href={STATUS_URL} className="inline-flex items-center gap-1.5 font-semibold text-[#5B5470] hover:text-primary" {...(STATUS_URL.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            <Activity className="size-4" aria-hidden /> {t("statusTitle")}
          </a>
          <Link href="/privacy-data" className="inline-flex items-center gap-1.5 font-semibold text-[#5B5470] hover:text-primary"><ShieldCheck className="size-4" aria-hidden /> {t("privacyLink")}</Link>
          <Link href="/accessibility" className="inline-flex items-center gap-1.5 font-semibold text-[#5B5470] hover:text-primary"><A11yIcon className="size-4" aria-hidden /> {t("accessibilityLink")}</Link>
          <Link href="/contact" className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">{t("contactLink")} <ArrowRight className="size-4" aria-hidden /></Link>
        </div>
      </Container>
    </>
  );
}
