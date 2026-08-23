/**
 * /api/auth/session/status — the auth re-entry guard's cache-proof session
 * probe (red-team §E). Pins the contract: verdict from getCurrentUser()
 * (fail-closed), body carries authenticated + the ROLE HOME path only (no
 * token, no Clerk identifier, no email, no user id), and every response —
 * signed-in, signed-out, and verification-error — is private/no-store.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";

const getCurrentUser = vi.fn();
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: (...a: unknown[]) => getCurrentUser(...a) }));

import { GET } from "../route";
import { roleHome } from "@/lib/auth/roles";

const NO_STORE = "private, no-store, max-age=0, must-revalidate";

beforeEach(() => {
  getCurrentUser.mockReset();
});

describe("GET /api/auth/session/status", () => {
  it("answers authenticated + the role home for a live session — and nothing else", async () => {
    getCurrentUser.mockResolvedValue({
      id: "u-1",
      name: "P",
      email: "p@example.com",
      role: "parent",
      initials: "P",
      tenantId: "t-1",
      locale: "en",
    });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(NO_STORE);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toEqual({ authenticated: true, next: roleHome("parent") });
  });

  it("answers unauthenticated with the same no-store posture", async () => {
    getCurrentUser.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(NO_STORE);
    expect(await res.json()).toEqual({ authenticated: false });
  });

  it("verification trouble degrades to unauthenticated, never a 500", async () => {
    getCurrentUser.mockRejectedValue(new Error("clerk unreachable"));
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe(NO_STORE);
    expect(await res.json()).toEqual({ authenticated: false });
  });
});
