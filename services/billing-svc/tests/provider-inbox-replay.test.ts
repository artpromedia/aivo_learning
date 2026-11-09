/**
 * R15 (2026-09-17 recheck): scheduled payment recovery across ALL rails.
 *
 * The review's probe of the pre-fix orchestration returned `status: ok`,
 * zero replayed and two unrecoverable events for a synthetic Apple/Google
 * backlog — the aggregate ignored unrecoverable work, the replay path had
 * no Apple dispatcher, and the scheduled wrapper supplied no Google hook.
 *
 * These cases pin the fix:
 *   - unresolved due work can never aggregate to a clean ok;
 *   - the boot-scheduled entry point picks up the rail hooks the route
 *     registrars publish, and real dispatch marks rows applied;
 *   - the Apple hook re-VERIFIES the stored signed payload before any
 *     application and refuses rows it cannot verify;
 *   - the Google hook replays from the purchase token (verify-then-write)
 *     and refuses tokenless non-test rows.
 */
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { appleNotificationEvents, googlePlayNotificationEvents } from "@aivo/db";
import { runProviderInboxReplay } from "../src/jobs/provider-inbox-replay.js";
import {
  clearReplayHooksForTest,
  getAppleReplayHook,
  getGoogleReplayHook,
  setAppleReplayHook,
  setGoogleReplayHook,
} from "../src/lib/replay-hooks.js";
import { registerAppleIapRoutes } from "../src/routes/apple-iap.js";
import { registerGooglePlayRoutes } from "../src/routes/google-play.js";
import { makeInboxDb, type InboxFakeDb } from "./helpers/inbox-fake-db.js";

let db: InboxFakeDb;
const PAST = new Date("2026-09-01T00:00:00Z");

function seedDueAppleRow(extra: Record<string, unknown> = {}) {
  db.rows(appleNotificationEvents).push({
    notificationUUID: "apple-uuid-1",
    notificationType: "DID_RENEW",
    subtype: null,
    status: "retryable",
    attempts: 1,
    leaseOwner: null,
    leaseExpiresAt: null,
    nextAttemptAt: PAST,
    signedPayload: null,
    ...extra,
  });
}

function seedDueGoogleRow(extra: Record<string, unknown> = {}) {
  db.rows(googlePlayNotificationEvents).push({
    messageId: "google-msg-1",
    notificationType: "SUBSCRIPTION_RENEWED",
    subscriptionId: "sub-1",
    purchaseToken: "token-1",
    eventTime: PAST,
    status: "retryable",
    attempts: 1,
    leaseOwner: null,
    leaseExpiresAt: null,
    nextAttemptAt: PAST,
    ...extra,
  });
}

beforeEach(() => {
  db = makeInboxDb();
  clearReplayHooksForTest();
});

afterEach(() => {
  clearReplayHooksForTest();
});

// ── aggregate honesty ───────────────────────────────────────────────────────

test("unresolved due work can NEVER aggregate to a clean ok", async () => {
  seedDueAppleRow();
  seedDueGoogleRow();
  // No hooks anywhere — the exact pre-fix scheduler shape.
  const r = await runProviderInboxReplay({
    db,
    stripeReplay: null,
    appleReplay: null,
    googleReplay: null,
  });
  assert.equal(r.replayed, 0);
  assert.equal(r.unrecoverable, 2);
  // The pre-fix aggregate read `ok` here.
  assert.notEqual(r.status, "ok");
  assert.equal(r.status, "partial");
});

test("B15: a rejected markApplied is NOT counted as replayed (lease stolen mid-flight)", async () => {
  seedDueGoogleRow();
  // The domain effect "succeeds", but another worker steals the lease before
  // markApplied commits — the lease guard must reject the applied write and
  // the tick must not report the event as replayed.
  setGoogleReplayHook(async () => {
    const row = db.rows(googlePlayNotificationEvents)[0] as Record<string, unknown>;
    row.leaseOwner = "another-worker";
    return "applied";
  });
  const r = await runProviderInboxReplay({
    db,
    stripeReplay: null,
    appleReplay: null,
  });
  assert.equal(r.replayed, 0, "a rejected durable transition must not count as replayed");
  assert.equal(r.leaseLost, 1);
  assert.equal(r.failed, 0);
  assert.notEqual(r.status, "ok", "lease loss is pending work, never a clean tick");
  // The row still belongs to the thief — nothing here forced it applied.
  const row = db.rows(googlePlayNotificationEvents)[0] as Record<string, unknown>;
  assert.notEqual(row.status, "applied");
});

