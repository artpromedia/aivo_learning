/**
 * Clerk session-token verifier tests (ADR 0022, Phase 13 — backend "verify").
 *
 * Full-fidelity, networkless, no Clerk account: the test generates a real RSA
 * keypair, exports the PUBLIC key PEM into CLERK_JWT_KEY, and signs session
 * tokens locally with jose — so verifyClerkSessionToken runs the REAL
 * @clerk/backend verifyToken path (signature, exp/nbf/iat, azp) plus the
 * service's own issuer/shape/remaining-lifetime enforcement.
 *
 * No database required.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { SignJWT, importPKCS8, type CryptoKey as JoseCryptoKey } from "jose";

const ISSUER = "https://clerk.test.aivo";
const AZP = "https://app.test.aivo";

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const PUBLIC_PEM = publicKey.export({ type: "spki", format: "pem" }) as string;
const PRIVATE_PEM = privateKey.export({ type: "pkcs8", format: "pem" }) as string;

// Environment must be in place BEFORE the config module is consulted.
process.env.AUTH_PROVIDER = "dual";
process.env.CLERK_SECRET_KEY = "sk_test_verify_suite";
process.env.CLERK_JWT_KEY = PUBLIC_PEM;
process.env.CLERK_ISSUER = ISSUER;
process.env.CLERK_AUTHORIZED_PARTIES = AZP;
delete process.env.CLERK_AUDIENCE;

import { _resetClerkConfigCache } from "../src/lib/clerk/config.js";
import {
  verifyClerkSessionToken,
  aivoTokenTtlSeconds,
  MIN_REMAINING_SECONDS,
} from "../src/lib/clerk/verify.js";

let signingKey: JoseCryptoKey;
before(async () => {
  _resetClerkConfigCache();
  signingKey = await importPKCS8(PRIVATE_PEM, "RS256");
});

interface TokenOpts {
  sub?: string;
  sid?: string | null;
  iss?: string;
  azp?: string | null;
  /** Seconds from now. */
  expiresInSeconds?: number;
  issuedAtOffsetSeconds?: number;
}

/** Sign a Clerk-shaped session token with the test instance private key. */
async function signSessionToken(opts: TokenOpts = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const {
    sub = "user_2verifysuiteSubject01",
    sid = "sess_2verifysuiteSession01",
    iss = ISSUER,
    azp = AZP,
    expiresInSeconds = 300,
    issuedAtOffsetSeconds = -5,
  } = opts;
  const payload: Record<string, unknown> = {};
  if (sid !== null) payload.sid = sid;
  if (azp !== null) payload.azp = azp;
  const jwt = new SignJWT(payload)
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setSubject(sub)
    .setIssuer(iss)
    .setIssuedAt(now + issuedAtOffsetSeconds)
    .setNotBefore(now + issuedAtOffsetSeconds)
    .setExpirationTime(now + expiresInSeconds);
  return jwt.sign(signingKey);
}

async function expectFailure(token: string, reason: string, note?: string) {
  const result = await verifyClerkSessionToken(token);
  assert.equal(result.ok, false, note ?? `expected failure ${reason}`);
  if (!result.ok) assert.equal(result.reason, reason, note);
}

test("a valid session token verifies with subject, sid, issuer and remaining lifetime", async () => {
  const token = await signSessionToken({ expiresInSeconds: 300 });
  const result = await verifyClerkSessionToken(token);
  assert.equal(result.ok, true, JSON.stringify(result));
  if (result.ok) {
    assert.equal(result.token.subject, "user_2verifysuiteSubject01");
    assert.equal(result.token.sessionId, "sess_2verifysuiteSession01");
    assert.equal(result.token.issuer, ISSUER);
    assert.equal(result.token.authorizedParty, AZP);
    assert.ok(result.token.remainingSeconds > 290 && result.token.remainingSeconds <= 300);
    assert.ok(result.token.expiresAt > Date.now() / 1000);
  }
});

test("issuer with a trailing slash still verifies (normalized binding)", async () => {
  const token = await signSessionToken({ iss: `${ISSUER}/` });
  const result = await verifyClerkSessionToken(token);
  assert.equal(result.ok, true, JSON.stringify(result));
});

test("an expired token is refused as token_expired", async () => {
  // Well past the 5s clock-skew allowance.
  const token = await signSessionToken({ expiresInSeconds: -120, issuedAtOffsetSeconds: -600 });
  await expectFailure(token, "token_expired");
});

// THE REGRESSION THAT CLOSED THE DOOR. A Clerk session token lives exactly
// 60 seconds — measured against a live instance, not assumed: a freshly minted
// token carries `exp - iat == 60`. MIN_REMAINING_SECONDS used to BE 60, so
// `remaining` was 59 or less by the time any real request landed and every
// exchange was refused token_expiring → 401. Mobile E2E run #87 reached the
// terminal "Your session expired" card on exactly this. The threshold must
// stay well under a real token's lifetime.
test("a token with a REAL Clerk lifetime (60s) is accepted — this is every exchange", async () => {
  const token = await signSessionToken({ expiresInSeconds: 60 });
  const result = await verifyClerkSessionToken(token);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.ok(
    MIN_REMAINING_SECONDS < 60,
    `MIN_REMAINING_SECONDS must be under Clerk's 60s token lifetime, got ${MIN_REMAINING_SECONDS}`,
  );
});

