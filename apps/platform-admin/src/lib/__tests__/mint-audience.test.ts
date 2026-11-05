/**
 * Red team 4 Nov 2026, SEC-2: the console's BFF re-mint carries the
 * platform-plane audience, like identity-svc's own platform-operator tokens,
 * so only the services the console calls accept it once audience is enforced.
 */
import { describe, it, expect, beforeAll } from "vitest";
import * as jose from "jose";

let mintPlatformServiceToken: typeof import("@/lib/auth/mint").mintPlatformServiceToken;

beforeAll(async () => {
  const { privateKey } = await jose.generateKeyPair("RS256", { extractable: true });
  process.env.JWT_PRIVATE_KEY = await jose.exportPKCS8(privateKey);
  ({ mintPlatformServiceToken } = await import("@/lib/auth/mint"));
});

describe("platform console re-mint audience", () => {
  it("stamps aivo:platform", async () => {
    const token = await mintPlatformServiceToken({
      userId: "op-1",
      role: "PLATFORM_ADMIN",
      audience: "aivo:platform-admin",
      issuer: "aivo:identity-svc",
      mfa: true,
      assuranceLevel: "aal2",
      issuedAt: Math.floor(Date.now() / 1000),
    } as never);
    expect(token).toBeTruthy();
    expect(jose.decodeJwt(token!).aud).toBe("aivo:platform");
  });
});
