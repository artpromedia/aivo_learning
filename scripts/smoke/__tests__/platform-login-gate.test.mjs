/**
 * platform-login-gate.test.mjs — pass/fail matrix for
 * scripts/smoke/platform-login-gate.mjs against a LOCAL fixture BFF (no
 * network egress):
 *
 *   node --test scripts/smoke/__tests__/platform-login-gate.test.mjs
 *
 * Proves the gate passes only on a real password → MFA → session run for
 * both platform roles plus the district wrong-surface refusal, and FAILS on
 * the production outage shape (health 200, login → edge 502 text/plain).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import crypto from "node:crypto";
import { base32Decode, cfAccessHeaders, isCloudflareAccessBlock, runGate, totp } from "../platform-login-gate.mjs";

const SECRET = "JBSWY3DPEHPK3PXP";
const NOW = 1_790_000_000_000;
const ENV = {
  PLATFORM_GATE_ADMIN_EMAIL: "gate-admin@example.test",
  PLATFORM_GATE_ADMIN_PASSWORD: "pw-admin",
  PLATFORM_GATE_ADMIN_TOTP_SECRET: SECRET,
  PLATFORM_GATE_SUPPORT_EMAIL: "gate-support@example.test",
  PLATFORM_GATE_SUPPORT_PASSWORD: "pw-support",
  PLATFORM_GATE_SUPPORT_TOTP_SECRET: SECRET,
  PLATFORM_GATE_DISTRICT_EMAIL: "gate-district@example.test",
  PLATFORM_GATE_DISTRICT_PASSWORD: "pw-district",
};

function envelope(res, status, body) {
  const rid = crypto.randomUUID();
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", "x-request-id": rid, ...(res.extraHeaders ?? {}) });
  res.end(JSON.stringify({ ...body, requestId: rid }));
}

/** A faithful-enough BFF: `mode` injects one fault at a time. */
function fixtureBff(mode = "ok") {
  const operators = {
    [ENV.PLATFORM_GATE_ADMIN_EMAIL]: ENV.PLATFORM_GATE_ADMIN_PASSWORD,
    [ENV.PLATFORM_GATE_SUPPORT_EMAIL]: ENV.PLATFORM_GATE_SUPPORT_PASSWORD,
  };
  return http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const body = raw ? JSON.parse(raw) : {};
      const cookies = Object.fromEntries((req.headers.cookie ?? "").split("; ").filter(Boolean).map((c) => c.split("=")));
      if (mode === "accessWall") {
        // Cloudflare Access in front of the host: every path redirects to the
        // team login, the app is never reached.
        res.writeHead(302, { location: "https://team.cloudflareaccess.com/cdn-cgi/access/login/admin.example.test" });
        return res.end();
      }
      if (req.url === "/api/health") {
        res.writeHead(200, { "content-type": "application/json" });
        return res.end(JSON.stringify({ status: "ok", marker: "platform-admin" }));
      }
      if (req.url === "/api/auth/login") {
        if (mode === "edge502") {
          res.writeHead(502, { "content-type": "text/plain; charset=UTF-8" });
          return res.end("error code: 502");
        }
        if (body.email === ENV.PLATFORM_GATE_DISTRICT_EMAIL) {
          if (mode === "districtAllowed") {
            res.extraHeaders = { "set-cookie": "aivo_platform_mfa_challenge=c; Path=/; HttpOnly" };
            return envelope(res, 200, { next: "/login/mfa" });
          }
          return envelope(res, 403, { error: "ROLE_NOT_AUTHORIZED" });
        }
        if (operators[body.email] !== body.password) return envelope(res, 401, { error: "INVALID_CREDENTIALS" });
        if (mode === "noMfa") {
          res.extraHeaders = { "set-cookie": "aivo_platform_session=s; Path=/; HttpOnly" };
          return envelope(res, 200, { next: "/platform" });
        }
        res.extraHeaders = { "set-cookie": "aivo_platform_mfa_challenge=chalV4lue7a1; Path=/; HttpOnly" };
        return envelope(res, 200, { next: "/login/mfa" });
      }
      if (req.url === "/api/auth/mfa") {
        if (cookies.aivo_platform_mfa_challenge !== "chalV4lue7a1") return envelope(res, 440, { code: "CHALLENGE_EXPIRED" });
        if (body.code !== totp(SECRET, NOW)) return envelope(res, 401, { code: "VERIFICATION_FAILED" });
        res.extraHeaders = { "set-cookie": "aivo_platform_session=sessV4lue9f3; Path=/; HttpOnly" };
        return envelope(res, 200, { next: "/platform" });
      }
      if (req.url === "/platform") {
        if (mode === "sessionRejected" || cookies.aivo_platform_session !== "sessV4lue9f3") {
          res.writeHead(307, { location: "/login" });
          return res.end();
        }
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        return res.end("<html>platform</html>");
      }
      if (req.url === "/api/auth/logout") {
        res.writeHead(303, { location: "/login" });
        return res.end();
      }
      res.writeHead(404);
      res.end();
    });
  });
}

async function withServer(mode, fn) {
  const server = fixtureBff(mode);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  try {
    return await fn({ base: `http://127.0.0.1:${port}`, extraHeaders: {}, now: () => NOW });
  } finally {
    await new Promise((r) => server.close(r));
  }
}

