/**
 * Red team 4 Nov 2026, SEC-2: the web BFF's tokens and checks follow the
 * plane audiences identity-svc uses.
 *   - A BFF re-mint carries `aud: "aivo:customer"`, like identity-svc's own
 *     customer tokens, so it keeps working when services enforce audience.
 *   - A Bearer presented by a native client must be a customer-plane token:
 *     a platform-plane or service-to-service token is refused. A token with
 *     no `aud` passes until AIVO_JWT_AUDIENCE_MODE=enforce.
 */
import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import * as jose from "jose";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
  headers: async () => ({ get: () => null }),
}));

let key: CryptoKey;
let mintServiceToken: typeof import("../auth").mintServiceToken;
let verifyServiceToken: typeof import("../auth").verifyServiceToken;

const identityToken = (claims: Record<string, unknown>) =>
  new jose.SignJWT({ sub: "u-1", tenantId: "t-1", role: "PARENT", token_use: "access", ...claims })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .setIssuer("aivo:identity-svc")
    .sign(key);

beforeAll(async () => {
  const pair = await jose.generateKeyPair("RS256", { extractable: true });
  key = pair.privateKey;
  process.env.JWT_PRIVATE_KEY = await jose.exportPKCS8(pair.privateKey);
  process.env.JWT_PUBLIC_KEY = await jose.exportSPKI(pair.publicKey);
  ({ mintServiceToken, verifyServiceToken } = await import("../auth"));
});

afterEach(() => {
  delete process.env.AIVO_JWT_AUDIENCE_MODE;
});

describe("web BFF token audience", () => {
  it("stamps the customer-plane audience on a re-mint", async () => {
    const token = await mintServiceToken({ userId: "u-1", role: "parent", tenantId: "t-1" });
    expect(jose.decodeJwt(token!).aud).toBe("aivo:customer");
  });

  it("accepts a customer-plane Bearer", async () => {
    expect(await verifyServiceToken(await identityToken({ aud: "aivo:customer" }))).not.toBeNull();
  });

  it("refuses a platform-plane or service-to-service Bearer", async () => {
    expect(await verifyServiceToken(await identityToken({ aud: "aivo:platform" }))).toBeNull();
    expect(await verifyServiceToken(await identityToken({ aud: "aivo:tutor-svc" }))).toBeNull();
  });

  it("accepts a Bearer without aud only until enforce mode", async () => {
    expect(await verifyServiceToken(await identityToken({}))).not.toBeNull();
    process.env.AIVO_JWT_AUDIENCE_MODE = "enforce";
    expect(await verifyServiceToken(await identityToken({}))).toBeNull();
  });
});
