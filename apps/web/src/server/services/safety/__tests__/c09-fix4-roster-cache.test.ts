/**
 * C09 fix round 4 added a per-pod canonical-roster cache so a hammered notice
 * page cost family-svc one roster fetch per learner per window (5 s default,
 * 30 s ceiling). P08 removed it: a notice load or an acknowledge that BEGAN
 * after family-svc had committed a guardian's revocation could still
 * authorize from a roster read before it — on every web replica
 * independently — and a family-svc outage was bridged by the last positive
 * answer for the rest of the window (authority.ts, NO PROCESS CACHE).
 *
 * This file keeps its place in the C09 history and now pins the contract
 * that replaced the cache:
 *   - every notice load and every acknowledge is its own canonical decision
 *     (one roster read each, concurrent requests included), and every one is
 *     answered;
 *   - a revocation family-svc records is honoured on the very next load and
 *     acknowledge, whatever the retired SAFETY_ROSTER_CACHE_MS says;
 *   - the drainer's send gate and the page decide on the same current facts;
 *   - an outage is never bridged: the notice is `unavailable` (distinct from a
 *     denial, carrying nothing), the acknowledge is refused as `unavailable`,
 *     the send gate defers;
 *   - an unavailable answer costs that decision only;
 *   - concurrent identical requests never share an in-flight read.
 * The call rate is bounded per user/tenant at the surfaces instead (the
 * notice page and the ack route; see p08-revocation-two-replicas.test.tsx).
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { canonicalGuardianRoster, resolveSafetyAuthority } from "../authority";
import {
  acknowledgeSafetyNoticeForRecipient,
  acknowledgeSafetyNotificationsForRecipient,
  deliverDueSafetyNotifications,
  type SafetyChannelMessage,
} from "../delivery";
import { loadSafetyNotice, loadSafetyNoticeView } from "../../../../app/safety/notice/[reviewId]/load";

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
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("every notice load and acknowledge is its own canonical decision (P08)", () => {
  it("40 notice loads by one adult — 20 concurrent, then 20 serial — make 40 roster reads, and every load is answered; so does each acknowledge", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-cache", eventKey: "e" });
    fetches.length = 0;

    const load = () => loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" });
    const answers = await Promise.all(Array.from({ length: 20 }, load));
    for (let i = 0; i < 20; i += 1) answers.push(await load());
    expect(answers).toHaveLength(40);
    expect(answers.every((n) => n?.learnerName === "Liam Hill")).toBe(true);
    expect(fetches).toHaveLength(40);
    expect(fetches.every((u) => u.includes(`/learners/${LEARNER}/guardians`))).toBe(true);

    const acked = await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-cache", recipientId: GUARDIAN });
    expect(acked.map((r) => r.status)).toEqual(["acknowledged"]);
    expect(fetches).toHaveLength(41);
  });

  it.each(["30000", "86400000", "0"])(
    "a revocation family-svc records is honoured on the very next load and acknowledge — SAFETY_ROSTER_CACHE_MS=%s is retired and changes nothing",
    async (ttl) => {
      vi.stubEnv("SAFETY_ROSTER_CACHE_MS", ttl);
      await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-cache", eventKey: "e" });
      expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");

      // The custody change lands in family-svc only; the very next requests see it.
      roster = () => json({ guardianIds: [GUARDIAN_NEW] });
      expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" })).toBeNull();
      expect(await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-cache", recipientId: GUARDIAN })).toEqual([]);
      const denied = await audits("safety_notice_denied");
      expect(denied.map((a) => (a.details as { reason: string }).reason)).toEqual(["guardian_removed", "guardian_removed"]);
      expect(JSON.stringify(denied)).not.toContain("self-harm");
      expect((await rowsFor("rev-cache")).find((r) => r.recipientId === GUARDIAN)?.acknowledgedAt).toBeNull();
    },
  );

  it("the drainer's send gate and the page decide on the same current facts: a roster that changed since the page last looked suppresses the send, and the page's next load is neutral", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-cache", eventKey: "e" });
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");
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
    // Two reads: the guardian's send gate and the replacement's send gate.
    // The recompute after the suppression decides on the send gate's own
    // roster (C09 fix round 7) and the counselor's row never reads.
    expect(fetches).toHaveLength(2);

    fetches.length = 0;
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" })).toBeNull();
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN_NEW, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");
    expect(fetches).toHaveLength(2); // each load asked for itself
  });
});

describe("what an outage never does", () => {
  it("is never bridged by the last positive answer: the notice is `unavailable` and carries nothing, the acknowledge is refused as `unavailable`, the send gate defers", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-cache", eventKey: "e" });
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" }))?.learnerName).toBe("Liam Hill");
    roster = () => json({ error: "upstream down" }, 503);

    // Seconds later — well inside the old cache window — the page says so, and nothing else.
    const view = await loadSafetyNoticeView(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-cache" });
    expect(view).toEqual({ state: "unavailable" });
    expect(JSON.stringify(view)).not.toContain("Liam");
    const ack = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId: "rev-cache", recipientId: GUARDIAN });
    expect(ack).toEqual({ rows: [], changed: 0, acknowledgedAt: null, unavailable: true });

    // The drainer: the guardian's send is deferred, never sent, never suppressed; the counselor's leaves.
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
    expect(guardianRow).toMatchObject({ status: "queued", attempts: 0, acknowledgedAt: null, lastError: "authority deferred: canonical_unavailable" });
    expect((await audits("safety_notice_denied")).map((a) => (a.details as { reason: string }).reason)).toEqual([
      "canonical_unavailable",
      "canonical_unavailable",
    ]);
  });

  it("an unavailable answer costs that decision only: the next one reads again and is authorized", async () => {
    let n = 0;
    roster = () => (n++ === 0 ? json({ error: "down" }, 503) : json({ guardianIds: [GUARDIAN] }));
    const first = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(first).toMatchObject({ authorized: false, reason: "canonical_unavailable", transient: true });
    const second = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(second).toMatchObject({ authorized: true, reason: "guardian_current" });
    expect(fetches).toHaveLength(2);
  });
});

describe("no shared state between decisions", () => {
  it("concurrent identical requests never share an in-flight read: each decision waits on its own, and a later one sees a later answer", async () => {
    let release: (r: Response) => void = () => undefined;
    const gate = new Promise<Response>((r) => (release = r));
    roster = () => gate.then((r) => r.clone()); // parked: family-svc answers when released
    const parked = Array.from({ length: 5 }, () =>
      resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" }),
    );
    await sleep(20);
    expect(fetches).toHaveLength(5);
    // A decision that starts now, after a custody change, gets its own read and the current answer …
    roster = () => json({ guardianIds: [GUARDIAN_NEW] });
    const later = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(later).toMatchObject({ authorized: false, reason: "guardian_removed" });
    // … while the parked ones get the answer to the requests THEY made.
    release(json({ guardianIds: [GUARDIAN] }));
    expect((await Promise.all(parked)).every((a) => a.reason === "guardian_current")).toBe(true);
    expect(fetches).toHaveLength(6);
  });

  it("each read names the tenant and learner it decides for, and a caller mutating its answer affects nobody else", async () => {
    await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    await resolveSafetyAuthority(db, { tenantId: T, learnerId: OTHER_LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(await canonicalGuardianRoster("other-tenant", LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    expect(fetches).toHaveLength(3);
    expect(fetches[0]).toContain(`/learners/${LEARNER}/guardians?tenantId=${encodeURIComponent(T)}`);
    expect(fetches[1]).toContain(`/learners/${OTHER_LEARNER}/guardians?tenantId=${encodeURIComponent(T)}`);
    expect(fetches[2]).toContain(`/learners/${LEARNER}/guardians?tenantId=other-tenant`);

    const handed = await canonicalGuardianRoster(T, LEARNER);
    if (handed.source === "canonical") handed.guardianIds.length = 0;
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
  });
});
