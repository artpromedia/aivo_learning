/**
 * C09 — a stored safety_notifications row is provenance, not a perpetual grant.
 *
 * Driven against the REAL mounted ack route (POST /api/safety/notice/:id/ack)
 * and the notice page's real loader over an isolated PGlite store with signed
 * session cookies, plus the real drainer with a recording channel:
 *
 *  - enqueue, then revoke / expire / remove the assignment while the adult
 *    stays signed in → no send to them, no learner name or review disclosure
 *    on the notice, no acknowledgement mutation, and the denial is audited by
 *    reason code only;
 *  - the authorized replacement receives exactly one notice;
 *  - cross-tenant and unrelated callers stay neutral (404 / null);
 *  - an active adult still succeeds end to end;
 *  - an archived service line cannot create a current safety duty.
 *
 * No routine coursework approval is introduced anywhere on this path.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined; // aivo_session for the acting user
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const SECRET_REASON = "Crisis language detected in a tutor turn";

let T: string;
const OTHER = "tenant-c09-other";
const LEARNER = "lrn-c09";
const G_OLD = "ppl-c09-g-old";
const G_NEW = "ppl-c09-g-new";
const C_LIVE = "ppl-c09-c-live";
const C_ARCHIVED = "ppl-c09-c-archived";
const C_REVOKED = "ppl-c09-c-revoked";
let reviewId: string;
let liveProfileId: string;
const cookies: Record<string, string> = {};

async function post(id: string) {
  const { POST } = await import("../../app/api/safety/notice/[reviewId]/ack/route");
  return POST(new Request(`http://localhost/api/safety/notice/${id}/ack`, { method: "POST" }), {
    params: Promise.resolve({ reviewId: id }),
  });
}

async function load(recipientId: string, tenantId = T) {
  const { getDb } = await import("../db/client");
  const { loadSafetyNotice } = await import("../../app/safety/notice/[reviewId]/load");
  return loadSafetyNotice(await getDb(), { tenantId, recipientId, reviewId });
}

async function rows() {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { and, eq } = await import("drizzle-orm");
  const db = await getDb();
  return db
    .select()
    .from(s.safetyNotifications)
    .where(and(eq(s.safetyNotifications.tenantId, T), eq(s.safetyNotifications.reviewId, reviewId)));
}

async function audits(action: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { and, eq } = await import("drizzle-orm");
  return (await getDb()).select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-safety-authority-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");

  await db.insert(s.tenants).values({ id: OTHER, name: "Other District", type: "district" }).onConflictDoNothing();
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Ada", lastName: "Nwosu", grade: "Grade 4", guardianIds: [G_OLD] });
  await db.insert(s.people).values([
    { id: G_OLD, tenantId: T, name: "Grace Old", email: "grace@example.com", role: "parent" },
    { id: G_NEW, tenantId: T, name: "Nia New", email: "nia@example.com", role: "parent" },
    { id: C_LIVE, tenantId: T, name: "Counselor Live", email: "live@school.example", role: "therapist" },
    { id: C_ARCHIVED, tenantId: T, name: "Counselor Archived", email: "archived@school.example", role: "therapist" },
    { id: C_REVOKED, tenantId: T, name: "Counselor Revoked", email: "revoked@school.example", role: "therapist" },
  ]);
  const [live] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  liveProfileId = live.id;
  const [archived] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: LEARNER, status: "archived", lifecycleState: "archived", reviewDate: new Date() })
    .returning();
  await db.insert(s.iepServices).values([
    { tenantId: T, profileId: live.id, name: "Counseling", providerId: C_LIVE, providerName: "Counselor Live" },
    { tenantId: T, profileId: live.id, name: "Counseling", providerId: C_REVOKED, providerName: "Counselor Revoked" },
    // An archived service line: a former provider on a superseded plan.
    { tenantId: T, profileId: archived.id, name: "Counseling", providerId: C_ARCHIVED, providerName: "Counselor Archived" },
  ]);

  const [review] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: SECRET_REASON })
    .returning();
  reviewId = review.id;

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  cookies.gOld = await sealSession({ userId: G_OLD, role: "parent", tenantId: T });
  cookies.gNew = await sealSession({ userId: G_NEW, role: "parent", tenantId: T });
  cookies.cLive = await sealSession({ userId: C_LIVE, role: "therapist", tenantId: T });
  cookies.cRevoked = await sealSession({ userId: C_REVOKED, role: "therapist", tenantId: T });
  cookies.cArchived = await sealSession({ userId: C_ARCHIVED, role: "therapist", tenantId: T });
  cookies.stranger = await sealSession({ userId: "ppl-c09-stranger", role: "parent", tenantId: T });
  cookies.otherTenantOld = await sealSession({ userId: G_OLD, role: "parent", tenantId: OTHER });
}, 120_000);

describe("enqueue uses current authority", () => {
  it("records intents for the current guardian and the live counselors only — never the archived service line", async () => {
    const { getDb } = await import("../db/client");
    const { notifyCrisis } = await import("../services/safety/notify");
    const queued = await notifyCrisis(await getDb(), { tenantId: T, learnerId: LEARNER, reason: SECRET_REASON, reviewId, eventKey: "evt-c09" });
    expect(queued.map((r) => r.recipientId).sort()).toEqual([C_LIVE, C_REVOKED, G_OLD].sort());
    expect(queued.every((r) => r.status === "queued")).toBe(true);
    expect(queued.some((r) => r.recipientId === C_ARCHIVED)).toBe(false);
  });

  it("the archived-line counselor, signed in, gets the neutral notice and a 404 ack — no name, no review, no mutation", async () => {
    expect(await load(C_ARCHIVED)).toBeNull();
    currentCookie = cookies.cArchived;
    expect((await post(reviewId)).status).toBe(404);
    expect((await rows()).every((r) => r.acknowledgedAt === null)).toBe(true);
  });
});

describe("revocation after enqueue, adult still signed in", () => {
  it("guardian removed from the learner: no send, neutral notice, 404 ack, nothing mutated, denial audited by reason only", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    // Custody change: the old guardian is out, the new one is in.
    await db.update(s.learners).set({ guardianIds: [G_NEW] }).where(eq(s.learners.id, LEARNER));
    // Staff revocation: the team relationship is cleared.
    await db.insert(s.iepTeamMembers).values({ tenantId: T, profileId: liveProfileId, learnerId: LEARNER, personId: C_REVOKED, role: "therapist", active: false });

    // The old guardian's session still works; the page and the route do not.
    const notice = await load(G_OLD);
    expect(notice).toBeNull();
    currentCookie = cookies.gOld;
    const res = await post(reviewId);
    expect(res.status).toBe(404);
    const body = (await res.json()) as { status: string };
    expect(body.status).toBe("error");
    expect(JSON.stringify(body)).not.toContain("Ada");
    expect(JSON.stringify(body)).not.toContain(SECRET_REASON);
    const mine = (await rows()).filter((r) => r.recipientId === G_OLD);
    expect(mine).toHaveLength(1);
    expect(mine[0].status).toBe("queued");
    expect(mine[0].acknowledgedAt).toBeNull();

    const denied = await audits("safety_notice_denied");
    expect(denied.length).toBeGreaterThanOrEqual(2); // the view and the ack
    for (const d of denied) {
      expect(d.actorId).toBe(G_OLD);
      expect(d.details).toMatchObject({ reviewId, reason: "guardian_removed" });
      expect(JSON.stringify(d.details)).not.toContain(SECRET_REASON);
    }

    // The revoked counselor is denied the same way, by their own reason code.
    expect(await load(C_REVOKED)).toBeNull();
    currentCookie = cookies.cRevoked;
    expect((await post(reviewId)).status).toBe(404);
    expect((await audits("safety_notice_denied")).some((d) => d.actorId === C_REVOKED && (d.details as { reason: string }).reason === "assignment_revoked")).toBe(true);
  });

  it("the drainer suppresses the revoked adults' intents without calling the channel for them, and the replacement guardian receives exactly one notice", async () => {
    const { getDb } = await import("../db/client");
    const { deliverDueSafetyNotifications } = await import("../services/safety/delivery");
    const sent: string[] = [];
    const channel = async (msg: { toContact: string; idempotencyKey: string }) => {
      sent.push(msg.toContact);
      return { outcome: "accepted" as const, providerMessageId: `pm-${msg.idempotencyKey}` };
    };
    const first = await deliverDueSafetyNotifications(await getDb(), { channel });
    expect(first.suppressed).toBe(2);
    expect(first.replacementsQueued).toBe(1);
    expect(sent.sort()).toEqual(["live@school.example", "nia@example.com"]);
    const again = await deliverDueSafetyNotifications(await getDb(), { channel, now: new Date(Date.now() + 60 * 60_000) });
    expect(again.processed).toBe(0);
    expect(sent).toHaveLength(2);

    const all = await rows();
    expect(all.find((r) => r.recipientId === G_OLD)).toMatchObject({ status: "suppressed", suppressedReason: "guardian_removed" });
    expect(all.find((r) => r.recipientId === C_REVOKED)).toMatchObject({ status: "suppressed", suppressedReason: "assignment_revoked" });
    expect(all.filter((r) => r.recipientId === G_NEW)).toHaveLength(1);
    expect(all.find((r) => r.recipientId === G_NEW)).toMatchObject({ status: "accepted" });
    expect(all.find((r) => r.recipientId === C_LIVE)).toMatchObject({ status: "accepted" });
    expect(all).toHaveLength(4); // the original three + one replacement; no duplicate case
    // The suppressed rows keep their original evidence.
    expect(all.find((r) => r.recipientId === G_OLD)!.reason).toBe(SECRET_REASON);
    expect((await audits("safety_notification_suppressed"))).toHaveLength(2);
  });

  it("after the send, the revoked guardian still cannot open or acknowledge; the replacement and the live counselor can", async () => {
    expect(await load(G_OLD)).toBeNull();
    currentCookie = cookies.gOld;
    expect((await post(reviewId)).status).toBe(404);

    const replacement = await load(G_NEW);
    expect(replacement).not.toBeNull();
    expect(replacement!.learnerName).toBe("Ada Nwosu");
    expect(replacement!.recipientRole).toBe("guardian");
    expect(replacement!.contact).toBe("nia@example.com");
    expect(replacement!.deliveries).toEqual([
      { channel: "email", status: "accepted", acknowledgedAt: null, deliveredAt: null, sentAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), hadFailure: false },
    ]);
    expect(JSON.stringify(replacement)).not.toContain(SECRET_REASON);
    expect(JSON.stringify(replacement)).not.toContain("grace@example.com");

    currentCookie = cookies.gNew;
    const res = await post(reviewId);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { acknowledgedAt: string | null } };
    expect(body.data.acknowledgedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect((await rows()).find((r) => r.recipientId === G_NEW)).toMatchObject({ status: "acknowledged" });

    const live = await load(C_LIVE);
    expect(live!.recipientRole).toBe("counselor");
    currentCookie = cookies.cLive;
    expect((await post(reviewId)).status).toBe(200);
    // The revoked adults' rows were not touched by anyone's acknowledgement.
    expect((await rows()).filter((r) => r.recipientId === G_OLD || r.recipientId === C_REVOKED).every((r) => r.acknowledgedAt === null && r.status === "suppressed")).toBe(true);
  });

  it("cross-tenant and unrelated callers stay neutral: the same 404, nothing read", async () => {
    currentCookie = cookies.stranger;
    const stranger = await post(reviewId);
    currentCookie = cookies.otherTenantOld;
    const foreign = await post(reviewId);
    currentCookie = cookies.gOld;
    const bogus = await post("no-such-review");
    expect([stranger.status, foreign.status, bogus.status]).toEqual([404, 404, 404]);
    const [a, b, c] = await Promise.all([stranger.json(), foreign.json(), bogus.json()]);
    expect(a).toEqual(b);
    expect(b).toEqual(c);
    expect(await load("ppl-c09-stranger")).toBeNull();
    expect(await load(G_OLD, OTHER)).toBeNull();
  });

  it("a learner whose record is gone leaves nobody with current authority, even the replacement", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const db = await getDb();
    await db.delete(s.learners).where(eq(s.learners.id, LEARNER));
    expect(await load(G_NEW)).toBeNull();
    currentCookie = cookies.gNew;
    expect((await post(reviewId)).status).toBe(404);
    expect((await audits("safety_notice_denied")).some((d) => d.actorId === G_NEW && (d.details as { reason: string }).reason === "learner_missing")).toBe(true);
  });
});
