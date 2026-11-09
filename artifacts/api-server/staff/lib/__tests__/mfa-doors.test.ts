/**
 * Platform MFA completion doors (red-team rounds 3–4).
 *
 * The BFF completes platform MFA ONLY through identity-svc's
 * internal-key-gated admin doors — code (/api/auth/admin/verify-mfa) and
 * passkey (/api/auth/admin/mfa/webauthn/login/{options,verify}) — and a
 * successful completion writes EXACTLY ONE cookie: the host-only
 * aivo_platform_session. No customer aivo_session ever exists on this plane.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const cookieStore = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (k: string) => (cookieStore.has(k) ? { value: cookieStore.get(k)! } : undefined),
    set: (k: string, v: string) => {
      cookieStore.set(k, v);
    },
    delete: (k: string) => {
      cookieStore.delete(k);
    },
  }),
  headers: async () => ({ get: () => null }),
}));

import {
  platformVerifyMfa,
  platformWebauthnOptions,
  platformWebauthnVerify,
} from "@/lib/auth/identity";
import { POST as webauthnVerifyRoute } from "@/app/api/auth/mfa/webauthn/verify/route";
import { POST as webauthnOptionsRoute } from "@/app/api/auth/mfa/webauthn/options/route";
import { POST as codeVerifyRoute } from "@/app/api/auth/mfa/route";

const fetchMock = vi.fn();

/** Unsigned JWT with the given payload — decode-only consumers never verify it. */
function fakeJwt(payload: Record<string, unknown>): string {
  const b64 = (obj: unknown) => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.c2ln`;
}

const mfaSuccessBody = (role = "PLATFORM_ADMIN") => ({
  ok: true,
  status: 200,
  json: async () => ({
    user: { id: "op-1", email: "op@aivo.dev", name: "Op", role, tenantId: null },
    accessToken: fakeJwt({ sub: "op-1", role, permissions: ["platform:read"] }),
    mustChangePassword: false,
  }),
});

beforeEach(() => {
  cookieStore.clear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  process.env.IDENTITY_SVC_URL = "http://identity.test";
  process.env.INTERNAL_SERVICE_KEY = "shared-internal-secret";
  process.env.COOKIE_SECRET = "platform-cookie-secret-not-placeholder-32c";
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.IDENTITY_SVC_URL;
  delete process.env.INTERNAL_SERVICE_KEY;
});

describe("identity client: the admin doors and the internal key", () => {
  it("platformVerifyMfa posts to the ADMIN door with x-internal-key", async () => {
    fetchMock.mockResolvedValue(mfaSuccessBody());
    const r = await platformVerifyMfa("challenge.jwt", "123456");
    expect(r.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://identity.test/api/auth/admin/verify-mfa");
    expect((init.headers as Record<string, string>)["x-internal-key"]).toBe(
      "shared-internal-secret",
    );
  });

  it("refuses to call any door without INTERNAL_SERVICE_KEY (503, nothing sent)", async () => {
    delete process.env.INTERNAL_SERVICE_KEY;
    const r = await platformVerifyMfa("challenge.jwt", "123456");
    expect(r).toEqual({ ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" });
    const o = await platformWebauthnOptions("challenge.jwt");
    expect(o).toEqual({ ok: false, status: 503, error: "IDENTITY_UNCONFIGURED" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("platformWebauthnOptions hits the admin options door and returns options + ceremony token", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ options: { challenge: "Y2hhbGxlbmdl" }, challengeToken: "cer.jwt" }),
    });
    const r = await platformWebauthnOptions("challenge.jwt");
    expect(r).toEqual({
      ok: true,
      options: { challenge: "Y2hhbGxlbmdl" },
      ceremonyToken: "cer.jwt",
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("http://identity.test/api/auth/admin/mfa/webauthn/login/options");
    expect((init.headers as Record<string, string>)["x-internal-key"]).toBe(
      "shared-internal-secret",
    );
  });

  it("platformWebauthnVerify enforces the platform role gate on the result", async () => {
    fetchMock.mockResolvedValue(mfaSuccessBody("PARENT"));
    const r = await platformWebauthnVerify("cer.jwt", { id: "cred" });
    expect(r).toEqual({ ok: false, status: 403, error: "ROLE_NOT_AUTHORIZED" });
  });

  it("relays a wrong_surface refusal from identity-svc as a failed verification", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: "wrong_surface" }) });
    const r = await platformWebauthnVerify("cer.jwt", { id: "cred" });
    expect(r).toEqual({ ok: false, status: 403, error: "MFA_FAILED" });
  });
});

describe("BFF passkey routes: only aivo_platform_session is ever written", () => {
  it("options route requires the live challenge cookie (440 without)", async () => {
    const res = await webauthnOptionsRoute();
    expect(res.status).toBe(440);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("verify route requires the live challenge cookie (440 without)", async () => {
    const req = new Request("https://admin.test/api/auth/mfa/webauthn/verify", {
      method: "POST",
      body: JSON.stringify({ ceremonyToken: "cer.jwt", response: { id: "cred" } }),
    });
    const res = await webauthnVerifyRoute(req as never);
    expect(res.status).toBe(440);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a successful passkey ceremony writes the host-only platform session and NOTHING else", async () => {
    cookieStore.set("aivo_platform_mfa_challenge", "challenge.jwt");
    cookieStore.set("aivo_platform_mfa_method", "webauthn");
    fetchMock.mockResolvedValue(mfaSuccessBody());

    const req = new Request("https://admin.test/api/auth/mfa/webauthn/verify", {
      method: "POST",
      body: JSON.stringify({ ceremonyToken: "cer.jwt", response: { id: "cred" } }),
    });
    const res = await webauthnVerifyRoute(req as never);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ next: "/platform" });

    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("http://identity.test/api/auth/admin/mfa/webauthn/login/verify");

    // The ONLY cookie a platform MFA completion produces — and never any
    // customer session cookie.
    expect([...cookieStore.keys()]).toEqual(["aivo_platform_session"]);
    expect(cookieStore.has("aivo_session")).toBe(false);
    // Challenge + method cookies are consumed.
    expect(cookieStore.has("aivo_platform_mfa_challenge")).toBe(false);
    expect(cookieStore.has("aivo_platform_mfa_method")).toBe(false);
  });

  it("a refused ceremony writes NO session at all", async () => {
    cookieStore.set("aivo_platform_mfa_challenge", "challenge.jwt");
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: "wrong_surface" }) });
    const req = new Request("https://admin.test/api/auth/mfa/webauthn/verify", {
      method: "POST",
      body: JSON.stringify({ ceremonyToken: "cer.jwt", response: { id: "cred" } }),
    });
    const res = await webauthnVerifyRoute(req as never);
    expect(res.status).toBe(403);
    expect(cookieStore.has("aivo_platform_session")).toBe(false);
    expect(cookieStore.has("aivo_session")).toBe(false);
  });

  it("the code door (OTP/TOTP/recovery) mints the same single platform cookie", async () => {
    cookieStore.set("aivo_platform_mfa_challenge", "challenge.jwt");
    cookieStore.set("aivo_platform_mfa_method", "totp");
    fetchMock.mockResolvedValue(mfaSuccessBody());
    const req = new Request("https://admin.test/api/auth/mfa", {
      method: "POST",
      body: JSON.stringify({ code: "ABCD-EFGH-JKLM" }),
    });
    const res = await codeVerifyRoute(req as never);
    expect(res.status).toBe(200);
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe("http://identity.test/api/auth/admin/verify-mfa");
    expect([...cookieStore.keys()]).toEqual(["aivo_platform_session"]);
  });
});
