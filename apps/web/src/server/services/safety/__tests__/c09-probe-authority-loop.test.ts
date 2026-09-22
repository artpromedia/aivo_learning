/**
 * C09 verifier probes (round 1) — refutation attempts against the fix-round-1
 * authority + takeover logic. A failure here is a defect in
 * services/safety/{authority,delivery}.ts, not in the test.
 *
 *  1. resolveSafetyAuthority and listCurrentResponsibleAdults must AGREE about
 *     an adult, or the drainer loops: suppress (resolve says "no") → recompute
 *     recipients (list says "yes") → requeue as a new send epoch → next pass
 *     suppress again … forever, every scheduler tick, with an audit row and a
 *     version/epoch bump each time. The disagreement exists when the canonical
 *     roster is UNAVAILABLE and the mirrored guardian also holds a non-live
 *     counselor line: resolve answers the non-transient `assignment_archived`
 *     (or `assignment_revoked`) instead of the transient `canonical_unavailable`,
 *     while list falls back to the mirror and keeps them as a guardian.
 *  2. A takeover of a row whose attempt budget is exhausted must still ask the
 *     provider's `lookup` before writing `failed`: the abandoned attempt may
 *     have been an unrecorded ACCEPTANCE, and "failed" then invites a replay
 *     under a NEW idempotency key — a second real message to the adult.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { listCurrentResponsibleAdults, resolveSafetyAuthority } from "../authority";
import { MAX_SAFETY_ATTEMPTS, deliverDueSafetyNotifications, type SafetyChannelAdapter, type SafetyChannelMessage } from "../delivery";

const LEARNER = "liam";
const GUARDIAN = "guardian-1"; // in the mirror; also a former provider on an ARCHIVED plan
const COUNSELOR = "counselor-1";

let db: Db;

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
  await db.insert(s.iepServices).values({ tenantId: T, profileId: live.id, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function recordingAdapter(withLookup: boolean): { adapter: SafetyChannelAdapter; calls: SafetyChannelMessage[]; byKey: Map<string, string> } {
  const calls: SafetyChannelMessage[] = [];
  const byKey = new Map<string, string>();
  const adapter: SafetyChannelAdapter = {
    send: async (msg) => {
      calls.push(msg);
      const id = byKey.get(msg.idempotencyKey) ?? `pm-${byKey.size + 1}`;
      byKey.set(msg.idempotencyKey, id);
      return { outcome: "accepted", providerMessageId: id };
    },
    ...(withLookup ? { lookup: async (key: string) => (byKey.has(key) ? { found: true as const, providerMessageId: byKey.get(key)! } : { found: false as const }) } : {}),
  };
  return { adapter, calls, byKey };
}

describe("probe 1 — resolve and list must agree while the canonical roster is unavailable", () => {
  beforeEach(async () => {
    // The guardian was once a provider on a plan that is now archived.
    const [archived] = await db
      .insert(s.iepProfiles)
      .values({ tenantId: T, learnerId: LEARNER, status: "archived", lifecycleState: "archived", reviewDate: new Date() })
      .returning();
    await db.insert(s.iepServices).values({ tenantId: T, profileId: archived.id, name: "Counseling", providerId: GUARDIAN, providerName: "Gaby (then staff)" });
    vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
    vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
    vi.stubGlobal("fetch", async () => json({ error: "upstream down" }, 503));
  });

  it("the answer for a mirrored guardian is TRANSIENT (canonical_unavailable), whatever stale counselor lines they also hold", async () => {
    const list = await listCurrentResponsibleAdults(db, T, LEARNER);
    expect(list.guardianSource).toBe("mirror_fallback");
    expect(list.recipients.map((r) => r.id)).toContain(GUARDIAN); // list keeps them (mirror fallback)
    const answer = await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" });
    expect(answer.authorized).toBe(false);
    // Contract: an unreadable roster is "unknown", never a definitive no.
    expect(answer, "resolve and list disagree: list keeps the guardian, resolve refuses them with a NON-transient reason").toMatchObject({
      reason: "canonical_unavailable",
      transient: true,
    });
  });

  it("the drainer defers instead of entering a suppress → requeue → suppress loop across passes", async () => {
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-loop", eventKey: "e" });
    const { adapter, calls } = recordingAdapter(false);
    const t0 = Date.now();
    const first = await deliverDueSafetyNotifications(db, { channel: adapter, now: new Date(t0) });
    const second = await deliverDueSafetyNotifications(db, { channel: adapter, now: new Date(t0 + 60 * 60_000) });
    const third = await deliverDueSafetyNotifications(db, { channel: adapter, now: new Date(t0 + 2 * 60 * 60_000) });
    // The counselor (web-local authority) was sent exactly once; the guardian never.
    expect(calls.map((c) => c.toContact)).toEqual(["casey@test.local"]);
    const g = (await rowsFor("rev-loop")).find((r) => r.recipientId === GUARDIAN)!;
    expect(g.status).toBe("queued");
    expect(first.suppressed + second.suppressed + third.suppressed, "each pass suppressed the same guardian again").toBe(0);
    expect(first.authorityDeferred + second.authorityDeferred + third.authorityDeferred).toBe(3);
    expect(g.sendEpoch, "every pass re-queued the row as a NEW logical send (epoch bump)").toBe(1);
    expect(await audits("safety_notification_suppressed")).toHaveLength(0);
    expect(await audits("safety_notification_requeued")).toHaveLength(0);
  });
});

describe("probe 2 — a takeover past the attempt budget still reconciles before writing failed", () => {
  it("an unrecorded acceptance on the last attempt is recorded via lookup, not relabelled failed (which a replay would then re-send under a new key)", async () => {
    await db.update(s.learners).set({ guardianIds: [] }).where(eq(s.learners.id, LEARNER)); // one row: the counselor
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-budget", eventKey: "e" });
    const [row] = await rowsFor("rev-budget");
    const key = `sn:${row.id}:1`;
    const { adapter, calls, byKey } = recordingAdapter(true);
    byKey.set(key, "pm-provider-has-it"); // the provider accepted the last attempt; the DB write was lost
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "w-dead", leaseExpiresAt: new Date(Date.now() - 60_000), attempts: MAX_SAFETY_ATTEMPTS - 1, providerIdempotencyKey: key })
      .where(eq(s.safetyNotifications.id, row.id));

    const res = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5 });
    expect(res.recovered).toBe(1);
    const after = (await rowsFor("rev-budget"))[0];
    expect(calls.filter((c) => c.idempotencyKey === key)).toHaveLength(0); // no second send
    expect(after.providerMessageId, "the provider has this message; the row must carry that fact").toBe("pm-provider-has-it");
    expect(after.status).toBe("accepted");
    expect(res.reconciled).toBe(1);
    // A replay must now be a no-op, not a new logical send.
    const replay = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-budget", eventKey: "e" });
    expect(replay).toHaveLength(0);
  });
});
