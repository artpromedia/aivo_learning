import { test, expect } from "@playwright/test";
import { authHeaders, expectOk } from "../utils/session";

/**
 * AivoBrain console (S2). Admin-only (brain:read). Asserts the real master-brain stats shape, not a
 * fixture echo — domains/skillsMapped/activeClones/modelVersion are computed server-side.
 */
test("GET /api/brain/master as admin → 200 with computed master-brain stats", async ({ request }) => {
  const res = await request.get("/api/brain/master", { headers: authHeaders("district_admin") });
  const data = await expectOk<{
    domains: number;
    skillsMapped: number;
    activeClones: number;
    modelVersion: string;
  }>(res);
  expect(typeof data.domains).toBe("number");
  expect(data.domains).toBeGreaterThan(0);
  expect(typeof data.skillsMapped).toBe("number");
  expect(typeof data.activeClones).toBe("number");
  expect(typeof data.modelVersion).toBe("string");
});

test("GET /api/brain/fleet as admin → 200 with clone fleet", async ({ request }) => {
  const res = await request.get("/api/brain/fleet", { headers: authHeaders("district_admin") });
  const data = await expectOk(res);
  expect(data).toBeTruthy();
});
