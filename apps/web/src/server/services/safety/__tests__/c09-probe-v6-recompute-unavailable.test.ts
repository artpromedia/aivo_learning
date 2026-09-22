/**
 * C09 verify round 6 — probe: the recipient recompute now fetches the roster
 * for itself (fix-6, verify-5 F-7). That second network call has its own
 * failure mode the cached read never had: family-svc answered the send gate
 * and then, milliseconds later, does not answer the recompute (rolling
 * restart, 5xx, the 5 s timeout under incident load).
 *
 * Two paths, one question — is the current guardian still enqueued, or is
 * the decision at least left retriable?
 *
 *   1. SUPPRESSION path: the send gate's fresh answer removes guardian-1 and
 *      the row is written `suppressed`; the recompute's own fetch then fails.
 *      `listCurrentResponsibleAdults` falls back to the web mirror
 *      (`learners.guardianIds`), which is populated only by a guardian's OWN
 *      sign-in (services/family/guardian-scope-sync.ts, additive, actor-
 *      scoped) — a guardian just added in family-svc who has not signed in
 *      is not there. So the recompute sees [guardian-1] − excluded
 *      [guardian-1] = nobody, writes `safety_notification_no_recipient` and
 *      returns. The suppression is already committed, nothing re-runs the
 *      recompute, and the review's only remaining row counts as resolved.
 *   2. RECONCILED-TAKEOVER path: the lookup finds the abandoned send (a
 *      fact); the authority re-check answers `canonical_unavailable`
 *      (transient) and delivery.ts skips the recompute entirely — with no
 *      audit, no deferral and no later retry, because the row is now
 *      `accepted`. A recompute of its own (which would have succeeded — the
 *      next fetch answers) is never attempted.
 *
 * Invariant asserted: after the pass the current guardian holds an intent,
 * or (path 1) the decision was deferred rather than suppressed. Expected to
 * FAIL on the round-6 source.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { resetCanonicalRosterCache } from "../authority";
import { deliverDueSafetyNotifications, type SafetyChannelAdapter } from "../delivery";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
const GUARDIAN_NEW = "guardian-2";
const SECRET_REASON = "mentions self-harm in the essay";

let db: Db;
let fetches: number;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));

beforeEach(async () => {
  db = await createTestDb();
  // The web mirror knows guardian-1 only: guardian-2 was added in family-svc
  // and has never signed in (guardian-scope-sync is actor-scoped, additive).
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: GUARDIAN_NEW, tenantId: T, name: "Greg Guardian", role: "guardian", email: "greg@test.local" },
  ]);
  await db.insert(s.guardrailReviews).values({ id: "rev-v6", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON });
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

describe("the recompute's own roster fetch fails right after the send gate's succeeded", () => {
  it("suppression path: guardian-1 is suppressed on a definitive answer, then the recompute cannot read the roster — the current guardian must still hold an intent, or the row must not have been suppressed yet", async () => {
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-v6", eventKey: "e" });
    expect((await rowsFor("rev-v6")).map((r) => r.recipientId)).toEqual([GUARDIAN]);
    resetCanonicalRosterCache();
    fetches = 0;

    // fetch #1: the send gate — family-svc answers: guardian-1 out, guardian-2 in.
    // fetch #2: the recompute — family-svc does not answer (503).
    // fetch #3+: anything later answers the current roster again.
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      if (fetches === 2) return json({ error: "upstream restarting" }, 503);
      return json({ guardianIds: [GUARDIAN_NEW] });
    });

    const calls: string[] = [];
    const res = await deliverDueSafetyNotifications(db, {
      channel: async (m) => {
        calls.push(m.toContact);
        return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
      },
      concurrency: 1,
    });

    const rows = await rowsFor("rev-v6");
    const removed = rows.find((r) => r.recipientId === GUARDIAN);
    const current = rows.find((r) => r.recipientId === GUARDIAN_NEW);
    // Nothing went to the removed guardian.
    expect(calls).not.toContain("gaby@test.local");
    // Either the replacement got their intent (and, the roster answering
    // again, their send), or the decision was left for a pass that can read
    // the roster (deferred, not suppressed). Neither: guardian-1 is
    // `suppressed`, guardian-2 has no row, and a `no_recipient` audit is the
    // only trace of an open crisis review that has a current guardian.
    expect(
      current !== undefined || removed?.status !== "suppressed",
      `replacement lost: removed=${removed?.status} current=${current?.status ?? "none"} result=${JSON.stringify(res)}`,
    ).toBe(true);
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
  });

  it("reconciled-takeover path: the lookup finds the abandoned send, the authority re-check is transient — the recompute is skipped for good, with no trace and no retry", async () => {
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-v6", eventKey: "e" });
    const [row] = await rowsFor("rev-v6");
    const key = `sn:${row.id}:1`;
    await db
      .update(s.safetyNotifications)
      .set({ status: "claimed", leaseOwner: "w-dead", leaseExpiresAt: new Date(Date.now() - 60_000), providerIdempotencyKey: key })
      .where(eq(s.safetyNotifications.id, row.id));
    resetCanonicalRosterCache();
    fetches = 0;

    // fetch #1: the takeover's authority re-check — 503 (transient).
    // fetch #2+: the roster is readable again: guardian-1 out, guardian-2 in.
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      if (fetches === 1) return json({ error: "upstream restarting" }, 503);
      return json({ guardianIds: [GUARDIAN_NEW] });
    });

    const sends: string[] = [];
    const adapter: SafetyChannelAdapter = {
      send: async (m) => {
        sends.push(m.toContact);
        return { outcome: "accepted", providerMessageId: `pm-${sends.length}` };
      },
      lookup: async () => ({ found: true, providerMessageId: "pm-known" }),
    };
    const res = await deliverDueSafetyNotifications(db, { channel: adapter, workerId: "w-next", limit: 5, concurrency: 1 });

    // The abandoned send is a fact, recorded from the lookup (correct).
    expect(res).toMatchObject({ recovered: 1, reconciled: 1 });
    const rows = await rowsFor("rev-v6");
    expect(rows.find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "accepted", providerMessageId: "pm-known" });

    // The adult that message went to is no longer a guardian; the current
    // guardian must be enqueued (a recompute of its own would have read the
    // roster — fetch #2 answers). Nothing: `replacementsQueued 0`, one
    // fetch, no row for guardian-2, and no audit says the recompute was
    // skipped. The row is `accepted`, so no later pass revisits it.
    const current = rows.find((r) => r.recipientId === GUARDIAN_NEW);
    expect(
      current !== undefined,
      `replacement never enqueued after a transient authority answer: fetches=${fetches} result=${JSON.stringify(res)}`,
    ).toBe(true);
    expect(res.replacementsQueued).toBe(1);
    expect(sends).toEqual(["greg@test.local"]);
  });
});
