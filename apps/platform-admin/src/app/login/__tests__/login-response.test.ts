/**
 * Sign-in form response handling (production "Sign-in failed" incident: the
 * edge answered POST /api/auth/login with `502 text/plain "error code: 502"`,
 * which the old form parsed to {} and rendered as the generic fallback).
 * Every shape resolves to exactly one localized message key, the support
 * reference is kept when present, and no body text is ever surfaced.
 */
import { describe, expect, it, vi } from "vitest";
import { loadMessages } from "@/i18n/messages";
import { interpretLoginResponse, queryErrorKey, submitLogin, type LoginOutcome } from "../login-response";

const RID = "0b5f0a52-1d0e-4bd1-9d0e-6f1f7f0b1c2d";

const json = (payload: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json", ...headers } });
const text = (body: string, status: number, contentType: string, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { "content-type": contentType, ...headers } });

async function outcomeOf(res: Response): Promise<LoginOutcome> {
  return submitLogin({ email: "op@aivolearning.com", password: "pw" }, vi.fn(async () => res) as unknown as typeof fetch);
}

describe("interpretLoginResponse — BFF JSON envelope", () => {
  it.each([
    [403, "STAFF_SSO_REQUIRED", "staffSsoRequired"],
    [401, "INVALID_CREDENTIALS", "invalidCredentials"],
    [403, "ROLE_NOT_AUTHORIZED", "notAuthorized"],
    [429, "RATE_LIMITED", "rateLimited"],
    [503, "UNAVAILABLE", "unavailable"],
    [503, "MFA_DELIVERY_FAILED", "mfaDeliveryFailed"],
    [400, "FIELDS_REQUIRED", "fieldsRequired"],
  ])("JSON %i %s → %s with the request id", async (status, error, key) => {
    const out = await outcomeOf(json({ error, requestId: RID }, status, { "x-request-id": RID }));
    expect(out).toEqual({ kind: "error", key, requestId: RID });
  });

  it("an unknown JSON error code falls back on the status, never the code text", async () => {
    expect(await outcomeOf(json({ error: "SOMETHING_NEW", requestId: RID }, 401))).toEqual({
      kind: "error", key: "invalidCredentials", requestId: RID,
    });
    expect(await outcomeOf(json({ error: "Error: at db.select (/app/x.js:1)" }, 500))).toEqual({ kind: "error", key: "unavailable" });
  });
});

describe("interpretLoginResponse — responses the BFF did not write", () => {
  it("HTML 403 (WAF/edge block) → blocked, not an account refusal", async () => {
    const out = await outcomeOf(text("<html><body>Forbidden</body></html>", 403, "text/html", { "cf-ray": "8c1d2e3f4a5b6c7d-FRA" }));
    expect(out).toEqual({ kind: "error", key: "blocked", requestId: "8c1d2e3f4a5b6c7d-FRA" });
  });

  it("HTML 500 → unavailable, stack trace never surfaced", async () => {
    const out = await outcomeOf(text("<pre>TypeError: x\n at handler (/app/.next/server.js:1:1)</pre>", 500, "text/html"));
    expect(out).toEqual({ kind: "error", key: "unavailable" });
    expect(JSON.stringify(out)).not.toContain("TypeError");
  });

  it("the production edge 502 text/plain → unavailable with the cf-ray reference", async () => {
    const out = await outcomeOf(text("error code: 502", 502, "text/plain; charset=UTF-8", { "cf-ray": "9a8b7c6d5e4f3a2b-IAD" }));
    expect(out).toEqual({ kind: "error", key: "unavailable", requestId: "9a8b7c6d5e4f3a2b-IAD" });
  });

  it.each([
    ["JSON content-type, invalid body", text("{not json", 200, "application/json")],
    ["JSON content-type, empty body", text("", 200, "application/json")],
    ["JSON array", json([1, 2], 200)],
    ["JSON 200 without next", json({ ok: true }, 200)],
    ["off-origin next", json({ next: "//evil.example/steal" }, 200)],
    ["absolute URL next", json({ next: "https://evil.example" }, 200)],
    ["HTML 200", text("<html></html>", 200, "text/html")],
  ])("malformed success (%s) → unexpected, no navigation", async (_label, res) => {
    const out = await outcomeOf(res);
    expect(out.kind).toBe("error");
    expect(out.kind === "error" && out.key).toBe("unexpected");
  });

  it("a request id that is not id-shaped is dropped", async () => {
    const out = await interpretLoginResponse(json({ error: "UNAVAILABLE", requestId: "<script>alert(1)</script>" }, 503));
    expect(out).toEqual({ kind: "error", key: "unavailable" });
  });
});

describe("submitLogin", () => {
  it("network failure → network (never rejects)", async () => {
    const failing = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    }) as unknown as typeof fetch;
    await expect(submitLogin({ email: "a@b.c", password: "x" }, failing)).resolves.toEqual({ kind: "error", key: "network" });
  });

  it("MFA-pending success navigates to /login/mfa", async () => {
    expect(await outcomeOf(json({ next: "/login/mfa", requestId: RID }, 200))).toEqual({ kind: "navigate", to: "/login/mfa" });
  });

  it("session success navigates to /platform", async () => {
    expect(await outcomeOf(json({ next: "/platform", requestId: RID }, 200))).toEqual({ kind: "navigate", to: "/platform" });
  });

  it("posts JSON to the same-origin login route with no-store", async () => {
    const f = vi.fn(async () => json({ next: "/login/mfa" }, 200));
    await submitLogin({ email: "a@b.c", password: "x", next: "/platform/x" }, f as unknown as typeof fetch);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/auth/login");
    expect(init).toMatchObject({ method: "POST", cache: "no-store", credentials: "same-origin" });
    expect(JSON.parse(String(init.body))).toEqual({ email: "a@b.c", password: "x", next: "/platform/x" });
  });
});

describe("message catalog coverage", () => {
  it("every outcome key and query error key has an English sentence", async () => {
    const errors = (await loadMessages("en")).errors as Record<string, string>;
    for (const k of ["staffSsoRequired", "fieldsRequired", "invalidCredentials", "notAuthorized", "rateLimited", "mfaDeliveryFailed", "unavailable", "network", "blocked", "unexpected", "reference"]) {
      expect(errors[k], k).toBeTruthy();
    }
    for (const code of ["sso_unavailable", "sso_unconfigured", "sso_denied", "sso_invalid", "sso_expired", "sso_not_authorized", "sso_unreachable"]) {
      const key = queryErrorKey(code);
      expect(key, code).toBeDefined();
      expect(errors[key!], code).toBeTruthy();
    }
    expect(queryErrorKey("__proto__")).toBeUndefined();
    expect(queryErrorKey("<b>x</b>")).toBeUndefined();
  });
});
