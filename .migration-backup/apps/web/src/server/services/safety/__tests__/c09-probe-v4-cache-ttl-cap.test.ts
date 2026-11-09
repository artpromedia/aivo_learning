/**
 * C09 verify round 4 — probe: no environment value may widen the window in
 * which a removed guardian can still open the notice or acknowledge it.
 *
 * The probe was written against the (then) roster cache, whose TTL came from
 * SAFETY_ROSTER_CACHE_MS with no ceiling: one environment value (a day, a
 * week) kept a removed guardian's notice page and acknowledge open for that
 * long on every pod. Fix round 5 clamped it to 30 s; P08 removed the cache
 * (authority.ts, NO PROCESS CACHE), so the window is now zero whatever the
 * environment says.
 *
 * Invariant asserted (behaviourally, on the real notice load and acknowledge):
 * with SAFETY_ROSTER_CACHE_MS set to a day, a week or the largest integer, a
 * revocation recorded in family-svc is honoured by the very next notice load
 * and acknowledge, and nothing is mutated.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { acknowledgeSafetyNoticeForRecipient } from "../delivery";
import { loadSafetyNotice } from "../../../../app/safety/notice/[reviewId]/load";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
let db: Db;
let current: string[];

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values({ id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" });
  await db.insert(s.guardrailReviews).values({ id: "rev-ttl", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: "x" });
  current = [GUARDIAN];
  vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
  vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ guardianIds: current }), { status: 200, headers: { "content-type": "application/json" } }));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("no SAFETY_ROSTER_CACHE_MS can keep a removed guardian's notice or acknowledge open", () => {
  it.each([String(86_400_000), String(7 * 86_400_000), String(Number.MAX_SAFE_INTEGER)])("SAFETY_ROSTER_CACHE_MS=%s", async (huge) => {
    vi.stubEnv("SAFETY_ROSTER_CACHE_MS", huge);
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: "x", reviewId: "rev-ttl", eventKey: "e" });
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-ttl" }))?.learnerName).toBe("Liam Hill");

    current = []; // revoked in family-svc
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-ttl" })).toBeNull();
    const ack = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId: "rev-ttl", recipientId: GUARDIAN });
    expect(ack).toMatchObject({ rows: [], changed: 0, acknowledgedAt: null });
    const [row] = await db
      .select()
      .from(s.safetyNotifications)
      .where(and(eq(s.safetyNotifications.reviewId, "rev-ttl"), eq(s.safetyNotifications.recipientId, GUARDIAN)));
    expect(row).toMatchObject({ status: "queued", acknowledgedAt: null, version: 0 });
  });
});
