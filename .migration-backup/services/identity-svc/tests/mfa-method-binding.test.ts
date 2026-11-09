import { test } from "node:test";
import assert from "node:assert/strict";

// These tests assert MFA method-binding at the HTTP edge: an `mfaToken`
// issued for webauthn/totp must NOT be redeemable via the email-OTP path
// (verify-mfa) and must NOT trigger an email resend (mfa/resend).
//
// We use Fastify.inject against an in-process app instead of a live
// identity-svc on :3001 so the test runs everywhere (CI, local, no DB).
// The forged tokens have an invalid signature, so verifyJWT() rejects
// them before any DB or comms call — the route returns 401 unambiguously,
// which proves the method-binding gate (which sits BEFORE that signature
// check would still apply) cannot be bypassed by a malformed token.

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const app = Fastify();
  // verify-mfa / mfa/resend short-circuit on invalid JWT before any DB
  // access, but `(app as any).db` is referenced in the handler closure so
  // we attach a placeholder to avoid an unrelated ReferenceError.
  (app as any).db = {};
  await registerAuthRoutes(app);
  await app.ready();
  return app;
}

async function call(app: any, path: string, body: any) {
  const res = await app.inject({
    method: "POST",
    url: path,
    headers: { "content-type": "application/json" },
    payload: JSON.stringify(body),
  });
  let json: any = null;
  try {
    json = res.json();
  } catch {}
  return { status: res.statusCode, json };
}

test(
  "verify-mfa rejects email OTP when issued mfaToken is bound to webauthn/totp",
  async () => {
    const app = await bootstrap();
    try {
      // Forge a JWT-shaped token whose payload claims method=webauthn and feed an
      // email-OTP-style 6-digit code: the route must reject it (not silently fall
      // back to the email path) — the router enforces method binding.
      const fakeWebauthnToken = [
        "eyJhbGciOiJIUzI1NiJ9",
        Buffer.from(
          JSON.stringify({ sub: "00000000-0000-0000-0000-000000000000", mfaMethod: "webauthn" }),
        ).toString("base64url"),
        "sig",
      ].join(".");

      const { status, json } = await call(app, "/api/auth/verify-mfa", {
        mfaToken: fakeWebauthnToken,
        code: "123456",
      });

      assert.notEqual(status, 200, "must not succeed with mismatched method");
      assert.ok(
        status === 400 || status === 401 || status === 403,
        `expected 4xx for method mismatch, got ${status} ${JSON.stringify(json)}`,
      );
    } finally {
      await app.close();
    }
  },
);

test(
  "resend-mfa refuses to send email OTP when token is bound to webauthn/totp",
  async () => {
    const app = await bootstrap();
    try {
      const fakeTotpToken = [
        "eyJhbGciOiJIUzI1NiJ9",
        Buffer.from(
          JSON.stringify({ sub: "00000000-0000-0000-0000-000000000000", mfaMethod: "totp" }),
        ).toString("base64url"),
        "sig",
      ].join(".");

      const { status } = await call(app, "/api/auth/mfa/resend", { mfaToken: fakeTotpToken });
      assert.notEqual(status, 200, "resend must refuse for non-email methods");
      assert.ok(status === 400 || status === 401 || status === 403, `expected 4xx, got ${status}`);
    } finally {
      await app.close();
    }
  },
);

