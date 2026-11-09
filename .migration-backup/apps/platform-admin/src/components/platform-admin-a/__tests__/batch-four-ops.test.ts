import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/session", () => ({ readPlatformSession: vi.fn().mockResolvedValue({ userId: "synthetic-operator", role: "platform_super_admin", accessToken: "synthetic-token" }) }));
vi.mock("@/lib/auth/claims", () => ({ validatePlatformClaims: () => ({ ok: true }) }));
vi.mock("@/lib/auth/mint", () => ({ isJwtExpired: () => false, mintPlatformServiceToken: vi.fn() }));
vi.mock("@/lib/platform-api/service-registry", () => ({ serviceBaseUrl: () => "http://synthetic.invalid" }));
import { getCurriculumOpsFeed } from "@/lib/platform-api/curriculum-ops";

const feed = () => ({
  jobs: { byStatus: { pending: 2, failed: 1 }, problems: [{ id: "synthetic-job", attempts: 1, maxAttempts: 3, status: "failed" }] },
  versions: { byStatus: { published: 1 } }, assignments: [{ scopeType: "tenant", status: "active", count: 2 }],
  coverage: { learners: 12, covered: 8, fallback: 4 }, staleSources: [], lowConfidenceVersions: [],
});
afterEach(() => vi.unstubAllGlobals());
describe("curriculum ops counts-only source", () => {
  it("preserves confirmed counters without inventing per-source freshness", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(feed()))));
    const result = await getCurriculumOpsFeed();
    expect(result).toMatchObject({ ok: true, jobs: { byStatus: { pending: 2, failed: 1 } }, coverage: { learners: 12, covered: 8, fallback: 4 } });
    expect(result).not.toHaveProperty("asOf");
  });
  it("preserves a confirmed empty aggregate", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ jobs: { byStatus: {}, problems: [] }, versions: { byStatus: {} }, assignments: [], coverage: {}, staleSources: [], lowConfidenceVersions: [] }))));
    expect(await getCurriculumOpsFeed()).toMatchObject({ ok: true, jobs: { byStatus: {} }, coverage: { learners: null } });
  });
  it("keeps missing display metadata blank for localized unavailable rendering, never an em dash", async () => {
    const wire = { ...feed(), assignments: [{ count: 2 }], staleSources: [{ id: "synthetic-source" }], lowConfidenceVersions: [{ versionId: "synthetic-version", units: 1 }] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(wire))));
    const result = await getCurriculumOpsFeed();
    expect(result.ok).toBe(true);
    expect(result.assignments[0]).toMatchObject({ scopeType: "", status: "" });
    expect(result.staleSources[0]).toMatchObject({ authorityType: "", authorityName: "" });
    expect(result.lowConfidenceVersions[0]).toMatchObject({ title: "", subject: "", status: "", minConfidence: null, avgConfidence: null });
  });
  it.each([{}, { jobs: {} }, { ...feed(), jobs: { ...feed().jobs, byStatus: { pending: null } } }, { ...feed(), assignments: [{ scopeType: "tenant" }] }])("rejects malformed aggregates rather than presenting zero (%j)", async (wire) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(wire))));
    expect((await getCurriculumOpsFeed()).ok).toBe(false);
  });
  it("fails closed when unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("synthetic unavailable")));
    expect((await getCurriculumOpsFeed()).ok).toBe(false);
  });
});
