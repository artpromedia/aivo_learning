/**
 * C09 verify round 7 — probe: the round-7 pass-through hands the send gate's
 * canonical roster to the recipient recompute (`SafetyAuthority.roster` →
 * `enqueueSafetyIntents { guardianRoster }`), so the recompute makes no read
 * of its own. The hand-off is threaded through FOUR truthiness checks
 * (`canonicalRosterOf`, recomputeRecipients, enqueueSafetyIntents,
 * resolveResponsibleAdults, listCurrentResponsibleAdults). A canonical roster
 * that names NOBODY (`guardianIds: []` — family-svc says the learner has no
 * guardian now) is the one canonical answer that could be mistaken for
 * "absent" at any of those seams; if it were, the recompute would fetch again
 * — the exact second read F-8 removed — and, with family-svc failing on that
 * read, fall back to the mirror. Expected to PASS on the round-7 source
 * (`[]` is truthy in JS); kept as the regression for the seam.
 *
 * The intent's `reason` is what the crisis publishers write (brain/guardrails.ts:37
 * the fixed label "Crisis language detected"; brain/turn.ts "chat_safety_route")
 * — a category, never the learner's text. The review note holds the sensitive
 * text in this fixture and must never reach an audit.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { resetCanonicalRosterCache } from "../authority";
import { deliverDueSafetyNotifications, safetyDeliveryBacklog } from "../delivery";

const LEARNER = "liam";
const GUARDIAN = "guardian-1";
const COUNSELOR = "counselor-1";
const SECRET_NOTE = "mentions self-harm in the essay";
/** What the crisis publishers actually put in `reason` (brain/guardrails.ts:37): a fixed label. */
const CRISIS_LABEL = "Crisis language detected";

let db: Db;
let fetches: number;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
const details = (a: { details: unknown }) => a.details as Record<string, unknown>;

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Liam", lastName: "Hill", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values([
    { id: GUARDIAN, tenantId: T, name: "Gaby Guardian", role: "guardian", email: "gaby@test.local" },
    { id: COUNSELOR, tenantId: T, name: "Casey Counselor", role: "therapist", email: "casey@test.local" },
  ]);
  await db.insert(s.guardrailReviews).values({ id: "rev-v7", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_NOTE });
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

/** fetch #1 (the send gate) answers an EMPTY canonical roster; anything after it fails. */
function emptyThenDown(): void {
  vi.stubGlobal("fetch", async () => {
    fetches += 1;
    return fetches === 1 ? json({ guardianIds: [] }) : json({ error: "upstream restarting" }, 503);
  });
}

function recordingChannel() {
  const calls: string[] = [];
  const channel = async (m: { toContact: string }) => {
    calls.push(m.toContact);
    return { outcome: "accepted" as const, providerMessageId: `pm-${calls.length}` };
  };
  return { channel, calls };
}

describe("an EMPTY canonical roster from the send gate is a roster, not an absence", () => {
  it("with a live counselor: the guardian is suppressed, the recompute reuses [] (no second read, no mirror fallback) and only the counselor remains — replayed, canonical", async () => {
    const [profile] = await db
      .insert(s.iepProfiles)
      .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
      .returning();
    await db.insert(s.iepServices).values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: CRISIS_LABEL, reviewId: "rev-v7", eventKey: "e" });
    expect((await rowsFor("rev-v7")).map((r) => r.recipientId).sort()).toEqual([COUNSELOR, GUARDIAN]);
    resetCanonicalRosterCache();
    fetches = 0;

    emptyThenDown();
    const { channel, calls } = recordingChannel();
    const res = await deliverDueSafetyNotifications(db, { channel, concurrency: 1 });

    expect(res).toMatchObject({ suppressed: 1, accepted: 1, replacementsQueued: 0, authorityDeferred: 0, failed: 0 });
    expect(calls).toEqual(["casey@test.local"]);
    const rows = await rowsFor("rev-v7");
    const g = rows.find((r) => r.recipientId === GUARDIAN)!;
    expect(g).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed" });
    expect(rows.find((r) => r.recipientId === COUNSELOR)).toMatchObject({ status: "accepted" });
    // ONE read only — the guardian's send gate. A second read would have been
    // answered 503 and the recompute would have fallen back to the mirror.
    expect(fetches).toBe(1);
    const replayed = (await audits("safety_notification_replayed")).find((a) => details(a).replacing === g.id);
    expect(replayed).toBeDefined();
    expect(details(replayed!)).toMatchObject({ guardianSource: "canonical", excluded: 1, recipients: 1, guardians: 0, counselors: 1 });
    expect(await audits("safety_notification_no_recipient")).toHaveLength(0);
    expect(await audits("safety_notification_enqueued")).toHaveLength(1); // the notifier's only
  });

  it("with nobody else: the guardian is suppressed and the case honestly records no_recipient on the CANONICAL roster (never mirror_fallback), still one read", async () => {
    vi.stubGlobal("fetch", async () => (fetches += 1, json({ guardianIds: [GUARDIAN] })));
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: CRISIS_LABEL, reviewId: "rev-v7", eventKey: "e" });
    expect((await rowsFor("rev-v7")).map((r) => r.recipientId)).toEqual([GUARDIAN]);
    resetCanonicalRosterCache();
    fetches = 0;

    emptyThenDown();
    const { channel, calls } = recordingChannel();
    const res = await deliverDueSafetyNotifications(db, { channel, concurrency: 1 });

    expect(res).toMatchObject({ suppressed: 1, accepted: 0, replacementsQueued: 0, authorityDeferred: 0 });
    expect(calls).toEqual([]);
    const [g] = await rowsFor("rev-v7");
    expect(g).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed" });
    expect(fetches).toBe(1);
    const none = await audits("safety_notification_no_recipient");
    expect(none).toHaveLength(1);
    expect(details(none[0])).toMatchObject({ guardianSource: "canonical", excluded: 1, replacing: g.id, reviewId: "rev-v7" });
    expect(details(none[0]).reason).toBe(CRISIS_LABEL); // the publisher's label (pre-C09 audit shape), never learner text
    expect(JSON.stringify(none)).not.toContain("self-harm");
    // The suppressed row carries no escalation duty: the backlog shows the
    // review as resolved. Only the no_recipient audit says nobody holds it.
    expect(await safetyDeliveryBacklog(db, new Date(Date.now() + 60 * 60_000), T)).toMatchObject({ suppressed: 1, overdue: 0, queued: 0 });
  });
});
