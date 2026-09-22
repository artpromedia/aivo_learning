/**
 * C09 fix round 7 — the suppression and the recipient recompute it triggers
 * are ONE decision on ONE roster (verify-6 F-8).
 *
 * Round 6 made the recompute fetch the roster for itself, which gave it a
 * failure mode the send gate's read did not share: family-svc answers the
 * send gate, guardian-1 is written `suppressed`, and milliseconds later the
 * recompute's own read fails (rolling restart, 5xx, timeout) — it falls
 * back to the additive web mirror, which cannot know a guardian who has not
 * signed in yet, excludes the adult it just suppressed and enqueues nobody.
 * After a reconciled takeover a transient authority answer skipped the
 * recompute entirely, with the row `accepted` and no later pass to retry in.
 *
 * Now `resolveSafetyAuthority` returns the roster it decided on
 * (`SafetyAuthority.roster`); the recompute after a suppression reuses that
 * canonical roster (`enqueueSafetyIntents { guardianRoster }`) and fetches
 * nothing, so it cannot disagree with the send gate and cannot fail where
 * the send gate succeeded; a takeover recomputes whenever the adult is not
 * CONFIRMED authorized (transient included, fetching for itself, excluding
 * nobody); and a definitive denial reached while the roster was unreadable
 * (a revoked counselor) is deferred as a whole instead of being split into
 * a certain suppression and an undecidable recompute. The verifier's probe
 * (c09-probe-v6-recompute-unavailable.test.ts, kept byte-for-byte) is the
 * suppression- and takeover-path regression; this suite pins the rest.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { enqueueSafetyIntents, notifyCrisis } from "../notify";
import { listCurrentResponsibleAdults, resetCanonicalRosterCache, resolveSafetyAuthority } from "../authority";
import { deliverDueSafetyNotifications, type SafetyChannelAdapter } from "../delivery";
import { loadSafetyNotice } from "../../../../app/safety/notice/[reviewId]/load";

const LEARNER = "liam";
const GUARDIAN = "guardian-1"; // in the web mirror
const GUARDIAN_NEW = "guardian-2"; // added in family-svc, never signed in: NOT in the mirror
const COUNSELOR = "counselor-1";
const SECRET_REASON = "mentions self-harm in the essay";

let db: Db;
let fetches: number;
let liveProfileId: string;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
const details = (a: { details: unknown }) => a.details as Record<string, unknown>;

function recordingChannel() {
  const calls: string[] = [];
  const channel = async (m: { toContact: string }) => {
    calls.push(m.toContact);
    return { outcome: "accepted" as const, providerMessageId: `pm-${calls.length}` };
  };
  return { channel, calls };
}

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: GUARDIAN_NEW, tenantId: T, name: "Greg Guardian", role: "guardian", email: "greg@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" },
  ]);
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  liveProfileId = profile.id;
  await db.insert(s.iepServices).values({ tenantId: T, profileId: liveProfileId, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
  await db.insert(s.guardrailReviews).values({ id: "rev-7", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON });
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

/** Enqueue for guardian-1 (+ the live counselor) while family-svc still lists guardian-1. */
async function enqueueBeforeTheChange(): Promise<void> {
  vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
  await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-7", eventKey: "e" });
  expect((await rowsFor("rev-7")).map((r) => r.recipientId).sort()).toEqual([COUNSELOR, GUARDIAN]);
  resetCanonicalRosterCache();
  fetches = 0;
}

