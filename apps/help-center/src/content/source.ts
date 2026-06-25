/**
 * Content source — the single data-access layer for help content.
 *
 * It currently reads the file-backed seed catalog (src/content/articles/*),
 * which makes published public articles render statically with no runtime DB
 * dependency (fast, CDN-cacheable, no authenticated API call on the public path).
 * Swapping to the Postgres store (packages/db help_* tables) means replacing the
 * bodies of these functions — the rest of the app depends only on this contract.
 */
import { ALL_ARTICLES } from "./articles";
import { CATEGORIES, FEATURED_CATEGORIES, getCategory, getCategoryById } from "./categories";
import { isPublicArticle, type HelpArticle, type HelpAudience, type HelpCategory } from "./types";

export { CATEGORIES, FEATURED_CATEGORIES, getCategory, getCategoryById };
export type { HelpArticle, HelpCategory, HelpAudience };

/** A viewer's authorization context. Public/anonymous by default. */
export interface Viewer {
  authenticated: boolean;
  /** Audiences the viewer belongs to (e.g. ["parent"]). Empty for anonymous. */
  audiences: HelpAudience[];
  /** Internal staff (support/platform_admin) may see internal articles. */
  internal: boolean;
}

export const PUBLIC_VIEWER: Viewer = { authenticated: false, audiences: [], internal: false };

/** Can this viewer see this article? Drafts/archived are never visible publicly. */
export function canView(article: HelpArticle, viewer: Viewer = PUBLIC_VIEWER): boolean {
  if (article.status !== "published") return false;
  if (article.visibility === "public") return true;
  if (article.visibility === "authenticated") return viewer.authenticated;
  if (article.visibility === "internal") return viewer.internal;
  return false;
}

/** All articles a viewer may see. */
export function listVisibleArticles(viewer: Viewer = PUBLIC_VIEWER): HelpArticle[] {
  return ALL_ARTICLES.filter((a) => canView(a, viewer));
}

/** Strictly public, published articles (sitemap, public search corpus, metadata). */
export function listPublicArticles(): HelpArticle[] {
  return ALL_ARTICLES.filter(isPublicArticle);
}

/** Full unfiltered catalog — admin only. */
export function listAllArticlesAdmin(): HelpArticle[] {
  return [...ALL_ARTICLES];
}

export function getArticleBySlug(slug: string, viewer: Viewer = PUBLIC_VIEWER): HelpArticle | undefined {
  const article = ALL_ARTICLES.find((a) => a.slug === slug);
  if (!article) return undefined;
  return canView(article, viewer) ? article : undefined;
}

/** Does a slug exist at all (any status)? Used by the broken-link gate. */
export function articleSlugExists(slug: string): boolean {
  return ALL_ARTICLES.some((a) => a.slug === slug);
}

export function getArticlesByCategory(categoryId: string, viewer: Viewer = PUBLIC_VIEWER): HelpArticle[] {
  return listVisibleArticles(viewer).filter((a) => a.categoryId === categoryId);
}

/** Articles in a category, grouped by the category's subcategory groups. */
export function getGroupedCategoryArticles(
  category: HelpCategory,
  viewer: Viewer = PUBLIC_VIEWER,
): { group: { id: string; title: string }; articles: HelpArticle[] }[] {
  const inCat = getArticlesByCategory(category.id, viewer);
  const grouped = category.groups.map((group) => ({
    group,
    articles: inCat.filter((a) => a.subcategoryId === group.id),
  }));
  // Any article without a recognized subcategory falls into an "More" bucket.
  const known = new Set(category.groups.map((g) => g.id));
  const ungrouped = inCat.filter((a) => !a.subcategoryId || !known.has(a.subcategoryId));
  if (ungrouped.length) grouped.push({ group: { id: "more", title: "More" }, articles: ungrouped });
  return grouped.filter((g) => g.articles.length > 0);
}

export function getFeaturedCategoryArticles(categoryId: string, limit = 3, viewer: Viewer = PUBLIC_VIEWER): HelpArticle[] {
  return getArticlesByCategory(categoryId, viewer).slice(0, limit);
}

