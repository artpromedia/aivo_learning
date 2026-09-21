/**
 * Lead lifecycle + CRM webhook tests.
 *
 * The pure parts (HMAC signing, fail-soft skip, transition map) and the
 * read/patch role guards run without a database — the guards reject before any
 * DB access, so a stub db suffices.
 */
import { test } from "node:test";
import assert from "node:assert";
import { createHmac } from "node:crypto";

test("signCrmPayload matches HMAC-SHA256 hex", async () => {
  const { signCrmPayload } = await import("../src/lib/crm-webhook.js");
  const body = JSON.stringify({ event: "lead.created", lead: { id: "1" } });
  const expected = createHmac("sha256", "shh").update(body).digest("hex");
  assert.equal(signCrmPayload(body, "shh"), expected);
});

test("deliverLeadToCrm is fail-soft and skips when CRM_WEBHOOK_URL is unset", async () => {
  const { deliverLeadToCrm } = await import("../src/lib/crm-webhook.js");
  delete process.env.CRM_WEBHOOK_URL;
  const log = { info() {}, warn() {}, error() {}, debug() {} } as any;
  const outcome = await deliverLeadToCrm(
    {
      id: "1",
      type: "demo",
      name: "Ada",
      email: "ada@example.com",
      company: null,
      role: null,
      message: null,
      source: "website",
      status: "new",
      utmSource: null,
      utmMedium: null,
      utmCampaign: null,
      couponCode: null,
      createdAt: new Date().toISOString(),
    },
    log,
  );
  assert.equal(outcome, "skipped");
});

test("LEAD_TRANSITIONS: won/lost terminal; new→contacted allowed", async () => {
  const { LEAD_TRANSITIONS } = await import("../src/routes/leads.js");
  assert.deepEqual(LEAD_TRANSITIONS.won, []);
  assert.deepEqual(LEAD_TRANSITIONS.lost, []);
  assert.ok(LEAD_TRANSITIONS.new.includes("contacted"));
  assert.ok(!LEAD_TRANSITIONS.new.includes("won"));
});

test("parseLeadListQuery: defaults, clamps and whitelists (Sprint 11 paging)", async () => {
  const { parseLeadListQuery } = await import("../src/routes/leads.js");

  // Defaults when nothing is supplied.
  assert.deepEqual(parseLeadListQuery({}), {
    page: 1,
    pageSize: 50,
    status: undefined,
    search: undefined,
  });

  // Page floors at 1; garbage falls back to defaults.
  assert.equal(parseLeadListQuery({ page: "0" }).page, 1);
  assert.equal(parseLeadListQuery({ page: "-3" }).page, 1);
  assert.equal(parseLeadListQuery({ page: "banana" }).page, 1);
  assert.equal(parseLeadListQuery({ page: "7" }).page, 7);

  // Page size clamps to [1, 200].
  assert.equal(parseLeadListQuery({ pageSize: "0" }).pageSize, 1);
  assert.equal(parseLeadListQuery({ pageSize: "9999" }).pageSize, 200);
  assert.equal(parseLeadListQuery({ pageSize: "25" }).pageSize, 25);
  assert.equal(parseLeadListQuery({ pageSize: "nope" }).pageSize, 50);

  // Status is whitelisted against the lifecycle; unknown values are dropped
  // rather than passed into SQL.
  assert.equal(parseLeadListQuery({ status: "qualified" }).status, "qualified");
  assert.equal(parseLeadListQuery({ status: "Robert'); DROP" }).status, undefined);

  // Search trims; whitespace-only collapses to undefined.
  assert.equal(parseLeadListQuery({ search: "  ada " }).search, "ada");
  assert.equal(parseLeadListQuery({ search: "   " }).search, undefined);
});

test("csvEscape: RFC 4180 quoting for commas, quotes, newlines and null", async () => {
  const { csvEscape } = await import("../src/routes/leads.js");
  assert.equal(csvEscape("plain"), "plain");
  assert.equal(csvEscape(null), "");
  assert.equal(csvEscape(undefined), "");
  assert.equal(csvEscape("a,b"), '"a,b"');
  assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  assert.equal(csvEscape("line1\nline2"), '"line1\nline2"');
});