test("TOTP matches the RFC 6238 SHA-1 vector", () => {
  const key = Buffer.from("12345678901234567890");
  assert.equal(totp(key, 59_000, { digits: 8 }), "94287082");
  assert.equal(totp(key, 1_111_111_109_000, { digits: 8 }), "07081804");
  assert.deepEqual(base32Decode("GEZDGNBVGY3TQOJQ"), Buffer.from("1234567890"));
});

test("passes: both platform roles reach a session; district refused", async () => {
  const out = await withServer("ok", (ctx) => runGate(ctx, ENV));
  assert.equal(out.ok, true, JSON.stringify(out, null, 2));
  assert.deepEqual(out.results.map((r) => r.label), ["PLATFORM_ADMIN", "SUPPORT", "DISTRICT_ADMIN (control)"]);
  assert.deepEqual(out.results[0].steps.map((s) => s.step), ["password", "mfa", "session"]);
});

test("fails on the production outage shape even though /api/health is 200", async () => {
  const out = await withServer("edge502", (ctx) => runGate(ctx, ENV));
  assert.equal(out.ok, false);
  assert.match(out.results[0].steps[0].detail, /502 text\/plain/);
});

for (const [mode, re] of [
  ["noMfa", /must be sent to MFA/],
  ["sessionRejected", /GET \/platform must render 200 HTML/],
]) {
  test(`fails when ${mode}`, async () => {
    const out = await withServer(mode, (ctx) => runGate(ctx, ENV));
    assert.equal(out.ok, false);
    assert.match(out.results[0].steps.at(-1).detail, re);
  });
}

test("fails when the district control is admitted on the platform surface", async () => {
  const out = await withServer("districtAllowed", (ctx) => runGate(ctx, ENV));
  assert.equal(out.ok, false);
  const control = out.results.at(-1);
  assert.equal(control.ok, false);
  assert.match(control.steps[0].detail, /expected 403 ROLE_NOT_AUTHORIZED/);
});

test("fails closed when a fixture is missing, naming only the variable", async () => {
  const { PLATFORM_GATE_SUPPORT_TOTP_SECRET: _omit, ...partial } = ENV;
  const out = await withServer("ok", (ctx) => runGate(ctx, partial));
  assert.equal(out.ok, false);
  assert.match(out.error, /PLATFORM_GATE_SUPPORT_TOTP_SECRET/);
  assert.doesNotMatch(out.error, /pw-/);
});

test("report details never carry passwords, TOTP secrets or cookie values", async () => {
  const out = await withServer("ok", (ctx) => runGate(ctx, ENV));
  const text = JSON.stringify(out);
  for (const secret of ["pw-admin", "pw-support", "pw-district", SECRET, "sessV4lue9f3", "chalV4lue7a1", totp(SECRET, NOW)]) {
    assert.ok(!text.includes(secret), `leaked ${secret}`);
  }
});

test("fails with a named cause when Cloudflare Access stops the runner at its login", async () => {
  const out = await withServer("accessWall", (ctx) => runGate(ctx, ENV));
  assert.equal(out.ok, false);
  assert.match(out.error, /stopped at the Cloudflare Access login/);
  assert.match(out.error, /Service Auth policy/);
});

test("detects the Access login shapes and nothing else", () => {
  const r = (status, headers = {}, extra = {}) => ({ status, headers, json: undefined, text: "", ...extra });
  assert.equal(isCloudflareAccessBlock(r(302, { location: "https://team.cloudflareaccess.com/cdn-cgi/access/login/x" })), true);
  assert.equal(isCloudflareAccessBlock(r(302, { location: "/cdn-cgi/access/login/x" })), true);
  assert.equal(isCloudflareAccessBlock(r(403, {}, { text: "<html>Forbidden. Cloudflare Access</html>" })), true);
  assert.equal(isCloudflareAccessBlock(r(307, { location: "/login" })), false);
  assert.equal(isCloudflareAccessBlock(r(403, {}, { json: { error: "ROLE_NOT_AUTHORIZED" }, text: "Cloudflare Access" })), false);
  assert.equal(isCloudflareAccessBlock(r(502, {}, { text: "error code: 502" })), false);
});

test("service token: both values send both headers", () => {
  const out = cfAccessHeaders({ CF_ACCESS_CLIENT_ID: "id-value", CF_ACCESS_CLIENT_SECRET: "secret-value", PLATFORM_LOGIN_GATE_REQUIRE_CF_ACCESS: "true" });
  assert.deepEqual(out, { headers: { "cf-access-client-id": "id-value", "cf-access-client-secret": "secret-value" } });
});

test("service token: required but absent fails naming both GitHub secrets", () => {
  const out = cfAccessHeaders({ PLATFORM_LOGIN_GATE_REQUIRE_CF_ACCESS: "true" });
  assert.match(out.error, /PLATFORM_GATE_CF_ACCESS_CLIENT_ID/);
  assert.match(out.error, /PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET/);
});

test("service token: only one value set always fails and never echoes the value", () => {
  const out = cfAccessHeaders({ CF_ACCESS_CLIENT_ID: "id-value" });
  assert.match(out.error, /PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET/);
  assert.doesNotMatch(out.error, /PLATFORM_GATE_CF_ACCESS_CLIENT_ID\)/);
  assert.doesNotMatch(out.error, /id-value/);
});

test("service token: not required and absent sends no headers (staging port-forward)", () => {
  assert.deepEqual(cfAccessHeaders({}), { headers: {} });
});
