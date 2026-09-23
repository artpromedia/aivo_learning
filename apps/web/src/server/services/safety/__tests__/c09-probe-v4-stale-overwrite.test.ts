/**
 * C09 verify round 4 — probe: the roster cache must never let an OLDER
 * roster overwrite a NEWER one.
 *
 * fix-4 (authority.ts, ROSTER CACHE) states two things the notice page
 * relies on: a revocation is honoured "within the cache window (≤ 5 s by
 * default)", and "the SEND gate never reads the cache … and that answer
 * refreshes the cache, so the recipient recompute that follows a suppression
 * sees the same fresh roster" — c09-fix4-roster-cache.test.ts then asserts
 * "the page now sees the fresh roster with no waiting".
 *
 * `rememberRoster` is called when a fetch COMPLETES, whatever the order the
 * fetches STARTED in. So: a notice-page load starts a (non-fresh) roster
 * fetch that is slow; the custody change lands in family-svc; the drainer's
 * fresh fetch completes first with the NEW roster, suppresses the removed
 * guardian and refreshes the cache; then the slow page fetch completes with
 * the OLD roster and overwrites the cache with it for a full window. From
 * then on, for up to SAFETY_ROSTER_CACHE_MS, the removed guardian's notice
 * page shows the learner's name and review again although the drainer has
 * already recorded `suppressed: guardian_removed` for them — and the window
 * is not "≤ 5 s after the revocation" but "≤ 5 s after a fetch that started
 * before the revocation completed", i.e. up to CANONICAL_ROSTER_TIMEOUT_MS
 * older.
 *
 * Invariant asserted: once the send gate has fetched a roster fresh, no
 * roster fetched EARLIER may replace it in the cache — the page after the
 * suppression is neutral for the removed guardian, and the denial is
 * audited. FAILS on the current source.
 *
 * P08: the roster cache is gone (authority.ts, NO PROCESS CACHE) — every
 * notice load and acknowledge decides on a roster requested for it — so the
 * invariant now holds by construction. The probe stays as the regression.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { acknowledgeSafetyNoticeForRecipient, deliverDueSafetyNotifications } from "../delivery";
import { loadSafetyNotice } from "../../../../app/safety/notice/[reviewId]/load";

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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: GUARDIAN_NEW, tenantId: T, name: "Greg Guardian", role: "guardian", email: "greg@test.local" },
  ]);
  await db.insert(s.guardrailReviews).values({ id: "rev-stale", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON });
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

describe("roster cache ordering — an older roster must not overwrite a newer one", () => {
  it("a slow page fetch that started before the custody change cannot re-authorize the guardian the send gate has just suppressed", async () => {
    // Enqueued while the old roster stood.
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-stale", eventKey: "e" });
    fetches = 0;

    // The FIRST roster fetch (the notice page's, non-fresh) is slow: family-svc
    // answers it only when released — with the roster as it was when the
    // request was made (guardian-1 still a guardian). Every later fetch sees
    // the custody change (guardian-1 removed, guardian-2 added).
    let release: (r: Response) => void = () => undefined;
    const slow = new Promise<Response>((r) => (release = r));
    vi.stubGlobal("fetch", async () => {
      fetches += 1;
      return fetches === 1 ? slow : json({ guardianIds: [GUARDIAN_NEW] });
    });

    const pageLoadStartedBeforeTheChange = loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-stale" });
    await sleep(20);
    expect(fetches).toBe(1);

    // The drainer decides on a FRESH roster: guardian-1 is suppressed, the
    // replacement is enqueued and sent. This fetch completes first.
    const calls: string[] = [];
    const res = await deliverDueSafetyNotifications(db, {
      channel: async (m) => {
        calls.push(m.toContact);
        return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
      },
      concurrency: 1,
    });
    expect(res).toMatchObject({ suppressed: 1, replacementsQueued: 1, accepted: 1, authorityDeferred: 0 });
    expect(calls).toEqual(["greg@test.local"]);
    expect((await rowsFor("rev-stale")).find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed" });

    // Now the slow page fetch completes with the OLD roster.
    release(json({ guardianIds: [GUARDIAN] }));
    // That load itself answered from a roster fetched before the change — in-window, disclosed.
    await pageLoadStartedBeforeTheChange;

    // The next loads must see the current roster (the one the send gate
    // fetched): the removed guardian is neutral, the denial audited by
    // reason. Since P08 each load asks family-svc for itself.
    const after = await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-stale" });
    expect(after, "a roster fetched BEFORE the drainer's fresh one must not replace it in the cache").toBeNull();
    const denied = await audits("safety_notice_denied");
    expect(denied.map((a) => (a.details as { reason: string }).reason)).toEqual(["guardian_removed"]);
    // And the acknowledge for the removed guardian is refused, not answered as "nothing to acknowledge".
    const ack = await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId: "rev-stale", recipientId: GUARDIAN });
    expect(ack.rows).toEqual([]);
    // The replacement guardian, by contrast, is served on the same current roster.
    expect((await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN_NEW, reviewId: "rev-stale" }))?.learnerName).toBe("Liam Hill");
  });
});
