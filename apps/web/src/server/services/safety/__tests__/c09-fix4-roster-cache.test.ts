/**
 * C09 fix round 4 — the web-side canonical-roster cache (verify-3 F-3,
 * defence in depth).
 *
 * family-svc's guardian roster route is now outside its per-IP limiter (the
 * verifier's probe `services/family-svc/test/c09-probe-v3-roster-rate-limit`
 * is the regression for that half). This file proves the other half: the
 * web tier bounds its own call rate without giving up currency where it
 * matters.
 *
 *   - a hammered notice page costs family-svc ONE roster fetch per learner
 *     per cache window (default 5 s), concurrent loads included;
 *   - a revocation family-svc records is honoured on the notice page within
 *     the window — the bound is real and it is the documented one;
 *   - the drainer's SEND gate never reads the cache: a roster that changed
 *     since the page last looked still suppresses the send, immediately, and
 *     that fresh answer refreshes the cache for the page;
 *   - an unavailable answer is never cached; concurrent identical requests
 *     share one in-flight fetch; a `fresh` request never joins one;
 *   - SAFETY_ROSTER_CACHE_MS=0 disables the cache; malformed values fall back
 *     to the default; the cache is keyed per tenant + learner and bounded.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import {
  CANONICAL_ROSTER_CACHE_MAX_ENTRIES,
  CANONICAL_ROSTER_CACHE_MS_DEFAULT,
  canonicalGuardianRoster,
  canonicalRosterCacheMs,
  canonicalRosterCacheSize,
  resetCanonicalRosterCache,
  resolveSafetyAuthority,
} from "../authority";
import { acknowledgeSafetyNotificationsForRecipient, deliverDueSafetyNotifications, type SafetyChannelMessage } from "../delivery";
import { loadSafetyNotice } from "../../../../app/safety/notice/[reviewId]/load";

const LEARNER = "liam";
const OTHER_LEARNER = "mia";
const GUARDIAN = "guardian-1";
const GUARDIAN_NEW = "guardian-2";
const COUNSELOR = "counselor-1";
const SECRET_REASON = "mentions self-harm in the essay";

let db: Db;
let fetches: string[];
let roster: (() => Promise<Response> | Response) | null;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values([
    { id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] },
    { id: OTHER_LEARNER, tenantId: T, firstName: "Mia", lastName: "Hill", guardianIds: [GUARDIAN] },
  ]);
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: GUARDIAN_NEW, tenantId: T, name: "Greg Guardian", role: "guardian", email: "greg@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" },
  ]);
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  await db.insert(s.iepServices).values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
  await db.insert(s.guardrailReviews).values({ id: "rev-cache", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON });

  fetches = [];
  roster = () => json({ guardianIds: [GUARDIAN] });
  resetCanonicalRosterCache();
  vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
  vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    fetches.push(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
    if (!roster) throw new TypeError("fetch failed: ECONNREFUSED");
    return roster();
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  resetCanonicalRosterCache();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("a hammered notice page is bounded on the web side", () => {
  it("200 notice loads by one adult — 100 concurrent, then 100 serial — cost family-svc one roster fetch, and every load is answered", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-cache", eventKey: "e" });
    fetches.length = 0;
    resetCanonicalRosterCache();

    const load = () => loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" });
    const concurrent = await Promise.all(Array.from({ length: 100 }, load));
    for (let i = 0; i < 100; i += 1) concurrent.push(await load());
    expect(concurrent).toHaveLength(200);
    expect(concurrent.every((n) => n?.learnerName === "Liam Hill")).toBe(true);
    expect(fetches).toHaveLength(1);

    // The acknowledge path shares the same cached answer.
    const acked = await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-cache", recipientId: GUARDIAN });
    expect(acked.map((r) => r.status)).toEqual(["acknowledged"]);
    expect(fetches).toHaveLength(1);
  });

  it("a revocation family-svc records is honoured on the notice page within SAFETY_ROSTER_CACHE_MS — the bound is the documented one", async () => {
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", "60");
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-cache", eventKey: "e" });
    resetCanonicalRosterCache();
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");

    // The custody change lands in family-svc only.
    roster = () => json({ guardianIds: [GUARDIAN_NEW] });
    // Inside the window the page still answers from the cached roster (the
    // bound stated in authority.ts: ≤ SAFETY_ROSTER_CACHE_MS, 5 s by default).
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" })).not.toBeNull();
    await sleep(80);
    // Past the window: neutral notice, refused ack, audited by reason only.
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" })).toBeNull();
    expect(await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-cache", recipientId: GUARDIAN })).toEqual([]);
    const denied = await audits("safety_notice_denied");
    expect(denied.map((a) => (a.details as { reason: string }).reason)).toEqual(["guardian_removed", "guardian_removed"]);
    expect(JSON.stringify(denied)).not.toContain("self-harm");
    expect((await rowsFor("rev-cache")).find((r) => r.recipientId === GUARDIAN)?.acknowledgedAt).toBeNull();
  });

  it("the drainer's send gate never reads the cache: a roster that changed since the page last looked suppresses the send immediately and refreshes the cache", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-cache", eventKey: "e" });
    // Warm the cache for the page with the OLD roster …
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");
    // … then the revocation lands in family-svc; the cache still says guardian-1.
    roster = () => json({ guardianIds: [GUARDIAN_NEW] });
    fetches.length = 0;

    const calls: SafetyChannelMessage[] = [];
    const res = await deliverDueSafetyNotifications(db, {
      channel: async (m) => {
        calls.push(m);
        return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
      },
      concurrency: 1,
    });
    expect(res).toMatchObject({ suppressed: 1, replacementsQueued: 1, authorityDeferred: 0 });
    expect(calls.map((c) => c.toContact).sort()).toEqual(["casey@test.local", "greg@test.local"]);
    expect(calls.some((c) => c.toContact === "gaby@test.local")).toBe(false);
    const rows = await rowsFor("rev-cache");
    expect(rows.find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed" });
    expect(rows.find((r) => r.recipientId === GUARDIAN_NEW)?.status).toBe("accepted");
    // Exactly two fresh fetches, none cached (C09 fix round 6 — nothing on
    // the drainer's path reads the cache): the guardian's send gate and the
    // replacement's own send gate. The recipient recompute after the
    // suppression decides on the roster the send gate just decided on (C09
    // fix round 7 — one decision, one roster), so it costs no fetch and can
    // never read whatever a concurrent page load cached. The counselor's row
    // never fetches.
    expect(fetches).toHaveLength(2);

    // The page now sees the fresh roster with no waiting: the send gate's
    // answer refreshed the cache.
    fetches.length = 0;
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" })).toBeNull();
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN_NEW, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");
    expect(fetches).toHaveLength(0);
  });
});

describe("what the cache never does", () => {
  it("bridges a family-svc outage inside the window on the notice page only: the send gate, fetching fresh, still defers", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-cache", eventKey: "e" });
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");
    roster = () => json({ error: "upstream down" }, 503);
    // The page keeps answering from the roster it read seconds ago …
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");
    // … the drainer does not: the guardian's send is deferred, never sent, never suppressed; the counselor's leaves.
    const calls: string[] = [];
    const res = await deliverDueSafetyNotifications(db, {
      channel: async (m) => {
        calls.push(m.toContact);
        return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
      },
      concurrency: 1,
    });
    expect(res).toMatchObject({ authorityDeferred: 1, suppressed: 0, accepted: 1 });
    expect(calls).toEqual(["casey@test.local"]);
    const guardianRow = (await rowsFor("rev-cache")).find((r) => r.recipientId === GUARDIAN);
    expect(guardianRow).toMatchObject({ status: "queued", attempts: 0, lastError: "authority deferred: canonical_unavailable" });
  });

  it("never caches an unavailable answer: a 503 costs that decision only, the next one fetches again and is authorized", async () => {
    let n = 0;
    roster = () => (n++ === 0 ? json({ error: "down" }, 503) : json({ guardianIds: [GUARDIAN] }));
    const first = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(first).toMatchObject({ authorized: false, reason: "canonical_unavailable", transient: true });
    const second = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(second).toMatchObject({ authorized: true, reason: "guardian_current" });
    expect(fetches).toHaveLength(2);
    expect(canonicalRosterCacheSize()).toBe(1);
  });

  it("shares one in-flight fetch between concurrent identical requests, and a fresh request never joins it", async () => {
    let release: (r: Response) => void = () => undefined;
    const gate = new Promise<Response>((r) => (release = r));
    roster = () => gate.then((r) => r.clone()); // each fetch reads its own body
    const waiting = Array.from({ length: 25 }, () =>
      resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" }),
    );
    await sleep(20);
    expect(fetches).toHaveLength(1);
    const fresh = resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian", fresh: true });
    await sleep(20);
    expect(fetches).toHaveLength(2);
    release(json({ guardianIds: [GUARDIAN] }));
    const answers = await Promise.all([...waiting, fresh]);
    expect(answers.every((a) => a.reason === "guardian_current")).toBe(true);
    expect(fetches).toHaveLength(2);
  });

  it("SAFETY_ROSTER_CACHE_MS=0 disables the cache (one fetch per decision); malformed values fall back to the default", async () => {
    expect(canonicalRosterCacheMs()).toBe(CANONICAL_ROSTER_CACHE_MS_DEFAULT);
    for (const bad of ["abc", "-5", "NaN", "  "]) {
      vi.stubEnv("SAFETY_ROSTER_CACHE_MS", bad);
      expect(canonicalRosterCacheMs()).toBe(CANONICAL_ROSTER_CACHE_MS_DEFAULT);
    }
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", "250");
    expect(canonicalRosterCacheMs()).toBe(250);

    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", "0");
    expect(canonicalRosterCacheMs()).toBe(0);
    await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(fetches).toHaveLength(2);
    expect(canonicalRosterCacheSize()).toBe(0);
  });

  it("is keyed per tenant and learner, hands out copies, and is bounded", async () => {
    await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    await resolveSafetyAuthority(db, { tenantId: T, learnerId: OTHER_LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(fetches).toHaveLength(2);
    expect(fetches[0]).toContain(`/learners/${LEARNER}/guardians`);
    expect(fetches[1]).toContain(`/learners/${OTHER_LEARNER}/guardians`);
    expect(await canonicalGuardianRoster("other-tenant", LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(fetches).toHaveLength(3);

    // A caller mutating the answer cannot poison the cache.
    const handed = await canonicalGuardianRoster(T, LEARNER);
    if (handed.source === "canonical") handed.guardianIds.length = 0;
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(fetches).toHaveLength(3);

    // Bounded: the oldest entry is evicted beyond the cap.
    for (let i = 0; i < CANONICAL_ROSTER_CACHE_MAX_ENTRIES; i += 1) await canonicalGuardianRoster(T, `bulk-${i}`);
    expect(canonicalRosterCacheSize()).toBe(CANONICAL_ROSTER_CACHE_MAX_ENTRIES);
    fetches.length = 0;
    await canonicalGuardianRoster(T, LEARNER); // evicted (oldest) → fetched again
    expect(fetches).toHaveLength(1);
  });
});
