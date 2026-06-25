import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { HelpArticle, HelpCategory } from "@/content/types";
import { CategoryIcon } from "./Icon";

/**
 * Category card — a real <Link> (not a div with onClick), so it's keyboard
 * reachable and announced as a link. The whole card is the link target.
 */
export function CategoryCard({ category, count, articlesLabel }: { category: HelpCategory; count: number; articlesLabel: string }) {
  return (
    <Link
      href={`/${category.slug}`}
      className="group flex flex-col rounded-[18px] border border-[#EFEAF8] bg-[#FBFAFE] p-6 transition hover:-translate-y-0.5 hover:border-[#E0D6F7] hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <div className="mb-3 flex items-center gap-3">
        <span
          className="flex size-11 items-center justify-center rounded-[14px] text-[22px]"
          style={{ backgroundColor: "color-mix(in srgb, " + category.accent + " 14%, white)" }}
          aria-hidden
        >
          {category.emoji}
        </span>
        <CategoryIcon name={category.icon} className="size-5" color={category.accent} />
      </div>
      <h3 className="font-heading text-lg font-bold text-[#1C1733]">{category.title}</h3>
      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-[#5B5470]">{category.description}</p>
      <span className="mt-3 inline-flex items-center gap-1 text-[13px] font-bold text-primary">
        {count} {articlesLabel}
        <ArrowRight className="size-3.5 transition group-hover:translate-x-0.5" aria-hidden />
      </span>
    </Link>
  );
}

/** Article row used in lists (category pages, search, related). */
export function ArticleListItem({ article, badge }: { article: Pick<HelpArticle, "slug" | "title" | "summary">; badge?: string }) {
  return (
    <Link
      href={`/articles/${article.slug}`}
      className="group flex items-start gap-3 rounded-[14px] border border-[#EFEAF8] bg-white p-4 transition hover:border-[#E0D6F7] hover:shadow-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-[15.5px] font-bold text-[#1C1733] group-hover:text-primary">{article.title}</span>
          {badge ? <span className="rounded-pill bg-[#F3EEFE] px-2 py-0.5 text-[11px] font-bold text-primary">{badge}</span> : null}
        </div>
        <p className="mt-1 line-clamp-2 text-[14px] leading-relaxed text-[#5B5470]">{article.summary}</p>
      </div>
      <ArrowRight className="mt-1 size-4 shrink-0 text-[#B7AFD0] transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
    </Link>
  );
}
