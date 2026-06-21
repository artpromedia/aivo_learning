import { test, expect } from "@playwright/test";
import { authHeaders, expectOk } from "../utils/session";

/**
 * Device & billing fleet (S9). device:manage (admin-only). Asserts the computed fleet KPIs/rings,
 * and that a non-admin staff role is denied.
 */
test("GET /api/devices as admin → 200 with fleet KPIs", async ({ request }) => {
  const res = await request.get("/api/devices", { headers: authHeaders("school_admin") });
  const data = await expectOk<{ kpis: unknown[]; devices: unknown[]; rings: unknown[]; bridges: unknown[] }>(res);
  expect(Array.isArray(data.kpis)).toBe(true);
  expect(Array.isArray(data.devices)).toBe(true);
  expect(Array.isArray(data.rings)).toBe(true);
  expect(Array.isArray(data.bridges)).toBe(true);
});

test("GET /api/devices as teacher → 403", async ({ request }) => {
  const res = await request.get("/api/devices", { headers: authHeaders("teacher") });
  expect(res.status()).toBe(403);
});
