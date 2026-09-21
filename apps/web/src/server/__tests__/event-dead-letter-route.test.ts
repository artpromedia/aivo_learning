/**
 * C10 — the operator replay CALLER, mounted: /api/admin/events/dead-letters (GET) and
 * /api/admin/events/dead-letters/[id]/replay (POST), driven as real Next route handlers against
 * an isolated PGlite store with sealed session cookies (same harness as account-deletion-route).
 *
 * Proves the caller contract, not just the helper: admin-only, tenant-scoped lookup, an explicit
 * consumerId is REQUIRED, a mismatched consumer is refused, a failed handler answers 409 with the
 * reason and leaves the row pending, and — end to end through the REAL safety notifier — a
 * replayed crisis event records the delivery intent for the exact learner.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { and, eq, sql } from "drizzle-orm";

let currentCookie: string | undefined; // aivo_session
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

type Body = { status: string; data?: Record<string, unknown> | null; error?: { code: string; message: string } };
const json = (res: Response) => res.json() as Promise<Body>;
const listReq = (qs = "") => new Request(`http://localhost/api/admin/events/dead-letters${qs}`);
const replayReq = (id: string, body?: unknown) =>
  new Request(`http://localhost/api/admin/events/dead-letters/${id}/replay`, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

let T: string;
let db: import("../db/client").Db;
let s: typeof import("../db/schema");
let sealFor: (userId: string, role: string, tenantId?: string) => Promise<string>;

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c10-dlq-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  db = await getDb(); // migrate + demo seed + bootstrapSubscribers (the REAL consumers, incl. safety-notifier)
  s = await import("../db/schema");
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  sealFor = (userId, role, tenantId = T) => sealSession({ userId, role: role as never, tenantId });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
}, 120_000);

describe("/api/admin/events/dead-letters", () => {
  it("401 unauthenticated, 403 for a non-admin role, on both list and replay", async () => {
    const { GET } = await import("../../app/api/admin/events/dead-letters/route");
    const { POST } = await import("../../app/api/admin/events/dead-letters/[id]/replay/route");
    currentCookie = undefined;
    expect((await GET(listReq())).status).toBe(401);
    expect((await POST(replayReq("x", { consumerId: "c" }), params("x"))).status).toBe(401);
    currentCookie = await sealFor("ppl-teacher", "teacher");
    const list = await GET(listReq());
    expect(list.status).toBe(403);
    expect((await json(list)).error?.code).toBe("FORBIDDEN");
    const replay = await POST(replayReq("x", { consumerId: "c" }), params("x"));
    expect(replay.status).toBe(403);
  });

  it("admin lifecycle: a dead letter is listed with its envelope identity; replay requires consumerId, refuses a mismatch, reports a failed handler honestly (409, row pending, no offset), then succeeds", async () => {
    const { subscribeDurable } = await import("../events/durable");
    const { dispatchLocal } = await import("../events/bus");
    const { EVENTS } = await import("../events/types");
    const { GET } = await import("../../app/api/admin/events/dead-letters/route");
    const { POST } = await import("../../app/api/admin/events/dead-letters/[id]/replay/route");

    let fail = true;
    const seen: string[] = [];
    subscribeDurable(EVENTS.PROBE_RECORDED, "c10-route-consumer", async (_db, e) => {
      seen.push(e.subjectId);
      if (fail) throw new Error("downstream unavailable");
    }, { maxAttempts: 1, baseDelayMs: 0 });
    await dispatchLocal(db, {
      id: "evt-route-1", type: EVENTS.PROBE_RECORDED, tenantId: T, subjectId: "liam", source: "test",
      payload: { learnerId: "liam" }, occurredAt: new Date("2026-09-04T09:00:00.000Z"),
    });

    currentCookie = await sealFor("ppl-okafor", "district_admin");
    const listed = await json(await GET(listReq("?consumerId=c10-route-consumer")));
    expect(listed.status).toBe("success");
    const items = listed.data?.items as Array<Record<string, unknown>>;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ consumerId: "c10-route-consumer", eventId: "evt-route-1", subjectId: "liam", source: "test", occurredAt: "2026-09-04T09:00:00.000Z", envelopeComplete: true, status: "pending" });
    expect(listed.data?.registeredConsumers).toContain("c10-route-consumer");
    expect(listed.data?.registeredConsumers).toContain("safety-notifier");
    const id = items[0].id as string;

    // consumerId is REQUIRED — an id alone authorizes nothing.
    const noConsumer = await POST(replayReq(id, {}), params(id));
    expect(noConsumer.status).toBe(400);
    expect(seen).toEqual(["liam"]);
    // A different consumer is refused.
    const mismatch = await POST(replayReq(id, { consumerId: "safety-notifier" }), params(id));
    expect(mismatch.status).toBe(409);
    expect((await json(mismatch)).error?.code).toBe("CONSUMER_MISMATCH");
    expect(seen).toEqual(["liam"]);

    // Handler still failing → 409 REPLAY_FAILED with the explicit reason; row pending; no offset.
    const failed = await POST(replayReq(id, { consumerId: "c10-route-consumer" }), params(id));
    expect(failed.status).toBe(409);
    const failedBody = await json(failed);
    expect(failedBody.error?.code).toBe("REPLAY_FAILED");
    expect(failedBody.data).toMatchObject({ ok: false, reason: "handler_failed", subjectId: "liam" });
    expect(seen).toEqual(["liam", "liam"]);
    const [pending] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, id));
    expect(pending.status).toBe("pending");
    expect(pending.attempts).toBe(2);
    expect(await db.select().from(s.eventConsumerOffsets).where(and(eq(s.eventConsumerOffsets.consumerId, "c10-route-consumer"), eq(s.eventConsumerOffsets.eventId, "evt-route-1")))).toHaveLength(0);

    // Recovered → 200 with the explicit success and the exact subject.
    fail = false;
    const okRes = await POST(replayReq(id, { consumerId: "c10-route-consumer" }), params(id));
    expect(okRes.status).toBe(200);
    expect((await json(okRes)).data).toMatchObject({ ok: true, outcome: "processed", subjectId: "liam", eventId: "evt-route-1" });
    expect(seen).toEqual(["liam", "liam", "liam"]);
    const [resolved] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, id));
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolution).toBe("replayed");
    expect(await db.select().from(s.eventConsumerOffsets).where(and(eq(s.eventConsumerOffsets.consumerId, "c10-route-consumer"), eq(s.eventConsumerOffsets.eventId, "evt-route-1")))).toHaveLength(1);
    // Replaying a resolved row is refused explicitly.
    const again = await POST(replayReq(id, { consumerId: "c10-route-consumer" }), params(id));
    expect(again.status).toBe(409);
    expect((await json(again)).data).toMatchObject({ ok: false, reason: "already_resolved" });
    // Audited both ways.
    const audits = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.resource, `admin/events/dead-letters/${id}`)));
    expect(audits.map((a) => a.action).sort()).toEqual(["replay_event_dead_letter", "replay_event_dead_letter_failed", "replay_event_dead_letter_failed", "replay_event_dead_letter_failed"].sort());
  });

  it("tenant scoping: another tenant's dead letter is invisible to the list and NOT FOUND to replay", async () => {
    const { GET } = await import("../../app/api/admin/events/dead-letters/route");
    const { POST } = await import("../../app/api/admin/events/dead-letters/[id]/replay/route");
    const [foreign] = await db
      .insert(s.eventDeadLetters)
      .values({ tenantId: "tenant-other", consumerId: "c10-route-consumer", eventId: "evt-foreign", eventType: "probe.recorded", payload: {}, status: "pending", subjectId: "other-learner", source: "s", occurredAt: new Date(), envelope: {} })
      .returning();
    currentCookie = await sealFor("ppl-okafor", "district_admin");
    const listed = await json(await GET(listReq("?consumerId=c10-route-consumer&status=pending")));
    expect((listed.data?.items as unknown[]).map((i) => (i as { id: string }).id)).not.toContain(foreign.id);
    const res = await POST(replayReq(foreign.id, { consumerId: "c10-route-consumer" }), params(foreign.id));
    expect(res.status).toBe(404);
    const [same] = await db.select().from(s.eventDeadLetters).where(eq(s.eventDeadLetters.id, foreign.id));
    expect(same.status).toBe("pending");
  });

  it("END TO END through the REAL safety notifier: a crisis event dead-lettered during a store outage is replayed by an operator and records the delivery intent for the EXACT learner", async () => {
    const { dispatchLocal } = await import("../events/bus");
    const { EVENTS } = await import("../events/types");
    const { GET } = await import("../../app/api/admin/events/dead-letters/route");
    const { POST } = await import("../../app/api/admin/events/dead-letters/[id]/replay/route");

    const [learner] = await db
      .insert(s.learners)
      .values({ tenantId: T, firstName: "Noor", lastName: "Haddad", guardianIds: ["guardian-noor"] })
      .returning();

    // The notifier's store is down when the crisis arrives → the REAL consumer dead-letters.
    await db.execute(sql`ALTER TABLE safety_notifications RENAME TO safety_notifications_outage`);
    const crisis = {
      id: "crisis-noor-1", type: EVENTS.SAFETY_CRISIS_DETECTED, tenantId: T, subjectId: learner.id, source: "guardrails",
      payload: { reason: "crisis language detected", reviewId: "rev-noor" }, occurredAt: new Date("2026-09-05T07:30:00.000Z"),
    };
    const outcome = await dispatchLocal(db, crisis);
    expect(outcome.failures).toEqual([]); // parked in the DLQ, not swallowed, not retryable on the wire
    await db.execute(sql`ALTER TABLE safety_notifications_outage RENAME TO safety_notifications`);

    currentCookie = await sealFor("ppl-okafor", "district_admin");
    const listed = await json(await GET(listReq("?consumerId=safety-notifier&status=pending")));
    const items = listed.data?.items as Array<Record<string, unknown>>;
    const dl = items.find((i) => i.eventId === "crisis-noor-1");
    expect(dl).toBeTruthy();
    expect(dl).toMatchObject({ subjectId: learner.id, source: "guardrails", occurredAt: "2026-09-05T07:30:00.000Z", envelopeComplete: true });
    expect(await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.learnerId, learner.id))).toHaveLength(0);

    const res = await POST(replayReq(dl!.id as string, { consumerId: "safety-notifier" }), params(dl!.id as string));
    expect(res.status).toBe(200);
    expect((await json(res)).data).toMatchObject({ ok: true, outcome: "processed", subjectId: learner.id, consumerId: "safety-notifier" });

    const intents = await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.learnerId, learner.id));
    expect(intents).toHaveLength(1); // the guardian's intent, for THIS learner
    expect(intents[0]).toMatchObject({ tenantId: T, learnerId: learner.id, recipientId: "guardian-noor", reviewId: "rev-noor", status: "queued" });
    expect(await db.select().from(s.eventConsumerOffsets).where(and(eq(s.eventConsumerOffsets.consumerId, "safety-notifier"), eq(s.eventConsumerOffsets.eventId, "crisis-noor-1")))).toHaveLength(1);
    // A redelivery of the same crisis after the replay never double-notifies.
    await dispatchLocal(db, crisis);
    expect(await db.select().from(s.safetyNotifications).where(eq(s.safetyNotifications.learnerId, learner.id))).toHaveLength(1);
  });
});
