/**
 * C09 verify round 5 — probe: the recipient recompute that follows a
 * suppression must decide on a CURRENT roster, not on the roster cache.
 *
 * fix-4 (authority.ts, ROSTER CACHE) relies on "the send gate never reads
 * the cache … and that answer refreshes the cache, so the recipient
 * recompute that follows a suppression sees the same fresh roster".
 * fix-5 then made the cache NEWER-WINS by fetch START (so a slow page fetch
 * begun before a custody change cannot overwrite the send gate's answer).
 * Both are per-pod, client-side orderings. family-svc does not serve two
 * concurrent requests in the order they were STARTED: a notice-page fetch
 * started a few ms AFTER the drainer's fresh send-gate fetch can be read by
 * family-svc BEFORE the custody change, and the send-gate fetch AFTER it.
 * Under newer-wins the page's (older-in-fact) roster then holds the cache,
 * the send gate's fresh answer is refused, and `recomputeRecipients` —
 * which reads the cache through listCurrentResponsibleAdults — sees only the
 * guardian it has just suppressed, excludes them, and enqueues NOBODY: the
 * current guardian never receives the notice for that review, the pass
 * reports `replacementsQueued 0`, and the only trace is a
 * `safety_notification_no_recipient` audit row. Nothing later re-runs the
 * recompute (only an operator replay or a new crisis event would).
 *
 * (P08: the roster cache is gone altogether — authority.ts, NO PROCESS
 * CACHE — so there is nothing a page load can leave behind; the probe stays
 * as the regression for the recompute's roster.)
 *
 * Invariant asserted: whatever a concurrent page load cached, after the
 * suppression the current guardian is enqueued and sent exactly once in
 * that pass ("authorized replacement receives one notice"). FAILS on the
 * current source: `replacementsQueued 0`, no send to the replacement,
 * `safety_notification_no_recipient` written for an open crisis review.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { deliverDueSafetyNotifications } from "../delivery";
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
  await db.insert(s.guardrailReviews).values({ id: "rev-reorder", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON });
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

describe("post-suppression recompute vs the roster cache — family-svc serves concurrent requests in its own order", () => {
  it("a page fetch started AFTER the send-gate fetch but served BEFORE the custody change must not cost the current guardian their notice", async () => {
    // Enqueued while guardian-1 was still a guardian.
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-reorder", eventKey: "e" });
    expect((await rowsFor("rev-reorder")).map((r) => r.recipientId)).toEqual([GUARDIAN]);
    fetches = 0;

    // fetch #1: the drainer's FRESH send-gate fetch (started first, served last).
    // fetch #2: a notice-page fetch by guardian-1 (started second, served first,
    //           with the roster as it stood before the custody change).
    // fetch #3+: anything later sees the change (guardian-1 out, guardian-2 in).
    const sendGate = gate();
    const page = gate();
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      if (fetches === 1) return sendGate.promise;
      if (fetches === 2) return page.promise;
      return json({ guardianIds: [GUARDIAN_NEW] });
    });

    const calls: string[] = [];
    const drain = deliverDueSafetyNotifications(db, {
      channel: async (m) => {
        calls.push(m.toContact);
        return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
      },
      concurrency: 1,
    });
    await sleep(20);
    expect(fetches).toBe(1); // the send gate is waiting on family-svc

    const pageLoad = loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-reorder" });
    await sleep(20);
    expect(fetches).toBe(2); // the page fetched for itself (a fresh fetch is never joined)

    // family-svc reads the page's request BEFORE the custody change …
    page.release(json({ guardianIds: [GUARDIAN] }));
    await pageLoad; // rendered for guardian-1 — in-window, the disclosed bound
    // … and the send gate's request AFTER it.
    sendGate.release(json({ guardianIds: [GUARDIAN_NEW] }));
    const res = await drain;

    // The removed guardian is suppressed — correct, and audited by reason.
    expect(res.suppressed).toBe(1);
    expect((await rowsFor("rev-reorder")).find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed" });

    // The CURRENT guardian must have been enqueued by the recompute and sent in the same pass.
    expect(res.replacementsQueued, "the recompute after the suppression must see the current roster, not a page's cached one").toBe(1);
    expect(calls).toEqual(["greg@test.local"]);
    const replacement = (await rowsFor("rev-reorder")).find((r) => r.recipientId === GUARDIAN_NEW);
    expect(replacement).toMatchObject({ status: "accepted", recipientRole: "guardian" });
    // No "no recipient" for an open crisis review that has a current guardian.
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
    expect(JSON.stringify(await audits("safety_notification_suppressed"))).not.toContain("self-harm");
  });
});