export function getRelatedArticles(article: HelpArticle, viewer: Viewer = PUBLIC_VIEWER, limit = 4): HelpArticle[] {
  const out: HelpArticle[] = [];
  // Explicit related links first.
  for (const slug of article.related ?? []) {
    const a = getArticleBySlug(slug, viewer);
    if (a && a.slug !== article.slug) out.push(a);
  }
  // Fill from the same category.
  if (out.length < limit) {
    for (const a of getArticlesByCategory(article.categoryId, viewer)) {
      if (a.slug !== article.slug && !out.some((x) => x.slug === a.slug)) out.push(a);
      if (out.length >= limit) break;
    }
  }
  return out.slice(0, limit);
}

/** Previous/next within the same category (stable authored order). */
export function getAdjacentArticles(article: HelpArticle, viewer: Viewer = PUBLIC_VIEWER): { prev?: HelpArticle; next?: HelpArticle } {
  const inCat = getArticlesByCategory(article.categoryId, viewer);
  const i = inCat.findIndex((a) => a.slug === article.slug);
  if (i === -1) return {};
  return { prev: inCat[i - 1], next: inCat[i + 1] };
}

export function getRecentlyUpdated(limit = 6, viewer: Viewer = PUBLIC_VIEWER): HelpArticle[] {
  return [...listVisibleArticles(viewer)]
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
    .slice(0, limit);
}

export function getArticlesForAudience(audience: HelpAudience, viewer: Viewer = PUBLIC_VIEWER, limit = 6): HelpArticle[] {
  return listVisibleArticles(viewer)
    .filter((a) => a.audiences.includes(audience))
    .slice(0, limit);
}

export function countArticlesByCategory(categoryId: string, viewer: Viewer = PUBLIC_VIEWER): number {
  return getArticlesByCategory(categoryId, viewer).length;
}

/**
 * Popular questions for the homepage. Each links to a complete, reviewed article
 * (never a disconnected accordion) — verified to resolve by the broken-link gate.
 */
export const POPULAR_QUESTIONS: { q: string; slug: string }[] = [
  { q: "How do I add a learner?", slug: "add-a-learner" },
  { q: "How does AIVO personalize lessons?", slug: "how-lessons-adapt" },
  { q: "How do I complete the parent assessment?", slug: "complete-parent-assessment" },
  { q: "What happens during the learner baseline?", slug: "the-learner-baseline-explained" },
  { q: "How do I invite a teacher, therapist, or caregiver?", slug: "invite-your-care-team" },
  { q: "How do AIVO Free, Pro, Premium, and Enterprise differ?", slug: "plans-and-entitlements" },
  { q: "Why is a tutor locked?", slug: "locked-tutors-and-subjects" },
  { q: "How do I request an upgrade?", slug: "request-an-upgrade" },
  { q: "How do school curriculum and holiday learning work?", slug: "school-term-and-holiday-learning" },
  { q: "How do I manage accessibility settings?", slug: "manage-accessibility-settings" },
  { q: "How do I reset my password?", slug: "reset-a-password" },
  { q: "How do I contact support?", slug: "contact-support" },
];

/** Role → primary category shortcuts for context-aware help. */
export const ROLE_SHORTCUTS: { audience: HelpAudience; label: string; categorySlugs: string[] }[] = [
  { audience: "parent", label: "Parents", categorySlugs: ["getting-started", "families-care-teams", "curriculum-assessments", "billing-plans"] },
  { audience: "learner", label: "Learners", categorySlugs: ["learner-experience", "ai-tutors", "accessibility", "troubleshooting"] },
  { audience: "teacher", label: "Teachers", categorySlugs: ["teachers", "curriculum-assessments", "families-care-teams", "account-security"] },
  { audience: "therapist", label: "Therapists", categorySlugs: ["therapists", "accessibility", "families-care-teams", "privacy-data"] },
  { audience: "caregiver", label: "Caregivers", categorySlugs: ["caregivers", "getting-started", "accessibility", "troubleshooting"] },
  { audience: "school_admin", label: "School admins & SPED leads", categorySlugs: ["schools-districts", "integrations-rostering", "privacy-data", "billing-plans"] },
  { audience: "district_admin", label: "District admins", categorySlugs: ["schools-districts", "integrations-rostering", "privacy-data", "billing-plans"] },
];