describe("suppression path — the recompute decides on the send gate's roster, never on a read of its own", () => {
  it("family-svc answers the send gate and then nothing at all: the current guardian still holds an intent (deferred, not lost), no no_recipient audit, and the next pass sends them once", async () => {
    await enqueueBeforeTheChange();
    // fetch #1: the send gate — guardian-1 out, guardian-2 in.
    // fetch #2+: family-svc is gone (rolling restart).
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? json({ guardianIds: [GUARDIAN_NEW] }) : json({ error: "upstream restarting" }, 503);
    });
    const { channel, calls } = recordingChannel();
    const res = await deliverDueSafetyNotifications(db, { channel, concurrency: 1 });

    // guardian-1 suppressed on the definitive answer; the recompute enqueued
    // guardian-2 from that SAME answer (no fetch of its own); guardian-2's
    // own send gate then found family-svc unreadable and deferred — the row
    // exists, is queued, and the next pass decides it.
    expect(res).toMatchObject({ suppressed: 1, replacementsQueued: 1, authorityDeferred: 1, accepted: 1 });
    expect(calls).toEqual(["casey@test.local"]);
    const rows = await rowsFor("rev-7");
    expect(rows.find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed" });
    expect(rows.find((r) => r.recipientId === GUARDIAN_NEW)).toMatchObject({
      status: "queued",
      attempts: 0,
      lastError: "authority deferred: canonical_unavailable",
    });
    // Exactly two fetches: guardian-1's send gate and guardian-2's. The
    // recompute made none — it could not have failed.
    expect(fetches).toBe(2);
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
    const enqueued = await audits("safety_notification_enqueued");
    const replacement = enqueued.find((a) => details(a).replacing === rows.find((r) => r.recipientId === GUARDIAN)!.id);
    expect(replacement).toBeDefined();
    expect(details(replacement!)).toMatchObject({ guardianSource: "canonical", excluded: 1, queued: 1 });

    // family-svc is back: the deferred replacement sends once, under its first key.
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN_NEW] })));
    const later = await deliverDueSafetyNotifications(db, { channel, concurrency: 1, now: new Date(Date.now() + 60 * 60_000) });
    expect(later).toMatchObject({ accepted: 1, suppressed: 0, replacementsQueued: 0, authorityDeferred: 0 });
    expect(calls).toEqual(["casey@test.local", "greg@test.local"]);
    const sent = (await rowsFor("rev-7")).find((r) => r.recipientId === GUARDIAN_NEW)!;
    expect(sent).toMatchObject({ status: "accepted", sendEpoch: 1, providerIdempotencyKey: `sn:${sent.id}:1` });
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN_NEW, reviewId: "rev-7" }))?.learnerName).toBe("Liam Hill");
    expect(JSON.stringify([...enqueued, ...(await audits("safety_notification_suppressed"))])).not.toContain("self-harm");
  });

  it("with family-svc healthy the replacement is enqueued and sent in the same pass at the cost of exactly two fetches (send gate + replacement's send gate)", async () => {
    await enqueueBeforeTheChange();
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN_NEW] })));
    const { channel, calls } = recordingChannel();
    const res = await deliverDueSafetyNotifications(db, { channel, concurrency: 1 });
    expect(res).toMatchObject({ suppressed: 1, replacementsQueued: 1, authorityDeferred: 0, accepted: 2 });
    expect(calls.sort()).toEqual(["casey@test.local", "greg@test.local"]);
    expect(fetches).toBe(2);
    expect((await rowsFor("rev-7")).find((r) => r.recipientId === GUARDIAN_NEW)).toMatchObject({ status: "accepted", recipientRole: "guardian" });
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
  });
});

