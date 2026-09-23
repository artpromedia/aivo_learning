/**
 * C09 fix round 1 — guardianship is decided against the CANONICAL roster
 * when family-svc is configured, fail-closed.
 *
 * The web `learners.guardianIds` column is an additive-only mirror of
 * family-svc (services/family/guardian-scope-sync.ts never prunes a removed
 * guardian), so in the microservices topology mirror membership cannot prove
 * that a guardian is still one. services/safety/authority.ts therefore
 * consults family-svc's internal guardian roster with the internal service
 * key and:
 *   - a roster answer decides (mirror membership neither grants nor denies);
 *   - an unavailable roster (no key, non-2xx, network error, malformed body,
 *     route not served yet) grants NOTHING: the notice shows only the
 *     temporarily-unavailable state (P08), the ack is refused as
 *     `unavailable`, and the drainer DEFERS the send — re-queued, attempt
 *     budget untouched, never suppressed, never sent;
 *   - with family-svc unconfigured the web store is the store of record and
 *     nothing is fetched (the self-contained topology every other C09 test
 *     runs in).
 * Only ids leave the process: no learner name, no crisis text.
 *
 * family-svc is stubbed at `globalThis.fetch`; the endpoint contract is in
 * authority.ts (`canonicalGuardianRoster`) and the C09 report's contract notes.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../../../db/client";
import * as s from "../../../db/schema";
import { DEFAULT_TENANT_ID as T } from "../../../core/rbac";
import { notifyCrisis } from "../notify";
import { canonicalGuardianRoster, listCurrentResponsibleAdults, resolveSafetyAuthority } from "../authority";
import {
  acknowledgeSafetyNoticeForRecipient,
  acknowledgeSafetyNotificationsForRecipient,
  deliverDueSafetyNotifications,
  type SafetyChannelMessage,
  type ChannelOutcome,
} from "../delivery";
import { loadSafetyNotice, loadSafetyNoticeView } from "../../../../app/safety/notice/[reviewId]/load";

const LEARNER = "liam";
const GUARDIAN = "guardian-1"; // in the mirror
const GUARDIAN_NEW = "guardian-2"; // canonical only (a custody change family-svc knows about, the mirror does not)
const COUNSELOR = "counselor-1";
const SECRET_REASON = "self-harm phrase in a tutor turn";

let db: Db;
let requests: Array<{ url: string; headers: Record<string, string>; cache: RequestCache | undefined }>;
let roster: (() => Promise<Response> | Response) | null;

const rowsFor = (reviewId: string) =>
  db.select().from(s.safetyNotifications).where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function recordingChannel() {
  const calls: SafetyChannelMessage[] = [];
  const channel = async (msg: SafetyChannelMessage): Promise<ChannelOutcome> => {
    calls.push(msg);
    return { outcome: "accepted", providerMessageId: `pm-${calls.length}` };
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
  await db.insert(s.iepServices).values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: COUNSELOR, providerName: "Casey Counselor" });
  await db.insert(s.guardrailReviews).values({ id: "rev-canon", tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON });

  requests = [];
  roster = null;
  vi.stubEnv("FAMILY_SVC_URL", "https://family.internal.test");
  vi.stubEnv("INTERNAL_SERVICE_KEY", "test-internal-key");
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()), cache: init?.cache });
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

describe("canonicalGuardianRoster — the family-svc contract", () => {
  it("asks family-svc's internal guardian endpoint with the service key and only ids; a roster answer is canonical", async () => {
    roster = () => json({ guardianIds: [GUARDIAN_NEW] });
    const out = await canonicalGuardianRoster(T, LEARNER);
    expect(out).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    expect(requests).toHaveLength(1);
    expect(requests[0].url).toBe(`https://family.internal.test/api/family/internal/learners/${LEARNER}/guardians?tenantId=${encodeURIComponent(T)}`);
    expect(requests[0].headers["x-internal-key"]).toBe("test-internal-key");
    expect(requests[0].url).not.toContain("Liam");
    // P08: never answered from an HTTP / framework data cache.
    expect(requests[0].cache).toBe("no-store");
  });

  it("asks again for every decision: nothing is remembered between calls, and a changed answer is seen at once (P08)", async () => {
    let current = [GUARDIAN];
    roster = () => json({ guardianIds: current });
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN] });
    current = [GUARDIAN_NEW];
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "canonical", guardianIds: [GUARDIAN_NEW] });
    roster = () => json({ error: "down" }, 503);
    expect((await canonicalGuardianRoster(T, LEARNER)).source).toBe("unavailable");
    expect(requests).toHaveLength(3);
  });

  it("is the web store (no fetch) when family-svc is not configured", async () => {
    vi.stubEnv("FAMILY_SVC_URL", "");
    expect(await canonicalGuardianRoster(T, LEARNER)).toEqual({ source: "mirror" });
    expect(requests).toHaveLength(0);
  });

  it.each([
    ["no INTERNAL_SERVICE_KEY", () => { vi.stubEnv("INTERNAL_SERVICE_KEY", ""); roster = () => json({ guardianIds: [GUARDIAN] }); }],
    ["family-svc 500", () => { roster = () => json({ error: "boom" }, 500); }],
    ["family-svc 401 (key rejected)", () => { roster = () => json({ error: "Unauthorized" }, 401); }],
    ["route not served yet (404)", () => { roster = () => json({ message: "Route GET:/api/family/internal/... not found", statusCode: 404 }, 404); }],
    ["network error", () => { roster = null; }],
    ["malformed body", () => { roster = () => json({ guardians: "yes" }); }],
  ])("is unavailable — never a roster, never the mirror — on %s", async (_label, arrange) => {
    arrange();
    const out = await canonicalGuardianRoster(T, LEARNER);
    expect(out.source).toBe("unavailable");
  });
});

describe("a revocation that only family-svc knows about (mirror still lists the old guardian)", () => {
  beforeEach(() => {
    roster = () => json({ guardianIds: [GUARDIAN_NEW] });
  });

  it("resolveSafetyAuthority: the mirrored guardian is guardian_removed, the canonical guardian is current, the counselor is unaffected", async () => {
    expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" })).toMatchObject({
      authorized: false,
      reason: "guardian_removed",
    });
    expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN_NEW })).toMatchObject({
      authorized: true,
      role: "guardian",
      reason: "guardian_current",
    });
    expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: COUNSELOR })).toMatchObject({
      authorized: true,
      role: "counselor",
      reason: "counselor_active_service",
    });
  });

  it("enqueue records intents for the CANONICAL guardian and the live counselor — not the mirrored, revoked one", async () => {
    const current = await listCurrentResponsibleAdults(db, T, LEARNER);
    expect(current.guardianSource).toBe("canonical");
    expect(current.recipients).toEqual([
      { id: GUARDIAN_NEW, role: "guardian" },
      { id: COUNSELOR, role: "counselor" },
    ]);
    const rows = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-canon", eventKey: "e" });
    expect(rows.map((r) => r.recipientId).sort()).toEqual([COUNSELOR, GUARDIAN_NEW].sort());
  });

  it("enqueue-then-revoke while signed in: no send, suppressed by reason, neutral notice, refused ack, one notice to the replacement", async () => {
    // Enqueued while family-svc still listed guardian-1 …
    roster = () => json({ guardianIds: [GUARDIAN] });
    const queued = await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-canon", eventKey: "e" });
    expect(queued.map((r) => r.recipientId).sort()).toEqual([COUNSELOR, GUARDIAN].sort());
    // … then the custody change lands in family-svc only. The web mirror still says guardian-1.
    roster = () => json({ guardianIds: [GUARDIAN_NEW] });
    expect((await db.select({ g: s.learners.guardianIds }).from(s.learners).where(eq(s.learners.id, LEARNER)))[0].g).toEqual([GUARDIAN]);

    const { channel, calls } = recordingChannel();
    const res = await deliverDueSafetyNotifications(db, { channel });
    expect(res.suppressed).toBe(1);
    expect(res.replacementsQueued).toBe(1);
    expect(res.authorityDeferred).toBe(0);
    expect(calls.map((c) => c.toContact).sort()).toEqual(["casey@test.local", "greg@test.local"].sort());
    expect(calls.some((c) => c.toContact === "gaby@test.local")).toBe(false);

    const rows = await rowsFor("rev-canon");
    const old = rows.find((r) => r.recipientId === GUARDIAN)!;
    expect(old).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed", providerMessageId: "" });
    expect(old.reason).toBe(SECRET_REASON); // original evidence preserved
    expect(rows.filter((r) => r.recipientId === GUARDIAN_NEW)).toHaveLength(1);
    expect(rows.find((r) => r.recipientId === GUARDIAN_NEW)!.status).toBe("accepted");

    // Signed in as the revoked guardian: neutral notice, refused ack, nothing mutated.
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-canon" })).toBeNull();
    expect(await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-canon", recipientId: GUARDIAN })).toEqual([]);
    expect((await rowsFor("rev-canon")).find((r) => r.recipientId === GUARDIAN)).toMatchObject({ status: "suppressed", acknowledgedAt: null });
    const denied = await audits("safety_notice_denied");
    expect(denied.map((a) => (a.details as { reason: string }).reason)).toEqual(["guardian_removed", "guardian_removed"]);
    expect(JSON.stringify(denied)).not.toContain("self-harm");

    // The canonical guardian can open and acknowledge.
    const notice = await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN_NEW, reviewId: "rev-canon" });
    expect(notice?.learnerName).toBe("Liam Hill");
    const acked = await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-canon", recipientId: GUARDIAN_NEW });
    expect(acked).toHaveLength(1);
    expect(acked[0].status).toBe("acknowledged");
  });
});

describe("the canonical roster is unavailable (family-svc configured, cannot be read)", () => {
  beforeEach(async () => {
    // Enqueued while family-svc answered.
    roster = () => json({ guardianIds: [GUARDIAN] });
    await notifyCrisis(db, { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId: "rev-canon", eventKey: "e" });
    // … and then family-svc became unreadable. No earlier answer bridges the
    // outage anywhere — not at the send gate, not on the notice page, not at
    // the acknowledge (P08: nothing remembers a roster).
    roster = () => json({ error: "upstream down" }, 503);
  });

  it("resolveSafetyAuthority answers canonical_unavailable (transient) for a guardian, and still resolves the counselor locally", async () => {
    expect(await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: GUARDIAN, expectedRole: "guardian" })).toEqual({
      authorized: false,
      role: null,
      reason: "canonical_unavailable",
      transient: true,
      // The roster the answer was decided on travels with it (C09 fix round 7).
      roster: { source: "unavailable", error: "family-svc answered 503" },
    });
    expect((await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: COUNSELOR })).authorized).toBe(true);
    // A stranger is still simply unrelated — no transient answer leaks that the roster exists.
    expect((await resolveSafetyAuthority(db, { tenantId: T, learnerId: LEARNER, personId: "nobody" })).reason).toBe("no_relationship");
  });

  it("the drainer DEFERS the guardian's send — re-queued, budget untouched, never suppressed, never sent — and still sends the counselor", async () => {
    const { channel, calls } = recordingChannel();
    const res = await deliverDueSafetyNotifications(db, { channel });
    expect(res).toMatchObject({ authorityDeferred: 1, suppressed: 0, accepted: 1, replacementsQueued: 0 });
    expect(calls.map((c) => c.toContact)).toEqual(["casey@test.local"]);
    const g = (await rowsFor("rev-canon")).find((r) => r.recipientId === GUARDIAN)!;
    expect(g).toMatchObject({ status: "queued", attempts: 0, leaseOwner: "", suppressedReason: "", providerMessageId: "" });
    expect(g.lastError).toBe("authority deferred: canonical_unavailable");
    expect(g.nextAttemptAt!.getTime()).toBeGreaterThan(Date.now());
    expect(await audits("safety_notification_suppressed")).toHaveLength(0);

    // Notice and ack: fail closed while the roster is unknown; nothing mutated, denial audited by reason.
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-canon" })).toBeNull();
    expect(await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-canon", recipientId: GUARDIAN })).toEqual([]);
    // … and told apart from a denial (P08): the "temporarily unavailable" answer, which carries nothing.
    expect(await loadSafetyNoticeView(db, { tenantId: T, recipientId: GUARDIAN, reviewId: "rev-canon" })).toEqual({ state: "unavailable" });
    expect(await acknowledgeSafetyNoticeForRecipient(db, { tenantId: T, reviewId: "rev-canon", recipientId: GUARDIAN })).toEqual({
      rows: [],
      changed: 0,
      acknowledgedAt: null,
      unavailable: true,
    });
    expect((await rowsFor("rev-canon")).find((r) => r.recipientId === GUARDIAN)!.acknowledgedAt).toBeNull();
    expect((await audits("safety_notice_denied")).map((a) => (a.details as { reason: string }).reason)).toEqual(Array(4).fill("canonical_unavailable"));

    // family-svc is back and still lists the guardian: the deferred row sends, once, under its original key.
    roster = () => json({ guardianIds: [GUARDIAN] });
    const later = await deliverDueSafetyNotifications(db, { channel, now: new Date(Date.now() + 60 * 60_000) });
    expect(later).toMatchObject({ accepted: 1, authorityDeferred: 0, suppressed: 0 });
    const sent = (await rowsFor("rev-canon")).find((r) => r.recipientId === GUARDIAN)!;
    expect(sent.status).toBe("accepted");
    expect(sent.sendEpoch).toBe(1);
    expect(calls.filter((c) => c.toContact === "gaby@test.local")).toHaveLength(1);
    expect((await acknowledgeSafetyNotificationsForRecipient(db, { tenantId: T, reviewId: "rev-canon", recipientId: GUARDIAN }))[0].status).toBe("acknowledged");
  });

  it("enqueue with the roster unavailable falls back to the mirror as provenance (guardianSource = mirror_fallback); the send gate stays closed", async () => {
    const current = await listCurrentResponsibleAdults(db, T, LEARNER);
    expect(current.guardianSource).toBe("mirror_fallback");
    expect(current.recipients.map((r) => r.id).sort()).toEqual([COUNSELOR, GUARDIAN].sort());
  });
});
