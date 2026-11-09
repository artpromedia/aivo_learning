/**
 * DDR-0001 (invite gate) — invite request-new notification: template render
 * (pure, no DB) + internal-route auth, mirroring
 * invite-reminder-templates.test.ts / internal-key-either-name.test.ts.
 *
 * The email tells the INVITER a fresh link was requested; the token was
 * rotated server-side by identity-svc BEFORE this dispatch, so the render
 * must never carry a token or accept-invite link.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

// The route test must exercise the dev_mode (provider-unconfigured) path
// without dispatching real email. postmark captures its token at module load,
// so clear both provider credentials BEFORE the dynamic imports below.
delete process.env.POSTMARK_API_TOKEN;
delete process.env.SENDGRID_API_KEY;

const KEY_PATH_DEV_FALLBACK = "aivo-internal-dev-key";
const TOKEN_PATH_DEV_FALLBACK = "aivo-internal-dev-token";

async function buildApp() {
  const Fastify = (await import("fastify")).default;
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, {} as unknown);
  await app.ready();
  return app;
}

test("invite_request_new is a registered template", async () => {
  const { AVAILABLE_TEMPLATES } = await import("../src/lib/templates.js");
  assert.ok(AVAILABLE_TEMPLATES.some((t) => t.id === "invite_request_new"));
});

test("invite_request_new renders inviter-facing copy with a console CTA and no token", async () => {
  const { renderTemplate } = await import("../src/lib/templates.js");
  const r = renderTemplate("invite_request_new", {
    inviterName: "Dana Rivera",
    inviteeEmail: "new.staffer@example.com",
    inviteKind: "staff",
    consoleUrl: "https://app.example",
  });
  assert.match(r.subject, /new.staffer@example.com/);
  assert.match(r.subject, /new invitation link/);
  assert.match(r.html, /Dana Rivera/);
  assert.match(r.html, /staff invitation/);
  // Single CTA to the inviter's console — the fresh link travels only
  // through their own resend flow.
  assert.ok(r.html.includes("https://app.example"));
  assert.match(r.html, /Open your console/);
  // Security posture is explicit and token-free.
  assert.match(r.html, /old link has been retired/);
  assert.ok(!/token=/i.test(r.html), "html must not carry a token");
  assert.ok(!/token=/i.test(r.text), "text must not carry a token");
  assert.ok(!/accept-invite/i.test(r.html), "html must not carry an accept link");
  assert.match(r.text, /resend the invitation/i);
});

test("invite_request_new tailors the invite noun per kind", async () => {
  const { renderTemplate } = await import("../src/lib/templates.js");
  assert.match(
    renderTemplate("invite_request_new", { inviteKind: "teacher_parent" }).html,
    /parent invitation/,
  );
  assert.match(renderTemplate("invite_request_new", { inviteKind: "staff" }).html, /staff invitation/);
});

test("invite-request-new route accepts the shared secret under either env name", async () => {
  const app = await buildApp();
  for (const secret of [KEY_PATH_DEV_FALLBACK, TOKEN_PATH_DEV_FALLBACK]) {
    const res = await app.inject({
      method: "POST",
      url: "/api/comms/internal/invite-request-new",
      headers: { "x-internal-key": secret },
      payload: {
        to: "inviter@example.test",
        inviterName: "Dana",
        inviteeEmail: "invitee@example.test",
        inviteKind: "staff",
      },
    });
    assert.notEqual(res.statusCode, 401, `secret "${secret}" must be accepted: ${res.body}`);
    // Providers were cleared above, so off-production the route answers
    // dev_mode instead of dispatching — and still never leaks a token.
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as any;
    assert.equal(body.status, "dev_mode");
    assert.ok(!JSON.stringify(body).includes("token"), "response must not carry a token");
  }
  await app.close();
});

test("invite-request-new route rejects a missing or wrong secret", async () => {
  const app = await buildApp();
  const missing = await app.inject({
    method: "POST",
    url: "/api/comms/internal/invite-request-new",
    payload: { to: "inviter@example.test", inviteeEmail: "invitee@example.test" },
  });
  assert.equal(missing.statusCode, 401);
  const wrong = await app.inject({
    method: "POST",
    url: "/api/comms/internal/invite-request-new",
    headers: { "x-internal-key": "not-the-secret" },
    payload: { to: "inviter@example.test", inviteeEmail: "invitee@example.test" },
  });
  assert.equal(wrong.statusCode, 401);
  await app.close();
});

test("invite-request-new route requires to + inviteeEmail", async () => {
  const app = await buildApp();
  const res = await app.inject({
    method: "POST",
    url: "/api/comms/internal/invite-request-new",
    headers: { "x-internal-key": KEY_PATH_DEV_FALLBACK },
    payload: { inviterName: "Dana" },
  });
  assert.equal(res.statusCode, 400);
  await app.close();
});
