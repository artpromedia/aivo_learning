import { test } from "node:test";
import assert from "node:assert/strict";
import {
  issueStepUpChallenge,
  issueStepUpToken,
  verifyStepUpChallengeToken,
  selectFactor,
} from "../src/services/step-up.js";
import { requireStepUp, impersonationStepUpVerifier } from "../src/routes/step-up.js";
import { verifyJWT, signJWT, type StepUpJWT, type StepUpChallengeJWT } from "@aivo/security";

const USER = {
  sub: "11111111-1111-1111-1111-111111111111",
  tenantId: "22222222-2222-2222-2222-222222222222",
  role: "PLATFORM_ADMIN",
  email: "admin@aivo.test",
};

// Round 9: step-up artifacts bind to the STABLE login-session id (sid),
// not to a hash of one short-lived bearer.
const SID = "33333333-3333-3333-3333-333333333333";

test("issueStepUpChallenge produces a verifiable challenge token bound to user+scope+factor", async () => {
  const { challengeToken, nonce } = await issueStepUpChallenge(USER, "user:delete", "totp");
  assert.ok(challengeToken && typeof challengeToken === "string");
  assert.match(nonce, /^[A-Za-z0-9_-]{40,}$/);
  const claims = await verifyJWT<StepUpChallengeJWT>(challengeToken, { tokenUse: "exchange" });
  assert.equal(claims.purpose, "step-up-challenge");
  assert.equal(claims.sub, USER.sub);
  assert.equal(claims.scope, "user:delete");
  assert.equal(claims.factor, "totp");
  assert.equal(claims.nonce, nonce);
});

test("verifyStepUpChallengeToken rejects subject mismatch", async () => {
  const { challengeToken } = await issueStepUpChallenge(USER, "tenant:suspend", "email");
  await assert.rejects(
    verifyStepUpChallengeToken(challengeToken, {
      sub: "00000000-0000-0000-0000-000000000000",
      scope: "tenant:suspend",
    }),
    /subject mismatch/i,
  );
});

test("verifyStepUpChallengeToken rejects scope mismatch", async () => {
  const { challengeToken } = await issueStepUpChallenge(USER, "user:delete", "email");
  await assert.rejects(
    verifyStepUpChallengeToken(challengeToken, { sub: USER.sub, scope: "tenant:suspend" }),
    /scope mismatch/i,
  );
});

test("issueStepUpToken produces a 5-minute scoped step-up JWT with the round-9 shape", async () => {
  const token = await issueStepUpToken(USER, "user:impersonate", "webauthn", SID);
  const claims = await verifyJWT<StepUpJWT>(token, { tokenUse: "exchange" });
  assert.equal(claims.purpose, "step-up");
  // Explicit token family + namespaced context + stable session binding.
  assert.equal(claims.token_use, "step_up");
  assert.equal(claims.scope, "user:impersonate");
  assert.equal(claims.factor, "webauthn");
  assert.equal(claims.sub, USER.sub);
  assert.equal(claims.sid, SID);
  assert.deepEqual(claims.stepUpCtx, { tenantId: USER.tenantId, role: USER.role });
  // The canonical access-token context claims must NOT appear — a bearer
  // validator reading tenantId/role finds nothing on a step-up grant.
  assert.equal((claims as any).tenantId, undefined);
  assert.equal((claims as any).role, undefined);
});

test("a StepUpJWT presented as an Authorization bearer fails access verification", async () => {
  const token = await issueStepUpToken(USER, "user:impersonate", "webauthn", SID);
  // The default (access) policy of the shared verifier refuses ANY
  // purpose-carrying token — the chokepoint every service goes through.
  await assert.rejects(verifyJWT(token), /not an access token/i);
});

test("requireStepUp is a no-op when ADMIN_ENTERPRISE_STEP_UP_AUTH=false", async () => {
  // The flag-cache module-level constant captured the value at import time
  // (default false). The preHandler must short-circuit and call neither
  // reply.status nor reply.send.
  const handler = requireStepUp("user:delete");
  let statusCalled = false;
  const reply = {
    status() {
      statusCalled = true;
      return this;
    },
    send() {
      return this;
    },
  };
  const req: any = { headers: {}, user: { sub: USER.sub } };
  await handler(req, reply);
  assert.equal(statusCalled, false, "preHandler must be a no-op when STEP_UP_AUTH flag is off");
});

