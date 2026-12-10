import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { Container } from "@/components/ui";
import { SearchBox } from "@/components/SearchBox";
import { JsonLd } from "@/components/JsonLd";
import { TrackView } from "@/components/Analytics";
import { CATEGORIES } from "@/content/categories";
import {
  POPULAR_QUESTIONS, getArticleBySlug, getRecentlyUpdated,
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
  const d = await getTranslations("help.discover");
  const locale = await getLocale();
  const recent = getRecentlyUpdated(6);

  // FAQ structured data — only the questions actually visible below (with linked answers).
  const popular = POPULAR_QUESTIONS.map((q) => ({ ...q, article: getArticleBySlug(q.slug) })).filter((q) => q.article).slice(0, 8);
  const faqLd = faqSchema(popular.map((q) => ({ q: q.q, a: q.article!.summary })));

  return (
    <>
      <JsonLd graph={[organizationSchema(), websiteSchema(), faqLd]} />
      <TrackView event={{ type: "homepage_view" }} />

      <section className="guide-hero">
        <Container>
          <p className="guide-kicker">{tc("helpCenter")}</p>
          <h1>{d.rich("hero", { em: (text) => <em>{text}</em> })}</h1>
          <p>{d("intro")}</p>
          <SearchBox />
          <nav aria-label={t("helpfulLinks")} className="guide-links">
            <Link href="/contact">{t("contactLink")}</Link>
            <Link href="/privacy">{d("privacy")}</Link>
            <Link href="/safety">{d("safety")}</Link>
          </nav>
        </Container>
      </section>

      <section className="guide-section">
        <Container>
          <h2>{t("popularTitle")}</h2>
          <ul className="guide-list" lang="en">
            {popular.map(({ slug, q }) => (
              <li key={slug}><Link href={`/articles/${slug}`}><span dir="auto">{q}</span></Link></li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="guide-section guide-topics">
        <Container>
          <h2 id="categories">{t("browseTitle")}</h2>
          <ul className="guide-list" lang="en">
            {CATEGORIES.map(({ id, slug, title }) => (
              <li key={id}><Link href={`/${slug}`}><span dir="auto">{title}</span></Link></li>
            ))}
          </ul>
        </Container>
      </section>

      <section className="guide-section">
        <Container>
          <h2>{t("recentTitle")}</h2>
          <ul className="guide-list">
            {recent.map((article) => (
              <li key={article.slug}>
                <Link href={`/articles/${article.slug}`}>
                  <span><span lang={article.locale} dir="auto">{article.title}</span>
                    <time dateTime={article.updatedAt}>{formatDate(article.updatedAt, locale)}</time>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <nav aria-label={t("helpfulLinks")} className="guide-links">
            <a href={STATUS_URL}>{t("statusTitle")}</a>
            <Link href="/privacy-data">{t("privacyLink")}</Link>
            <Link href="/accessibility">{t("accessibilityLink")}</Link>
            <Link href="/contact">{t("contactLink")}</Link>
          </nav>
        </Container>
      </section>
    </>
  );
}
