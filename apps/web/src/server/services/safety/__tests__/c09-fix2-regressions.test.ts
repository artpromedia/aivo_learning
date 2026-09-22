/**
 * C09 fix round 2 — regressions for verify-1's findings, beyond the
 * verifier's own probes (c09-probe-authority-loop, c09-probe-ack-suppressed-route,
 * both kept and green):
 *
 *  F-A  the recompute after a suppression EXCLUDES the adult just suppressed
 *       (it can never revive the row that triggered it; a later replay can),
 *       and a pass never processes the same row twice even when something
 *       re-queues it as due mid-pass (result.looped, backoff, other rows
 *       still drained);
 *  F-C  a takeover past the attempt budget whose provider lookup answers
 *       found:false / unknown still ends `failed` (the budget applies only
 *       when the provider does not hold the message);
 *  F-D  an authorized counselor decision never fetches the canonical roster
 *       (a hung family-svc costs it nothing); a guardian decision fetches once;
 *  reason precedence: a guardian intent whose adult also holds a revoked or
 *       archived line is `guardian_removed`; counselor intents keep their
 *       assignment_* codes; a counselor who is not mirrored is never deferred.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { enqueueSafetyIntents, notifyCrisis } from "../notify";
import { listCurrentResponsibleAdults, resetCanonicalRosterCache, resolveSafetyAuthority } from "../authority";
import { MAX_SAFETY_ATTEMPTS, deliverDueSafetyNotifications, type SafetyChannelAdapter, type SafetyChannelMessage } from "../delivery";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
const COUNSELOR = "counselor-1";

let db: Db;
let liveProfileId: string;

const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" },
  ]);
  const [live] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  liveProfileId = live.id;
  await db.insert(s.iepServices).values({ tenantId: T, profileId: live.id, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
  // The roster cache is process-local and every test here reuses the same
  // tenant/learner ids on a fresh db: start each one cold.
  resetCanonicalRosterCache();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("F-A — the recompute cannot revive the row it was triggered by", () => {
  it("enqueueSafetyIntents with the suppressed adult excluded leaves their row suppressed; a later replay (no exclusion) re-admits them once", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-ex", eventKey: "e" });
    await db.update(s.learners).set({ guardianIds: [] }).where(eq(s.learners.id, LEARNER));
    const accepting: SafetyChannelAdapter = { send: async (m) => ({ outcome: "accepted", providerMessageId: `pm-${m.idempotencyKey}` }) };
    const first = await deliverDueSafetyNotifications(db, { channel: accepting });
    expect(first).toMatchObject({ suppressed: 1, accepted: 1, replacementsQueued: 0, looped: 0 });
    // Authority restored: the adult IS in the current set again …
    await db.update(s.learners).set({ guardianIds: [GUARDIAN] }).where(eq(s.learners.id, LEARNER));
    expect((await listCurrentResponsibleAdults(db, T, LEARNER)).recipients.map((r) => r.id)).toContain(GUARDIAN);
    const suppressed = (await rowsFor("rev-ex")).find((r) => r.recipientId === GUARDIAN)!;
    // … but the drainer's recompute names them as excluded: nothing is revived.
    const replacements = await enqueueSafetyIntents(db, {
      tenantId: T,
      learnerId: LEARNER,
      reason: "x",
      reviewId: "rev-ex",
      actorId: "safety-delivery",
      replacingNotificationId: suppressed.id,
      excludeRecipientIds: [GUARDIAN],
    });
    expect(replacements).toEqual([]);
    expect((await rowsFor("rev-ex")).find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "suppressed", sendEpoch: 1 });
    expect(await audits("safety_notification_requeued")).toHaveLength(0);
    const replayedAudit = (await audits("safety_notification_replayed")).at(-1)!;
    expect(replayedAudit.details).toMatchObject({ replacing: suppressed.id, excluded: 1, requeued: 0 });
    // Re-admission is the replay's decision, exactly once.
    const revived = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-ex", eventKey: "e" });
    expect(revived.map((r) => r.recipientId)).toEqual([GUARDIAN]);
    expect(revived[0]).toMatchObject({ status: "queued", sendEpoch: 2 });
  });

  it("a row re-queued as due while the pass runs is claimed at most once more, released with a backoff (looped), and the other rows still drain", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-loop", eventKey: "e" });
    const calls: SafetyChannelMessage[] = [];
    const t0 = new Date();
    const channel: SafetyChannelAdapter = {
      send: async (msg) => {
        calls.push(msg);
        if (msg.toContact === "gaby@test.local") return { outcome: "permanent", error: "channel rejected: 422" };
        // Mid-pass, an operator replays the case: the guardian's failed row
        // is revived as queued and due immediately (next_attempt_at NULL).
        const revived = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-loop", eventKey: "e" });
        expect(revived.map((r) => r.recipientId)).toEqual([GUARDIAN]);
        return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
      },
    };
    const res = await deliverDueSafetyNotifications(db, { channel, concurrency: 1, limit: 50, now: t0 });
    expect(res).toMatchObject({ processed: 2, failed: 1, accepted: 1, looped: 1, stale: 0 });
    // The provider was called once per adult — the revived row was NOT sent again this pass.
    expect(calls.map((c) => c.toContact)).toEqual(["gaby@test.local", "casey@test.local"]);
    const g = (await rowsFor("rev-loop")).find((r) => r.recipientId === GUARDIAN)!;
    expect(g).toMatchObject({ status: "queued", sendEpoch: 2, leaseOwner: "" });
    expect(g.nextAttemptAt!.getTime()).toBeGreaterThan(t0.getTime());
    expect(g.lastError).toContain("deferred to the next pass");
    // The next pass, once due, sends it under its new epoch key.
    const later = await deliverDueSafetyNotifications(db, { channel, concurrency: 1, now: new Date(t0.getTime() + 60 * 60_000) });
    expect(later).toMatchObject({ processed: 1, looped: 0, failed: 1 });
    expect(calls.filter((c) => c.toContact === "gaby@test.local").map((c) => c.idempotencyKey)).toEqual([`sn:${g.id}:1`, `sn:${g.id}:2`]);
  });
});

describe("F-C — the attempt budget applies only when the provider does not hold the message", () => {
  it.each([
    ["found: false", { found: false as const }],
    ["unknown", { found: "unknown" as const, error: "lookup down" }],
  ])("a takeover past the budget whose lookup answers %s ends failed, without a send", async (_label, answer) => {
    await db.update(s.learners).set({ guardianIds: [] }).where(eq(s.learners.id, LEARNER));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-budget", eventKey: "e" });
    const [row] = await rowsFor("rev-budget");
    const key = `sn:${row.id}:1`;
    const sends: string[] = [];
    const lookups: string[] = [];
    const adapter: SafetyChannelAdapter = {
      send: async (m) => {
        sends.push(m.idempotencyKey);
        return { outcome: "accepted", providerMessageId: "pm-never" };
      },
      lookup: async (k) => {
        lookups.push(k);
        return answer;
      },
    };
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "w-dead", leaseExpiresAt: new Date(Date.now() - 60_000), attempts: MAX_SAFETY_ATTEMPTS - 1, providerIdempotencyKey: key })
      .where(eq(s.safetyNotifications.id, row.id));
    const res = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5 });
    expect(res).toMatchObject({ recovered: 1, failed: 1, reconciled: 0, accepted: 0 });
    expect(lookups).toEqual([key]);
    expect(sends).toEqual([]);
    const after = (await rowsFor("rev-budget"))[0];
    expect(after).toMatchObject({ status: "failed", providerMessageId: "" });
    expect(after.attempts).toBeGreaterThanOrEqual(MAX_SAFETY_ATTEMPTS);
  });
});

describe("F-D — counselor decisions never pay the canonical-roster round trip", () => {
  let fetches: string[];
  beforeEach(() => {
    fetches = [];
    vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      fetches.push(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
      // A hung family-svc: never answers within the caller's timeout.
      return new Promise<Response>(() => undefined);
    });
  });

  it("an assigned counselor is authorized with zero roster fetches, whatever family-svc is doing", async () => {
    const started = Date.now();
    const answer = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: COUNSELOR, expectedRole: "counselor" });
    expect(answer).toEqual({ authorized: true, role: "counselor", reason: "counselor_active_service" });
    expect(fetches).toEqual([]);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it("a guardian decision fetches the roster exactly once; the counselor's send in the same pass is not delayed by it", async () => {
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      fetches.push(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
      return json({ guardianIds: [GUARDIAN] });
    });
    expect((await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" })).reason).toBe("guardian_current");
    expect(fetches).toHaveLength(1);
    fetches.length = 0;
    // Cold cache again: this test counts the round trips one decision costs
    // (the warm-cache behaviour is c09-fix4-roster-cache.test.ts).
    resetCanonicalRosterCache();
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-fd", eventKey: "e" });
    expect(fetches).toHaveLength(1); // listCurrentResponsibleAdults: one fetch for the whole enqueue
    fetches.length = 0;
    const calls: string[] = [];
    const res = await deliverDueSafetyNotifications(db, {
      channel: async (m) => {
        calls.push(m.toContact);
        return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
      },
      concurrency: 1,
    });
    expect(res).toMatchObject({ accepted: 2, authorityDeferred: 0 });
    expect(fetches).toHaveLength(1); // the guardian's row only (the send gate fetches fresh; the counselor's row never fetches)
    expect(calls.sort()).toEqual(["casey@test.local", "gaby@test.local"]);
  });
});

describe("reason precedence — the code names what the intent lost", () => {
  it("a guardian intent for an adult who also holds a revoked line: guardian_removed (canonical roster says no); the counselor intent of the same adult: assignment_revoked", async () => {
    vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
    vi.stubGlobal("fetch", async () => json({ guardianIds: [] }));
    await db.insert(s.iepServices).values({ tenantId: T, profileId: liveProfileId, name: "Counseling", providerId: GUARDIAN, providerName: "Gaby (then staff)" });
    await db.insert(s.iepTeamMembers).values({ tenantId: T, profileId: liveProfileId, learnerId: LEARNER, personId: GUARDIAN, role: "counselor", active: false });
    expect((await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" })).reason).toBe("guardian_removed");
    expect((await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "counselor" })).reason).toBe("assignment_revoked");
    // The current set agrees: nobody but the live counselor.
    expect((await listCurrentResponsibleAdults(db, T, LEARNER)).recipients.map((r) => r.id)).toEqual([COUNSELOR]);
  });

  it("with the roster unreadable, a counselor who is not mirrored gets the definitive assignment_* code (no deferral); a mirrored one is deferred", async () => {
    vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
    vi.stubGlobal("fetch", async () => json({ error: "down" }, 503));
    await db.insert(s.iepTeamMembers).values({ tenantId: T, profileId: liveProfileId, learnerId: LEARNER, personId: COUNSELOR, role: "counselor", active: false });
    // The answer carries the roster it consulted (C09 fix round 7): here the
    // unreadable one, so the drainer knows the recompute is not decidable yet.
    expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: COUNSELOR, expectedRole: "counselor" })).toEqual({
      authorized: false,
      role: null,
      reason: "assignment_revoked",
      roster: { source: "unavailable", error: "family-svc answered 503" },
    });
    await db.update(s.learners).set({ guardianIds: [GUARDIAN, COUNSELOR] }).where(eq(s.learners.id, LEARNER));
    expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: COUNSELOR, expectedRole: "counselor" })).toMatchObject({
      reason: "canonical_unavailable",
      transient: true,
    });
  });
});
