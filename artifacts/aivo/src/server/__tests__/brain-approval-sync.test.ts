/**
 * Web → family-svc brain-approval sync (P0 — microservices teach gate).
 *
 * approveBrainClone writes the WEB-LOCAL brain_states; in the microservices
 * topology the SHARED row must also exist/flip or learning-svc's gates stay
 * closed. syncBrainApprovalToFamilySvc is the seam: topology-aware (no-op when
 * FAMILY_SVC_URL is unset) and best-effort (never throws into the approval).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({
    userId: "parent-1",
    role: "parent",
    tenantId: "tenant-1",
    accessToken: "session-token",
  })),
}));
vi.mock("@/lib/services/auth", () => ({
  mintServiceToken: vi.fn(async () => "minted-token"),
}));

import { syncBrainApprovalToFamilySvc } from "../services/brain/approvalSync";

const ENV_KEY = "FAMILY_SVC_URL";

describe("syncBrainApprovalToFamilySvc", () => {
  const originalEnv = process.env[ENV_KEY];
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    if (originalEnv === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = originalEnv;
    vi.unstubAllGlobals();
  });

  it("is a no-op in the self-contained topology (FAMILY_SVC_URL unset)", async () => {
    delete process.env[ENV_KEY];
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const result = await syncBrainApprovalToFamilySvc({ learnerId: "l-1" });
    expect(result).toEqual({ synced: false, reason: "service_unconfigured" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("POSTs the approval to family-svc with the session bearer when configured", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ created: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchSpy);

    const result = await syncBrainApprovalToFamilySvc({
      learnerId: "learner-9",
      functioningLevel: "STANDARD",
      masteryLevels: { math: 0.6 },
    });

    expect(result).toEqual({ synced: true });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [URL | string, RequestInit];
    expect(String(url)).toBe("http://family.internal:3010/api/family/learners/learner-9/brain-approval");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer session-token");
    expect(JSON.parse(String(init.body))).toEqual({
      approvalStatus: "approved",
      functioningLevel: "STANDARD",
      masteryLevels: { math: 0.6 },
    });
  });

  it("reports (not throws) on an upstream failure", async () => {
    process.env[ENV_KEY] = "http://family.internal:3010";
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
    expect(await syncBrainApprovalToFamilySvc({ learnerId: "l-2" })).toEqual({
      synced: false,
      reason: "http_404",
    });

    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ECONNREFUSED"); }));
    expect(await syncBrainApprovalToFamilySvc({ learnerId: "l-2" })).toEqual({
      synced: false,
      reason: "unreachable",
    });
  });
});
