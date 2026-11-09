/**
 * Billing→web Focus add-on projector bridge (Phase 19).
 *
 * Pins the poller's contract: events from billing-svc's internal poll API
 * apply idempotently through the shared projection upsert, the persisted
 * cursor advances monotonically, an unreachable upstream leaves BOTH the
 * projection and the cursor untouched (quiet-but-logged), and the cross-rail
 * backstop still blocks a second-origin takeover.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import {
  runFocusAddonPollOnce,
  getFocusAddonCursor,
  lifecyclePayloadFromEvent,
  type BillingFocusAddonEvent,
} from "../services/billing/focusAddonProjector";
import { applyFocusAddonLifecycle } from "../services/billing/focusAddons";

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const ev = (seq: number, over: Partial<BillingFocusAddonEvent> = {}): BillingFocusAddonEvent => ({
  seq,
  eventType: "focus.addon.activated",
  tenantId: T,
  learnerId: "learner-1",
  addOnId: "focus",
  provider: "apple",
  status: "active",
  granted: true,
  occurredAt: new Date().toISOString(),
  payload: {
    cancelAtPeriodEnd: false,
    currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    graceExpiresAt: null,
    catalogVersion: "v1",
  },
  ...over,
});

function fakeFetch(batches: BillingFocusAddonEvent[][]): typeof fetch {
  let call = 0;
  return (async (url: RequestInfo | URL) => {
    const u = String(url);
    const after = Number(new URL(u, "http://x").searchParams.get("afterSeq") ?? 0);
    const events = (batches[Math.min(call, batches.length - 1)] ?? []).filter((e) => e.seq > after);
    call += 1;
    return new Response(
      JSON.stringify({ events, nextAfterSeq: events.length ? events[events.length - 1].seq : after }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
}

const OPTS = { baseUrl: "http://billing.test", token: "itoken" };

const projection = () =>
  db
    .select()
    .from(s.focusAddonEntitlements)
    .where(and(eq(s.focusAddonEntitlements.tenantId, T), eq(s.focusAddonEntitlements.learnerId, "learner-1")));

describe("focus-addon billing poller", () => {
  it("applies events idempotently and advances the cursor", async () => {
    const batch = [ev(1), ev(2, { eventType: "focus.addon.lifecycle_changed", status: "grace", payload: { graceExpiresAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), cancelAtPeriodEnd: false, catalogVersion: "v1" } })];
    const first = await runFocusAddonPollOnce(db, { ...OPTS, fetchImpl: fakeFetch([batch, batch]) });
    expect(first.polled).toBe(true);
    expect(first.fetched).toBe(2);
    expect(first.applied).toBe(2);
    expect(first.cursor).toBe(2);
    expect(await getFocusAddonCursor(db)).toBe(2);

    let rows = await projection();
    expect(rows.length).toBe(1); // ONE row per (tenant, learner, add-on)
    expect(rows[0].status).toBe("grace");
    expect(rows[0].origin).toBe("apple");

    // Replay the SAME batch (e.g. concurrent instance behind the cursor):
    // upsert is a no-op duplicate-wise, cursor stays at the high-water mark.
    const again = await runFocusAddonPollOnce(db, { ...OPTS, fetchImpl: fakeFetch([batch]) });
    expect(again.polled).toBe(true);
    expect(again.fetched).toBe(0); // cursor filtered everything out upstream
    expect(await getFocusAddonCursor(db)).toBe(2);
    rows = await projection();
    expect(rows.length).toBe(1);
    expect(rows[0].status).toBe("grace");
  });

  it("leaves projection + cursor intact when billing-svc is unreachable", async () => {
    // Prime one applied event first.
    await runFocusAddonPollOnce(db, { ...OPTS, fetchImpl: fakeFetch([[ev(1)]]) });
    const before = await projection();
    expect(before.length).toBe(1);

    const failing = (async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;
    const res = await runFocusAddonPollOnce(db, { ...OPTS, fetchImpl: failing });
    expect(res.polled).toBe(false);
    expect(res.applied).toBe(0);
    expect(await getFocusAddonCursor(db)).toBe(1); // unchanged
    const after = await projection();
    expect(after).toEqual(before); // last-known entitlement preserved
  });

  it("is a no-op without base URL or token (unconfigured topology)", async () => {
    const res = await runFocusAddonPollOnce(db, { baseUrl: null, token: null });
    expect(res.polled).toBe(false);
    expect(await getFocusAddonCursor(db)).toBe(0);
  });

  it("keeps the cross-rail backstop: a second-origin activation is blocked", async () => {
    // Existing GRANTING stripe entitlement (the web-Stripe consumer's work).
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "learner-1",
      addOnId: "focus",
      status: "active",
      origin: "stripe",
      externalRef: "sub_web_1",
      currentPeriodEnd: null,
      graceExpiresAt: null,
      cancelAtPeriodEnd: false,
      catalogVersion: "v1",
      effectiveAt: new Date().toISOString(),
    });
    const res = await runFocusAddonPollOnce(db, { ...OPTS, fetchImpl: fakeFetch([[ev(1, { provider: "apple" })]]) });
    expect(res.blocked).toBe(1);
    const rows = await projection();
    expect(rows[0].origin).toBe("stripe"); // earlier rail keeps ownership
    expect(rows[0].externalRef).toBe("sub_web_1");
    // Blocked application is audited.
    const audits = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "focus_addon_activated")));
    expect(audits.some((a) => a.outcome === "Blocked")).toBe(true);
  });

  it("maps contract events (null provider) to origin=contract and preserves refs", () => {
    const p = lifecyclePayloadFromEvent(ev(7, { provider: null, payload: {} }));
    expect(p.origin).toBe("contract");
    expect(p.externalRef).toBe(""); // nothing invented when no ref exists
    // The poll loop passes the existing row's ref for SAME-origin updates so
    // a lifecycle event without a ref never blanks the projected identity.
    const q = lifecyclePayloadFromEvent(ev(8, { payload: {} }), "keep-ref");
    expect(q.externalRef).toBe("keep-ref");
    // An explicit ref on the event wins over the preserved one.
    const r = lifecyclePayloadFromEvent(ev(9, { payload: { externalRef: "txn_9" } }), "keep-ref");
    expect(r.externalRef).toBe("txn_9");
  });
});