const stubDb = { execute: async () => ({}) } as any;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerLeadRoutes } = await import("../src/routes/leads.js");
  const app = Fastify();
  registerLeadRoutes(app, stubDb);
  await app.ready();
  const parentToken = await signJWT({
    sub: "u_parent",
    role: "PARENT",
    email: "parent@aivo.dev",
    tenantId: "t_demo",
    name: "Parent",
  } as any);
  return { app, parentToken };
}

test("lead read/patch reject missing token with 401", async () => {
  const { app } = await bootstrap();
  try {
    const cases: Array<["GET" | "PATCH", string]> = [
      ["GET", "/api/admin-svc/leads"],
      ["GET", "/api/admin-svc/leads/export.csv"],
      ["GET", "/api/admin-svc/leads/abc"],
      ["PATCH", "/api/admin-svc/leads/abc/status"],
    ];
    for (const [method, url] of cases) {
      const res = await app.inject({
        method,
        url,
        payload: method === "PATCH" ? { status: "contacted" } : undefined,
      });
      assert.equal(res.statusCode, 401, `${method} ${url}`);
    }
  } finally {
    await app.close();
  }
});

test("lead read/patch reject non-sales/non-admin with 403", async () => {
  const { app, parentToken } = await bootstrap();
  try {
    const cases: Array<["GET" | "PATCH", string]> = [
      ["GET", "/api/admin-svc/leads"],
      ["GET", "/api/admin-svc/leads/export.csv"],
      ["PATCH", "/api/admin-svc/leads/abc/status"],
    ];
    for (const [method, url] of cases) {
      const res = await app.inject({
        method,
        url,
        headers: { authorization: `Bearer ${parentToken}` },
        payload: method === "PATCH" ? { status: "contacted" } : undefined,
      });
      assert.equal(res.statusCode, 403, `${method} ${url}`);
    }
  } finally {
    await app.close();
  }
});

// ── C12: enquiry receipts → sales queue (pure parts; the journey is lead-intake-queue.test.ts) ──

test("parseLeadListQuery: C12 type / owner / handoff / reference filters are whitelisted and optional", async () => {
  const { parseLeadListQuery } = await import("../src/routes/leads.js");
  // Absent filters add no keys (the Sprint 11 shape above stays byte-identical).
  assert.deepEqual(Object.keys(parseLeadListQuery({})), ["page", "pageSize", "status", "search"]);
  const q = parseLeadListQuery({ type: "partner", owner: " me ", handoff: "dead_letter", reference: "aivo-1a2b3c4d" });
  assert.equal(q.type, "partner");
  assert.equal(q.owner, "me");
  assert.equal(q.handoff, "dead_letter");
  assert.equal(q.reference, "AIVO-1A2B3C4D");
  // Unknown values are dropped rather than passed into SQL.
  const junk = parseLeadListQuery({ type: "learner", handoff: "exploded", reference: "AIVO-XYZ" });
  assert.equal(junk.type, undefined);
  assert.equal(junk.handoff, undefined);
  assert.equal(junk.reference, undefined);
});

test("LEAD_TYPES: discovery and partner are explicit classifications", async () => {
  const { LEAD_TYPES } = await import("../src/routes/leads.js");
  assert.ok(LEAD_TYPES.includes("discovery"));
  assert.ok(LEAD_TYPES.includes("partner"));
});

const crmLead = {
  id: "c12c0000-0000-4000-8000-000000000001",
  type: "discovery",
  name: "Ada",
  email: "ada@example.com",
  company: "Lincoln USD",
  role: "district",
  message: null,
  source: "discovery_page",
  status: "new",
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  couponCode: null,
  createdAt: new Date().toISOString(),
};
const quietLog = { info() {}, warn() {}, error() {}, debug() {} } as any;

