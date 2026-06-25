import { describe, it, expect } from "vitest";
import { canView, PUBLIC_VIEWER, type Viewer } from "@/content/source";
import { resolveLinkHref } from "@/lib/links";
import { resolveArticleRedirect, ARTICLE_REDIRECTS } from "@/content/redirects";
import { isPastReviewDeadline, formatDate } from "@/lib/format";
import type { HelpArticle } from "@/content/types";

function fakeArticle(over: Partial<HelpArticle>): HelpArticle {
  return {
    id: "x", slug: "x", title: "X", summary: "x", blocks: [], categoryId: "getting-started",
    audiences: ["public"], productAreas: [], tags: [], locale: "en",
    status: "published", visibility: "public", owner: "Test", version: 1,
    createdAt: "", updatedAt: "", ...over,
  };
}

const internalViewer: Viewer = { authenticated: true, audiences: ["support"], internal: true };
const authedViewer: Viewer = { authenticated: true, audiences: ["parent"], internal: false };

describe("article visibility", () => {
  it("public published articles are visible to everyone", () => {
    expect(canView(fakeArticle({}), PUBLIC_VIEWER)).toBe(true);
  });
  it("drafts are never visible publicly", () => {
    expect(canView(fakeArticle({ status: "draft" }), PUBLIC_VIEWER)).toBe(false);
    expect(canView(fakeArticle({ status: "draft" }), internalViewer)).toBe(false);
  });
  it("archived articles are not visible", () => {
    expect(canView(fakeArticle({ status: "archived" }), PUBLIC_VIEWER)).toBe(false);
  });
  it("authenticated-only articles require a session", () => {
    const a = fakeArticle({ visibility: "authenticated" });
    expect(canView(a, PUBLIC_VIEWER)).toBe(false);
    expect(canView(a, authedViewer)).toBe(true);
  });
  it("internal articles require internal staff", () => {
    const a = fakeArticle({ visibility: "internal" });
    expect(canView(a, PUBLIC_VIEWER)).toBe(false);
    expect(canView(a, authedViewer)).toBe(false);
    expect(canView(a, internalViewer)).toBe(true);
  });
});

describe("link resolution", () => {
  it("resolves authoring tokens to real hrefs", () => {
    expect(resolveLinkHref("article:add-a-learner")).toEqual({ href: "/articles/add-a-learner", external: false });
    expect(resolveLinkHref("category:billing-plans")).toEqual({ href: "/billing-plans", external: false });
    expect(resolveLinkHref("contact")).toEqual({ href: "/contact", external: false });
    expect(resolveLinkHref("pricing").external).toBe(true);
    expect(resolveLinkHref("pricing").href).toMatch(/\/pricing$/);
    expect(resolveLinkHref("https://aivolearning.com")).toEqual({ href: "https://aivolearning.com", external: true });
    expect(resolveLinkHref("/status").href).toBe("/status");
  });
});

describe("redirects + dates", () => {
  it("legacy slugs resolve to a redirect", () => {
    expect(resolveArticleRedirect("pro-plan")?.to).toBe("aivo-pro");
    expect(resolveArticleRedirect("what-the-family-plan-includes")?.to).toBe("what-each-plan-includes");
    expect(resolveArticleRedirect("nonexistent")).toBeUndefined();
    expect(ARTICLE_REDIRECTS.every((r) => r.from && r.to)).toBe(true);
  });
  it("detects past review deadlines", () => {
    expect(isPastReviewDeadline("2020-01-01T00:00:00Z", new Date("2026-01-01"))).toBe(true);
    expect(isPastReviewDeadline("2099-01-01T00:00:00Z", new Date("2026-01-01"))).toBe(false);
    expect(formatDate("2026-06-15T00:00:00Z", "en")).toContain("2026");
  });
});
