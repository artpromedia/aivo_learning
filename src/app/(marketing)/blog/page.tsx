import * as React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/marketing/JsonLd";
import {
  SITE_URL, SITE_NAME, organizationSchema, websiteSchema, softwareApplicationSchema, breadcrumbSchema,
} from "@/lib/seo";

const PATH = "/blog";
const POST_BG = ["#F3EEFE", "#E6F7F4", "#EAF1FE", "#FCE7F3", "#FEF7E6", "#F5ECFE"];

interface Post { emoji: string; tag: string; title: string; excerpt: string; date: string; read: number }

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketing.pages.blog.meta");
  const title = t("title");
  const description = t("description");
  return {
    title: { absolute: title },
    description,
    keywords: t("keywords"),
    alternates: { canonical: PATH },
    openGraph: { type: "website", url: `${SITE_URL}${PATH}`, siteName: SITE_NAME, title, description, images: [{ url: "/assets/aivo-logo-purple.png", width: 1200, height: 630, alt: SITE_NAME }] },
    twitter: { card: "summary_large_image", title, description, images: ["/assets/aivo-logo-purple.png"] },
  };
}

export default async function BlogPage() {
  const t = await getTranslations("marketing.pages.blog");
  const hero = t.raw("hero") as { eyebrow: string; title: string; sub: string };
  const posts = t.raw("posts") as Post[];
  const [featured, ...rest] = posts;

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
    },
    breadcrumbSchema([{ name: "Home", path: "/" }, { name: t("breadcrumb"), path: PATH }]),
  ];

  return (
    <>
      <JsonLd graph={graph} />

      {/* HERO */}
      <section className="relative overflow-hidden bg-[radial-gradient(ellipse_70%_75%_at_30%_0%,#EEE7FC_0%,transparent_60%)]">
        <div className="mx-auto max-w-[1080px] px-6 pb-10 pt-10">
          <nav aria-label="Breadcrumb" className="mb-6 text-[12.5px] font-bold text-[#8A82A0]">
            <Link href="/" className="hover:text-primary">Home</Link><span className="px-1.5">/</span>
            <span className="text-[#5B5470]">{t("breadcrumb")}</span>
          </nav>
          <span className="inline-flex items-center gap-2 rounded-pill bg-primary/10 px-3.5 py-1.5 text-[12.5px] font-extrabold uppercase tracking-wide text-primary-dark">{hero.eyebrow}</span>
          <h1 className="mt-4 max-w-[680px] font-heading text-[40px] font-bold leading-[1.07] tracking-[-0.5px] text-[#1C1733] sm:text-[50px]">{hero.title}</h1>
          <p className="mt-4 max-w-[620px] text-[17.5px] leading-relaxed text-[#5B5470]">{hero.sub}</p>
        </div>
      </section>

      <div className="mx-auto max-w-[1080px] px-6 pb-20 pt-4">
        {/* featured */}
        {featured ? (
          <article className="grid overflow-hidden rounded-[24px] border border-[#EFEAF8] bg-white shadow-card sm:grid-cols-[1fr_1.1fr]">
            <div className="flex min-h-[200px] items-center justify-center text-[72px]" style={{ background: POST_BG[0] }}>{featured.emoji}</div>
            <div className="flex flex-col justify-center p-7 sm:p-9">
              <span className="text-[11.5px] font-extrabold uppercase tracking-wide text-primary">{featured.tag}</span>
              <h2 className="mt-2 font-heading text-[26px] font-bold leading-snug text-ink">{featured.title}</h2>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{featured.excerpt}</p>
              <span className="mt-4 text-[12.5px] text-[#A8A2BC]">{featured.date} · {t("readTime", { n: featured.read })}</span>
            </div>
          </article>
        ) : null}

        {/* rest */}
        <div className="mt-6 grid gap-[22px] md:grid-cols-2 lg:grid-cols-3">
          {rest.map((p, i) => (
            <article key={p.title} className="overflow-hidden rounded-[20px] border border-[#EFEAF8] bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-purple">
              <div className="flex h-[140px] items-center justify-center text-[46px]" style={{ background: POST_BG[(i + 1) % POST_BG.length] }}>{p.emoji}</div>
              <div className="p-5">
                <span className="text-[11.5px] font-extrabold uppercase tracking-wide text-primary">{p.tag}</span>
                <h3 className="mb-1.5 mt-2 font-heading text-lg font-bold leading-snug text-ink">{p.title}</h3>
                <p className="mb-2.5 text-sm leading-relaxed text-muted">{p.excerpt}</p>
                <span className="text-[12.5px] text-[#A8A2BC]">{p.date} · {t("readTime", { n: p.read })}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
