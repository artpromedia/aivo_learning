/**
 * C09 fix round 6 — every ENQUEUE decides on a guardian roster fetched for
 * it, never on the per-pod roster cache (verify-5 F-7).
 *
 * The cache is ordered by when THIS POD started a fetch; family-svc serves
 * concurrent requests in its own order. So a notice-page fetch started after
 * the drainer's fresh send-gate fetch can be READ before the custody change,
 * win the cache, and make the send gate's answer "older". Before this round
 * the recipient recompute after a suppression read that cache: it saw only
 * the guardian it had just suppressed, excluded them, and enqueued nobody
 * (verifier probe c09-probe-v5-recompute-stale-cache.test.ts — the
 * suppression-path regression, kept as is). This suite pins the rest:
 *
 *   1. the RECONCILED-TAKEOVER path (delivery.ts: lookup found → the adult
 *      has since lost authority → recompute) under the same reordering;
 *   2. the NOTIFIER's enqueue on a crisis event: a guardian added in
 *      family-svc within the cache window before the event gets their row
 *      (verify-5 O-2); a warm cache and a parked in-flight page request are
 *      both ignored;
 *   3. the unit contract: `listCurrentResponsibleAdults(..., { fresh })`
 *      never reads the cache and never joins an in-flight request, while the
 *      default (disclosure-side callers) still does — so the page's cost
 *      bound from fix-4 is unchanged.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { enqueueSafetyIntents, notifyCrisis } from "../notify";
import { canonicalGuardianRoster, canonicalRosterCacheSize, listCurrentResponsibleAdults, resetCanonicalRosterCache } from "../authority";
import { deliverDueSafetyNotifications, type SafetyChannelAdapter } from "../delivery";
import { loadSafetyNotice } from "../../../../app/safety/notice/[reviewId]/load";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
const GUARDIAN_NEW = "guardian-2";
const SECRET_REASON = "mentions self-harm in the essay";

let db: Db;
let fetches: number;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));

type Gate = { promise: Promise<Response>; release: (r: Response) => void };
const gate = (): Gate => {
  let release: (r: Response) => void = () => undefined;
  const promise = new Promise<Response>((r) => (release = r));
  return { promise, release };
};

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: GUARDIAN_NEW, tenantId: T, name: "Greg Guardian", role: "guardian", email: "greg@test.local" },
  ]);
  await db.insert(s.guardrailReviews).values({ id: "rev-6", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON });
  fetches = 0;
  resetCanonicalRosterCache();
  vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
  vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  resetCanonicalRosterCache();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the recompute after a RECONCILED takeover decides on a fresh roster", () => {
  it("lookup finds the abandoned send; the adult has since lost authority; a page fetch served before the change holds the cache — the current guardian is still enqueued and sent", async () => {
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-6", eventKey: "e" });
    const [row] = await rowsFor("rev-6");
    const key = `sn:${row.id}:1`;
    // A worker died between provider acceptance and the DB commit: lease abandoned.
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "w-dead", leaseExpiresAt: new Date(Date.now() - 60_000), providerIdempotencyKey: key })
      .where(eq(s.safetyNotifications.id, row.id));
    resetCanonicalRosterCache();
    fetches = 0;

    // fetch #1: the takeover's fresh authority fetch (started first, served last).
    // fetch #2: guardian-1's notice-page fetch (started second, served first, pre-change).
    // fetch #3+: the replacement's send gate sees the change (the recompute
    //            reuses fetch #1's answer — C09 fix round 7 — and fetches nothing).
    const authority = gate();
    const page = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      if (fetches === 1) return authority.promise;
      if (fetches === 2) return page.promise;
      return json({ guardianIds: [GUARDIAN_NEW] });
    });

    const sends: string[] = [];
    let lookups = 0;
    const adapter: SafetyChannelAdapter = {
      send: async (m) => {
        sends.push(m.toContact);
        return { outcome: "accepted", providerMessageId: `pm-${sends.length}` };
      },
      lookup: async () => {
        lookups += 1;
        return { found: true, providerMessageId: "pm-known" };
      },
    };
    const drain = deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5, concurrency: 1 });
    await sleep(20);
    expect(lookups).toBe(1);
    expect(fetches).toBe(1); // reconciled; the authority re-check is waiting on family-svc

    const pageLoad = loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-6" });
    await sleep(20);
    expect(fetches).toBe(2);

    page.release(json({ guardianIds: [GUARDIAN] })); // read BEFORE the custody change
    await pageLoad;
    authority.release(json({ guardianIds: [GUARDIAN_NEW] })); // read AFTER it
    const res = await drain;

    // The abandoned send is a fact: recorded as accepted from the lookup, no second send to guardian-1.
    expect(res).toMatchObject({ recovered: 1, reconciled: 1, replacementsQueued: 1, suppressed: 0 });
    const after = await rowsFor("rev-6");
    expect(after.find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "accepted", providerMessageId: "pm-known" });
    // The current guardian was enqueued by a fresh recompute and sent in the same pass.
    expect(sends).toEqual(["greg@test.local"]);
    expect(after.find((r) => r.recipientId === GUARDIAN_NEW)).toMatchObject({ status: "accepted", recipientRole: "guardian" });
    expect(fetches).toBe(3); // takeover authority, page, replacement's send gate (the recompute reused the authority's roster)
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
    const enqueued = await audits("safety_notification_enqueued");
    expect(enqueued.some((a) => (a.details as { replacing?: string }).replacing === row.id)).toBe(true);
    expect(JSON.stringify([...enqueued, ...(await audits("safety_notification_reconciled"))])).not.toContain("self-harm");
  });
});

describe("the notifier's enqueue decides on a fresh roster (verify-5 O-2)", () => {
  it("a guardian added in family-svc within the cache window before the event gets their row; the warm cache is ignored", async () => {
    let roster = () => json({ guardianIds: [GUARDIAN] });
    vi.stubGlobal("fetch", async () => (fetches += 1, roster()));
    // Warm the cache with the OLD roster (any disclosure-side read does).
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(canonicalRosterCacheSize()).toBe(1);
    expect(fetches).toBe(1);
    // A second guardian is added in family-svc; the cache still says guardian-1 only.
    roster = () => json({ guardianIds: [GUARDIAN, GUARDIAN_NEW] });

    const rows = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-6", eventKey: "e" });
    expect(fetches).toBe(2); // one fresh fetch for the whole enqueue
    expect(rows.map((r) => r.recipientId).sort()).toEqual([GUARDIAN, GUARDIAN_NEW]);
    expect((await rowsFor("rev-6")).map((r) => r.recipientId).sort()).toEqual([GUARDIAN, GUARDIAN_NEW]);
    // The fresh answer (started later) refreshed the cache for the page.
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN, GUARDIAN_NEW] });
    expect(fetches).toBe(2);
  });

  it("never joins a parked in-flight page request: the enqueue fetches for itself and finishes on its own answer", async () => {
    const parked = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? parked.promise : json({ guardianIds: [GUARDIAN, GUARDIAN_NEW] });
    });
    const page = canonicalGuardianRoster(T, LEARNER); // non-fresh: registers as in-flight
    await sleep(10);
    expect(fetches).toBe(1);

    const rows = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-6", eventKey: "e" });
    expect(fetches).toBe(2); // its own request, not the parked one
    expect(rows.map((r) => r.recipientId).sort()).toEqual([GUARDIAN, GUARDIAN_NEW]);

    // The parked page request completing with the OLD roster later cannot displace the newer answer.
    parked.release(json({ guardianIds: [GUARDIAN] }));
    expect(await page).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN, GUARDIAN_NEW] });
    expect(fetches).toBe(2);
  });

  it("the drainer's recompute path is the same enqueue: excluded adult honoured, replacement enqueued from the fresh roster, no duplicate case", async () => {
    let roster = () => json({ guardianIds: [GUARDIAN] });
    vi.stubGlobal("fetch", async () => (fetches += 1, roster()));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-6", eventKey: "e" });
    const [original] = await rowsFor("rev-6");
    // The cache (warm from the enqueue) says guardian-1; family-svc now says guardian-2.
    roster = () => json({ guardianIds: [GUARDIAN_NEW] });
    fetches = 0;

    const replacements = await enqueueSafetyIntents(db, {
      tenantId: T,
      learnerId: LEARNER,
      reason: SECRET_REASON,
      reviewId: "rev-6",
      actorId: "safety-delivery",
      replacingNotificationId: original.id,
      excludeRecipientIds: [GUARDIAN],
    });
    expect(fetches).toBe(1);
    expect(replacements.map((r) => r.recipientId)).toEqual([GUARDIAN_NEW]);
    // Running it again changes nothing: one intent per adult per review.
    const again = await enqueueSafetyIntents(db, {
      tenantId: T,
      learnerId: LEARNER,
      reason: SECRET_REASON,
      reviewId: "rev-6",
      actorId: "safety-delivery",
      replacingNotificationId: original.id,
      excludeRecipientIds: [GUARDIAN],
    });
    expect(again).toEqual([]);
    expect((await rowsFor("rev-6")).map((r) => r.recipientId).sort()).toEqual([GUARDIAN, GUARDIAN_NEW]);
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
  });
});

describe("listCurrentResponsibleAdults { fresh }", () => {
  it("fresh never reads the cache or joins an in-flight request; the default (disclosure-side) still does", async () => {
    const parked = gate();
    let roster = () => json({ guardianIds: [GUARDIAN] });
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? parked.promise : roster();
    });
    const page = canonicalGuardianRoster(T, LEARNER);
    await sleep(10);
    expect(fetches).toBe(1);

    // Default: joins the in-flight page request (fix-4 single-flight), no new fetch.
    const joined = listCurrentResponsibleAdults(db, T, LEARNER);
    await sleep(10);
    expect(fetches).toBe(1);

    // Fresh: fetches for itself while the page request is still parked.
    roster = () => json({ guardianIds: [GUARDIAN_NEW] });
    const fresh = await listCurrentResponsibleAdults(db, T, LEARNER, { fresh: true });
    expect(fetches).toBe(2);
    expect(fresh.guardianSource).toBe("canonical");
    expect(fresh.recipients).toEqual([{ id: GUARDIAN_NEW, role: "guardian" }]);

    parked.release(json({ guardianIds: [GUARDIAN] }));
    expect((await joined).recipients).toEqual([{ id: GUARDIAN, role: "guardian" }]);
    await page;

    // The cache holds the later-started (fresh) answer; a default read is a hit.
    const cached = await listCurrentResponsibleAdults(db, T, LEARNER);
    expect(cached.recipients).toEqual([{ id: GUARDIAN_NEW, role: "guardian" }]);
    expect(fetches).toBe(2);
    // And a fresh read still costs a round trip even with a warm cache.
    await listCurrentResponsibleAdults(db, T, LEARNER, { fresh: true });
    expect(fetches).toBe(3);
  });
});
