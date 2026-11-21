import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Clock, CalendarCheck, ArrowLeft, ArrowRight, LifeBuoy } from "lucide-react";
import { Container } from "@/components/ui";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ArticleBody } from "@/components/content/ArticleBody";
import { ArticleActions } from "@/components/CopyLinkButton";
import { FeedbackWidget } from "@/components/FeedbackWidget";
import { ArticleListItem } from "@/components/Cards";
import { JsonLd } from "@/components/JsonLd";
import { TrackView } from "@/components/Analytics";
import { listPublicArticles, getArticleBySlug, getRelatedArticles, getAdjacentArticles } from "@/content/source";
import { resolveArticleRedirect, REDIRECT_FROM_SLUGS } from "@/content/redirects";
import { getCategoryById } from "@/content/categories";
import { AUDIENCE_LABELS, readingTimeMinutes } from "@/content/types";
import { tocEntries } from "@/content/render";
import { localizedAlternates, helpOpenGraph, breadcrumbSchema, techArticleSchema } from "@/lib/seo";
import { formatDate } from "@/lib/format";

export function generateStaticParams() {
  // Public articles + legacy redirect slugs (which the component resolves to a
  // permanent redirect). dynamicParams=false → any other slug is a clean 404.
  return [...listPublicArticles().map((a) => a.slug), ...REDIRECT_FROM_SLUGS].map((slug) => ({ slug }));
}

export const dynamicParams = false; // only published, public articles render — drafts/internal never leak

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) return {};
  return {
    title: article.title,
    description: article.summary,
    alternates: await localizedAlternates(`/articles/${slug}`),
    openGraph: await helpOpenGraph({ title: article.title, description: article.summary, path: `/articles/${slug}`, type: "article" }),
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) {
    const redirect = resolveArticleRedirect(slug);
    if (redirect) permanentRedirect(`/articles/${redirect.to}`);
    notFound();
  }

  const t = await getTranslations("help.article");
  const tc = await getTranslations("help.common");
  const category = getCategoryById(article.categoryId);
  const toc = tocEntries(article.blocks);
  const related = getRelatedArticles(article, undefined, 4);
  const { prev, next } = getAdjacentArticles(article);
  const minutes = readingTimeMinutes(article);
  const badges = article.audiences.filter((a) => a !== "public");

  return (
    <>
      <JsonLd graph={[
        breadcrumbSchema([
          { name: tc("helpHome"), path: "/" },
          ...(category ? [{ name: category.title, path: `/${category.slug}` }] : []),
          { name: article.title, path: `/articles/${slug}` },
        ]),
        techArticleSchema({
          title: article.title,
          description: article.summary,
          path: `/articles/${slug}`,
          datePublished: article.publishedAt,
          dateModified: article.updatedAt,
          section: category?.title,
        }),
      ]} />
      <TrackView event={{ type: "article_view", slug, category: article.categoryId }} />

      <Container className="py-8">
        <Breadcrumbs
          items={[
            { name: tc("helpHome"), href: "/" },
            ...(category ? [{ name: category.title, href: `/${category.slug}` }] : []),
            { name: article.title },
          ]}
        />

        <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_240px]">
          <article className="min-w-0">
            <header className="mb-7 border-b border-default pb-6">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {category ? <Link href={`/${category.slug}`} className="rounded-pill bg-surface-hover px-2.5 py-1 text-xs font-bold text-primary">{category.title}</Link> : null}
                {badges.map((a) => (
                  <span key={a} className="rounded-pill border border-default px-2.5 py-1 text-xs font-bold text-muted">{AUDIENCE_LABELS[a]}</span>
                ))}
              </div>
              <h1 className="font-heading font-semibold leading-tight text-ink">{article.title}</h1>
              <p className="mt-2.5 text-lg leading-relaxed text-ink-2">{article.summary}</p>

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted [&>span]:rounded-pill [&>span]:border [&>span]:border-default [&>span]:px-3 [&>span]:py-1">
                <span className="inline-flex items-center gap-1.5"><Clock className="size-4" aria-hidden /> {t("readingTime", { minutes })}</span>
                {article.updatedAt ? <span>{t("updated")} {formatDate(article.updatedAt)}</span> : null}
                {article.lastReviewedAt ? <span className="inline-flex items-center gap-1.5"><CalendarCheck className="size-4" aria-hidden /> {t("reviewed")} {formatDate(article.lastReviewedAt)}</span> : null}
              </div>

              <div className="mt-4"><ArticleActions /></div>
            </header>

            {/* Mobile TOC */}
            {toc.length > 1 ? (
              <details className="mb-6 rounded-card border border-default bg-card p-4 lg:hidden">
                <summary className="cursor-pointer text-sm font-bold text-ink">{t("onThisPage")}</summary>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {toc.map((e) => <li key={e.id}><a href={`#${e.id}`} className="text-sm text-muted hover:text-primary">{e.text}</a></li>)}
                </ul>
              </details>
            ) : null}

            <ArticleBody blocks={article.blocks} />

            {/* Prev / next */}
            {(prev || next) ? (
              <nav aria-label={t("moreInCategory")} className="mt-10 grid gap-3 sm:grid-cols-2">
                {prev ? (
                  <Link href={`/articles/${prev.slug}`} className="group rounded-md border border-default p-4 transition hover:border-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-muted"><ArrowLeft className="size-3.5" aria-hidden /> {t("previous")}</span>
                    <div className="mt-1 font-bold text-ink group-hover:text-primary">{prev.title}</div>
                  </Link>
                ) : <span />}
                {next ? (
                  <Link href={`/articles/${next.slug}`} className="group rounded-md border border-default p-4 text-right transition hover:border-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-muted">{t("next")} <ArrowRight className="size-3.5" aria-hidden /></span>
                    <div className="mt-1 font-bold text-ink group-hover:text-primary">{next.title}</div>
                  </Link>
                ) : <span />}
              </nav>
            ) : null}

            {/* Feedback */}
            <div className="mt-10"><FeedbackWidget slug={article.slug} /></div>

            {/* Related */}
            {related.length > 0 ? (
              <section className="mt-10">
                <h2 className="mb-3 font-heading text-xl font-bold text-ink">{t("related")}</h2>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {related.map((a) => <ArticleListItem key={a.slug} article={a} />)}
                </div>
              </section>
            ) : null}

            {/* Contact escalation */}
            <div className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-md border border-default bg-surface px-5 py-4">
              <div className="flex items-center gap-2 text-base font-bold text-ink"><LifeBuoy className="size-5 text-primary" aria-hidden /> {t("stillStuck")}</div>
              <Link href="/contact" className="inline-flex items-center gap-1.5 rounded-pill bg-action hover:bg-action-hover px-4 py-2 text-sm font-semibold text-action-fg ">{t("contactSupport")} <ArrowRight className="size-4" aria-hidden /></Link>
            </div>
          </article>

          {/* Desktop sticky TOC */}
          {toc.length > 1 ? (
            <aside className="hidden lg:block">
              <nav aria-label={t("onThisPage")} className="sticky top-24">
                <div className="mb-2 text-xs font-semibold text-muted">{t("onThisPage")}</div>
                <ul className="flex flex-col gap-1.5 border-s border-default ps-3">
                  {toc.map((e) => <li key={e.id}><a href={`#${e.id}`} className="block text-sm leading-snug text-muted hover:text-primary">{e.text}</a></li>)}
                </ul>
              </nav>
            </aside>
          ) : null}
        </div>
      </Container>
    </>
  );
}
