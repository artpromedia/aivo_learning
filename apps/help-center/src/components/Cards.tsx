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
      className="group flex flex-col rounded-card border border-default bg-card p-5 transition hover:border-primary hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:p-6"
    >
      <div className="mb-3 flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-sm bg-surface-hover text-primary" aria-hidden>
          <CategoryIcon name={category.icon} className="size-5" />
        </span>
      </div>
      <h3 className="font-heading text-lg font-semibold text-ink">{category.title}</h3>
      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-ink-2">{category.description}</p>
      <span className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-primary">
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
      className="group flex items-start gap-3 rounded-card border border-default bg-card p-4 transition hover:border-primary hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-base font-semibold text-ink group-hover:text-primary">{article.title}</span>
          {badge ? <span className="rounded-pill bg-surface-hover px-2 py-0.5 text-xs font-bold text-primary">{badge}</span> : null}
        </div>
        <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-ink-2">{article.summary}</p>
      </div>
      <ArrowRight className="mt-1 size-4 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden />
    </Link>
  );
}