test("requireStepUp rejects when flag is on, no header is present", async () => {
  // The flag is read DYNAMICALLY per request (loadAdminEnterpriseFlags()),
  // so flipping the env var is sufficient — no module reload required.
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const handler = requireStepUp("user:delete");
    const captured: { status?: number; body?: any } = {};
    const reply = {
      status(s: number) {
        captured.status = s;
        return this;
      },
      send(b: any) {
        captured.body = b;
        return this;
      },
    };
    const req: any = { headers: {}, user: { sub: USER.sub } };
    await handler(req, reply);
    assert.equal(captured.status, 403, "must 403 when flag is on and header is missing");
    assert.equal(captured.body?.code, "STEP_UP_REQUIRED");
    assert.equal(captured.body?.scope, "user:delete");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("requireStepUp accepts a valid step-up token with matching scope+sub", async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const bearer = await bearerFor(USER.sub);
    // Round 9: the token carries the stable sid and the consumer enforces
    // tenant/role context + the SAME login session (any bearer of it).
    const stepUpToken = await issueStepUpToken(USER, "tenant:suspend", "totp", SID);
    const handler = requireStepUp("tenant:suspend");
    let statusCalled = false;
    const reply = {
      status() {
        statusCalled = true;
        return this;
      },
      send() {
        return this;
      },
    };
    const req: any = {
      headers: { "x-step-up-token": stepUpToken, authorization: `Bearer ${bearer}` },
      user: { sub: USER.sub, tenantId: USER.tenantId, role: USER.role, sid: SID },
    };
    await handler(req, reply);
    assert.equal(statusCalled, false, "valid token+scope+sub must pass through");
    assert.equal(req.stepUp?.scope, "tenant:suspend");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("requireStepUp rejects token issued for a different scope", async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const stepUpToken = await issueStepUpToken(USER, "user:delete", "totp");
    const handler = requireStepUp("tenant:suspend");
    const captured: { status?: number; body?: any } = {};
    const reply = {
      status(s: number) {
        captured.status = s;
        return this;
      },
      send(b: any) {
        captured.body = b;
        return this;
      },
    };
    const req: any = {
      headers: { "x-step-up-token": stepUpToken },
      user: { sub: USER.sub },
    };
    await handler(req, reply);
    assert.equal(captured.status, 403);
    assert.match(captured.body?.error || "", /scope mismatch/i);
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("requireStepUp rejects token issued for a different subject", async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const stepUpToken = await issueStepUpToken(USER, "user:delete", "totp");
    const handler = requireStepUp("user:delete");
    const captured: { status?: number; body?: any } = {};
    const reply = {
      status(s: number) {
        captured.status = s;
        return this;
      },
      send(b: any) {
        captured.body = b;
        return this;
      },
    };
    const req: any = {
      headers: { "x-step-up-token": stepUpToken },
      user: { sub: "00000000-0000-0000-0000-000000000000" },
    };
    await handler(req, reply);
    assert.equal(captured.status, 403);
    assert.match(captured.body?.error || "", /subject mismatch/i);
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("selectFactor returns null for missing user (smoke against fake db)", async () => {
  const fakeDb = {
    select() {
      return this;
    },
    from() {
      return this;
    },
    where() {
      return this;
    },
    async limit() {
      return [];
    },
  };
  const f = await selectFactor(fakeDb as any, "missing-user");
  assert.equal(f, null);
});

// ── impersonationStepUpVerifier (the hardened verifyStepUp dep for /api/impersonation/start) ──

const bearerFor = (sub: string, sid: string = SID) =>
  signJWT({ sub, tenantId: USER.tenantId, role: USER.role, token_use: "access", sid } as any, "5m");

test("impersonationStepUpVerifier (flag off) keeps header-presence behaviour", async () => {
  const verify = impersonationStepUpVerifier();
  assert.equal(await verify({ headers: { "x-step-up-token": "anything" } }), null);
  assert.equal(await verify({ headers: {} }), "STEP_UP_REQUIRED");
});

test("impersonationStepUpVerifier (flag on) accepts a valid user:impersonate token, then rejects replay", async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const verify = impersonationStepUpVerifier();
    const bearer = await bearerFor(USER.sub);
    const token = await issueStepUpToken(USER, "user:impersonate", "totp", SID);
    const headers = { "x-step-up-token": token, authorization: `Bearer ${bearer}` };
    assert.equal(await verify({ headers }), null, "first use of a valid token passes");
    assert.equal(await verify({ headers }), "STEP_UP_REQUIRED", "single-use jti blocks replay");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("impersonationStepUpVerifier (flag on) rejects a token minted for a different scope", async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const verify = impersonationStepUpVerifier();
    const token = await issueStepUpToken(USER, "tenant:suspend", "totp");
    const headers = { "x-step-up-token": token, authorization: `Bearer ${await bearerFor(USER.sub)}` };
    assert.equal(await verify({ headers }), "STEP_UP_REQUIRED");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("impersonationStepUpVerifier (flag on) rejects when the token sub != caller bearer sub", async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const verify = impersonationStepUpVerifier();
    const token = await issueStepUpToken(USER, "user:impersonate", "totp");
    const headers = {
      "x-step-up-token": token,
      authorization: `Bearer ${await bearerFor("00000000-0000-0000-0000-000000000000")}`,
    };
    assert.equal(await verify({ headers }), "STEP_UP_REQUIRED");
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("impersonationStepUpVerifier (flag on) rejects a missing bearer or missing token", async () => {
  const prev = process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
  process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = "1";
  try {
    const verify = impersonationStepUpVerifier();
    const token = await issueStepUpToken(USER, "user:impersonate", "totp");
    // valid token but no bearer to bind it to → fail closed
    assert.equal(await verify({ headers: { "x-step-up-token": token } }), "STEP_UP_REQUIRED");
    // bearer but no step-up header → fail closed
    assert.equal(
      await verify({ headers: { authorization: `Bearer ${await bearerFor(USER.sub)}` } }),
      "STEP_UP_REQUIRED",
    );
  } finally {
    if (prev === undefined) delete process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH;
    else process.env.ADMIN_ENTERPRISE_STEP_UP_AUTH = prev;
  }
});

test("impersonationStepUpVerifier (enforced) binds the proof to a workforce bearer, the only bearer the platform view-session start admits", async () => {
  const verify = impersonationStepUpVerifier("user:impersonate", true);
  const support = { ...USER, role: "SUPPORT" };
  const workforceBearer = await signJWT(
    {
      sub: support.sub,
      tenantId: support.tenantId,
      role: support.role,
      token_use: "access",
      sid: SID,
      aud: "aivo:workforce",
      workforceRealm: "workforce.v1",
    } as any,
    "5m",
  );
  const headers = {
    "x-step-up-token": await issueStepUpToken(support, "user:impersonate", "webauthn", SID),
    authorization: `Bearer ${workforceBearer}`,
  };
  assert.equal(await verify({ headers }), null, "a matching proof passes for the workforce bearer");
  assert.equal(await verify({ headers }), "STEP_UP_REQUIRED", "and stays single-use");
  // Still bound to the bearer's own login session and role.
  const otherSession = {
    "x-step-up-token": await issueStepUpToken(
      support,
      "user:impersonate",
      "webauthn",
      "44444444-4444-4444-4444-444444444444",
    ),
    authorization: `Bearer ${workforceBearer}`,
  };
  assert.equal(await verify({ headers: otherSession }), "STEP_UP_REQUIRED");
  const otherRole = {
    "x-step-up-token": await issueStepUpToken(USER, "user:impersonate", "webauthn", SID),
    authorization: `Bearer ${workforceBearer}`,
  };
  assert.equal(await verify({ headers: otherRole }), "STEP_UP_REQUIRED");
});
