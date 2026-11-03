/**
 * identity-svc → comms-svc senders resolve the shared internal secret the
 * way the rest of identity-svc does (@aivo/security internalServiceToken:
 * INTERNAL_SERVICE_TOKEN or INTERNAL_SERVICE_KEY, dev fallback only off
 * production) — comms-svc accepts either name (lib/internal-caller.ts,
 * matchesInternalServiceToken).
 *
 * Previously the outbox drain (index.ts), the district invitation resend
 * (routes/district-invitations.ts) and the district/school admin invite
 * (routes/district-admins.ts) read ONLY `INTERNAL_SERVICE_KEY || ""`: a
 * deployment that configured the secret under INTERNAL_SERVICE_TOKEN sent
 * an EMPTY x-internal-key, comms-svc answered 401, and the outbox
 * dead-lettered the invite email as a permanent 4xx.
 *
 *  - only INTERNAL_SERVICE_TOKEN set → every sender presents it;
 *  - nothing configured in production → no request is sent with an empty
 *    header; the outbox returns a RETRYABLE failure (the row waits for the
 *    secret instead of dead-lettering) and the direct senders report the
 *    email as not sent, loudly.
 */
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

const ENV_KEYS = ["INTERNAL_SERVICE_KEY", "INTERNAL_SERVICE_TOKEN", "NODE_ENV"] as const;
const snapshot: Record<string, string | undefined> = Object.fromEntries(
  ENV_KEYS.map((k) => [k, process.env[k]]),
);
const ORIGINAL_FETCH = globalThis.fetch;

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (snapshot[k] === undefined) delete process.env[k];
    else process.env[k] = snapshot[k];
  }
  globalThis.fetch = ORIGINAL_FETCH;
});

function onlyTokenConfigured() {
  delete process.env.INTERNAL_SERVICE_KEY;
  process.env.INTERNAL_SERVICE_TOKEN = "token-only-secret";
}

function nothingConfiguredInProduction() {
  delete process.env.INTERNAL_SERVICE_KEY;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  process.env.NODE_ENV = "production";
}

const inviteRow = {
  id: "o-invite",
  tenantId: "t1",
  learnerId: null,
  correlationId: null,
  causationId: null,
  attempts: 0,
  eventType: "identity.invite.email",
  audience: "comms-svc",
  targetPath: null,
  payload: { inviteId: "i1", to: "teacher@example.test", name: "T", inviteUrl: "https://x/accept?token=abc" },
  idempotencyKey: "invite:i1:1",
};
const noticeRow = {
  ...inviteRow,
  id: "o-notice",
  eventType: "identity.learner.released.guardian_notice",
  targetPath: "/api/comms/internal/in-app-notify",
  payload: { parentId: "p1", eventKey: "learner_released:op1:p1" },
  idempotencyKey: "op1:notice:p1",
};

test("outbox deliver presents INTERNAL_SERVICE_TOKEN when it is the only configured name", async () => {
  onlyTokenConfigured();
  const { createIdentityOutboxDeliver } = await import("../src/lib/staff-invite-operations.js");
  const headers: Array<Record<string, string>> = [];
  const deliver = createIdentityOutboxDeliver({
    commsBaseUrl: "http://comms.test",
    fetchImpl: (async (_url: string, init: any) => {
      headers.push(init.headers);
      return new Response("{}", { status: 200 });
    }) as any,
    log: { warn: () => {} },
  });
  assert.deepEqual(await deliver(inviteRow as any), { ok: true });
  assert.deepEqual(await deliver(noticeRow as any), { ok: true });
  assert.equal(headers.length, 2);
  for (const h of headers) assert.equal(h["x-internal-key"], "token-only-secret");
});

test("outbox deliver never sends an empty x-internal-key: unconfigured → retryable, no request, logged", async () => {
  nothingConfiguredInProduction();
  const { createIdentityOutboxDeliver } = await import("../src/lib/staff-invite-operations.js");
  let fetched = 0;
  const warnings: object[] = [];
  const deliver = createIdentityOutboxDeliver({
    commsBaseUrl: "http://comms.test",
    fetchImpl: (async () => {
      fetched += 1;
      return new Response("{}", { status: 401 });
    }) as any,
    log: { warn: (o: object) => warnings.push(o) },
  });
  for (const row of [inviteRow, noticeRow]) {
    const res = await deliver(row as any);
    assert.deepEqual(res, { ok: false, error: "internal_service_key_unset", retryable: true });
  }
  assert.equal(fetched, 0, "no request may go out with an empty internal key");
  assert.ok(warnings.length >= 2, "the skipped delivery must be logged");

  // An explicitly empty option is treated the same way.
  const explicit = createIdentityOutboxDeliver({
    commsBaseUrl: "http://comms.test",
    internalKey: "",
    fetchImpl: (async () => {
      fetched += 1;
      return new Response("{}", { status: 401 });
    }) as any,
    log: { warn: () => {} },
  });
  assert.deepEqual(await explicit(inviteRow as any), {
    ok: false,
    error: "internal_service_key_unset",
    retryable: true,
  });
  assert.equal(fetched, 0);
});

test("district invitation email presents INTERNAL_SERVICE_TOKEN; unconfigured production sends nothing", async () => {
  const { emailInviteByRole } = await import("../src/routes/district-invitations.js");
  const seen: Array<Record<string, string>> = [];
  globalThis.fetch = (async (_url: string, init: any) => {
    seen.push(init.headers);
    return new Response("{}", { status: 200 });
  }) as any;
  const opts = { role: "TEACHER", to: "t@example.test", name: "T", inviteUrl: "https://x/accept?token=abc" };

  onlyTokenConfigured();
  assert.equal(await emailInviteByRole(opts), true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0]["x-internal-key"], "token-only-secret");

  nothingConfiguredInProduction();
  assert.equal(await emailInviteByRole(opts), false, "an unsent email must be reported as not sent");
  assert.equal(seen.length, 1, "no request may go out with an empty internal key");
});

test("district/school admin invite email presents INTERNAL_SERVICE_TOKEN; unconfigured production sends nothing", async () => {
  const { emailInvite } = await import("../src/routes/district-admins.js");
  const seen: Array<Record<string, string>> = [];
  globalThis.fetch = (async (_url: string, init: any) => {
    seen.push(init.headers);
    return new Response("{}", { status: 200 });
  }) as any;
  const opts = {
    to: "a@example.test",
    name: "A",
    inviteUrl: "https://x/accept-invite?token=abc",
    role: "DISTRICT_ADMIN" as const,
  };

  onlyTokenConfigured();
  assert.equal(await emailInvite(opts), true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0]["x-internal-key"], "token-only-secret");

  nothingConfiguredInProduction();
  assert.equal(await emailInvite(opts), false, "an unsent email must be reported as not sent");
  assert.equal(seen.length, 1, "no request may go out with an empty internal key");
});
