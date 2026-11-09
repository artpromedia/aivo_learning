/**
 * C09 fix round 5 ordered the (then) per-pod roster cache by fetch START and
 * capped its TTL at the drainer's first deferral backoff (verify-4 F-5, F-6).
 * P08 removed the cache (authority.ts, NO PROCESS CACHE), which makes those
 * ordering rules moot; what they protected is pinned here as behaviour:
 *
 *   - an answer only ever serves the decision that asked for it: a slow read
 *     that began BEFORE a custody change can never answer a decision that
 *     began after it — not the next page load, not the acknowledge;
 *   - the ack path in particular: a slow page read begun before the custody
 *     change cannot let the removed guardian acknowledge an EARLIER accepted
 *     row they still hold;
 *   - SAFETY_ROSTER_CACHE_MS is retired: no value — however large — widens
 *     anything, and none is even read (no clamp warning any more).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { canonicalGuardianRoster, resolveSafetyAuthority } from "../authority";
import { acknowledgeSafetyNoticeForRecipient, deliverDueSafetyNotifications } from "../delivery";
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
  vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
  vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("an answer only ever serves the decision that asked for it", () => {
  it("a slow read that began before a custody change never answers a decision that began after it — whichever completes first", async () => {
    const older = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? older.promise : json({ guardianIds: [GUARDIAN_NEW] });
    });
    const early = resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" }); // read made before the change
    await sleep(10);
    // Decisions that begin after the change ask for themselves and see it.
    expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" })).toMatchObject({
      authorized: false,
      reason: "guardian_removed",
    });
    // The old read completes late with the pre-change roster: it answers its own caller only …
    older.release(json({ guardianIds: [GUARDIAN] }));
    expect(await early).toMatchObject({ authorized: true, reason: "guardian_current" });
    // … and nothing after it is decided on it.
    expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" })).toMatchObject({
      authorized: false,
      reason: "guardian_removed",
    });
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    expect(fetches).toBe(4);
  });

  it("the ack path: a slow page read begun before the custody change cannot let the removed guardian acknowledge an EARLIER accepted row", async () => {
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

    // … the drainer's own reads see the change and suppress review B for guardian-1 …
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
    // The slow page read, then the drainer's two (guardian-1's send gate and
    // the replacement's); the recompute reuses the send gate's roster.
    const afterDrain = fetches;
    expect(afterDrain).toBe(3);

    // … then the slow page read completes with the OLD roster (that load was already in flight).
    slow.release(json({ guardianIds: [GUARDIAN] }));
    await pageA;

    // The acknowledge of the EARLIER accepted row is refused: no mutation, denial audited by reason.
    const ack = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId: "rev-a", recipientId: GUARDIAN });
    expect(ack).toEqual({ rows: [], changed: 0, acknowledgedAt: null, unavailable: false });
    const rowA = (await rowsFor("rev-a")).find((r) => r.recipientId === GUARDIAN);
    expect(rowA).toMatchObject({ status: "accepted", providerMessageId: "pm-a" });
    expect(rowA?.acknowledgedAt).toBeNull();
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-a" })).toBeNull();
    const denied = await audits("safety_notice_denied");
    expect(denied.map((a) => (a.details as { reason: string }).reason)).toEqual(["guardian_removed", "guardian_removed"]);
    expect(JSON.stringify(denied)).not.toContain("self-harm");
    // The acknowledge and the load each made their own read.
    expect(fetches).toBe(afterDrain + 2);
  });
});

describe("SAFETY_ROSTER_CACHE_MS is retired", () => {
  it.each([String(30_000), String(86_400_000), String(Number.MAX_SAFE_INTEGER), "abc", "0"])(
    "SAFETY_ROSTER_CACHE_MS=%s: every decision still reads, a change is seen at once, and nothing is logged about the value",
    async (value) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      vi.stubEnv("SAFETY_ROSTER_CACHE_MS", value);
      let current = [GUARDIAN];
      vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: current })));
      expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" })).toMatchObject({
        authorized: true,
      });
      current = [GUARDIAN_NEW];
      expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" })).toMatchObject({
        authorized: false,
        reason: "guardian_removed",
      });
      expect(fetches).toBe(2);
      expect(warn).not.toHaveBeenCalled();
    },
  );
});
