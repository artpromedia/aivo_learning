/**
 * C09 fix round 5 — the roster cache is ordered by fetch START and its TTL
 * has a ceiling (verify-4 F-5 and F-6). The verifier's probes
 * `c09-probe-v4-stale-overwrite` and `c09-probe-v4-cache-ttl-cap` are the
 * primary regressions; this file pins the rest of the contract:
 *
 *   - NEWER WINS in both completion orders: a fetch that started earlier
 *     never replaces the answer of one that started later, and a fetch that
 *     started later always replaces an earlier one;
 *   - an entry expires SAFETY_ROSTER_CACHE_MS after its request was STARTED,
 *     not after it completed, and an answer arriving already past its own
 *     expiry is not stored at all;
 *   - a page load never joins an in-flight request older than the window;
 *   - the older-fetch overwrite cannot let a removed guardian acknowledge an
 *     EARLIER accepted row they still hold (the ack path, not only the page);
 *   - SAFETY_ROSTER_CACHE_MS is clamped to CANONICAL_ROSTER_CACHE_MS_MAX,
 *     which equals the drainer's first deferral backoff, with one warning.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import {
  CANONICAL_ROSTER_CACHE_MS_DEFAULT,
  CANONICAL_ROSTER_CACHE_MS_MAX,
  canonicalGuardianRoster,
  canonicalRosterCacheMs,
  canonicalRosterCacheSize,
  resetCanonicalRosterCache,
} from "../authority";
import { acknowledgeSafetyNoticeForRecipient, deliverDueSafetyNotifications, safetyBackoffMs } from "../delivery";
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

describe("newer wins — ordered by fetch start, never by completion", () => {
  it("an earlier-started page fetch completing AFTER a later-started fresh fetch does not replace it", async () => {
    const older = gate();
    const newer = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? older.promise : newer.promise;
    });
    const pageFetch = canonicalGuardianRoster(T, LEARNER); // started first (non-fresh)
    await sleep(10);
    const freshFetch = canonicalGuardianRoster(T, LEARNER, { fresh: true }); // started second
    await sleep(10);
    expect(fetches).toBe(2);

    newer.release(json({ guardianIds: [GUARDIAN_NEW] }));
    expect(await freshFetch).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    older.release(json({ guardianIds: [GUARDIAN] }));
    // The older request's own caller gets the answer it asked for …
    expect(await pageFetch).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    // … but the cache keeps the newer roster, with no further fetch.
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    expect(fetches).toBe(2);
    expect(canonicalRosterCacheSize()).toBe(1);
  });

  it("a later-started fetch completing AFTER an earlier one replaces it (the normal refresh still works)", async () => {
    const older = gate();
    const newer = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? older.promise : newer.promise;
    });
    const pageFetch = canonicalGuardianRoster(T, LEARNER);
    await sleep(10);
    const freshFetch = canonicalGuardianRoster(T, LEARNER, { fresh: true });
    await sleep(10);

    older.release(json({ guardianIds: [GUARDIAN] }));
    expect(await pageFetch).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    newer.release(json({ guardianIds: [GUARDIAN_NEW] }));
    expect(await freshFetch).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    expect(fetches).toBe(2);
  });

  it("the ack path: a slow page fetch begun before the custody change cannot let the removed guardian acknowledge an EARLIER accepted row", async () => {
    // Review A was sent to guardian-1 while they were a guardian (accepted, unacknowledged).
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    await db.insert(s.guardrailReviews).values([
      { id: "rev-a", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON },
      { id: "rev-b", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON },
    ]);
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-a", eventKey: "ea" });
    const first = await deliverDueSafetyNotifications(db, {
      channel: async () => ({ outcome: "accepted", providerMessageId: "pm-a" }),
      concurrency: 1,
    });
    expect(first).toMatchObject({ accepted: 1, suppressed: 0 });
    // Review B is enqueued while the old roster still stands.
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-b", eventKey: "eb" });
    resetCanonicalRosterCache();
    fetches = 0;

    // A slow page load for review A starts BEFORE the custody change …
    const slow = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? slow.promise : json({ guardianIds: [GUARDIAN_NEW] });
    });
    const pageA = loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-a" });
    await sleep(20);
    expect(fetches).toBe(1);

    // … the drainer's fresh fetch sees the change and suppresses review B for guardian-1 …
    const calls: string[] = [];
    const res = await deliverDueSafetyNotifications(db, {
      channel: async (m) => {
        calls.push(m.toContact);
        return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
      },
      concurrency: 1,
    });
    expect(res).toMatchObject({ suppressed: 1, replacementsQueued: 1, accepted: 1 });
    expect(calls).toEqual(["greg@test.local"]);
    // The slow page fetch, then two fresh fetches by the drainer, neither of
    // them joining the parked page request (C09 fix round 6): guardian-1's
    // send gate and the replacement's send gate. The recipient recompute
    // after the suppression reuses the send gate's roster (C09 fix round 7)
    // and fetches nothing.
    const afterDrain = fetches;
    expect(afterDrain).toBe(3);

    // … then the slow page fetch completes with the OLD roster.
    slow.release(json({ guardianIds: [GUARDIAN] }));
    await pageA;

    // The acknowledge of the EARLIER accepted row is refused: no mutation, denial audited by reason.
    const ack = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId: "rev-a", recipientId: GUARDIAN });
    expect(ack.rows).toEqual([]);
    expect(ack).toMatchObject({ changed: 0, acknowledgedAt: null });
    const rowA = (await rowsFor("rev-a")).find((r) => r.recipientId === GUARDIAN);
    expect(rowA).toMatchObject({ status: "accepted", providerMessageId: "pm-a" });
    expect(rowA?.acknowledgedAt).toBeNull();
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-a" })).toBeNull();
    const denied = await audits("safety_notice_denied");
    expect(denied.map((a) => (a.details as { reason: string }).reason)).toEqual(["guardian_removed", "guardian_removed"]);
    expect(JSON.stringify(denied)).not.toContain("self-harm");
    // No further fetch was needed: the send gate's answer is the cached one.
    expect(fetches).toBe(afterDrain);
  });
});

describe("the window is measured from the roster REQUEST", () => {
  it("an entry expires SAFETY_ROSTER_CACHE_MS after the fetch STARTED, not after it completed", async () => {
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", "300");
    const slow = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? slow.promise : json({ guardianIds: [GUARDIAN_NEW] });
    });
    const started = Date.now();
    const first = canonicalGuardianRoster(T, LEARNER);
    await sleep(200); // the request takes ~200 ms of its 300 ms window
    slow.release(json({ guardianIds: [GUARDIAN] }));
    expect(await first).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    // Immediately after completion it is cached (the window has ~100 ms left).
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(fetches).toBe(1);
    // 400 ms after the REQUEST (a completion-stamped cache would still hold it for 100 ms more).
    await sleep(Math.max(0, started + 400 - Date.now()));
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    expect(fetches).toBe(2);
  });

  it("an answer that arrives already past its own expiry is handed to its caller but never stored", async () => {
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", "50");
    const slow = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? slow.promise : json({ guardianIds: [GUARDIAN_NEW] });
    });
    const first = canonicalGuardianRoster(T, LEARNER);
    await sleep(120);
    slow.release(json({ guardianIds: [GUARDIAN] }));
    expect(await first).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(canonicalRosterCacheSize()).toBe(0);
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    expect(fetches).toBe(2);
  });

  it("a page load never joins an in-flight request that was made more than SAFETY_ROSTER_CACHE_MS ago", async () => {
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", "100");
    const stuck = gate();
    const second = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? stuck.promise : second.promise;
    });
    const early = canonicalGuardianRoster(T, LEARNER);
    await sleep(20);
    // Inside the window: a concurrent load shares the in-flight request.
    const joined = canonicalGuardianRoster(T, LEARNER);
    await sleep(10);
    expect(fetches).toBe(1);
    // Past the window: a new load fetches for itself instead of waiting on a stale request.
    await sleep(150);
    const late = canonicalGuardianRoster(T, LEARNER);
    await sleep(10);
    expect(fetches).toBe(2);

    second.release(json({ guardianIds: [GUARDIAN_NEW] }));
    expect(await late).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    stuck.release(json({ guardianIds: [GUARDIAN] }));
    expect(await early).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(await joined).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    // The later request's answer is the cached one, if anything is.
    const cached = await canonicalGuardianRoster(T, LEARNER);
    expect(cached.source === "canonical" ? cached.guardianIds : cached).toEqual([GUARDIAN_NEW]);
  });
});

describe("SAFETY_ROSTER_CACHE_MS ceiling", () => {
  it("the ceiling is the drainer's first deferral backoff and the default sits under it", () => {
    expect(CANONICAL_ROSTER_CACHE_MS_MAX).toBe(safetyBackoffMs(1));
    expect(CANONICAL_ROSTER_CACHE_MS_DEFAULT).toBeLessThanOrEqual(CANONICAL_ROSTER_CACHE_MS_MAX);
  });

  it("values above the ceiling are clamped with one warning; values at or below it pass through silently", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", String(CANONICAL_ROSTER_CACHE_MS_MAX));
    expect(canonicalRosterCacheMs()).toBe(CANONICAL_ROSTER_CACHE_MS_MAX);
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", "250");
    expect(canonicalRosterCacheMs()).toBe(250);
    expect(warn).not.toHaveBeenCalled();

    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", String(CANONICAL_ROSTER_CACHE_MS_MAX + 1));
    expect(canonicalRosterCacheMs()).toBe(CANONICAL_ROSTER_CACHE_MS_MAX);
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", String(7 * 86_400_000));
    expect(canonicalRosterCacheMs()).toBe(CANONICAL_ROSTER_CACHE_MS_MAX);
    expect(canonicalRosterCacheMs()).toBe(CANONICAL_ROSTER_CACHE_MS_MAX);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("SAFETY_ROSTER_CACHE_MS=30001");
    expect(String(warn.mock.calls[0]?.[0])).not.toContain("self-harm");
  });

  it("a clamped value really bounds the cache: the entry carries the ceiling, not the environment's number", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", String(86_400_000));
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    const before = Date.now();
    vi.useFakeTimers({ now: before, toFake: ["Date"] });
    try {
      expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
      expect(fetches).toBe(1);
      vi.setSystemTime(before + CANONICAL_ROSTER_CACHE_MS_MAX - 1);
      await canonicalGuardianRoster(T, LEARNER);
      expect(fetches).toBe(1);
      vi.setSystemTime(before + CANONICAL_ROSTER_CACHE_MS_MAX + 1);
      await canonicalGuardianRoster(T, LEARNER);
      expect(fetches).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
