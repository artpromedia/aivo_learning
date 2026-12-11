import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { SearchX, ArrowRight, LifeBuoy } from "lucide-react";
import { Container } from "@/components/ui";
import { PageHeader } from "@/components/page-kit";
import { SearchBox } from "@/components/SearchBox";
import { SearchTelemetry } from "@/components/SearchTelemetry";
import { CategoryCard } from "@/components/Cards";
import { findGuides } from "@/lib/public-guides";
import { suggestedCategories } from "@/lib/search";
import { POPULAR_QUESTIONS, getArticleBySlug, countArticlesByCategory } from "@/content/source";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true }, // search results pages stay out of the index
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; audience?: string; category?: string }> }) {
  const t = await getTranslations("help.searchPage");
  const tc = await getTranslations("help.common");
  const locale = await getLocale();

  const { query, audience, category, results, language } = findGuides(await searchParams, locale);
  const filtered = Boolean(category || audience);
  const d = await getTranslations("help.discover");

  return (
    <>
    <PageHeader crumbs={[{ name: tc("helpHome"), href: "/" }, { name: t("title") }]} title={t("title")} description={category?.title}>
      <SearchBox key={JSON.stringify([query, audience, category?.slug])} defaultValue={query}
        category={category?.slug} defaultRole={audience} autoFocus={!query && !filtered} />
      {(query || filtered) && <Link href="/search" className="guide-reset">{d("reset")}</Link>}
    </PageHeader>
    <Container className="py-8">

      {query ? <SearchTelemetry query={query} resultCount={results.length} locale={locale} /> : null}

      {!query && !filtered ? (
        <NoQuery t={t} tc={tc} />
      ) : results.length === 0 ? (
        query ? <NoResults query={query} t={t} tc={tc} /> : <p role="status">{t("noResultsBody")}</p>
      ) : (
        <div className="mt-6">
          <p className="mb-4 text-sm text-muted" aria-live="polite">{query ? t("resultsCount", { count: results.length, query }) : d("total", {count: results.length})}</p>
          <ol lang={language} dir="auto" className="guide-results">
            {results.map((r) => (
              <li key={r.slug}>
                <Link href={`/articles/${r.slug}`} className="group block rounded-md border border-default bg-canvas p-4 transition hover:border-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-muted">
                    <span className="text-primary">{r.categoryTitle}</span>
                    {r.updatedAt ? <span>· {r.updatedAt.slice(0, 10)}</span> : null}
                  </div>
                  <div className="mt-0.5 text-base font-bold text-ink group-hover:text-primary">{r.title}</div>
                  <p className="mt-1 text-sm leading-relaxed text-muted" >{r.summary}</p>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Container>
    </>
  );
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;

function NoQuery({ t, tc }: { t: Translator; tc: Translator }) {
  const popular = POPULAR_QUESTIONS.map((q) => ({ ...q, article: getArticleBySlug(q.slug) })).filter((x) => x.article).slice(0, 8);
  return (
    <div className="mt-8">
      <h2 className="mb-3 font-heading text-lg font-bold text-ink">{t("popular")}</h2>
      <ul className="grid gap-2 md:grid-cols-2">
        {popular.map((q) => (
          <li key={q.slug}>
            <Link href={`/articles/${q.slug}`} className="inline-flex items-center gap-1.5 text-base font-semibold text-muted hover:text-primary">
              <ArrowRight className="size-4 text-muted" aria-hidden /> {q.q}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function NoResults({ query, t, tc }: { query: string; t: Translator; tc: Translator }) {
  const cats = suggestedCategories(query, 6);
  return (
    <div className="mt-8">
      <div className="flex items-start gap-3 rounded-lg border border-default bg-surface p-6">
        <SearchX className="mt-0.5 size-6 shrink-0 text-muted" aria-hidden />
        <div>
          <h2 className="font-heading text-lg font-bold text-ink">{t("noResultsTitle", { query })}</h2>
          <p className="mt-1 text-base leading-relaxed text-muted">{t("noResultsBody")}</p>
        </div>
      </div>

      {cats.length > 0 ? (
        <>
          <h3 className="mb-3 mt-8 font-heading text-base font-bold text-ink">{t("tryCategories")}</h3>
          <div className="grid gap-[18px] md:grid-cols-2 lg:grid-cols-3">
            {cats.map((c) => <CategoryCard key={c.id} category={c} count={countArticlesByCategory(c.id)} articlesLabel={tc("articles")} />)}
          </div>
        </>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-default bg-surface px-5 py-4">
        <div className="flex items-center gap-2 text-base font-bold text-ink"><LifeBuoy className="size-5 text-primary" aria-hidden /> {t("stillNeedHelp")}</div>
        <Link href="/contact" className="inline-flex items-center gap-1.5 rounded-pill bg-action hover:bg-action-hover px-4 py-2 text-sm font-semibold text-action-fg ">{tc("contactSupport")} <ArrowRight className="size-4" aria-hidden /></Link>
      </div>
    </div>
  );
}
