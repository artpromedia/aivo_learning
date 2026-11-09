import { test, expect } from "@playwright/test";
import { authHeaders, expectOk } from "../utils/session";

/**
 * Device & billing fleet (S9). device:manage (admin-only). Asserts the computed
 * fleet counts/rings/bridges, and that a non-admin staff role is denied.
 *
 * The payload used to carry a server-built `kpis` array of English display
 * strings ("walled-garden on", "offline >48h / drift"). Those were removed with
 * AIVO Focus: the server now returns RAW `counts` and the client localizes
 * them, so a district admin reading in Spanish no longer gets English KPI
 * labels. This test tracks that contract — the counts must be real numbers, and
 * a percentage must be `null` (not a fabricated 0) when the fleet is empty.
 */
interface FleetCounts {
  enrolled: number;
  offline: number;
  drift: number;
  compliant: number;
  locked: number;
  wiped: number;
  quarantined: number;
  needsAttention: number;
  checkedInPct: number | null;
  compliantPct: number | null;
  verifiedProtection: number;
  activeFocusSessions: number;
}

test("GET /api/devices as admin → 200 with fleet counts", async ({ request }) => {
  const res = await request.get("/api/devices", { headers: authHeaders("school_admin") });
  const data = await expectOk<{
    counts: FleetCounts;
    devices: unknown[];
    rings: unknown[];
    bridges: unknown[];
  }>(res);

  expect(Array.isArray(data.devices)).toBe(true);
  expect(Array.isArray(data.rings)).toBe(true);
  expect(Array.isArray(data.bridges)).toBe(true);

  // Counts are numbers the client renders — never pre-formatted English.
  expect(data.counts).toBeTruthy();
  for (const key of [
    "enrolled",
    "offline",
    "drift",
    "compliant",
    "locked",
    "wiped",
    "quarantined",
    "needsAttention",
    "verifiedProtection",
    "activeFocusSessions",
  ] as const) {
    expect(typeof data.counts[key], `counts.${key} must be numeric`).toBe("number");
  }
  // Percentages stay honest: a real number, or null when there is no fleet to
  // compute one from — never a fabricated zero.
  for (const key of ["checkedInPct", "compliantPct"] as const) {
    const value = data.counts[key];
    expect(value === null || typeof value === "number").toBe(true);
    if (data.counts.enrolled === 0) expect(value).toBeNull();
  }
});

test("GET /api/devices as teacher → 403", async ({ request }) => {
  const res = await request.get("/api/devices", { headers: authHeaders("teacher") });
  expect(res.status()).toBe(403);
});
