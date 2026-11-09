import { describe, it, expect, beforeAll } from "vitest";
import { generateKeyPairSync } from "node:crypto";

// Generate an ephemeral RS256 keypair BEFORE importing the SSO module so the
// module-level key cache reads the PEMs from process.env on first call.
beforeAll(() => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.JWT_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  process.env.JWT_PUBLIC_KEY = publicKey.export({ type: "spki", format: "pem" }).toString();
});

describe("platform-admin SSO transaction cookie", () => {
  it("round-trips state / nonce / verifier / next", async () => {
    const { buildTxCookie, verifyTxCookie, randomState, generatePkce } = await import(
      "../sso.js"
    );
    const { codeVerifier } = await generatePkce();
    const state = randomState();
    const nonce = randomState();
    const cookie = await buildTxCookie({ state, nonce, codeVerifier, next: "/platform/tenants" });
    expect(cookie).not.toBeNull();
    const claims = await verifyTxCookie(cookie!.value);
    expect(claims).not.toBeNull();
    expect(claims!.state).toBe(state);
    expect(claims!.nonce).toBe(nonce);
    expect(claims!.codeVerifier).toBe(codeVerifier);
    expect(claims!.next).toBe("/platform/tenants");
  });

  it("rejects a tampered transaction cookie", async () => {
    const { buildTxCookie, verifyTxCookie } = await import("../sso.js");
    const cookie = await buildTxCookie({
      state: "s",
      nonce: "n",
      codeVerifier: "v",
      next: "/x",
    });
    expect(cookie).not.toBeNull();
    // Flip a byte in the signature segment — by REPLACING a mid-signature
    // character with a different one. Overwriting the trailing chars with a
    // fixed string was a no-op for the ~1-in-256 signatures whose final byte
    // already decoded to the same value (base64 ignores the non-canonical low
    // bits of the last char), so the "tampered" token verified and this test
    // flaked. A guaranteed-different full 6-bit char always changes the bytes.
    const parts = cookie!.value.split(".");
    const sig = parts[2];
    const flipped = sig[10] === "A" ? "B" : "A";
    const tampered = `${parts[0]}.${parts[1]}.${sig.slice(0, 10)}${flipped}${sig.slice(11)}`;
    const claims = await verifyTxCookie(tampered);
    expect(claims).toBeNull();
  });

  it("rejects a token signed for a different purpose", async () => {
    const jose = await import("jose");
    const { verifyTxCookie } = await import("../sso.js");
    const key = await jose.importPKCS8(process.env.JWT_PRIVATE_KEY!, "RS256");
    const badToken = await new jose.SignJWT({
      state: "s",
      nonce: "n",
      codeVerifier: "v",
      next: "/x",
      purpose: "step-up", // wrong purpose
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .setIssuer("aivo:platform-admin")
      .setAudience("aivo:platform-admin")
      .sign(key);
    const claims = await verifyTxCookie(badToken);
    expect(claims).toBeNull();
  });

  it("rejects an expired transaction cookie", async () => {
    const jose = await import("jose");
    const { verifyTxCookie } = await import("../sso.js");
    const key = await jose.importPKCS8(process.env.JWT_PRIVATE_KEY!, "RS256");
    const expired = await new jose.SignJWT({
      state: "s",
      nonce: "n",
      codeVerifier: "v",
      next: "/x",
      purpose: "platform-sso-tx",
    })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 1800)
      .setIssuer("aivo:platform-admin")
      .setAudience("aivo:platform-admin")
      .sign(key);
    const claims = await verifyTxCookie(expired);
    expect(claims).toBeNull();
  });

  it("produces a PKCE S256 challenge with the expected length", async () => {
    const { generatePkce } = await import("../sso.js");
    const { codeVerifier, codeChallenge } = await generatePkce();
    expect(codeVerifier).toMatch(/^[A-Za-z0-9_-]+$/);
    // SHA-256 → 32 bytes → 43 base64url chars (no padding).
    expect(codeChallenge).toHaveLength(43);
    expect(codeChallenge).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
