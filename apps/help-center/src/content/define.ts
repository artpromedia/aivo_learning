import type { ArticleBlock, HelpArticle, HelpAudience, HelpStatus, HelpVisibility, ProductArea } from "./types";

/**
 * Seed timestamps for the initial reviewed catalog. Editing an article through
 * the admin workflow updates these in the Postgres store; the file catalog uses
 * fixed, review-dated values so "last updated / last reviewed / review by" are
 * meaningful and the stale-content gate has real deadlines to check.
 */
const SEED = {
  createdAt: "2026-05-04T00:00:00.000Z",
  publishedAt: "2026-06-01T00:00:00.000Z",
  updatedAt: "2026-06-15T00:00:00.000Z",
  lastReviewedAt: "2026-06-15T00:00:00.000Z",
  expiresReviewAt: "2026-12-15T00:00:00.000Z",
  productVersion: "2026.06",
};

export interface ArticleInput {
  slug: string;
  title: string;
  summary: string;
  categoryId: string;
  subcategoryId?: string;
  audiences: HelpAudience[];
  productAreas: ProductArea[];
  tags: string[];
  blocks: ArticleBlock[];
  owner?: string;
  reviewer?: string;
  related?: string[];
  status?: HelpStatus;
  visibility?: HelpVisibility;
  updatedAt?: string;
  lastReviewedAt?: string;
  expiresReviewAt?: string;
}

export function defineArticle(input: ArticleInput): HelpArticle {
  const { owner, reviewer, status, visibility, updatedAt, lastReviewedAt, expiresReviewAt, ...rest } = input;
  return {
    id: `help-${input.slug}`,
    locale: "en",
    version: 1,
    owner: owner ?? "AIVO Support Content Team",
    reviewer,
    status: status ?? "published",
    visibility: visibility ?? "public",
    createdAt: SEED.createdAt,
    publishedAt: status && status !== "published" ? undefined : SEED.publishedAt,
    updatedAt: updatedAt ?? SEED.updatedAt,
    lastReviewedAt: lastReviewedAt ?? SEED.lastReviewedAt,
    expiresReviewAt: expiresReviewAt ?? SEED.expiresReviewAt,
    productVersion: SEED.productVersion,
    ...rest,
  };
}
