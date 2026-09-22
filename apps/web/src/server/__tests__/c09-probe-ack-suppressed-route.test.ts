/**
 * C09 verifier probe (round 1) — the mounted acknowledge route must not answer
 * `acknowledged: true` when it acknowledged nothing.
 *
 * Fix round 1 made a `suppressed` row (cancelled before send) non-
 * acknowledgeable. An adult who lost and then REGAINED authority before any
 * replay revived the row therefore holds only a suppressed row: the notice
 * page offers them the acknowledge action (acknowledgedAt is null), and
 * POST /api/safety/notice/:reviewId/ack finds their rows, changes none, and —
 * because the route only distinguishes "no rows" from "rows" — answers
 * 200 `{ acknowledged: true, acknowledgedAt: null }`. That is a success the
 * route did not verify (the client already treats a null acknowledgedAt as a
 * failure, so the adult sees "failed" on a button the page keeps offering).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

let T: string;
const LEARNER = "lrn-c09-probe";
const GUARDIAN = "ppl-c09-probe-g";
let reviewId: string;

async function post(id: string) {
  const { POST } = await import("../../app/api/safety/notice/[reviewId]/ack/route");
  return POST(new Request(`http://localhost/api/safety/notice/${id}/ack`, { method: "POST" }), {
    params: Promise.resolve({ reviewId: id }),
  });
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c09-probe-ack-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  const db = await getDb();
  const s = await import("../db/schema");
  await db.insert(s.learners).values({ id: LEARNER, tenantId: T, firstName: "Ada", lastName: "Nwosu", grade: "Grade 4", guardianIds: [GUARDIAN] });
  await db.insert(s.people).values({ id: GUARDIAN, tenantId: T, name: "Grace Nwosu", email: "grace@example.com", role: "parent" });
  const [review] = await db
    .insert(s.guardrailReviews)
    .values({ tenantId: T, learnerId: LEARNER, kind: "crisis", status: "open", note: "Crisis language detected" })
    .returning();
  reviewId = review.id;
  // The adult's only row: suppressed while they had briefly lost authority; authority since restored (guardianIds above).
  await db.insert(s.safetyNotifications).values({
    tenantId: T,
    reviewId,
    learnerId: LEARNER,
    recipientId: GUARDIAN,
    recipientRole: "guardian",
    channel: "email",
    status: "suppressed",
    subject: "Safety check-in needed for Ada Nwosu",
    body: "A safety review is open for a learner in your care.",
    reason: "Crisis language detected",
    dedupeKey: `${T}:${LEARNER}:review:${reviewId}:${GUARDIAN}:email`,
    suppressedAt: new Date("2026-09-21T09:05:00.000Z"),
    suppressedReason: "guardian_removed",
    lastError: "suppressed: guardian_removed",
  });
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: GUARDIAN, role: "parent", tenantId: T });
}, 120_000);

describe("POST /api/safety/notice/:reviewId/ack on a suppressed-only recipient", () => {
  it("does not answer a success that acknowledged nothing", async () => {
    const { getDb } = await import("../db/client");
    const { loadSafetyNotice } = await import("../../app/safety/notice/[reviewId]/load");
    const notice = await loadSafetyNotice(await getDb(), { tenantId: T, recipientId: GUARDIAN, reviewId });
    // Authorized again: the page renders, with the suppressed row and NO acknowledgement — so the ack button is offered.
    expect(notice).not.toBeNull();
    // (D01 later added deliveredAt / sentAt / hadFailure to the notice wire for its UI states — additive; a
    // never-sent suppressed row carries none of them. Equality stays strict.)
    expect(notice!.deliveries).toEqual([
      { channel: "email", status: "suppressed", acknowledgedAt: null, deliveredAt: null, sentAt: null, hadFailure: false },
    ]);
    expect(notice!.acknowledgedAt).toBeNull();

    const res = await post(reviewId);
    const body = (await res.json()) as { status: string; data?: { acknowledged?: boolean; acknowledgedAt?: string | null } };
    // Nothing was acknowledged — the wire must say so (non-2xx, or acknowledged:false), never `acknowledged: true` with no timestamp.
    const claimsSuccess = res.ok && body.status === "success" && body.data?.acknowledged === true && !body.data?.acknowledgedAt;
    expect(claimsSuccess, `route answered ${res.status} ${JSON.stringify(body)} although no row was acknowledged`).toBe(false);

    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    const [row] = await (await getDb()).select().from(s.safetyNotifications).where(eq(s.safetyNotifications.recipientId, GUARDIAN));
    expect(row.status).toBe("suppressed");
    expect(row.acknowledgedAt).toBeNull();
  });
});
