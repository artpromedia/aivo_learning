import test from "node:test";
import assert from "node:assert/strict";

import {
  _sendEmailViaSendgrid,
  pingSendgrid,
  isSendgridConfigured,
} from "../src/providers/sendgrid.js";

const ENV = {
  SENDGRID_API_KEY: "SG.unit-test-key",
  FROM_EMAIL: "noreply@aivolearning.com",
  FROM_NAME: "AIVO Learning",
} as NodeJS.ProcessEnv;

test("isSendgridConfigured only accepts a non-blank key", () => {
  assert.equal(
    isSendgridConfigured({ SENDGRID_API_KEY: "SG.x" } as NodeJS.ProcessEnv),
    true,
  );
  assert.equal(
    isSendgridConfigured({ SENDGRID_API_KEY: "  " } as NodeJS.ProcessEnv),
    false,
  );
  assert.equal(isSendgridConfigured({} as NodeJS.ProcessEnv), false);
});

test("sendgrid adapter posts the v3 payload and returns the accepted message id", async () => {
  let url = "";
  let auth = "";
  let payload: any = null;
  const fetchStub = (async (input: RequestInfo | URL, init?: RequestInit) => {
    url = String(input);
    auth = new Headers(init?.headers).get("authorization") ?? "";
    payload = JSON.parse(String(init?.body));
    return new Response(null, {
      status: 202,
      headers: { "X-Message-Id": "sg-msg-123" },
    });
  }) as typeof fetch;

  const result = await _sendEmailViaSendgrid(
    {
      to: "parent@example.com",
      subject: "Your AIVO verification link",
      htmlBody: "<p>Verify</p>",
      textBody: "Verify",
      tag: "verify_email",
      replyTo: "support@aivolearning.com",
      metadata: { outboxId: "row-1" },
    },
    fetchStub,
    ENV,
  );

  assert.deepEqual(result, { messageId: "sg-msg-123", status: "sent" });
  assert.equal(url, "https://api.sendgrid.com/v3/mail/send");
  assert.equal(auth, "Bearer SG.unit-test-key");
  assert.deepEqual(payload.personalizations, [
    { to: [{ email: "parent@example.com" }] },
  ]);
  assert.deepEqual(payload.from, {
    email: "noreply@aivolearning.com",
    name: "AIVO Learning",
  });
  // SendGrid requires text/plain before text/html.
  assert.deepEqual(
    payload.content.map((c: { type: string }) => c.type),
    ["text/plain", "text/html"],
  );
  assert.deepEqual(payload.reply_to, { email: "support@aivolearning.com" });
  assert.deepEqual(payload.categories, ["verify_email"]);
  assert.deepEqual(payload.custom_args, { outboxId: "row-1" });
  // Regression pin: tracked links rewrite through the branded tracking domain,
  // whose certificate is sendgrid.net's — every auth link would be a browser
  // TLS error. Transactional sends must go out untracked.
  assert.deepEqual(payload.tracking_settings, {
    click_tracking: { enable: false, enable_text: false },
    open_tracking: { enable: false },
  });
});

test("sendgrid adapter never sends an empty content array", async () => {
  let payload: any = null;
  const fetchStub = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    payload = JSON.parse(String(init?.body));
    return new Response(null, {
      status: 202,
      headers: { "X-Message-Id": "sg-msg-empty" },
    });
  }) as typeof fetch;

  await _sendEmailViaSendgrid(
    { to: "parent@example.com", subject: "s" },
    fetchStub,
    ENV,
  );
  assert.equal(payload.content.length, 1);
  assert.equal(payload.content[0].type, "text/plain");
  assert.ok(payload.content[0].value.length > 0);
});

test("sendgrid adapter throws a typed error carrying the HTTP status and provider detail", async () => {
  const fetchStub = (async () =>
    new Response(
      JSON.stringify({
        errors: [{ message: "does not contain a valid address" }],
      }),
      {
        status: 400,
      },
    )) as typeof fetch;

  await assert.rejects(
    () =>
      _sendEmailViaSendgrid(
        { to: "nope", subject: "s", textBody: "b" },
        fetchStub,
        ENV,
      ),
    (err: Error & { statusCode?: number; provider?: string }) => {
      assert.match(err.message, /HTTP 400/);
      assert.match(err.message, /valid address/);
      assert.equal(err.statusCode, 400);
      assert.equal(err.provider, "sendgrid");
      return true;
    },
  );
});

test("sendgrid adapter refuses to run without a key", async () => {
  await assert.rejects(
    () =>
      _sendEmailViaSendgrid(
        { to: "parent@example.com", subject: "s", textBody: "b" },
        (async () => new Response(null, { status: 202 })) as typeof fetch,
        {} as NodeJS.ProcessEnv,
      ),
    /SENDGRID_API_KEY is not configured/,
  );
});

test("pingSendgrid fails when the key is missing without calling the API", async () => {
  let called = false;
  const fetchStub = (async () => {
    called = true;
    return new Response("{}", { status: 200 });
  }) as typeof fetch;

  const result = await pingSendgrid("", fetchStub);
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /not configured/i);
  assert.equal(called, false);
});

test("pingSendgrid treats an authenticated 401 as unhealthy and quotes the provider message", async () => {
  let presented = "";
  const fetchStub = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    presented = new Headers(init?.headers).get("authorization") ?? "";
    return new Response(
      JSON.stringify({ errors: [{ message: "authorization required" }] }),
      {
        status: 401,
      },
    );
  }) as typeof fetch;

  const result = await pingSendgrid("SG.bad", fetchStub);
  assert.equal(presented, "Bearer SG.bad");
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /HTTP 401/);
  assert.match(result.error ?? "", /authorization required/);
});

test("pingSendgrid rejects a key that authenticates but cannot send mail", async () => {
  const fetchStub = (async () =>
    new Response(
      JSON.stringify({ scopes: ["mail.batch.read", "stats.read"] }),
      {
        status: 200,
      },
    )) as typeof fetch;

  const result = await pingSendgrid("SG.restricted", fetchStub);
  assert.equal(result.ok, false);
  assert.match(result.error ?? "", /mail\.send scope/);
});

test("pingSendgrid succeeds for a key with the mail.send scope", async () => {
  const fetchStub = (async () =>
    new Response(JSON.stringify({ scopes: ["mail.send", "stats.read"] }), {
      status: 200,
    })) as typeof fetch;

  const result = await pingSendgrid("SG.good", fetchStub);
  assert.equal(result.ok, true);
});