describe("reconciled-takeover path — recompute whenever the adult is not CONFIRMED authorized", () => {
  async function abandonAfterAcceptance(): Promise<string> {
    await enqueueBeforeTheChange();
    const row = (await rowsFor("rev-7")).find((r) => r.recipientId === GUARDIAN)!;
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "w-dead", leaseExpiresAt: new Date(Date.now() - 60_000), providerIdempotencyKey: `sn:${row.id}:1` })
      .where(eq(s.safetyNotifications.id, row.id));
    return row.id;
  }
  const adapter = (sends: string[]): SafetyChannelAdapter => ({
    send: async (m) => {
      sends.push(m.toContact);
      return { outcome: "accepted", providerMessageId: `pm-${sends.length}` };
    },
    lookup: async () => ({ found: true, providerMessageId: "pm-known" }),
  });

  it("transient re-check: the recompute fetches for itself, excludes nobody, leaves the accepted row alone (never revived) and enqueues + sends the current guardian", async () => {
    const abandonedId = await abandonAfterAcceptance();
    // fetch #1: the takeover's authority re-check — 503. fetch #2+: readable again, guardian-1 out, guardian-2 in.
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? json({ error: "upstream restarting" }, 503) : json({ guardianIds: [GUARDIAN_NEW] });
    });
    const sends: string[] = [];
    const res = await deliverDueSafetyNotifications(db, { channel: adapter(sends), workerId: "w-next", limit: 5, concurrency: 1 });
    expect(res).toMatchObject({ recovered: 1, reconciled: 1, replacementsQueued: 1, suppressed: 0, authorityDeferred: 0 });
    const rows = await rowsFor("rev-7");
    // The abandoned send is a fact, recorded from the lookup, untouched by the recompute (epoch 1, still accepted).
    expect(rows.find((r) => r.recipientId === GUARDIAN)).toMatchObject({ id: abandonedId, status: "accepted", providerMessageId: "pm-known", sendEpoch: 1 });
    expect(rows.find((r) => r.recipientId === GUARDIAN_NEW)).toMatchObject({ status: "accepted", recipientRole: "guardian" });
    // The counselor's own due row goes out in the same pass; guardian-1 gets no second send.
    expect(sends.sort()).toEqual(["casey@test.local", "greg@test.local"]);
    // takeover re-check (503), the recompute's own read, the counselor's row never fetches, the replacement's send gate.
    expect(fetches).toBe(3);
    const replacement = (await audits("safety_notification_enqueued")).find((a) => details(a).replacing === abandonedId);
    expect(replacement).toBeDefined();
    expect(details(replacement!)).toMatchObject({ guardianSource: "canonical", queued: 1 });
    expect(details(replacement!).excluded).toBeUndefined(); // nothing was decided about guardian-1: not excluded
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
  });

  it("transient re-check AND the recompute's own read failing: the fallback is audited as mirror_fallback (a trace, never a canonical claim) and the accepted row is still never revived", async () => {
    const abandonedId = await abandonAfterAcceptance();
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ error: "upstream restarting" }, 503)));
    const sends: string[] = [];
    const res = await deliverDueSafetyNotifications(db, { channel: adapter(sends), workerId: "w-next", limit: 5, concurrency: 1 });
    expect(res).toMatchObject({ recovered: 1, reconciled: 1, replacementsQueued: 0, suppressed: 0 });
    expect(sends).toEqual(["casey@test.local"]); // the counselor's own row; nobody else could be decided
    const rows = await rowsFor("rev-7");
    expect(rows.find((r) => r.recipientId === GUARDIAN)).toMatchObject({ id: abandonedId, status: "accepted", providerMessageId: "pm-known", sendEpoch: 1 });
    expect(rows.find((r) => r.recipientId === GUARDIAN_NEW)).toBeUndefined();
    // The mirror lists guardian-1 (accepted, left alone) and the counselor (their own row): a replay that changed nothing — said so.
    const replayed = (await audits("safety_notification_replayed")).find((a) => details(a).replacing === abandonedId);
    expect(replayed).toBeDefined();
    expect(details(replayed!)).toMatchObject({ guardianSource: "mirror_fallback", queued: 0, requeued: 0 });
    expect(fetches).toBe(2); // the re-check and the recompute's own read; nothing else was decided
  });

  it("definitive re-check: the recompute reuses the re-check's roster (no fetch of its own) and excludes the removed adult", async () => {
    const abandonedId = await abandonAfterAcceptance();
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN_NEW] })));
    const sends: string[] = [];
    const res = await deliverDueSafetyNotifications(db, { channel: adapter(sends), workerId: "w-next", limit: 5, concurrency: 1 });
    expect(res).toMatchObject({ recovered: 1, reconciled: 1, replacementsQueued: 1, suppressed: 0 });
    expect(sends.sort()).toEqual(["casey@test.local", "greg@test.local"]);
    expect(fetches).toBe(2); // the re-check and the replacement's send gate
    const replacement = (await audits("safety_notification_enqueued")).find((a) => details(a).replacing === abandonedId);
    expect(details(replacement!)).toMatchObject({ guardianSource: "canonical", excluded: 1, queued: 1 });
  });
});

