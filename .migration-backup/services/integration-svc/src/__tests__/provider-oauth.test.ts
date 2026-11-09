/**
 * Provider-specific OAuth mechanics: Canvas per-instance Developer Key
 * config and Clever's Basic-auth token endpoint + district-app token.
 * Injected fetch only — no network.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CleverDistrictGrantError,
  canvasInstanceOrigin,
  canvasOAuthConfig,
  cleverSyncToken,
  resolveCleverDistrictGrant,
  tokenRequestInit,
} from "../lib/provider-oauth.js";
import { refreshOAuthCredsIfNeeded } from "../routes/connectors.js";

const NOW = 1_800_000_000_000;
const CLIENT = { clientId: "clever-id", clientSecret: "clever-secret" };
const BASIC = `Basic ${Buffer.from("clever-id:clever-secret").toString("base64")}`;

function json(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

afterEach(() => vi.unstubAllEnvs());

describe("Canvas per-instance OAuth config", () => {
  it("normalizes the instance to its https origin and rejects non-https / credentialed URLs", () => {
    expect(canvasInstanceOrigin("https://district.instructure.com/courses/1")).toBe("https://district.instructure.com");
    expect(canvasInstanceOrigin("http://district.instructure.com")).toBeNull();
    expect(canvasInstanceOrigin("https://user:pw@district.instructure.com")).toBeNull();
    expect(canvasInstanceOrigin("not a url")).toBeNull();
  });

  it("builds /login/oauth2/{auth,token} on the district instance from stored Developer Key creds", () => {
    const cfg = canvasOAuthConfig(
      { canvasUrl: "https://district.instructure.com/" },
      { clientId: "10000000000001", clientSecret: "dev-key-secret" },
    );
    expect(cfg).toMatchObject({
      authUrl: "https://district.instructure.com/login/oauth2/auth",
      tokenUrl: "https://district.instructure.com/login/oauth2/token",
      clientId: "10000000000001",
      tokenAuth: "body",
    });
    expect(canvasOAuthConfig({ canvasUrl: "https://district.instructure.com" }, {})).toBeNull();
  });

  it("refreshes a Canvas token against the connection's own instance, keeping the refresh token", async () => {
    const fetchImpl = vi.fn(async () => json({ access_token: "fresh", expires_in: 3600 })) as unknown as typeof fetch;
    const creds = {
      clientId: "10000000000001",
      clientSecret: "dev-key-secret",
      accessToken: "old",
      refreshToken: "canvas-r",
      expiresAt: new Date(NOW + 60_000).toISOString(),
    };
    const out = await refreshOAuthCredsIfNeeded("canvas_lms", creds, {
      now: NOW,
      fetchImpl,
      connectionConfig: { canvasUrl: "https://district.instructure.com", authMode: "oauth2" },
    });
    expect(out.refreshed).toBe(true);
    expect(out.creds).toMatchObject({ accessToken: "fresh", refreshToken: "canvas-r", clientId: "10000000000001" });
    const [url, init] = (fetchImpl as any).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://district.instructure.com/login/oauth2/token");
    const body = init.body as URLSearchParams;
    expect(body.get("grant_type")).toBe("refresh_token");
    expect(body.get("client_id")).toBe("10000000000001");
  });

  it("does not refresh an API-token Canvas connection (no refresh token, no Developer Key)", async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    const out = await refreshOAuthCredsIfNeeded("canvas_lms", { apiToken: "pilot-token" }, {
      now: NOW,
      fetchImpl,
      connectionConfig: { canvasUrl: "https://district.instructure.com" },
    });
    expect(out.refreshed).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("token endpoint client authentication", () => {
  it("uses HTTP Basic (no secret in the body) when the provider requires it", () => {
    const init = tokenRequestInit({ ...CLIENT, tokenAuth: "basic" }, { grant_type: "authorization_code", code: "c" });
    expect((init.headers as Record<string, string>).Authorization).toBe(BASIC);
    const body = init.body as URLSearchParams;
    expect(body.get("client_secret")).toBeNull();
    expect(body.get("client_id")).toBeNull();
    expect(body.get("code")).toBe("c");
  });

  it("puts client credentials in the form body by default", () => {
    const init = tokenRequestInit(CLIENT, { grant_type: "refresh_token" });
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect((init.body as URLSearchParams).get("client_secret")).toBe("clever-secret");
  });
});

describe("Clever district-app token", () => {
  it("resolves /me → district id → district-app token via Basic-auth /oauth/tokens", async () => {
    const calls: Array<{ url: string; auth?: string }> = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, auth: (init?.headers as Record<string, string>)?.Authorization });
      if (url === "https://api.clever.com/v3.0/me") return json({ type: "user", data: { id: "u1", district: "d-123" } });
      if (url === "https://clever.com/oauth/tokens?district=d-123") {
        return json({ data: [{ id: "t1", owner: { type: "district", id: "d-123" }, access_token: "district-app-token" }] });
      }
      return json({}, 404);
    }) as unknown as typeof fetch;

    const grant = await resolveCleverDistrictGrant("il-sso-token", CLIENT, fetchImpl);
    expect(grant).toEqual({ districtId: "d-123", districtToken: "district-app-token" });
    expect(calls[0].auth).toBe("Bearer il-sso-token");
    expect(calls[1].auth).toBe(BASIC);
  });

  it("fails closed when the district has not authorized the app", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith("/me") ? json({ data: { district: "d-123" } }) : json({ data: [] }),
    ) as unknown as typeof fetch;
    await expect(resolveCleverDistrictGrant("il-sso", CLIENT, fetchImpl)).rejects.toMatchObject({
      code: "clever_district_not_authorized",
    });
  });

  it("never accepts another district's token", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.endsWith("/me")
        ? json({ data: { district: "d-123" } })
        : json({ data: [{ owner: { type: "district", id: "d-other" }, access_token: "wrong" }] }),
    ) as unknown as typeof fetch;
    await expect(resolveCleverDistrictGrant("il-sso", CLIENT, fetchImpl)).rejects.toBeInstanceOf(
      CleverDistrictGrantError,
    );
  });

  it("sync re-resolves the current token by district id, falls back to the stored token, never to an SSO token", async () => {
    const rotated = vi.fn(async () =>
      json({ data: [{ owner: { type: "district", id: "d-1" }, access_token: "rotated" }] }),
    ) as unknown as typeof fetch;
    expect(await cleverSyncToken({ districtId: "d-1", districtToken: "stale" }, CLIENT, rotated)).toBe("rotated");

    const down = vi.fn(async () => json({}, 503)) as unknown as typeof fetch;
    expect(await cleverSyncToken({ districtId: "d-1", districtToken: "stored" }, CLIENT, down)).toBe("stored");

    await expect(
      cleverSyncToken({ accessToken: "il-sso" } as Record<string, unknown>, CLIENT, down),
    ).rejects.toMatchObject({ code: "clever_district_not_authorized" });
  });
});
