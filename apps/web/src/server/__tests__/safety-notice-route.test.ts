/**
 * The recipient notice (A09 / D03 §3): the page's data contract and its
 * acknowledge route, driven for real against an isolated PGlite store with
 * signed session cookies — parent and staff sessions alike, because the
 * authorization is the caller's own safety_notifications rows, not a role.
 *
 * Locks:
 *  - only the caller's rows are read or acknowledged (tenant + review + recipient);
 *  - a non-recipient in the same tenant, a caller from another tenant and a
 *    made-up id all get the same 404 — no hint whether the review exists;
 *  - the notice never carries the row's subject, body or reason;
 *  - acknowledging is idempotent: the first acknowledgedAt survives a repeat.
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

const SECRET_SUBJECT = "Safety check-in needed for Ada Nwosu";
const SECRET_BODY = "A safety review is open for a learner in your care. Open the secure link.";
const SECRET_REASON = "Crisis language detected in a tutor turn";

let T: string;
const OTHER = "tenant-notice-other";
let reviewId: string;
let otherReviewId: string;
let asGuardian: string; // ppl-notice-g1 — recipient (parent)
let asCounselor: string; // ppl-notice-c1 — recipient (therapist)
let asStranger: string; // same tenant, not a recipient
let asOtherTenantGuardian: string; // the guardian's id, but a session in ANOTHER tenant
let asOtherTenantCounselor: string; // the counselor's id in a tenant that holds no row for them
let asLearner: string;

async function post(id: string) {
  const { POST } = await import("../../app/api/safety/notice/[reviewId]/ack/route");
  return POST(new Request(`http://localhost/api/safety/notice/${id}/ack`, { method: "POST" }), {
    params: Promise.resolve({ reviewId: id }),
  });
}

async function rowsFor(tenantId: string, id: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { and, eq } = await import("drizzle-orm");
  const db = await getDb();
  return db
    .select()
    .from(s.safetyNotifications)
    .where(and(eq(s.safetyNotifications.tenantId, tenantId), eq(s.safetyNotifications.reviewId, id)));
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-safety-notice-test-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");

  await db.insert(s.tenants).values({ id: OTHER, name: "Other District", type: "district" }).onConflictDoNothing();
  await db.insert(s.learners).values([
    { id: "lrn-notice", tenantId: T, firstName: "Ada", lastName: "Nwosu", grade: "Grade 4", guardianIds: ["ppl-notice-g1"] },
    // Its own id: `learners.id` is the primary key, so a same-id row for the
    // other tenant would be dropped by onConflictDoNothing — and C09's current-
    // authority rule needs the OTHER tenant's learner to really exist there.
    { id: "lrn-notice-other", tenantId: OTHER, firstName: "Zed", lastName: "Other", grade: "Grade 4", guardianIds: ["ppl-notice-g1"] },
  ]).onConflictDoNothing();
  await db.insert(s.people).values([
    { id: "ppl-notice-g1", tenantId: T, name: "Grace Nwosu", email: "grace@example.com", role: "parent" },
    { id: "ppl-notice-c1", tenantId: T, name: "Counselor Cole", email: "cole@school.example", role: "therapist" },
  ]).onConflictDoNothing();
  // C09: a stored row is provenance, not a grant — the counselor must hold a
  // CURRENT assignment (a live IEP service line) to open or acknowledge.
  const [profile] = await db
    .insert(s.iepProfiles)
    .values({ tenantId: T, learnerId: "lrn-notice", status: "active", lifecycleState: "active", reviewDate: new Date() })
    .returning();
  await db
    .insert(s.iepServices)
    .values({ tenantId: T, profileId: profile.id, name: "Counseling", providerId: "ppl-notice-c1", providerName: "Counselor Cole" });

  const [review] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId: T, learnerId: "lrn-notice", kind: "crisis", status: "open", note: SECRET_REASON })
    .returning();
  reviewId = review.id;
  const [otherReview] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId: OTHER, learnerId: "lrn-notice", kind: "crisis", status: "open", note: SECRET_REASON })
    .returning();
  otherReviewId = otherReview.id;

  const intent = (tenantId: string, rid: string, recipientId: string, role: string, channel: string, status: string, extra: Record<string, unknown> = {}) => ({
    tenantId,
    reviewId: rid,
    learnerId: "lrn-notice",
    recipientId,
    recipientRole: role,
    channel,
    status,
    subject: SECRET_SUBJECT,
    body: SECRET_BODY,
    reason: SECRET_REASON,
    dedupeKey: `${tenantId}:lrn-notice:review:${rid}:${recipientId}:${channel}`,
    ...extra,
  });
  await db.insert(s.safetyNotifications).values([
    intent(T, reviewId, "ppl-notice-g1", "guardian", "email", "delivered", { deliveredAt: new Date("2026-09-21T09:00:00.000Z") }),
    intent(T, reviewId, "ppl-notice-g1", "guardian", "sms", "failed", { attempts: 3, lastError: "channel rejected: 422" }),
    intent(T, reviewId, "ppl-notice-c1", "counselor", "email", "queued"),
    // The same review id and the same recipient id in ANOTHER tenant.
    intent(OTHER, reviewId, "ppl-notice-g1", "guardian", "email", "delivered", { learnerId: "lrn-notice-other" }),
    intent(OTHER, otherReviewId, "ppl-notice-g1", "guardian", "email", "queued", { learnerId: "lrn-notice-other" }),
  ]);

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  asGuardian = await sealSession({ userId: "ppl-notice-g1", role: "parent", tenantId: T });
  asCounselor = await sealSession({ userId: "ppl-notice-c1", role: "therapist", tenantId: T });
  asStranger = await sealSession({ userId: "ppl-notice-stranger", role: "parent", tenantId: T });
  asOtherTenantGuardian = await sealSession({ userId: "ppl-notice-g1", role: "parent", tenantId: OTHER });
  asOtherTenantCounselor = await sealSession({ userId: "ppl-notice-c1", role: "therapist", tenantId: OTHER });
  asLearner = await sealSession({ userId: "lrn-notice", role: "learner", tenantId: T });
}, 120_000);

describe("loadSafetyNotice — the page's data contract", () => {
  it("gives a recipient their own rows, the learner's name, when the review opened and their own contact", async () => {
    const { getDb } = await import("../db/client");
    const { loadSafetyNotice } = await import("../../app/safety/notice/[reviewId]/load");
    const notice = await loadSafetyNotice(await getDb(), { tenantId: T, recipientId: "ppl-notice-g1", reviewId });
    expect(notice).not.toBeNull();
    expect(notice!.learnerName).toBe("Ada Nwosu");
    expect(notice!.recipientRole).toBe("guardian");
    expect(notice!.contact).toBe("grace@example.com");
    expect(notice!.openedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(notice!.acknowledgedAt).toBeNull();
    // Their two rows, not the counselor's, not the other tenant's.
    // Lifecycle columns only, plus (D01 §4) the delivery facts an
    // acknowledgement does not erase — delivered_at / sent_at and a boolean
    // for a recorded failure, never the diagnostic text.
    expect(notice!.deliveries).toEqual([
      { channel: "email", status: "delivered", acknowledgedAt: null, deliveredAt: "2026-09-21T09:00:00.000Z", sentAt: null, hadFailure: false },
      { channel: "sms", status: "failed", acknowledgedAt: null, deliveredAt: null, sentAt: null, hadFailure: true },
    ]);
    const json = JSON.stringify(notice);
    expect(json).not.toContain(SECRET_SUBJECT);
    expect(json).not.toContain(SECRET_BODY);
    expect(json).not.toContain(SECRET_REASON);
    expect(json).not.toContain("ppl-notice-c1");
    expect(json).not.toContain("cole@school.example");
  });

  it("gives the counselor only the counselor's row, and no guardian contact", async () => {
    const { getDb } = await import("../db/client");
    const { loadSafetyNotice } = await import("../../app/safety/notice/[reviewId]/load");
    const notice = await loadSafetyNotice(await getDb(), { tenantId: T, recipientId: "ppl-notice-c1", reviewId });
    expect(notice!.recipientRole).toBe("counselor");
    expect(notice!.deliveries).toEqual([{ channel: "email", status: "queued", acknowledgedAt: null, deliveredAt: null, sentAt: null, hadFailure: false }]);
    expect(JSON.stringify(notice)).not.toContain("grace@example.com");
  });

  it("answers null for a non-recipient, a foreign tenant and a made-up id alike", async () => {
    const { getDb } = await import("../db/client");
    const { loadSafetyNotice } = await import("../../app/safety/notice/[reviewId]/load");
    const db = await getDb();
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: "ppl-notice-stranger", reviewId })).toBeNull();
    expect(await loadSafetyNotice(db, { tenantId: OTHER, recipientId: "ppl-notice-c1", reviewId })).toBeNull();
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: "ppl-notice-g1", reviewId: "no-such-review" })).toBeNull();
    expect(await loadSafetyNotice(db, { tenantId: T, recipientId: "lrn-notice", reviewId })).toBeNull();
  });
});

describe("POST /api/safety/notice/:reviewId/ack", () => {
  it("401 when signed out", async () => {
    currentCookie = undefined;
    expect((await post(reviewId)).status).toBe(401);
  });

  it("404 for a non-recipient in the same tenant, and the rows are untouched", async () => {
    currentCookie = asStranger;
    const res = await post(reviewId);
    expect(res.status).toBe(404);
    const rows = await rowsFor(T, reviewId);
    expect(rows.map((r) => r.status).sort()).toEqual(["delivered", "failed", "queued"]);
    expect(rows.every((r) => r.acknowledgedAt === null)).toBe(true);
  });

  it("404 for the learner and for a made-up id — the same answer, no existence hint", async () => {
    currentCookie = asLearner;
    const learnerRes = await post(reviewId);
    currentCookie = asGuardian;
    const bogusRes = await post("no-such-review");
    expect(learnerRes.status).toBe(404);
    expect(bogusRes.status).toBe(404);
    const [a, b] = await Promise.all([learnerRes.json(), bogusRes.json()]);
    expect(a).toEqual(b);
  });

  it("404 for a caller from another tenant, and this tenant's rows stay as they were", async () => {
    // The counselor IS a recipient of this review — in tenant T. A session
    // for the same user id in another tenant matches nothing there.
    currentCookie = asOtherTenantCounselor;
    expect((await post(reviewId)).status).toBe(404);
    const home = await rowsFor(T, reviewId);
    expect(home.every((r) => r.status !== "acknowledged" && r.acknowledgedAt === null)).toBe(true);

    // A review the other tenant knows nothing about is a 404 from the home tenant too.
    currentCookie = asGuardian;
    expect((await post(otherReviewId)).status).toBe(404);
  });

  it("the session tenant decides which rows are the caller's when two tenants share a recipient id", async () => {
    currentCookie = asOtherTenantGuardian;
    // The OTHER tenant does hold a row for this review id + recipient id.
    expect((await post(reviewId)).status).toBe(200);
    const mine = await rowsFor(OTHER, reviewId);
    expect(mine).toHaveLength(1);
    expect(mine[0].status).toBe("acknowledged");
    // Tenant T's rows for the same review id and recipient id are not touched.
    const home = await rowsFor(T, reviewId);
    expect(home.every((r) => r.status !== "acknowledged" && r.acknowledgedAt === null)).toBe(true);
  });

  it("the recipient acknowledges ONLY their own rows (status + acknowledgedAt), audited with counts", async () => {
    currentCookie = asGuardian;
    const res = await post(reviewId);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; data: { reviewId: string; acknowledged: boolean; acknowledgedAt: string | null } };
    expect(body.status).toBe("success");
    expect(body.data.reviewId).toBe(reviewId);
    expect(body.data.acknowledged).toBe(true);
    expect(body.data.acknowledgedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    const rows = await rowsFor(T, reviewId);
    const mine = rows.filter((r) => r.recipientId === "ppl-notice-g1");
    expect(mine).toHaveLength(2);
    for (const r of mine) {
      expect(r.status).toBe("acknowledged");
      expect(r.acknowledgedAt?.toISOString()).toBe(body.data.acknowledgedAt);
    }
    // The failure history is not rewritten by the acknowledgement.
    expect(mine.find((r) => r.channel === "sms")).toMatchObject({ attempts: 3, lastError: "channel rejected: 422" });
    // The counselor's row is not theirs to acknowledge.
    expect(rows.find((r) => r.recipientId === "ppl-notice-c1")).toMatchObject({ status: "queued", acknowledgedAt: null });

    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const audits = await (await getDb())
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "safety_notification_acknowledged")));
    expect(audits).toHaveLength(1);
    expect(audits[0].actorId).toBe("ppl-notice-g1");
    expect(audits[0].details).toEqual({ reviewId, acknowledged: 2 });
    expect(JSON.stringify(audits[0].details)).not.toContain(SECRET_REASON);
  });

  it("is idempotent: a repeat answers the same acknowledgedAt and writes no second audit row", async () => {
    currentCookie = asGuardian;
    const before = (await rowsFor(T, reviewId)).filter((r) => r.recipientId === "ppl-notice-g1");
    const res = await post(reviewId);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { acknowledgedAt: string } };
    expect(body.data.acknowledgedAt).toBe(before[0].acknowledgedAt?.toISOString());
    const after = (await rowsFor(T, reviewId)).filter((r) => r.recipientId === "ppl-notice-g1");
    expect(after.map((r) => r.acknowledgedAt?.getTime())).toEqual(before.map((r) => r.acknowledgedAt?.getTime()));

    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const audits = await (await getDb())
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "safety_notification_acknowledged")));
    expect(audits).toHaveLength(1);
  });

  it("the page's loader now reports the acknowledgement it read from the row", async () => {
    const { getDb } = await import("../db/client");
    const { loadSafetyNotice } = await import("../../app/safety/notice/[reviewId]/load");
    const notice = await loadSafetyNotice(await getDb(), { tenantId: T, recipientId: "ppl-notice-g1", reviewId });
    expect(notice!.acknowledgedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(notice!.deliveries.every((d) => d.status === "acknowledged")).toBe(true);
  });

  it("a counselor (staff session) can acknowledge too — there is no role gate", async () => {
    currentCookie = asCounselor;
    const res = await post(reviewId);
    expect(res.status).toBe(200);
    const rows = await rowsFor(T, reviewId);
    expect(rows.find((r) => r.recipientId === "ppl-notice-c1")).toMatchObject({ status: "acknowledged" });
  });
});
