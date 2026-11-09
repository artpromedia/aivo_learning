/**
 * Parent-facing subscription lifecycle delivery through the internal
 * billing-notification route — no real Postgres needed. A recording fake of
 * the Drizzle handle answers the user lookup, the durable email-outbox
 * INSERT (wired via setEmailOutboxDb), and the idempotent
 * parent_in_app_notifications INSERT … WHERE NOT EXISTS, so we can assert:
 *   - the trial-variant confirmation renders the trial terms (30 days +
 *     the exact no-charge-until date) instead of the paid copy,
 *   - each new handler writes ONE in-app row and enqueues ONE email with the
 *     event's natural dedupeKey,
 *   - redelivering the same outbox event duplicates neither channel,
 *   - a missing/unknown user is a logged 2xx no-op (billing never retries a
 *     permanently-bad event forever).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const KEY = "test-internal-key";
const USER_ID = "11111111-1111-1111-1111-111111111111";
const LEARNER_ID = "22222222-2222-2222-2222-222222222222";

// ─── Tiny recording fake of the Drizzle handle ─────────────────────────────
// Renders drizzle sql`` chunks to text + bound params (same approach as
// email-outbox.test.ts) and emulates just the two statements the handlers
// run: the email-outbox enqueue and the guarded in-app insert.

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

interface EmailRow {
  id: string;
  dedupe_key: string | null;
  to_email: string;
  subject: string | null;
  html_body: string | null;
  text_body: string | null;
  tag: string | null;
}

interface InAppRow {
  id: string;
  parent_id: string;
  learner_id: string | null;
  category: string;
  template: string;
  title: string;
  body: string;
  link: string | null;
}

function makeFakeDb(userRows: Array<{ email: string | null; name: string | null }>) {
  const emails: EmailRow[] = [];
  const inApp: InAppRow[] = [];
  let n = 0;
  return {
    emails,
    inApp,
    // The handlers' only builder query is the users lookup.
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
        // Param order matches insertParentInAppNotificationOnce: the 7 column
        // values, then the guard's (parentId, template, marker, link, title).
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

// POSTMARK_API_TOKEN is read at module load, so it (and INTERNAL_SERVICE_KEY)
// are set before the route/postmark modules are imported — mirroring
// subscription-confirmation.test.ts.
async function bootstrap(userRows: Array<{ email: string | null; name: string | null }>) {
  process.env.INTERNAL_SERVICE_KEY = KEY;
  process.env.POSTMARK_API_TOKEN = "test-postmark-token"; // makes isConfigured() true
  const Fastify = (await import("fastify")).default;
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  const { registerBillingNotificationRoutes } = await import("../src/routes/billing-notifications.js");
  const db = makeFakeDb(userRows);
  setEmailOutboxDb(db as any); // durable path: sendEmail enqueues, never calls Postmark
  const app = Fastify({ logger: false });
  registerBillingNotificationRoutes(app, db);
  await app.ready();
  return { app, db };
}

async function teardown(app: any) {
  const { setEmailOutboxDb } = await import("../src/lib/postmark.js");
  setEmailOutboxDb(null);
  await app.close();
}

function post(app: any, eventType: string, payload: Record<string, unknown>, aggregateId?: string) {
  return app.inject({
    method: "POST",
    url: "/api/comms/internal/billing-notification",
    headers: { "x-internal-key": KEY, "content-type": "application/json" },
    payload: { eventType, aggregateType: "subscription", aggregateId: aggregateId ?? null, payload },
  });
}

const PARENT = [{ email: "parent@test.local", name: "Jordan" }];

// ─── Trial-variant subscription confirmation ───────────────────────────────

test("confirmation with isTrial renders trial terms incl. the no-charge-until date", async () => {
  const { app, db } = await bootstrap(PARENT);
  try {
    const res = await post(app, "parent.subscription_confirmation", {
      userId: USER_ID,
      planLabel: "Premium",
      stripeSubscriptionId: "sub_trial_1",
      isTrial: true,
      trialEndsAt: "2026-08-01T00:00:00.000Z",
      manageBillingLink: "https://app.test/parent/billing",
      deepLink: "https://app.test/parent/learners",
    });
    assert.equal(res.statusCode, 200, res.body);

    assert.equal(db.emails.length, 1, "one email enqueued");
    const email = db.emails[0]!;
    assert.equal(email.subject, "Your 30-day AIVO Premium trial has started");
    assert.equal(email.dedupe_key, "subscription_confirmation:sub_trial_1");
    // The trial terms: 30 days, no charge until the formatted date, automatic
    // conversion, and the cancel path via the manage-billing link.
    assert.match(email.text_body!, /30 days/);
    assert.match(email.text_body!, /will not be charged until August 1, 2026/);
    assert.match(email.text_body!, /converts to a paid Premium subscription automatically unless you cancel/);
    assert.ok(email.text_body!.includes("https://app.test/parent/billing"));
    assert.ok(email.html_body!.includes("August 1, 2026"));
    assert.match(email.html_body!, /not be charged until/);

    assert.equal(db.inApp.length, 1, "one in-app notification");
    assert.equal(db.inApp[0]!.template, "trial_started");
  } finally {
    await teardown(app);
  }
});

test("confirmation with isTrial=false keeps the paid copy", async () => {
  const { app, db } = await bootstrap(PARENT);
  try {
    const res = await post(app, "parent.subscription_confirmation", {
      userId: USER_ID,
      planLabel: "Premium",
      stripeSubscriptionId: "sub_paid_1",
      isTrial: false,
      trialEndsAt: null,
      deepLink: "https://app.test/parent/learners",
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(db.emails[0]!.subject, "Your AIVO Premium subscription is active");
    assert.equal(db.emails[0]!.tag, "subscription_confirmation");
    assert.equal(db.inApp[0]!.template, "subscription_confirmation");
  } finally {
    await teardown(app);
  }
});

// ─── New lifecycle handlers: in-app + email + idempotent redelivery ────────

test("payment_failed writes in-app + email once, redelivery duplicates neither", async () => {
  const { app, db } = await bootstrap(PARENT);
  try {
    const payload = {
      userId: USER_ID,
      plan: "premium",
      planLabel: "Premium",
      invoiceId: "in_123",
      amountDueCents: 1999,
      currency: "usd",
      hostedInvoiceUrl: "https://invoice.stripe.test/i/in_123",
      manageBillingLink: "https://app.test/parent/billing",
    };
    const res = await post(app, "parent.payment_failed", payload, "in_123");
    assert.equal(res.statusCode, 200, res.body);

    assert.equal(db.emails.length, 1, "one email enqueued");
    const email = db.emails[0]!;
    assert.equal(email.dedupe_key, "payment_failed:in_123");
    assert.match(email.subject!, /payment failed/i);
    assert.ok(email.html_body!.includes("$19.99"), "formatted amount present");
    assert.ok(email.html_body!.includes("https://invoice.stripe.test/i/in_123"), "hosted invoice link");
    assert.ok(email.html_body!.includes("https://app.test/parent/billing"), "update-card CTA link");

    assert.equal(db.inApp.length, 1, "one in-app row");
    assert.equal(db.inApp[0]!.template, "payment_failed");
    assert.ok(db.inApp[0]!.link!.includes("evt=payment_failed-in_123"), "event marker in link");

    // Redelivery of the same outbox event (at-least-once) — no duplicates.
    const res2 = await post(app, "parent.payment_failed", payload, "in_123");
    assert.equal(res2.statusCode, 200);
    assert.equal(db.emails.length, 1, "still one email after redelivery");
    assert.equal(db.inApp.length, 1, "still one in-app row after redelivery");
  } finally {
    await teardown(app);
  }
});

test("free_activated names both tutors + weekly cap, idempotent on redelivery", async () => {
  const { app, db } = await bootstrap(PARENT);
  try {
    const payload = {
      userId: USER_ID,
      tenantId: "t-1",
      includedTutors: ["sage", "nova"],
      weeklyMinutes: 60,
      weekResetDay: "Monday",
      upgradeLink: "https://app.test/parent/billing/upgrade",
    };
    const res = await post(app, "parent.free_activated", payload, "t-1");
    assert.equal(res.statusCode, 200, res.body);

    assert.equal(db.emails.length, 1);
    const email = db.emails[0]!;
    assert.equal(email.dedupe_key, `free_activated:t-1:${USER_ID}`);
    // The HTML body escapes the ampersand in "Reading & Writing".
    assert.ok(email.html_body!.includes("Sage — Reading &amp; Writing"));
    assert.ok(email.html_body!.includes("Nova — Mathematics"));
    assert.match(email.html_body!, /60 minutes/);
    assert.match(email.html_body!, /Monday/);
    assert.ok(email.text_body!.includes("https://app.test/parent/billing/upgrade"), "upgrade CTA");

    assert.equal(db.inApp.length, 1);
    assert.equal(db.inApp[0]!.template, "free_activated");

    const res2 = await post(app, "parent.free_activated", payload, "t-1");
    assert.equal(res2.statusCode, 200);
    assert.equal(db.emails.length, 1, "still one email after redelivery");
    assert.equal(db.inApp.length, 1, "still one in-app row after redelivery");
  } finally {
    await teardown(app);
  }
});

test("quota_reached carries the resume date + upgrade CTA, idempotent per learner+week", async () => {
  const { app, db } = await bootstrap(PARENT);
  try {
    const payload = {
      userId: USER_ID,
      learnerId: LEARNER_ID,
      usageWeek: "2026-W27",
      weeklyLimitMinutes: 60,
      resetsAt: "2026-07-06T00:00:00.000Z",
      upgradeLink: "https://app.test/parent/billing/upgrade",
    };
    const res = await post(app, "parent.quota_reached", payload, LEARNER_ID);
    assert.equal(res.statusCode, 200, res.body);

    assert.equal(db.emails.length, 1);
    const email = db.emails[0]!;
    assert.equal(email.dedupe_key, `quota_reached:${LEARNER_ID}:2026-W27`);
    assert.match(email.subject!, /60 free tutor minutes/);
    assert.ok(email.html_body!.includes("July 6, 2026"), "resume date formatted");
    assert.ok(email.html_body!.includes("https://app.test/parent/billing/upgrade"), "upgrade CTA");

    assert.equal(db.inApp.length, 1);
    assert.equal(db.inApp[0]!.template, "quota_reached");
    assert.equal(db.inApp[0]!.learner_id, LEARNER_ID);

    const res2 = await post(app, "parent.quota_reached", payload, LEARNER_ID);
    assert.equal(res2.statusCode, 200);
    assert.equal(db.emails.length, 1, "still one email after redelivery");
    assert.equal(db.inApp.length, 1, "still one in-app row after redelivery");
  } finally {
    await teardown(app);
  }
});

// ─── Permanently-bad events must not make billing retry forever ────────────

test("unknown user is a logged 2xx no-op (no email enqueued)", async () => {
  const { app, db } = await bootstrap([]); // user lookup finds nobody
  try {
    const res = await post(app, "parent.trial_converted", {
      userId: USER_ID,
      plan: "premium",
      planLabel: "Premium",
      currentPeriodEnd: "2026-08-01T00:00:00.000Z",
      stripeSubscriptionId: "sub_gone",
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(db.emails.length, 0, "no email for an unknown user");
  } finally {
    await teardown(app);
  }
});

test("missing userId is a safe 2xx no-op", async () => {
  const { app, db } = await bootstrap(PARENT);
  try {
    const res = await post(app, "parent.plan_changed", {
      fromPlan: "pro",
      fromPlanLabel: "Pro",
      toPlan: "premium",
      toPlanLabel: "Premium",
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(db.emails.length, 0);
    assert.equal(db.inApp.length, 0);
  } finally {
    await teardown(app);
  }
});
