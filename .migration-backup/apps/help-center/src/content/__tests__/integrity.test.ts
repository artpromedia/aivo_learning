import { describe, it, expect } from "vitest";
import { ALL_ARTICLES } from "../articles";
import { CATEGORIES } from "../categories";
import { ALL_AUDIENCES, isPublicArticle } from "../types";
import { POPULAR_QUESTIONS, ROLE_SHORTCUTS, listPublicArticles } from "../source";
import { ARTICLE_REDIRECTS } from "../redirects";
import { buildIntegrityReport } from "@/lib/admin/reports";

const report = buildIntegrityReport(new Date("2026-06-25T00:00:00Z"));
const slugs = new Set(ALL_ARTICLES.map((a) => a.slug));

describe("content integrity (the no-stub / no-dead-link gate)", () => {
  it("has no broken internal links (article: / category: / related)", () => {
    expect(report.brokenLinks).toEqual([]);
  });

  it("every category routes to populated content (no empty cards)", () => {
    expect(report.emptyCategories).toEqual([]);
    for (const c of CATEGORIES) {
      expect(listPublicArticles().filter((a) => a.categoryId === c.id).length).toBeGreaterThan(0);
    }
  });

  it("every popular question resolves to a published public article", () => {
    expect(report.unresolvedPopularQuestions).toEqual([]);
    for (const q of POPULAR_QUESTIONS) expect(slugs.has(q.slug)).toBe(true);
  });

  it("article slugs are unique", () => {
    expect(slugs.size).toBe(ALL_ARTICLES.length);
  });

  it("no drafts/internal articles are exposed publicly", () => {
    expect(report.draftsExposedPublicly).toEqual([]);
    for (const a of listPublicArticles()) expect(isPublicArticle(a)).toBe(true);
  });

  it("every published article has a content owner", () => {
    expect(report.missingOwners).toEqual([]);
  });

  it("article audiences and category references are valid", () => {
    const catIds = new Set(CATEGORIES.map((c) => c.id));
    for (const a of ALL_ARTICLES) {
      expect(catIds.has(a.categoryId), `${a.slug} → ${a.categoryId}`).toBe(true);
      for (const aud of a.audiences) expect(ALL_AUDIENCES).toContain(aud);
    }
  });

  it("role shortcuts point to real categories", () => {
    const catSlugs = new Set(CATEGORIES.map((c) => c.slug));
    for (const r of ROLE_SHORTCUTS) for (const s of r.categorySlugs) expect(catSlugs.has(s)).toBe(true);
  });

  it("every redirect target resolves to a real article", () => {
    for (const r of ARTICLE_REDIRECTS) expect(slugs.has(r.to)).toBe(true);
  });

  it("seeds a substantial catalog (sanity)", () => {
    expect(ALL_ARTICLES.length).toBeGreaterThanOrEqual(90);
  });
});
