import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  getDb: vi.fn(),
  appendAudit: vi.fn(),
  serviceBaseUrl: vi.fn(),
}));

vi.mock("@/server/core/http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/core/http")>();
  return { ...actual, authorizeDistrictOversight: mocks.authorize };
});
vi.mock("@/server/db/client", () => ({ getDb: mocks.getDb }));
vi.mock("@/server/core/audit", () => ({ appendAudit: mocks.appendAudit }));
vi.mock("@/lib/services/registry", () => ({ serviceBaseUrl: mocks.serviceBaseUrl }));

import { GET } from "../route";

const report = {
  tenantId: "tenant-from-actor",
  dau: 4,
  wau: 8,
  mau: 12,
  xpDau: 2,
  xpWau: 3,
  xpMau: 5,
  enrolledLearners: null,
  cohortReturn30dPct: null,
  learningMinutes: 80,
  learningMinutesBasis: "lesson records",
  attendanceProxyPct: 62,
};

describe("district engagement report route", () => {
  beforeEach(() => {
    vi.stubEnv("INTERNAL_SERVICE_TOKEN", "service-token-test");
    mocks.authorize.mockResolvedValue({ actor: { id: "district-admin", role: "district_admin", tenantId: "tenant-from-actor" } });
    mocks.getDb.mockResolvedValue({});
    mocks.appendAudit.mockResolvedValue(undefined);
    mocks.serviceBaseUrl.mockReturnValue("https://engagement.internal");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(report)));
  });

  it("uses only the authorized actor tenant and audits a valid upstream report", async () => {
    const response = await GET();
    const [url, init] = vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://engagement.internal/api/internal/reports/engagement?tenantId=tenant-from-actor");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer service-token-test");
    expect(await response.json()).toMatchObject({ status: "success", data: { tenantId: "tenant-from-actor" } });
    expect(mocks.appendAudit).toHaveBeenCalledWith({}, expect.objectContaining({
      tenantId: "tenant-from-actor",
      action: "view_district_analytics",
    }));
  });

  it("returns 403 before making an upstream request when the actor is denied", async () => {
    mocks.authorize.mockResolvedValue(NextResponse.json({ status: "error" }, { status: 403 }));
    const response = await GET();
    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns a typed 503 when the internal service is unconfigured", async () => {
    mocks.serviceBaseUrl.mockReturnValue(null);
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "engagement_report_unconfigured" } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("treats invalid upstream data as unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...report, tenantId: "other-tenant" })));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "engagement_report_unavailable" } });
  });
});
