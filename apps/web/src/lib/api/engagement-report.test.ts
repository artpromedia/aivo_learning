import { afterEach, describe, expect, it, vi } from "vitest";
import { getDistrictEngagementReport } from "./engagement-report";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("getDistrictEngagementReport", () => {
  it.each([
    [401, "UNAUTHORIZED"],
    [403, "FORBIDDEN"],
    [404, "REPORT_NOT_FOUND"],
  ])("returns a typed %s error instead of throwing", async (status, code) => {
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false,
      status,
      json: async () => ({ error: { code } }),
    }) as Response));

    await expect(getDistrictEngagementReport()).resolves.toMatchObject({
      status: "error",
      error: { code: status === 404 ? "REPORT_NOT_FOUND" : code },
    });
  });
});
