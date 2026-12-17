import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { BlogArticle } from "@/components/public-site/BlogPages";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, CalendarDays, Clock, BookOpen } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import { parseLegalMarkdown } from "@/lib/legal-markdown";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema, breadcrumbSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";
import { getDb } from "@/server/db/client";
import { getPublishedPost } from "@/server/services/blog/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fmtDate = (d: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await getPublishedPost(await getDb(), slug);
  if (!post) return {};
  const path = `/blog/${post.slug}`;
  const title = `${post.title} — Aivo Learning Blog`;
  const description = post.excerpt || post.title;
  return {
    title: { absolute: title },
    description,
    alternates: await localizedAlternates(path),
    openGraph: {
      ...(await marketingOpenGraph({ title, description, path, type: "article" })),
      publishedTime: (post.publishedAt ?? post.createdAt)?.toISOString?.(),
      authors: [post.authorName],
    },
    twitter: { card: "summary_large_image", title, description},
  };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPublishedPost(await getDb(), slug);
  if (!post) notFound();
  const t = await getTranslations("marketing.pages.blog");
  const tc = await getTranslations("marketing.common");
  const path = `/blog/${post.slug}`;
  const { body } = parseLegalMarkdown(post.body);
  const published = (post.publishedAt ?? post.createdAt) as Date;

  const graph = [
    organizationSchema(), websiteSchema(),
    {
      "@type": "BlogPosting",
      "@id": `${SITE_URL}${path}#article`,
      headline: post.title,
      description: post.excerpt,
      articleBody: post.body,
      url: `${SITE_URL}${path}`,
      mainEntityOfPage: `${SITE_URL}${path}`,
      datePublished: published?.toISOString?.(),
      dateModified: (post.updatedAt as Date)?.toISOString?.(),
      author: { "@type": "Organization", name: post.authorName, url: SITE_URL },
      publisher: { "@id": `${SITE_URL}/#organization` },
      image: abs("/assets/aivo-logo-purple.png"),
      articleSection: post.tag,
    },
    breadcrumbSchema([
      { name: tc("home"), path: "/" },
      { name: t("breadcrumb"), path: "/blog" },
      { name: post.title, path },
    ]),
  ];

  if (oneProductPublicSiteEnabled()) {
    return (
      <>
        <JsonLd graph={graph} />
        {await BlogArticle({ post, body })}
      </>
    );
  }

  return (
    <MarketingSurface variant="article">
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-canvas">
        <div className="mx-auto max-w-[760px] px-6 pb-8 pt-10">
          <nav aria-label="Breadcrumb" className="mb-6 text-xs font-bold text-muted-strong">
            <Link href="/" className="hover:text-ink">{tc("home")}</Link><span className="px-1.5">/</span>
            <Link href="/blog" className="hover:text-ink">{t("breadcrumb")}</Link><span className="px-1.5">/</span>
            <span aria-current="page" className="text-muted">{post.tag}</span>
          </nav>
          <div className="flex items-center gap-3">
            <span className="grid size-12 place-items-center rounded-lg bg-white text-2xl" aria-hidden><BookOpen className="size-6 text-action" aria-hidden /></span>
            <span className="rounded-pill bg-surface px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-muted-strong">{post.tag}</span>
          </div>
          <h1 className="mt-5 font-heading text-3xl font-bold leading-[1.12] tracking-[-0.3px] text-ink sm:text-4xl">{post.title}</h1>
          {post.excerpt ? <p className="mt-4 text-lg leading-relaxed text-muted">{post.excerpt}</p> : null}
          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-semibold text-muted-strong">
            <span>{post.authorName}</span>
            <span className="inline-flex items-center gap-1.5"><CalendarDays className="size-3.5" aria-hidden /> {fmtDate(published)}</span>
            <span className="inline-flex items-center gap-1.5"><Clock className="size-3.5" aria-hidden /> {t("readTime", { n: post.readMinutes })}</span>
          </div>
        </div>
      </section>

      {/* BODY */}
      <div className="mx-auto max-w-[760px] px-6 pb-16 pt-6">
        <article>{body}</article>

        <div className="mt-12 border-t border-[#ECE7F6] pt-7">
          <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm font-extrabold text-ink hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> {t("breadcrumb")}
          </Link>
        </div>
      </div>
    </>
    </MarketingSurface>
  );
}