describe("a definitive denial reached while the roster is unreadable is deferred as a whole, not split", () => {
  it("a revoked counselor with family-svc down: deferred (budget uncharged, no suppression written); once the roster reads, suppressed AND the recompute enqueues the guardian the mirror never saw", async () => {
    await enqueueBeforeTheChange();
    // The counselor's relationship is revoked (web-local, certain) …
    await db.insert(s.iepTeamMembers).values({ tenantId: T, profileId: liveProfileId, learnerId: LEARNER, personId: COUNSELOR, role: "counselor", active: false });
    // … while family-svc — where guardian-2 was just added — cannot be read.
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ error: "upstream restarting" }, 503)));
    const { channel, calls } = recordingChannel();
    const first = await deliverDueSafetyNotifications(db, { channel, concurrency: 1 });
    expect(first).toMatchObject({ authorityDeferred: 2, suppressed: 0, accepted: 0, replacementsQueued: 0 });
    expect(calls).toEqual([]);
    const afterFirst = await rowsFor("rev-7");
    expect(afterFirst.find((r) => r.recipientId === COUNSELOR)).toMatchObject({
      status: "queued",
      attempts: 0,
      suppressedReason: "",
      lastError: "authority deferred: canonical_unavailable",
    });
    expect(afterFirst.find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "queued", attempts: 0, lastError: "authority deferred: canonical_unavailable" });
    expect(await audits("safety_notification_suppressed")).toHaveLength(0);
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
    expect(afterFirst.find((r) => r.recipientId === GUARDIAN_NEW)).toBeUndefined(); // undecidable: not enqueued from the mirror, not lost either

    // family-svc is back: guardian-1 is still a guardian, guardian-2 joined.
    fetches = 0;
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN, GUARDIAN_NEW] })));
    const second = await deliverDueSafetyNotifications(db, { channel, concurrency: 1, now: new Date(Date.now() + 60 * 60_000) });
    expect(second).toMatchObject({ suppressed: 1, replacementsQueued: 1, accepted: 2, authorityDeferred: 0 });
    expect(calls.sort()).toEqual(["gaby@test.local", "greg@test.local"]);
    const rows = await rowsFor("rev-7");
    expect(rows.find((r) => r.recipientId === COUNSELOR)).toMatchObject({ status: "suppressed", suppressedReason: "assignment_revoked" });
    expect(rows.find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "accepted", sendEpoch: 1 });
    expect(rows.find((r) => r.recipientId === GUARDIAN_NEW)).toMatchObject({ status: "accepted", recipientRole: "guardian" });
    // guardian-1's gate, the counselor's gate (the roster is read because the
    // guardian question decides a revoked counselor's answer), guardian-2's
    // gate — the recompute reused the counselor's gate answer.
    expect(fetches).toBe(3);
    const replacement = (await audits("safety_notification_enqueued")).find((a) => details(a).replacing === rows.find((r) => r.recipientId === COUNSELOR)!.id);
    expect(details(replacement!)).toMatchObject({ guardianSource: "canonical", excluded: 1, queued: 1 });
  });

  it("self-contained topology (no family-svc): the web store is the roster, a revoked counselor is suppressed at once and the recompute costs no fetch", async () => {
    vi.unstubAllEnvs();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      throw new TypeError("must not be called");
    });
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-7", eventKey: "e" });
    await db.insert(s.iepTeamMembers).values({ tenantId: T, profileId: liveProfileId, learnerId: LEARNER, personId: COUNSELOR, role: "counselor", active: false });
    const { channel, calls } = recordingChannel();
    const res = await deliverDueSafetyNotifications(db, { channel, concurrency: 1 });
    expect(res).toMatchObject({ suppressed: 1, accepted: 1, authorityDeferred: 0, replacementsQueued: 0 });
    expect(calls).toEqual(["gaby@test.local"]);
    expect((await rowsFor("rev-7")).find((r) => r.recipientId === COUNSELOR)).toMatchObject({ status: "suppressed", suppressedReason: "assignment_revoked" });
    expect(fetches).toBe(0);
    expect(details((await audits("safety_notification_replayed"))[0])).toMatchObject({ guardianSource: "mirror", excluded: 1 });
  });
});

describe("unit contract", () => {
  it("resolveSafetyAuthority returns the roster it decided on; an authorized counselor (decided web-locally) carries none", async () => {
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN_NEW] })));
    const removed = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian", fresh: true });
    expect(removed).toEqual({ authorized: false, role: null, reason: "guardian_removed", roster: { source: "canonical", guardianIds: [GUARDIAN_NEW] } });
    const current = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN_NEW, expectedRole: "guardian", fresh: true });
    expect(current).toEqual({ authorized: true, role: "guardian", reason: "guardian_current", roster: { source: "canonical", guardianIds: [GUARDIAN_NEW] } });
    expect(fetches).toBe(2);
    const counselor = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: COUNSELOR, expectedRole: "counselor", fresh: true });
    expect(counselor).toEqual({ authorized: true, role: "counselor", reason: "counselor_active_service" });
    expect(fetches).toBe(2); // no roster read for a counselor decided web-locally
  });

  it("listCurrentResponsibleAdults / enqueueSafetyIntents with a guardianRoster make no fetch, report the source as canonical, and still add the live counselors", async () => {
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      throw new TypeError("must not be called");
    });
    const listed = await listCurrentResponsibleAdults(db, T, LEARNER, { guardianRoster: [GUARDIAN_NEW, GUARDIAN_NEW, ""] });
    expect(listed.guardianSource).toBe("canonical");
    expect(listed.recipients).toEqual([
      { id: GUARDIAN_NEW, role: "guardian" },
      { id: COUNSELOR, role: "counselor" },
    ]);
    const rows = await enqueueSafetyIntents(db, {
      tenantId: T,
      learnerId: LEARNER,
      reason: SECRET_REASON,
      reviewId: "rev-7",
      actorId: "safety-delivery",
      guardianRoster: [GUARDIAN_NEW],
      excludeRecipientIds: [GUARDIAN],
    });
    expect(rows.map((r) => r.recipientId).sort()).toEqual([COUNSELOR, GUARDIAN_NEW]);
    expect(fetches).toBe(0);
    expect(details((await audits("safety_notification_enqueued"))[0])).toMatchObject({ guardianSource: "canonical", queued: 2, excluded: 1 });
    expect(JSON.stringify(await audits("safety_notification_enqueued"))).not.toContain("guardian-2"); // counts and codes only, never ids
  });
});
