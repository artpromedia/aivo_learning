/**
 * BK-F2 — the typed clients for the paged adult skill lists.
 *
 * `listMasteryEvidencePage` and `listAdaptiveDomainSkills` send paging,
 * filters and search as one query value per parameter (lists joined with
 * commas), keep the server's paging envelope (`nextCursor`, `matched`), and
 * send nothing extra when no option is given, so the server keeps its unpaged
 * default. The existing `listMasteryEvidence` is unchanged.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { listMasteryEvidence, listMasteryEvidencePage } from "../index";
import { listAdaptiveDomainSkills } from "../adaptive-learning";
import { skillListParams } from "../skill-list-params";

const LEARNER = "7d1e9c2b-4a3f-4b5e-9c6d-1e2f3a4b5c6d";

function stub(body: unknown) {
  const fetchMock = vi.fn(async (_url: string) => ({ ok: true, status: 200, json: async () => body, headers: new Headers() }) as unknown as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function requested(fetchMock: ReturnType<typeof stub>): URL {
  const url = String(fetchMock.mock.calls[0]![0]);
  return new URL(url, "http://localhost");
}

afterEach(() => vi.unstubAllGlobals());

describe("skillListParams", () => {
  it("joins lists, trims and drops empty values", () => {
    const p = skillListParams({ limit: 25, cursor: "abc", subject: ["math", " writing "], subDomain: "", grade: ["3", ""], state: "emerging", q: "  ratio  " });
    expect(Object.fromEntries(p)).toEqual({ limit: "25", cursor: "abc", subject: "math,writing", grade: "3", state: "emerging", q: "ratio" });
    expect(skillListParams({}).toString()).toBe("");
  });
});

describe("listMasteryEvidencePage", () => {
  it("sends paging + filters and returns the envelope with nextCursor", async () => {
    const fetchMock = stub({
      contract: "mastery-evidence.v2", state: "ok", reason: null, sourceAsOf: "2026-10-01T10:07:00.000Z",
      evidence: [{ id: "e1", skillId: "ccss-math.6.RP.A.3", label: "Use ratio and rate reasoning", subDomain: "ratios-proportional-relationships" }],
      limit: 2, nextCursor: "next-1", matched: 9, skillCatalogue: "available",
      filters: { subject: ["math"], subDomain: null, grade: ["6"], state: null, q: "ratio", skill: null },
    });
    const r = await listMasteryEvidencePage(LEARNER, { limit: 2, cursor: "c0", subject: "math", grade: ["6"], q: "ratio" });
    const url = requested(fetchMock);
    expect(url.pathname).toBe(`/api/bff/learning/api/learning/learners/${LEARNER}/mastery-evidence`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ limit: "2", cursor: "c0", subject: "math", grade: "6", q: "ratio" });
    expect(r.status).toBe("success");
    const page = r.status === "success" ? r.data : undefined;
    expect(page?.nextCursor).toBe("next-1");
    expect(page?.matched).toBe(9);
    expect(page?.rows[0]?.label).toBe("Use ratio and rate reasoning");
    expect(page?.skillCatalogue).toBe("available");
  });

  it("an older server without the envelope reads as one complete page", async () => {
    stub({ evidence: [{ id: "e1" }, { id: "e2" }] });
    const r = await listMasteryEvidencePage(LEARNER);
    expect(r.status === "success" && r.data).toMatchObject({ rows: [{ id: "e1" }, { id: "e2" }], nextCursor: null, matched: 2, state: "ok", skillCatalogue: null });
  });

  it("listMasteryEvidence is unchanged: same query, rows only", async () => {
    const fetchMock = stub({ evidence: [{ id: "e1" }], nextCursor: "ignored" });
    const r = await listMasteryEvidence(LEARNER, { limit: 25 });
    expect(Object.fromEntries(requested(fetchMock).searchParams)).toEqual({ limit: "25" });
    expect(r.status === "success" && r.data).toEqual([{ id: "e1" }]);
  });
});

describe("listAdaptiveDomainSkills", () => {
  it("calls the domain skills route with sort, filters and cursor", async () => {
    const fetchMock = stub({ contract: "adaptive-domain-skills.v1", skills: [], nextCursor: null, matched: 0, groups: [] });
    const r = await listAdaptiveDomainSkills(LEARNER, "sage", { sort: "recent", subject: "writing", state: ["emerging", "mastered_with_support"], cursor: "k1" });
    const url = requested(fetchMock);
    expect(url.pathname).toBe(`/api/bff/learning/api/learning/learners/${LEARNER}/adaptive/domains/sage/skills`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ cursor: "k1", subject: "writing", state: "emerging,mastered_with_support", sort: "recent" });
    expect(r.status === "success" && r.data?.contract).toBe("adaptive-domain-skills.v1");
  });

  it("sends no query at all by default", async () => {
    const fetchMock = stub({ skills: [] });
    await listAdaptiveDomainSkills(LEARNER, "nova");
    expect(requested(fetchMock).search).toBe("");
  });
});
