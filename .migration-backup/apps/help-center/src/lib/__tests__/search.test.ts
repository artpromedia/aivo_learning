import { describe, it, expect } from "vitest";
import { search, suggest, markTerms, editDistance } from "../search";

describe("help search", () => {
  it("exact phrase ranks the right article first", () => {
    const r = search("add a learner");
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].slug).toBe("add-a-learner");
  });

  it("partial / single-word search returns results", () => {
    expect(search("password").some((x) => x.slug === "reset-a-password")).toBe(true);
    expect(search("learner").length).toBeGreaterThan(0);
  });

  it("synonyms work (child → learner, cancel plan → cancel subscription)", () => {
    expect(search("child").length).toBeGreaterThan(0);
    expect(search("cancel plan").some((x) => x.slug === "cancellation")).toBe(true);
    expect(search("guardian").length).toBeGreaterThan(0);
  });

  it("tolerates typos", () => {
    expect(editDistance("lerner", "learner", 1)).toBe(1);
    expect(search("lerner").length).toBeGreaterThan(0);
    expect(search("acessibility").length).toBeGreaterThan(0);
  });

  it("filters by locale (no Spanish content yet → empty for es)", () => {
    expect(search("password", { locale: "en" }).length).toBeGreaterThan(0);
    expect(search("password", { locale: "es" }).length).toBe(0);
  });

  it("filters by audience", () => {
    const teacherResults = search("assignments", { audience: "teacher" });
    expect(teacherResults.length).toBeGreaterThan(0);
  });

  it("returns nothing for gibberish (no-result path)", () => {
    expect(search("zzqxwvk")).toEqual([]);
  });

  it("suggests as-you-type", () => {
    const s = suggest("add");
    expect(s.length).toBeGreaterThan(0);
    expect(s.some((x) => x.slug === "add-a-learner")).toBe(true);
  });

  it("highlight output is HTML-escaped (XSS-safe)", () => {
    const html = markTerms("<script>alert(1)</script> learner", new Set(["learner"]));
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("<mark>learner</mark>");
  });
});