test("deliverLeadToCrmDetailed classifies outcomes: skipped / delivered / retryable / dead-letter, with idempotency headers", async () => {
  const { deliverLeadToCrmDetailed, signCrmPayload } = await import("../src/lib/crm-webhook.js");
  const saved = { url: process.env.CRM_WEBHOOK_URL, secret: process.env.CRM_WEBHOOK_SECRET };
  try {
    delete process.env.CRM_WEBHOOK_URL;
    assert.deepEqual(await deliverLeadToCrmDetailed(crmLead, quietLog), { outcome: "skipped", reason: "crm_not_configured" });
    process.env.CRM_WEBHOOK_URL = "https://crm.example.test/hook";
    delete process.env.CRM_WEBHOOK_SECRET;
    assert.deepEqual(await deliverLeadToCrmDetailed(crmLead, quietLog), { outcome: "skipped", reason: "crm_secret_missing" });
    process.env.CRM_WEBHOOK_SECRET = "s3cret";

    const seen: Array<{ status: number; init: RequestInit }> = [];
    const fetchFor = (status: number | Error) =>
      (async (_u: unknown, init?: RequestInit) => {
        if (status instanceof Error) throw status;
        seen.push({ status, init: init! });
        return new Response("{}", { status });
      }) as unknown as typeof fetch;

    const ok = await deliverLeadToCrmDetailed(crmLead, quietLog, { fetchImpl: fetchFor(202) });
    assert.deepEqual(ok, { outcome: "delivered", status: 202 });
    const headers = seen[0]!.init.headers as Record<string, string>;
    assert.equal(headers["idempotency-key"], crmLead.id);
    assert.equal(headers["x-aivo-delivery-key"], crmLead.id);
    assert.equal(headers["x-aivo-signature"], signCrmPayload(String(seen[0]!.init.body), "s3cret"));
    assert.ok(seen[0]!.init.signal instanceof AbortSignal, "bounded upstream wait");

    assert.deepEqual(await deliverLeadToCrmDetailed(crmLead, quietLog, { fetchImpl: fetchFor(429) }), {
      outcome: "failed", error: "crm responded 429", retryable: true, status: 429,
    });
    assert.deepEqual(await deliverLeadToCrmDetailed(crmLead, quietLog, { fetchImpl: fetchFor(503) }), {
      outcome: "failed", error: "crm responded 503", retryable: true, status: 503,
    });
    assert.deepEqual(await deliverLeadToCrmDetailed(crmLead, quietLog, { fetchImpl: fetchFor(400) }), {
      outcome: "failed", error: "crm responded 400", retryable: false, status: 400,
    });
    const outage = await deliverLeadToCrmDetailed(crmLead, quietLog, { fetchImpl: fetchFor(new TypeError("fetch failed")) });
    assert.equal(outage.outcome, "failed");
    assert.equal((outage as { retryable: boolean }).retryable, true);

    // A hung CRM ends in a retryable failure, not a hung worker. (AbortSignal.timeout
    // uses an unref'd timer, so a ref'd keep-alive stops the runner exiting first.)
    const keepAlive = setTimeout(() => {}, 5_000);
    try {
      const hung = (async (_u: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason));
        })) as unknown as typeof fetch;
      const timedOut = await deliverLeadToCrmDetailed(crmLead, quietLog, { fetchImpl: hung, timeoutMs: 20 });
      assert.equal(timedOut.outcome, "failed");
      assert.equal((timedOut as { retryable: boolean }).retryable, true);
      assert.match((timedOut as { error: string }).error, /TimeoutError|timeout/i);
    } finally {
      clearTimeout(keepAlive);
    }
  } finally {
    process.env.CRM_WEBHOOK_URL = saved.url;
    process.env.CRM_WEBHOOK_SECRET = saved.secret;
    if (saved.url === undefined) delete process.env.CRM_WEBHOOK_URL;
    if (saved.secret === undefined) delete process.env.CRM_WEBHOOK_SECRET;
  }
});

test("outbox deliverer routes lead.handoff.requested and dead-letters a handoff whose lead is gone", async () => {
  const { createAdminOutboxDeliver } = await import("../src/lib/operations.js");
  const { LEAD_HANDOFF_EVENT_TYPE } = await import("@aivo/db");
  const emptyDb = { select: () => ({ from: () => ({ where: () => ({ limit: async () => [] }) }) }) };
  const deliver = createAdminOutboxDeliver(emptyDb, { warn() {} });
  const res = await deliver({
    id: "ob-1",
    tenantId: null,
    learnerId: null,
    eventType: LEAD_HANDOFF_EVENT_TYPE,
    payload: { leadId: "c12c0000-0000-4000-8000-000000000009" },
    audience: "crm",
    targetPath: null,
    correlationId: null,
    causationId: null,
    idempotencyKey: "lead.handoff:c12c0000-0000-4000-8000-000000000009",
    attempts: 0,
  });
  assert.deepEqual(res, { ok: false, error: "lead c12c0000-0000-4000-8000-000000000009 not found", retryable: false });
  const noLead = await deliver({
    id: "ob-2", tenantId: null, learnerId: null, eventType: LEAD_HANDOFF_EVENT_TYPE, payload: {},
    audience: "crm", targetPath: null, correlationId: null, causationId: null, idempotencyKey: "lead.handoff:", attempts: 0,
  });
  assert.equal(noLead.ok, false);
  assert.equal((noLead as { retryable: boolean }).retryable, false);
});

