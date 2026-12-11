import { describe, expect, it } from "vitest";
import { getArticleBySlug, listPublicArticles } from "@/content/source";
import { findGuides } from "@/lib/public-guides";
import { HELP_ROLES, publicRole, queryText, searchParamsFor } from "@/lib/public-filters";
import { suggest } from "@/lib/search";

describe("Help Center discovery", () => {
  it("rejects internal roles and repeated or oversized query parameters", () => {
    for (const role of ["support", "platform_admin", "constructor", ["teacher"], null]) {
      expect(publicRole(role)).toBeUndefined();
    }
    expect(queryText(["a", "b"])).toBe("");
    expect(queryText("q".repeat(201))).toHaveLength(200);
    expect(searchParamsFor("  arts & crafts  ", "parent", "getting-started").get("q")).toBe("arts & crafts");
  });

  it("lists only published public guides for every role even with no keywords", () => {
    const articles = listPublicArticles();
    for (const audience of HELP_ROLES) {
      const { results } = findGuides({ audience }, "en");
      const allowed = articles.filter((a) =>
        a.locale === "en" && (a.audiences.includes(audience) || a.audiences.includes("public"))
      );
      expect(results.map((r) => r.slug)).toEqual(allowed.map((a) => a.slug));
    }
  });

  it("applies the same category and role to answers and suggestions", () => {
    const { results, category, audience, language } = findGuides({
      category: "billing-plans", audience: "parent", q: "billing",
    }, "en");
    const matches = suggest("billing", undefined, 6, { categoryId: category?.id, audience, locale: language });
    expect(matches.length).toBeGreaterThan(0);
    expect(results.length).toBeGreaterThan(0);
    for (const { slug } of [...results, ...matches]) {
      const a = getArticleBySlug(slug);
      expect(a?.categoryId).toBe("billing-plans");
      expect(a?.audiences.some((role) => role === "parent" || role === "public")).toBe(true);
    }
  });

  it("falls back to the authored English corpus when the interface locale has no articles", () => {
    expect(findGuides({ q: "password" }, "und").results).toEqual(findGuides({ q: "password" }, "en").results);
    expect(findGuides({ q: "zzzzxqya000" }, "en").results).toHaveLength(0);
  });
});
