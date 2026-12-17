import { MarketingSurface } from "@/components/marketing/inner-pages/MarketingSurface";
import { BlogIndex } from "@/components/public-site/BlogPages";
import { oneProductPublicSiteEnabled } from "@/lib/one-product/area-flags";
import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { JsonLd } from "@/components/marketing/JsonLd";
import {
  SITE_URL, SITE_NAME, abs, organizationSchema, websiteSchema, softwareApplicationSchema, breadcrumbSchema,
  localizedAlternates, marketingOpenGraph,
} from "@/lib/seo";
import { getDb } from "@/server/db/client";
import { listPublishedPosts } from "@/server/services/blog/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PATH = "/blog";
const fmtDate = (d: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.pages.blog.meta");
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: await localizedAlternates(PATH),
    openGraph: await marketingOpenGraph({ title, description, path: PATH }),
    twitter: { card: "summary_large_image", title, description},
  };
}

const photos = ["elementary","middle","early-primary","high-school","preschool"] as const;
function ArticlePhoto({index}:{index:number}) {
  return <Image src={`/gate3/${photos[index % photos.length]}.webp`} alt="" width={1000} height={700}
    className={index===0?"h-full min-h-[200px] w-full object-cover":"h-[190px] w-full object-cover"} unoptimized />;
}
export default async function BlogPage({searchParams}:{searchParams:Promise<{topic?:string|string[]}>}) {
  const t = await getTranslations("marketing.pages.blog");
  const tc = await getTranslations("marketing.common");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const posts = await listPublishedPosts(await getDb());
  const requested = (await searchParams).topic;
  const topics = [...new Set(posts.flatMap(({tag}) => tag?.trim() ? [tag] : []))];
  const topic = typeof requested === "string" && topics.includes(requested) ? requested : "";
  const [featured, ...rest] = topic ? posts.filter(p=>p.tag===topic) : posts;

  const graph = [
    organizationSchema(), websiteSchema(), softwareApplicationSchema(),
    {
      "@type": "Blog",
      "@id": `${SITE_URL}${PATH}#webpage`,
      url: `${SITE_URL}${PATH}`,
      name: t("meta.title"),
      description: t("meta.description"),
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#organization` },
      blogPost: posts.map((p) => ({
        "@type": "BlogPosting",
        headline: p.title,
        description: p.excerpt,
        url: abs(`${PATH}/${p.slug}`),
        datePublished: (p.publishedAt ?? p.createdAt)?.toISOString?.() ?? undefined,
        author: { "@type": "Organization", name: p.authorName },
      })),
    },
    breadcrumbSchema([{ name: tc("home"), path: "/" }, { name: t("breadcrumb"), path: PATH }]),
  ];

  if (oneProductPublicSiteEnabled()) {
    return (
      <>
        <JsonLd graph={graph} />
        {await BlogIndex({ posts, topics, topic })}
      </>
    );
  }

  return (
    <MarketingSurface variant="editorial">
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-canvas">
        <div className="mx-auto max-w-[1080px] px-6 pb-10 pt-10">
          <nav aria-label="Breadcrumb" className="mb-6 text-xs font-bold text-muted-strong">
            <Link href="/" className="hover:text-ink">{tc("home")}</Link><span className="px-1.5">/</span>
            <span aria-current="page" className="text-muted">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-surface px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wide text-muted-strong">{hero.eyebrow}</span>
          <h1 className="mt-4 max-w-[680px] font-heading text-4xl font-bold leading-[1.07] tracking-[-0.5px] text-ink sm:text-5xl">{hero.title}</h1>
          <p className="mt-4 max-w-[620px] text-lg leading-relaxed text-muted">{hero.sub}</p>
        </div>
      </section>

      <div className="mx-auto max-w-[1080px] px-6 pb-20 pt-4">
        {topics.length>1 && <nav aria-label={t("breadcrumb")} className="my-6 flex flex-wrap justify-center gap-3">
          {["",...topics].map(tag=><Link key={tag} className="inline-flex min-h-11 items-center rounded-full border border-default px-5 py-2 font-semibold text-ink aria-[current=page]:bg-action aria-[current=page]:text-white" href={tag ? PATH+"?topic="+encodeURIComponent(tag):PATH} aria-current={topic===tag?"page":undefined}>{tag||t("breadcrumb")}</Link>)}
        </nav>}
        {posts.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#E3D9F7] bg-canvas p-12 text-center text-base text-muted">{tc("noPostsYet")}</div>
        ) : (
          <>
            {/* featured */}
            {featured ? (
              <Link href={`${PATH}/${featured.slug}`} className="group grid overflow-hidden rounded-lg border border-default bg-white transition hover:-translate-y-0.5 hover:shadow-card sm:grid-cols-[1fr_1.1fr]">
                <ArticlePhoto index={0} />
                <div className="flex flex-col justify-center p-7 sm:p-9">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-muted-strong">{featured.tag}</span>
                  <h2 className="mt-2 font-heading text-2xl font-bold leading-snug text-ink group-hover:text-ink">{featured.title}</h2>
                  <p className="mt-3 text-base leading-relaxed text-muted">{featured.excerpt}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-strong">{fmtDate(featured.publishedAt)} · {t("readTime", { n: featured.readMinutes })} <ArrowRight className="size-3.5 text-ink transition group-hover:translate-x-0.5" aria-hidden /></span>
                </div>
              </Link>
            ) : null}

            {/* rest */}
            <div className="mt-6 grid gap-[22px] md:grid-cols-2 lg:grid-cols-3">
              {rest.map((p,index) => (
                <Link key={p.id} href={`${PATH}/${p.slug}`} className="group overflow-hidden rounded-lg border border-default bg-white transition hover:-translate-y-0.5 hover:shadow-card">
                  <ArticlePhoto index={index+1} />
                  <div className="p-5">
                    <span className="text-xs font-extrabold uppercase tracking-wide text-muted-strong">{p.tag}</span>
                    <h3 className="mb-1.5 mt-2 font-heading text-lg font-bold leading-snug text-ink group-hover:text-ink">{p.title}</h3>
                    <p className="mb-2.5 text-sm leading-relaxed text-muted">{p.excerpt}</p>
                    <span className="text-xs text-muted-strong">{fmtDate(p.publishedAt)} · {t("readTime", { n: p.readMinutes })}</span>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </>
    </MarketingSurface>
  );
}