test("a genuinely clean tick still reads ok", async () => {
  const r = await runProviderInboxReplay({
    db,
    stripeReplay: null,
    appleReplay: null,
    googleReplay: null,
  });
  assert.equal(r.status, "ok");
  assert.equal(r.unrecoverable, 0);
});

// ── the scheduler entry picks up registered hooks ───────────────────────────

test("registered rail hooks are dispatched by default and rows become applied", async () => {
  seedDueAppleRow({ signedPayload: "jws" });
  seedDueGoogleRow();
  const dispatched: string[] = [];
  setAppleReplayHook(async () => {
    dispatched.push("apple");
    return "replayed";
  });
  setGoogleReplayHook(async () => {
    dispatched.push("google");
    return "replayed";
  });

  // appleReplay/googleReplay intentionally NOT passed — the registry is the
  // seam the boot-scheduled wrapper uses.
  const r = await runProviderInboxReplay({ db, stripeReplay: null });

  assert.deepEqual(dispatched.sort(), ["apple", "google"]);
  assert.equal(r.replayed, 2);
  assert.equal(r.status, "ok");
  assert.equal(db.rows(appleNotificationEvents)[0].status, "applied");
  assert.equal(db.rows(googlePlayNotificationEvents)[0].status, "applied");
});

// ── the route-registered Apple hook: verification is not skippable ──────────

test("the Apple hook re-verifies the stored payload and refuses what it cannot", async () => {
  const verifyCalls: string[] = [];
  const app = Fastify({ logger: false });
  registerAppleIapRoutes(app as any, {}, {
    verifierFactory: async () =>
      ({
        verifyAndDecodeNotification: async (jws: string) => {
          verifyCalls.push(jws);
          if (jws === "valid-jws") {
            // TEST-shaped payload: nothing to apply, records + acknowledges.
            return { notificationType: "TEST", notificationUUID: "u-1" } as any;
          }
          throw new Error("signature invalid");
        },
      }) as any,
  });
  const hook = getAppleReplayHook();
  assert.ok(hook, "registerAppleIapRoutes publishes the replay hook");

  // No stored payload (pre-migration row) → unrecoverable, no verify call.
  assert.equal(await hook!({}, { signedPayload: null }), "unrecoverable");
  assert.equal(verifyCalls.length, 0);

  // A stored payload that fails verification is NEVER applied.
  assert.equal(await hook!({}, { signedPayload: "tampered-jws" }), "unrecoverable");
  assert.deepEqual(verifyCalls, ["tampered-jws"]);

  // A verifying payload dispatches through the SAME domain applier.
  assert.equal(await hook!({}, { signedPayload: "valid-jws" }), "replayed");
  assert.deepEqual(verifyCalls, ["tampered-jws", "valid-jws"]);
  await app.close();
});

// ── the route-registered Google hook: token-driven verify-then-write ────────

test("the Google hook replays from the purchase token and refuses tokenless rows", async () => {
  const fetched: string[] = [];
  const app = Fastify({ logger: false });
  registerGooglePlayRoutes(app as any, {}, {
    verifierFactory: async () =>
      ({
        getSubscription: async (token: string) => {
          fetched.push(token);
          return { subscriptionState: "SUBSCRIPTION_STATE_ACTIVE", lineItems: [] };
        },
      }) as any,
  });
  const hook = getGoogleReplayHook();
  assert.ok(hook, "registerGooglePlayRoutes publishes the replay hook");

  // A tokenless TEST row is a recorded no-op; tokenless real rows are not.
  assert.equal(
    await hook!({}, { notificationType: "TEST", purchaseToken: null }),
    "replayed",
  );
  assert.equal(
    await hook!({}, { notificationType: "SUBSCRIPTION_RENEWED", purchaseToken: null }),
    "unrecoverable",
  );

  // A row whose ledger/subscription attribution is absent applies as
  // "unattributed" — the handler ran, from the token, without inventing
  // provider state. (select() resolving empty = no local attribution.)
  const emptyChain = (): any => {
    const q: any = {
      from: () => q,
      innerJoin: () => q,
      leftJoin: () => q,
      where: () => q,
      orderBy: () => q,
      limit: async () => [],
      then: (res: any, rej: any) => Promise.resolve([]).then(res, rej),
    };
    return q;
  };
  const emptyDb = { select: emptyChain };
  assert.equal(
    await hook!(emptyDb, {
      notificationType: "SUBSCRIPTION_RENEWED",
      subscriptionId: "sub-1",
      purchaseToken: "token-9",
      eventTime: PAST,
    }),
    "replayed",
  );
  await app.close();
});
