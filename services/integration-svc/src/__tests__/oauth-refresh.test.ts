/**
 * OAuth2 token refresh (WS3) — shared across every oauth2 connector.
 *
 * Before this there was NO refresh path anywhere in integration-svc: the
 * callback stored a refresh_token but nothing ever used it, so a long-lived
 * connection failed once its initial access token expired. These tests pin the
 * refresh helper's behavior with an injected fetch (no network), and confirm the
 * Schoology config is now wired (its token URL is the refresh target).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { refreshOAuthCredsIfNeeded } from "../routes/connectors.js";

const NOW = 1_800_000_000_000; // fixed clock

afterEach(() => {
  vi.unstubAllEnvs();
});

function okToken(body: Record<string, unknown>) {
  return vi.fn(async () => ({ ok: true, json: async () => body })) as unknown as typeof fetch;
}

describe("refreshOAuthCredsIfNeeded", () => {
  it("does nothing without a refresh token", async () => {
    const creds = { accessToken: "a", expiresAt: new Date(NOW - 1000).toISOString() };
    const fetchImpl = okToken({ access_token: "new" });
    const out = await refreshOAuthCredsIfNeeded("google_classroom", creds, { now: NOW, fetchImpl });
    expect(out.refreshed).toBe(false);
    expect(out.creds.accessToken).toBe("a");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not refresh a token that is comfortably valid", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "gid");
    const creds = { accessToken: "a", refreshToken: "r", expiresAt: new Date(NOW + 3_600_000).toISOString() };
    const fetchImpl = okToken({ access_token: "new" });
    const out = await refreshOAuthCredsIfNeeded("google_classroom", creds, { now: NOW, fetchImpl });
    expect(out.refreshed).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refreshes a near-expiry token and updates accessToken + expiresAt", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "gid");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "gsecret");
    const creds = { accessToken: "old", refreshToken: "r", expiresAt: new Date(NOW + 60_000).toISOString() };
    const fetchImpl = okToken({ access_token: "fresh", expires_in: 3600 });
    const out = await refreshOAuthCredsIfNeeded("google_classroom", creds, { now: NOW, fetchImpl });
    expect(out.refreshed).toBe(true);
    expect(out.creds.accessToken).toBe("fresh");
    expect(out.creds.refreshToken).toBe("r"); // not rotated → kept
    expect(Date.parse(out.creds.expiresAt)).toBe(NOW + 3_600_000);
  });

  it("adopts a rotated refresh token", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "gid");
    const creds = { refreshToken: "old-r" }; // no access token → refresh
    const fetchImpl = okToken({ access_token: "fresh", refresh_token: "new-r", expires_in: 100 });
    const out = await refreshOAuthCredsIfNeeded("google_classroom", creds, { now: NOW, fetchImpl });
    expect(out.refreshed).toBe(true);
    expect(out.creds.refreshToken).toBe("new-r");
  });

  it("is non-destructive when the provider rejects the refresh", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "gid");
    const creds = { accessToken: "old", refreshToken: "r", expiresAt: new Date(NOW - 1000).toISOString() };
    const fetchImpl = vi.fn(async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch;
    const out = await refreshOAuthCredsIfNeeded("google_classroom", creds, { now: NOW, fetchImpl });
    expect(out.refreshed).toBe(false);
    expect(out.creds.accessToken).toBe("old"); // unchanged
  });

  it("wires the Schoology config — refresh targets its (overridable) token URL", async () => {
    vi.stubEnv("SCHOOLOGY_CLIENT_ID", "sid");
    vi.stubEnv("SCHOOLOGY_TOKEN_URL", "https://sandbox.schoology.test/oauth2/token");
    const creds = { refreshToken: "r" };
    const fetchImpl = okToken({ access_token: "fresh", expires_in: 3600 });
    const out = await refreshOAuthCredsIfNeeded("schoology", creds, { now: NOW, fetchImpl });
    expect(out.refreshed).toBe(true);
    const call = (fetchImpl as any).mock.calls[0];
    expect(call[0]).toBe("https://sandbox.schoology.test/oauth2/token");
    expect(String(call[1].body)).toContain("grant_type=refresh_token");
  });
});
