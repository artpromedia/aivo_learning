/**
 * POST /api/comms/internal/renewal-reminder — the renewal twin of
 * /internal/trial-ending, fed by billing-svc's daily expiry batch.
 *
 * The batch re-POSTs each due subscription every day of its 7-day window and
 * has no reminded-at column, so the route itself must be the latch: these
 * tests lock in the internal-key auth, the parent lookup from `parentId`, the
 * email-outbox row with dedupeKey `renewal_reminder:{subscriptionId}:{periodEnd}`,
 * the in-app row, and that a second POST duplicates neither. Runs without a
 * real Postgres via a recording fake of the Drizzle handle.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const KEY = "test-internal-key";
const PARENT_ID = "11111111-1111-1111-1111-111111111111";

function renderQuery(q: any): { text: string; params: unknown[] } {
  const chunks = q?.queryChunks ?? [];
  const params: unknown[] = [];
  let text = "";
  for (const c of chunks) {
    if (c && typeof c === "object" && Array.isArray((c as any).value)) {
      // drizzle StringChunk carries the literal SQL in a string[] `value`;
      // everything else in queryChunks is a bound parameter.
      text += (c as any).value.join("");
    } else {
      params.push(c && typeof c === "object" && "value" in (c as any) ? (c as any).value : c);
      text += `$${params.length}`;
    }
  }
  return { text, params };
}

function makeFakeDb(userRows: Array<{ email: string | null; name: string | null }>) {
  const emails: Array<Record<string, any>> = [];
  const inApp: Array<Record<string, any>> = [];
  let n = 0;
  return {
    emails,
    inApp,
    select: () => ({ from: () => ({ where: () => ({ limit: async () => userRows }) }) }),
    async execute(q: unknown) {
      const { text, params } = renderQuery(q);
      if (text.includes("INSERT INTO email_outbox")) {
        const [dedupe, , to, subject, html, textBody, , , tag] = params as any[];
        if (dedupe) {
          const existing = emails.find((r) => r.dedupe_key === dedupe);
          if (existing) return { rows: [{ id: existing.id, inserted: false }] };
        }
        const id = `em-${++n}`;
        emails.push({ id, dedupe_key: dedupe, to_email: to, subject, html_body: html, text_body: textBody, tag });
        return { rows: [{ id, inserted: true }] };
      }
      if (text.includes("INSERT INTO parent_in_app_notifications")) {
        const [parentId, learnerId, category, template, title, body, link, , , marker] =
          params as any[];
        const exists = inApp.some(
          (r) =>
            r.parent_id === parentId &&
            r.template === template &&
            ((r.link != null && r.link.includes(marker)) || (link == null && r.title === title)),
        );
        if (exists) return { rows: [] };
        const id = `ia-${++n}`;
        inApp.push({ id, parent_id: parentId, learner_id: learnerId, category, template, title, body, link });
        return { rows: [{ id }] };
      }
      throw new Error(`fake-db: unhandled query: ${text.slice(0, 80)}`);
    },
  };
}

// POSTMARK_API_TOKEN is read at module load, so set env before importing.
async function bootstrap(userRows: Array<{ email: string | null; name: string | null }>) {
  process.env.INTERNAL_SERVICE_KEY = KEY;
  process.env.POSTMARK_API_TOKEN = "test-postmark-token";
  const Fastify = (await import("fastify")).default;
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  const { registerNotificationRoutes } = await import("../src/routes/notifications.js");
  const db = makeFakeDb(userRows);
  setEmailOutboxDb(db as any);
  const app = Fastify({ logger: false });
  registerNotificationRoutes(app, db);
  await app.ready();
  return { app, db };
}

async function teardown(app: any) {
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  await app.close();
}

const BODY = {
  subscriptionId: "sub-row-1",
  parentId: PARENT_ID,
  periodEnd: "2026-07-10T12:00:00.000Z",
  renewalUrl: "https://app.test/parent/settings/billing",
};

// `key: null` sends no x-internal-key header at all.
function post(app: any, payload: Record<string, unknown>, key: string | null = KEY) {
  return app.inject({
    method: "POST",
    url: "/api/comms/internal/renewal-reminder",
    headers: { ...(key ? { "x-internal-key": key } : {}), "content-type": "application/json" },
    payload,
  });
}

test("renewal_reminder template renders subject/html/text with the renewal link", async () => {
  const { renderTemplate } = await import("../src/lib/templates.js");
  const r = renderTemplate("renewal_reminder", {
    name: "Ada",
    renewalDate: "2026-07-10",
    renewalUrl: "https://app.aivolearning.com/parent/settings/billing",
  });
  assert.match(r.subject, /renews on 2026-07-10/);
  assert.ok(r.html.includes("Ada"));
  assert.ok(r.html.includes("https://app.aivolearning.com/parent/settings/billing"));
  assert.ok(r.text.includes("2026-07-10"));
});

test("rejects a missing/wrong internal key", async () => {
  const { app } = await bootstrap([{ email: "p@test.local", name: "Pat" }]);
  try {
    assert.equal((await post(app, BODY, null)).statusCode, 401);
    assert.equal((await post(app, BODY, "wrong")).statusCode, 401);
  } finally {
    await teardown(app);
  }
});

test("requires subscriptionId + periodEnd and a recipient", async () => {
  const { app } = await bootstrap([{ email: "p@test.local", name: "Pat" }]);
  try {
    const noSub = await post(app, { parentId: PARENT_ID, periodEnd: BODY.periodEnd });
    assert.equal(noSub.statusCode, 400);
    const noRecipient = await post(app, { subscriptionId: "s1", periodEnd: BODY.periodEnd });
    assert.equal(noRecipient.statusCode, 400);
  } finally {
    await teardown(app);
  }
});

test("resolves the parent, enqueues one deduped email + one in-app row; re-POST collapses", async () => {
  const { app, db } = await bootstrap([{ email: "p@test.local", name: "Pat" }]);
  try {
    const res = await post(app, BODY);
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.status, "queued");
    assert.equal(body.inApp, "created");

    assert.equal(db.emails.length, 1, "one email enqueued");
    const email = db.emails[0]!;
    assert.equal(email.to_email, "p@test.local");
    assert.equal(email.tag, "renewal_reminder");
    assert.equal(email.dedupe_key, "renewal_reminder:sub-row-1:2026-07-10");
    assert.match(email.subject, /renews on 2026-07-10/);

    assert.equal(db.inApp.length, 1, "one in-app row");
    assert.equal(db.inApp[0]!.template, "renewal_reminder");
    assert.equal(db.inApp[0]!.parent_id, PARENT_ID);

    // The daily batch fires again tomorrow with the same period end — the
    // dedupeKey/in-app guard are the latch, so nothing duplicates.
    const res2 = await post(app, BODY);
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.json().inApp, "duplicate");
    assert.equal(db.emails.length, 1, "still one email after re-POST");
    assert.equal(db.inApp.length, 1, "still one in-app row after re-POST");
  } finally {
    await teardown(app);
  }
});
