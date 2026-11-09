import { describe, expect, it } from "vitest";
import { adaptContentPack, adaptContentPacks, contentCoverageDimensions } from "../content-lifecycle";

const pack = { id: "pack", title: "Fractions", version: "1.2.0", status: "draft", subject: "math", gradeBand: "3-5", updatedAt: "2026-10-01" };
describe("CMS lifecycle facts", () => {
  it.each([["draft", "Draft"], ["published", "Published"], ["in_review", "Unknown"], ["unpublished", "Unknown"], ["reviewed", "Unknown"]])("maps %s without inventing a lifecycle", (status, lifecycle) => {
    expect(adaptContentPack({ ...pack, status }).lifecycle).toBe(lifecycle);
  });
  it("consumes the actual packs envelope, not a generic grid envelope", () => {
    expect(adaptContentPacks({ packs: [pack], count: 1 })).toHaveLength(1);
    expect(adaptContentPacks({ packs: [], count: 0 })).toEqual([]);
    expect(() => adaptContentPacks({ rows: [pack] })).toThrow("invalid_packs_response");
    expect(() => adaptContentPacks({ packs: [null] })).toThrow("invalid_pack_record");
  });
  it("separates validation from lifecycle and qualification", () => {
    expect(adaptContentPack({ ...pack, lastValidation: { ok: false, issueCount: 3, ranAt: "2026-10-01T00:00:00Z" } })).toMatchObject({ lifecycle: "Draft", validation: "ok: false; issueCount: 3; ranAt: 2026-10-01T00:00:00Z" });
    expect(adaptContentPack({ ...pack, lastValidation: { ok: true, issueCount: 0, ranAt: "today" } }).validation).toContain("ok: true; issueCount: 0");
    expect(adaptContentPack(pack).validation).toContain("Not validated");
  });
  it("does not infer approval or seed origin from ids, status, or title", () => {
    const facts = adaptContentPack({ ...pack, id: "pack-seeded-demo", title: "Reviewed seed", status: "published" });
    expect(facts.review).toContain("No review recorded");
    expect(facts.origin).toContain("cannot be distinguished");
    expect(facts.review).not.toContain("approved");
  });
  it("labels any exposed review as pack-declared, never independent approval", () => {
    const facts = adaptContentPack({ ...pack, review: { reviewerId: "reviewer-1", contentDigest: "abcdef1234567890" } });
    expect(facts.review).toBe("Pack-declared review, not an independent approval — reviewer id: reviewer-1; contentDigest prefix: abcdef123456");
    expect(adaptContentPack({ ...pack, review: {} }).review).toContain("No review recorded");
  });
  it("makes all declared coverage dimensions visible, including zero-supply cell identity", () => {
    const cell = { skillId: "math.fractions", language: "es", responseMode: "aac_symbol" };
    expect(contentCoverageDimensions(cell, [{ skillId: "math.fractions", subject: "math", gradeBand: "3" }])).toBe("Grade: 3 · Objective: math.fractions · Language: es · Response method: aac_symbol");
    expect(contentCoverageDimensions(cell, [])).toContain("Grade: not recorded");
  });
});
