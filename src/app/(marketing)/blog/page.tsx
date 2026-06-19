import * as React from "react";
import { getTranslations } from "next-intl/server";
import { PageHero } from "@/components/marketing/PageHero";

const POST_BG = ["#F3EEFE", "#E6F7F4", "#EAF1FE", "#FCE7F3", "#FEF7E6", "#F5ECFE"];

interface Post {
  emoji: string;
  tag: string;
  title: string;
  excerpt: string;
  date: string;
  read: number;
}

export default async function BlogPage() {
  const t = await getTranslations("marketing.pages.blog");
  const posts = t.raw("posts") as Post[];

  return (
    <>
      <PageHero eyebrow={t("title")} title={t("sub")} align="left" />
      <div className="mx-auto max-w-[1080px] px-6 pb-16 pt-2">
        <div className="grid gap-[22px] md:grid-cols-2 lg:grid-cols-3">
          {posts.map((p, i) => (
            <article
              key={p.title}
              className="overflow-hidden rounded-[20px] border border-[#EFEAF8] bg-white shadow-card"
            >
              <div
                className="flex h-[140px] items-center justify-center text-[46px]"
                style={{ background: POST_BG[i % POST_BG.length] }}
              >
                {p.emoji}
              </div>
              <div className="p-5">
                <span className="text-[11.5px] font-extrabold uppercase tracking-wide text-primary">
                  {p.tag}
                </span>
                <h3 className="mb-1.5 mt-2 font-heading text-lg font-bold leading-snug text-[#1C1733]">
                  {p.title}
                </h3>
                <p className="mb-2.5 text-sm leading-relaxed text-[#5B5470]">{p.excerpt}</p>
                <span className="text-[12.5px] text-[#A8A2BC]">
                  {p.date} · {t("readTime", { n: p.read })}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  );
}
