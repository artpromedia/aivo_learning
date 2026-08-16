/**
 * Signed auth-state (context preservation) — roundtrip, tamper rejection,
 * expiry, and the same-site returnTo rules (design contract §3).
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  encodeAuthState,
  decodeAuthState,
  safeSameSitePath,
  authStateFromParams,
  hasPreservableAuthContext,
  AUTH_STATE_TTL_SECONDS,
} from "../signed-return";

beforeEach(() => {
  process.env.COOKIE_SECRET = "test-cookie-secret-not-a-placeholder-32chars";
  (process.env as Record<string, string | undefined>).NODE_ENV = undefined;
});

describe("encode/decode roundtrip", () => {
  it("round-trips the full state", async () => {
    const sealed = await encodeAuthState({
      returnTo: "/parent/home?tab=1",
      plan: "pro",
      invite: "inv_token_123",
      org: "district-9",
      locale: "es",
    });
    const state = await decodeAuthState(sealed);
    expect(state).toEqual({
      returnTo: "/parent/home?tab=1",
      plan: "pro",
      invite: "inv_token_123",
      org: "district-9",
      locale: "es",
    });
  });

  it("drops an unsafe returnTo at signing time instead of carrying it", async () => {
    const sealed = await encodeAuthState({ returnTo: "https://evil.example/x", plan: "free" });
    const state = await decodeAuthState(sealed);
    expect(state).toEqual({ plan: "free" });
  });

  it("rejects a tampered body", async () => {
    const sealed = await encodeAuthState({ returnTo: "/parent/home" });
    const [body, sig] = sealed.split(".");
    const forged = Buffer.from(JSON.stringify({ returnTo: "/admin", iat: Math.floor(Date.now() / 1000) }))
      .toString("base64url");
    expect(await decodeAuthState(`${forged}.${sig}`)).toBeNull();
    // and a truncated/garbled signature
    expect(await decodeAuthState(`${body}.AAAA`)).toBeNull();
  });

  it("rejects a value signed with a different key", async () => {
    const sealed = await encodeAuthState({ plan: "pro" });
    process.env.COOKIE_SECRET = "a-completely-different-secret-key-000000";
    expect(await decodeAuthState(sealed)).toBeNull();
  });

  it("rejects malformed input", async () => {
    expect(await decodeAuthState(undefined)).toBeNull();
    expect(await decodeAuthState("")).toBeNull();
    expect(await decodeAuthState("no-dot-here")).toBeNull();
    expect(await decodeAuthState("!!.!!")).toBeNull();
  });

  it("expires after the TTL (tamper-proof: iat is inside the signature)", async () => {
    const now = Date.now();
    const sealed = await encodeAuthState({ plan: "pro" }, now);
    expect(await decodeAuthState(sealed, now + (AUTH_STATE_TTL_SECONDS - 5) * 1000)).toEqual({ plan: "pro" });
    expect(await decodeAuthState(sealed, now + (AUTH_STATE_TTL_SECONDS + 5) * 1000)).toBeNull();
  });
});

describe("safeSameSitePath", () => {
  it.each(["/parent/home", "/invite/abc?x=1", "/"])("accepts %s", (path) => {
    expect(safeSameSitePath(path)).toBe(path);
  });
  it.each([
    "https://evil.example",
    "//evil.example/path",
    "javascript:alert(1)",
    "relative/path",
    "/back\\slash",
    "",
    undefined,
    null,
  ])("rejects %j", (path) => {
    expect(safeSameSitePath(path as string | null | undefined)).toBeNull();
  });
});

describe("params helpers", () => {
  it("extracts only the known keys", () => {
    const params = new URLSearchParams(
      "returnTo=/x&plan=pro&invite=tok&org=o&locale=fr&role=platform_admin&evil=1",
    );
    expect(hasPreservableAuthContext(params)).toBe(true);
    expect(authStateFromParams(params)).toEqual({
      returnTo: "/x",
      plan: "pro",
      invite: "tok",
      org: "o",
      locale: "fr",
    });
  });
  it("reports nothing to preserve for a bare /signin", () => {
    expect(hasPreservableAuthContext(new URLSearchParams(""))).toBe(false);
    expect(hasPreservableAuthContext(new URLSearchParams("error=login_failed"))).toBe(false);
  });
});