// Most of that 60 seconds may already be gone — a token handed on from an
// earlier screen, a slow device, a retried request — and it must still work.
test("a 60s token with only 8s left is still accepted", async () => {
  const token = await signSessionToken({ expiresInSeconds: 8 });
  const result = await verifyClerkSessionToken(token);
  assert.equal(result.ok, true, JSON.stringify(result));
});

test("a token about to expire mid-request is refused as token_expiring", async () => {
  const token = await signSessionToken({ expiresInSeconds: 3 });
  await expectFailure(token, "token_expiring");
});

test("a token from a different Clerk instance is refused as issuer_mismatch", async () => {
  // Signed with OUR key but carrying another instance's issuer — the exact
  // shape of a mis-pinned CLERK_JWT_KEY. The signature is valid; the issuer
  // binding must still refuse it.
  const token = await signSessionToken({ iss: "https://clerk.evil-instance.aivo" });
  await expectFailure(token, "issuer_mismatch");
});

test("an azp outside CLERK_AUTHORIZED_PARTIES is refused as authorized_party_mismatch", async () => {
  const token = await signSessionToken({ azp: "https://attacker.example" });
  await expectFailure(token, "authorized_party_mismatch");
});

test("a NATIVE token (no azp at all) is accepted — mobile has no browser origin", async () => {
  // Clerk sets azp from the browser Origin, so Expo/React Native sessions
  // carry no azp. @clerk/backend's own assert rejects an absent azp as soon
  // as an allowlist exists, which refused every mobile exchange (401 twice →
  // "Your session expired", Mobile E2E run #83). The claim guards against a
  // token minted for one browser origin being replayed from another; a token
  // with no origin has nothing to confuse and is still fully signature- and
  // issuer-verified. azp lives inside the signed payload, so a browser token
  // cannot be stripped down to take this path.
  const token = await signSessionToken({ azp: null });
  const result = await verifyClerkSessionToken(token);
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.token.authorizedParty, null);
});

test("a non-session subject (not user_…) is refused as wrong_token_type", async () => {
  // Machine/OAuth token shapes never mint AIVO tokens.
  const token = await signSessionToken({ sub: "mch_2machineToken0001" });
  await expectFailure(token, "wrong_token_type");
});

test("a token without a session id (sid) is refused as wrong_token_type", async () => {
  const token = await signSessionToken({ sid: null });
  await expectFailure(token, "wrong_token_type");
});

test("garbage, alg=none, and tampered tokens are all token_invalid", async () => {
  await expectFailure("not-a-jwt-at-all", "token_invalid", "garbage string");
  await expectFailure("aaaa.bbbb.cccc", "token_invalid", "three garbage segments");

  // alg:none forgery — header/payload valid base64url, empty signature.
  const b64 = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const noneToken = `${b64({ alg: "none", typ: "JWT" })}.${b64({
    sub: "user_2forged",
    sid: "sess_2forged",
    iss: ISSUER,
    azp: AZP,
    iat: now,
    exp: now + 300,
  })}.`;
  await expectFailure(noneToken, "token_invalid", "alg=none must never verify");

  // Tampered payload under a genuine signature.
  const genuine = await signSessionToken();
  const [header, payload, sig] = genuine.split(".");
  const claims = JSON.parse(Buffer.from(payload!, "base64url").toString()) as Record<
    string,
    unknown
  >;
  claims.sub = "user_2attackerSwap00001";
  const tampered = `${header}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${sig}`;
  await expectFailure(tampered, "token_invalid", "tampered payload must fail the signature");

  // A token signed by a DIFFERENT (attacker) key with identical claims.
  const attacker = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const attackerKey = await importPKCS8(
    attacker.privateKey.export({ type: "pkcs8", format: "pem" }) as string,
    "RS256",
  );
  const forged = await new SignJWT({ sid: "sess_2forged", azp: AZP })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setSubject("user_2forged")
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(now + 300)
    .sign(attackerKey);
  await expectFailure(forged, "token_invalid", "foreign-key signature must fail");
});

test("legacy mode refuses verification outright (clerk_unconfigured)", async () => {
  const token = await signSessionToken();
  const prior = process.env.AUTH_PROVIDER;
  try {
    process.env.AUTH_PROVIDER = "legacy";
    _resetClerkConfigCache();
    await expectFailure(token, "clerk_unconfigured");
  } finally {
    process.env.AUTH_PROVIDER = prior;
    _resetClerkConfigCache();
  }
});

// The AIVO adult token is 15 minutes, exactly as on the legacy password path.
// It used to be capped by the verified Clerk token's REMAINING life, which
// read the wrong clock: a 60-second bearer proof of a multi-day session
// collapsed the cap to its 60 s floor, so every adult would have carried a
// 60-second token — a six-minute web cookie, a mobile app re-exchanging every
// minute. Freshness of the PROOF is not lifetime of the SESSION.
test("aivoTokenTtlSeconds: the adult maximum, never the proof's residual life", () => {
  assert.equal(aivoTokenTtlSeconds(), 15 * 60);
});