test("lead handoff handler: a throw is recorded on the lead as failed / dead_letter before the drain marks the row", async () => {
  const { deliverLeadHandoff } = await import("../src/lib/lead-handoff.js");
  const { LEAD_HANDOFF_MAX_ATTEMPTS } = await import("@aivo/db");
  const leadRow = { id: "c12c0000-0000-4000-8000-00000000000a", type: "discovery", name: "T", email: "t@x.test", status: "new", handoffStatus: "pending", createdAt: new Date() };
  const writes: Array<Record<string, unknown>> = [];
  let failWrite = false;
  const fakeDb = {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [leadRow] }) }) }),
    update: () => ({
      set: (values: Record<string, unknown>) => ({
        where: async () => {
          if (failWrite) throw new Error("db gone");
          writes.push(values);
        },
      }),
    }),
  };
  const warned: string[] = [];
  const log = { info() {}, warn(_o: object, m?: string) { warned.push(String(m)); }, error() {}, debug() {} } as never;
  const row = (attempts: number) => ({
    id: "ob-3", tenantId: null, learnerId: null, eventType: "lead.handoff.requested", payload: { leadId: leadRow.id },
    audience: "crm", targetPath: null, correlationId: null, causationId: null, idempotencyKey: `lead.handoff:${leadRow.id}`, attempts,
  });
  const boom = async () => { throw new Error("adapter exploded"); };

  const first = await deliverLeadHandoff(fakeDb, row(0), log, { deliver: boom as never });
  assert.deepEqual(first, { ok: false, error: "adapter exploded", retryable: true }, "same shape the drain derives from a throw");
  assert.equal(writes.length, 1);
  assert.equal(writes[0]!.handoffStatus, "failed");
  assert.equal(writes[0]!.handoffLastError, "adapter exploded");

  const last = await deliverLeadHandoff(fakeDb, row(LEAD_HANDOFF_MAX_ATTEMPTS - 1), log, { deliver: boom as never });
  assert.equal(last.ok, false);
  assert.equal(writes[1]!.handoffStatus, "dead_letter", "exhaustion mirrors the drain's rule on the same attempt");

  // Even the mirror write failing never turns into a lost failure: the drain still marks the row.
  failWrite = true;
  const unrecorded = await deliverLeadHandoff(fakeDb, row(1), log, { deliver: boom as never });
  assert.deepEqual(unrecorded, { ok: false, error: "adapter exploded", retryable: true });
  assert.ok(warned.some((m) => /mirror could not be written/.test(m)), warned.join(" | "));
});

test("C12 route guards: owner / handoff retry / handoff summary reject non-sales roles and missing tokens", async () => {
  const { app, parentToken } = await bootstrap();
  try {
    const cases: Array<["GET" | "PATCH" | "POST", string]> = [
      ["PATCH", "/api/admin-svc/leads/abc/owner"],
      ["POST", "/api/admin-svc/leads/abc/handoff/retry"],
      ["GET", "/api/admin-svc/leads/handoff/summary"],
    ];
    for (const [method, url] of cases) {
      assert.equal((await app.inject({ method, url, payload: method === "GET" ? undefined : { ownerId: "me" } })).statusCode, 401, `${method} ${url}`);
      assert.equal(
        (await app.inject({ method, url, headers: { authorization: `Bearer ${parentToken}` }, payload: method === "GET" ? undefined : { ownerId: "me" } })).statusCode,
        403,
        `${method} ${url}`,
      );
    }
  } finally {
    await app.close();
  }
});
