/**
 * Auth-route session guard (design contract 03 gate 6, acceptance #3 —
 * HERMETIC half): a signed-in user hitting an auth step page is redirected
 * FORWARD to their role home, and a signed-out visitor passes through to the
 * normal render. The browser half (history.back() after a real sign-in never
 * landing on /signin/*) lives in the staging Playwright lane.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Role } from "@/lib/contracts/types";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string; url?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    e.url = url;
    throw e;
  },
}));

const getCurrentUser = vi.fn();
vi.mock("../session", () => ({ getCurrentUser: () => getCurrentUser() }));

import { redirectForwardIfSignedIn } from "../route-guard";
import { roleHome } from "../roles";

beforeEach(() => {
  getCurrentUser.mockReset();
});

describe("redirectForwardIfSignedIn", () => {
  it("no session → passes through without redirecting", async () => {
    getCurrentUser.mockResolvedValue(null);
    await expect(redirectForwardIfSignedIn()).resolves.toBeUndefined();
    expect(getCurrentUser).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["parent", "/parent/home"],
    ["teacher", "/teacher"],
    ["therapist", "/therapist"],
    ["district_admin", "/admin"],
    // Never "/admin": that page refuses platform roles, which looped back to
    // /signin forever (red-team WS-R1). The control-plane handoff is home.
    ["platform_admin", "/platform-handoff"],
  ] as const)("signed-in %s → redirects forward to roleHome (%s)", async (role, home) => {
    getCurrentUser.mockResolvedValue({ id: "u1", role });
    await expect(redirectForwardIfSignedIn()).rejects.toMatchObject({
      digest: `NEXT_REDIRECT;replace;${home}`,
      url: home,
    });
    // The destination is roleHome(role) exactly — never a hardcoded path.
    expect(home).toBe(roleHome(role as Role));
  });
});
