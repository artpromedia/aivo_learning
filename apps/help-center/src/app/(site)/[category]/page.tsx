import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowRight, LifeBuoy } from "lucide-react";
import { Container } from "@/components/ui";
import { SearchBox } from "@/components/SearchBox";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ArticleListItem, CategoryCard } from "@/components/Cards";
import { CategoryIcon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { TrackView } from "@/components/Analytics";
import { CATEGORIES, getCategory } from "@/content/categories";
import {
  getGroupedCategoryArticles, getFeaturedCategoryArticles, getRecentlyUpdated,
  getArticlesByCategory, countArticlesByCategory,
} from "@/content/source";
import { AUDIENCE_LABELS, type HelpAudience } from "@/content/types";
import { localizedAlternates, helpOpenGraph, breadcrumbSchema, itemListSchema } from "@/lib/seo";
import { formatDate } from "@/lib/format";

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category: slug } = await params;
  const category = getCategory(slug);
  if (!category) return {};
  return {
    title: category.title,
    description: category.description,
    alternates: await localizedAlternates(`/${slug}`),
    openGraph: await helpOpenGraph({ title: category.title, description: category.description, path: `/${slug}` }),
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ category: string }>;
  searchParams: Promise<{ audience?: string }>;
}) {
  const { category: slug } = await params;
  const { audience } = await searchParams;
  const category = getCategory(slug);
  if (!category) notFound();

  const t = await getTranslations("help.category");
  const tc = await getTranslations("help.common");

  const activeAudience = (audience && Object.keys(AUDIENCE_LABELS).includes(audience) ? (audience as HelpAudience) : undefined);
  const all = getArticlesByCategory(category.id);
  const audiencesInCat = Array.from(new Set(all.flatMap((a) => a.audiences))).filter((a) => a !== "public");

  const grouped = getGroupedCategoryArticles(category).map((g) => ({
    ...g,
    articles: activeAudience ? g.articles.filter((a) => a.audiences.includes(activeAudience) || a.audiences.includes("public")) : g.articles,
  })).filter((g) => g.articles.length > 0);

  const featured = getFeaturedCategoryArticles(category.id, 3);
  const recent = getRecentlyUpdated(20).filter((a) => a.categoryId === category.id).slice(0, 4);
  const related = CATEGORIES.filter((c) => c.id !== category.id && c.audiences.some((aud) => category.audiences.includes(aud))).slice(0, 3);

  return (
    <>
      <JsonLd graph={[
        breadcrumbSchema([{ name: tc("helpHome"), path: "/" }, { name: category.title, path: `/${slug}` }]),
        itemListSchema(category.title, all.map((a) => ({ name: a.title, path: `/articles/${a.slug}`, description: a.summary }))),
      ]} />
      <TrackView event={{ type: "category_view", category: slug }} />

      {/* Category hero */}
      <section className="border-b border-[#F0ECF9] bg-[#FBFAFE]">
        <Container className="py-8">
          <Breadcrumbs items={[{ name: tc("helpHome"), href: "/" }, { name: category.title }]} />
          <div className="mt-4 flex items-start gap-4">
            <span className="flex size-14 shrink-0 items-center justify-center rounded-[16px] text-[28px]" style={{ backgroundColor: "color-mix(in srgb, " + category.accent + " 14%, white)" }} aria-hidden>{category.emoji}</span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <CategoryIcon name={category.icon} className="size-5" color={category.accent} />
                <h1 className="font-heading text-[30px] font-bold leading-tight text-[#1C1733]">{category.title}</h1>
              </div>
              <p className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-[#5B5470]">{category.description}</p>
              <p className="mt-1 text-[13px] font-semibold text-[#6B6485]">{countArticlesByCategory(category.id)} {tc("articles")}</p>
            </div>
          </div>
          <div className="mt-5 max-w-xl"><SearchBox size="sm" /></div>
        </Container>
      </section>

      <Container className="grid gap-10 py-10 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0">
          {/* Audience filters (real links, keyboard accessible) */}
          {audiencesInCat.length > 1 ? (
            <div className="mb-6">
              <span className="me-2 text-[13px] font-bold text-[#5B5470]">{t("filterByAudience")}</span>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link href={`/${slug}`} aria-current={!activeAudience ? "true" : undefined} className={`rounded-pill border px-3.5 py-1.5 text-sm font-semibold ${!activeAudience ? "border-primary bg-[#F3EEFE] text-primary" : "border-[#E6E0F4] text-[#3A3553] hover:border-primary"}`}>{t("allAudiences")}</Link>
                {audiencesInCat.map((aud) => (
                  <Link key={aud} href={`/${slug}?audience=${aud}`} aria-current={activeAudience === aud ? "true" : undefined} className={`rounded-pill border px-3.5 py-1.5 text-sm font-semibold ${activeAudience === aud ? "border-primary bg-[#F3EEFE] text-primary" : "border-[#E6E0F4] text-[#3A3553] hover:border-primary"}`}>{AUDIENCE_LABELS[aud]}</Link>
                ))}
              </div>
            </div>
          ) : null}

          {/* Featured */}
          {!activeAudience && featured.length > 0 ? (
            <section className="mb-8">
              <h2 className="mb-3 font-heading text-xl font-bold text-[#1C1733]">{t("featured")}</h2>
              <div className="flex flex-col gap-2.5">
                {featured.map((a) => <ArticleListItem key={a.slug} article={a} />)}
              </div>
            </section>
          ) : null}

          {/* Grouped article lists */}
          {grouped.length === 0 ? (
            <p className="rounded-[14px] border border-[#EFEAF8] bg-[#FBFAFE] p-5 text-[15px] text-[#5B5470]">{t("noArticlesForFilter")}</p>
          ) : grouped.map((g) => (
            <section key={g.group.id} className="mb-8">
              <h2 className="mb-3 font-heading text-xl font-bold text-[#1C1733]">{g.group.title}</h2>
              <div className="flex flex-col gap-2.5">
                {g.articles.map((a) => <ArticleListItem key={a.slug} article={a} />)}
              </div>
            </section>
          ))}
        </div>

        {/* Sidebar */}
        <aside className="flex flex-col gap-6">
          {recent.length > 0 ? (
            <div className="rounded-[16px] border border-[#EFEAF8] bg-white p-5">
              <h2 className="mb-3 font-heading text-[15px] font-bold text-[#1C1733]">{t("recentlyUpdated")}</h2>
              <ul className="flex flex-col gap-2.5">
                {recent.map((a) => (
                  <li key={a.slug}>
                    <Link href={`/articles/${a.slug}`} className="text-[14px] font-semibold text-[#5B5470] hover:text-primary">{a.title}</Link>
                    <div className="text-[12px] text-[#6B6485]">{formatDate(a.updatedAt)}</div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {related.length > 0 ? (
            <div className="rounded-[16px] border border-[#EFEAF8] bg-white p-5">
              <h2 className="mb-3 font-heading text-[15px] font-bold text-[#1C1733]">{t("relatedCategories")}</h2>
              <ul className="flex flex-col gap-2">
                {related.map((c) => (
                  <li key={c.id}>
                    <Link href={`/${c.slug}`} className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#5B5470] hover:text-primary">
                      <ArrowRight className="size-3.5 text-[#B7AFD0]" aria-hidden /> {c.shortTitle ?? c.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="rounded-[16px] border border-[#EAE4F7] bg-[#F4F1FB] p-5">
            <div className="mb-2 flex items-center gap-2 font-heading text-[15px] font-bold text-[#1C1733]"><LifeBuoy className="size-4 text-primary" aria-hidden /> {t("needMoreHelp")}</div>
            <p className="mb-3 text-[14px] leading-relaxed text-[#5B5470]">{t("escalateText")}</p>
            <Link href="/contact" className="inline-flex items-center gap-1.5 rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple">{t("contactSupport")} <ArrowRight className="size-4" aria-hidden /></Link>
          </div>
        </aside>
      </Container>
    </>
  );
}
