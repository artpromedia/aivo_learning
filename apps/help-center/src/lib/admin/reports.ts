/**
 * Content-integrity reports. The single source of the broken-link, stale-content,
 * missing-owner, draft-exposure, and popular-question checks — reused by the admin
 * Reports page, the `content:check` gate script, and the test suite.
 */
import { ALL_ARTICLES } from "@/content/articles";
import { CATEGORIES } from "@/content/categories";
import { POPULAR_QUESTIONS, listPublicArticles } from "@/content/source";
import { isPastReviewDeadline } from "@/lib/format";
import type { HelpArticle } from "@/content/types";

const LINK_TOKEN = /\((article|category):([a-z0-9-]+)\)/g;

const ARTICLE_SLUGS = new Set(ALL_ARTICLES.map((a) => a.slug));
const CATEGORY_SLUGS = new Set(CATEGORIES.map((c) => c.slug));

export interface BrokenLink { from: string; kind: "article" | "category" | "related"; to: string }

/** Extract internal link tokens (article:/category:) from an article's blocks. */
function linksIn(article: HelpArticle): { kind: "article" | "category"; to: string }[] {
  const out: { kind: "article" | "category"; to: string }[] = [];
  const text = JSON.stringify(article.blocks);
  for (const m of text.matchAll(LINK_TOKEN)) out.push({ kind: m[1] as "article" | "category", to: m[2] });
  return out;
}

/** Internal links pointing at non-existent articles/categories. */
export function brokenLinks(): BrokenLink[] {
  const broken: BrokenLink[] = [];
  for (const a of ALL_ARTICLES) {
    for (const l of linksIn(a)) {
      if (l.kind === "article" && !ARTICLE_SLUGS.has(l.to)) broken.push({ from: a.slug, kind: "article", to: l.to });
      if (l.kind === "category" && !CATEGORY_SLUGS.has(l.to)) broken.push({ from: a.slug, kind: "category", to: l.to });
    }
    for (const rel of a.related ?? []) {
      if (!ARTICLE_SLUGS.has(rel)) broken.push({ from: a.slug, kind: "related", to: rel });
    }
  }
  return broken;
}

/** Published, public articles past their review deadline. */
export function staleArticles(now: Date = new Date()): HelpArticle[] {
  return listPublicArticles().filter((a) => isPastReviewDeadline(a.expiresReviewAt, now));
}

/** Published articles missing a content owner. */
export function missingOwners(): HelpArticle[] {
  return ALL_ARTICLES.filter((a) => a.status === "published" && (!a.owner || a.owner.trim() === ""));
}

/** Draft/in-review/archived articles that would be exposed on the public surface. */
export function draftsExposedPublicly(): HelpArticle[] {
  return listPublicArticles().filter((a) => a.status !== "published" || a.visibility !== "public");
}

/** Categories with no published public articles (would render an empty card). */
export function emptyCategories(): string[] {
  const counts = new Map<string, number>();
  for (const a of listPublicArticles()) counts.set(a.categoryId, (counts.get(a.categoryId) ?? 0) + 1);
  return CATEGORIES.filter((c) => (counts.get(c.id) ?? 0) === 0).map((c) => c.slug);
}

/** Popular questions whose target article doesn't resolve to a public article. */
export function unresolvedPopularQuestions(): string[] {
  const pub = new Set(listPublicArticles().map((a) => a.slug));
  return POPULAR_QUESTIONS.filter((q) => !pub.has(q.slug)).map((q) => q.slug);
}

export interface IntegrityReport {
  brokenLinks: BrokenLink[];
  staleArticles: { slug: string; expiresReviewAt?: string }[];
  missingOwners: string[];
  draftsExposedPublicly: string[];
  emptyCategories: string[];
  unresolvedPopularQuestions: string[];
  totals: { articles: number; publicArticles: number; categories: number };
}

export function buildIntegrityReport(now: Date = new Date()): IntegrityReport {
  return {
    brokenLinks: brokenLinks(),
    staleArticles: staleArticles(now).map((a) => ({ slug: a.slug, expiresReviewAt: a.expiresReviewAt })),
    missingOwners: missingOwners().map((a) => a.slug),
    draftsExposedPublicly: draftsExposedPublicly().map((a) => a.slug),
    emptyCategories: emptyCategories(),
    unresolvedPopularQuestions: unresolvedPopularQuestions(),
    totals: { articles: ALL_ARTICLES.length, publicArticles: listPublicArticles().length, categories: CATEGORIES.length },
  };
}
