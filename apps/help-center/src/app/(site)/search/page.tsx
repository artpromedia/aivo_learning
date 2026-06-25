import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { SearchX, ArrowRight, LifeBuoy } from "lucide-react";
import { Container } from "@/components/ui";
import { SearchBox } from "@/components/SearchBox";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SearchTelemetry } from "@/components/SearchTelemetry";
import { CategoryCard } from "@/components/Cards";
import { search, suggestedCategories } from "@/lib/search";
import { POPULAR_QUESTIONS, getArticleBySlug, countArticlesByCategory } from "@/content/source";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true }, // search results pages stay out of the index
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const t = await getTranslations("help.searchPage");
  const tc = await getTranslations("help.common");
  const locale = await getLocale();

  const results = query ? search(query, { locale, limit: 30 }) : [];

  return (
    <Container className="py-8">
      <Breadcrumbs items={[{ name: tc("helpHome"), href: "/" }, { name: t("title") }]} />
      <h1 className="mt-4 font-heading text-[28px] font-bold text-[#1C1733]">{t("title")}</h1>
      <div className="mt-4 max-w-2xl"><SearchBox size="lg" defaultValue={query} autoFocus={!query} /></div>

      {query ? <SearchTelemetry query={query} resultCount={results.length} locale={locale} /> : null}

      {!query ? (
        <NoQuery t={t} tc={tc} />
      ) : results.length === 0 ? (
        <NoResults query={query} t={t} tc={tc} />
      ) : (
        <div className="mt-6">
          <p className="mb-4 text-[14px] text-[#5B5470]" aria-live="polite">{t("resultsCount", { count: results.length, query })}</p>
          <ol className="flex flex-col gap-3">
            {results.map((r) => (
              <li key={r.slug}>
                <Link href={`/articles/${r.slug}`} className="group block rounded-[14px] border border-[#EFEAF8] bg-white p-4 transition hover:border-[#E0D6F7] hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2">
                  <div className="flex items-center gap-2 text-[12px] font-bold text-[#8A82A0]">
                    <span className="text-primary">{r.categoryTitle}</span>
                    {r.updatedAt ? <span>· {r.updatedAt.slice(0, 10)}</span> : null}
                  </div>
                  <div className="mt-0.5 text-[16px] font-bold text-[#1C1733] group-hover:text-primary">{r.title}</div>
                  <p className="mt-1 text-[14px] leading-relaxed text-[#5B5470]" dangerouslySetInnerHTML={{ __html: r.highlight }} />
                </Link>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Container>
  );
}

type Translator = Awaited<ReturnType<typeof getTranslations>>;

function NoQuery({ t, tc }: { t: Translator; tc: Translator }) {
  const popular = POPULAR_QUESTIONS.map((q) => ({ ...q, article: getArticleBySlug(q.slug) })).filter((x) => x.article).slice(0, 8);
  return (
    <div className="mt-8">
      <h2 className="mb-3 font-heading text-lg font-bold text-[#1C1733]">{t("popular")}</h2>
      <ul className="grid gap-2 md:grid-cols-2">
        {popular.map((q) => (
          <li key={q.slug}>
            <Link href={`/articles/${q.slug}`} className="inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#5B5470] hover:text-primary">
              <ArrowRight className="size-4 text-[#B7AFD0]" aria-hidden /> {q.q}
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
      <div className="flex items-start gap-3 rounded-[16px] border border-[#EFEAF8] bg-[#FBFAFE] p-6">
        <SearchX className="mt-0.5 size-6 shrink-0 text-[#9A93B4]" aria-hidden />
        <div>
          <h2 className="font-heading text-lg font-bold text-[#1C1733]">{t("noResultsTitle", { query })}</h2>
          <p className="mt-1 text-[15px] leading-relaxed text-[#5B5470]">{t("noResultsBody")}</p>
        </div>
      </div>

      {cats.length > 0 ? (
        <>
          <h3 className="mb-3 mt-8 font-heading text-base font-bold text-[#1C1733]">{t("tryCategories")}</h3>
          <div className="grid gap-[18px] md:grid-cols-2 lg:grid-cols-3">
            {cats.map((c) => <CategoryCard key={c.id} category={c} count={countArticlesByCategory(c.id)} articlesLabel={tc("articles")} />)}
          </div>
        </>
      ) : null}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#EAE4F7] bg-[#F4F1FB] px-5 py-4">
        <div className="flex items-center gap-2 text-[15px] font-bold text-[#1C1733]"><LifeBuoy className="size-5 text-primary" aria-hidden /> {t("stillNeedHelp")}</div>
        <Link href="/contact" className="inline-flex items-center gap-1.5 rounded-pill bg-gradient-primary px-4 py-2 text-sm font-semibold text-white shadow-purple">{tc("contactSupport")} <ArrowRight className="size-4" aria-hidden /></Link>
      </div>
    </div>
  );
}
