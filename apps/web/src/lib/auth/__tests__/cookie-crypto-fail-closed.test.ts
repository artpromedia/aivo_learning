/**
 * Cookie-crypto fail-closed posture (F-01): in production a missing or
 * placeholder COOKIE_SECRET/AUTH_SECRET must make signing THROW and reads
 * return null — never a silent fall back to the guessable dev key. Outside
 * production the dev default keeps mock sign-in working and round-trips.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { sessionSecret, sealSession, openSession } from "../cookie-crypto";

const PLACEHOLDERS = [
  "dev-cookie-secret-change-me-000000000000",
  "aivo-dev-cookie-secret-change-me",
  "aivo-dev-cookie-secret-do-not-use-in-prod-0000",
] as const;

function stubSecrets(cookieSecret: string, authSecret = "") {
  vi.stubEnv("COOKIE_SECRET", cookieSecret);
  vi.stubEnv("AUTH_SECRET", authSecret);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("production fails closed", () => {
  it("unset secret → sessionSecret throws, sealSession rejects, openSession null", async () => {
    vi.stubEnv("NODE_ENV", "production");
    stubSecrets("");
    expect(() => sessionSecret()).toThrow(/COOKIE_SECRET/);
    await expect(sealSession({ userId: "u" })).rejects.toThrow();
    // A structurally valid token must still be rejected when no key exists.
    vi.stubEnv("NODE_ENV", "test");
    const token = await sealSession({ userId: "u" }); // dev-secret signed
    vi.stubEnv("NODE_ENV", "production");
    expect(await openSession(token)).toBeNull();
  });

  it.each(PLACEHOLDERS)("placeholder %s → throws and reads reject", async (placeholder) => {
    vi.stubEnv("NODE_ENV", "production");
    stubSecrets(placeholder);
    expect(() => sessionSecret()).toThrow(/non-placeholder/);
    await expect(sealSession({ userId: "u" })).rejects.toThrow();
    expect(await openSession("x.y.z")).toBeNull();
  });

  it("a placeholder AUTH_SECRET fallback is just as rejected", () => {
    vi.stubEnv("NODE_ENV", "production");
    stubSecrets("", PLACEHOLDERS[0]);
    expect(() => sessionSecret()).toThrow();
  });

  it("a real secret in production signs and round-trips", async () => {
    vi.stubEnv("NODE_ENV", "production");
    stubSecrets("prod-grade-cookie-secret-32-characters!!");
    const token = await sealSession({ userId: "u1", role: "parent" });
    expect(await openSession<{ userId: string }>(token)).toMatchObject({ userId: "u1" });
  });
});

describe("non-production dev fallback", () => {
  it("no secret → dev default, seal/open round-trips", async () => {
    vi.stubEnv("NODE_ENV", "test");
    stubSecrets("");
    expect(() => sessionSecret()).not.toThrow();
    const token = await sealSession({ probe: true });
    expect(await openSession<{ probe: boolean }>(token)).toEqual({ probe: true });
  });

  it("openSession still nulls tampered or absent tokens", async () => {
    vi.stubEnv("NODE_ENV", "test");
    stubSecrets("");
    expect(await openSession(undefined)).toBeNull();
    const token = await sealSession({ probe: true });
    const [h, , sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ s: { role: "platform_admin" } })).toString("base64url");
    expect(await openSession(`${h}.${forged}.${sig}`)).toBeNull();
  });
});
