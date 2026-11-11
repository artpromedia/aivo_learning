process.env.NODE_ENV = "test";

/**
 * B06 — durable family requests, real Postgres + the production buildApp().
 *
 * Parent request → case-manager queue → acknowledgement/response → parent
 * tracking, through the real routes; duplicate/uncertain submits and retried
 * transitions produce one request and one history entry each; stale versions,
 * illegal transitions, foreign/stranger/teacher access and an age-of-majority
 * rights transfer are refused; every transition is published through the
 * transactional outbox.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { iepSourceDocuments, learners, spedFamilyRequestEvents, spedIepPlans, spedOutbox, users } from "@aivo/db";
import { signJWT } from "@aivo/security";
import { setupTestStack, seedIdentity, createDraftPlanAndVersion, type TestStack } from "./helpers.js";

let stack: TestStack | null = null;
let skipReason = "";
beforeAll(async () => {
  stack = await setupTestStack();
  if (!stack) skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
}, 120_000);

const H = (token: string) => ({ authorization: `Bearer ${token}` });
let n = 0;
const cid = (p: string) => `${p}-${Date.now().toString(36)}-${++n}`;

async function world() {
  const { app, db } = stack!;
  const id = await seedIdentity(db);
  const { planId, versionId } = await createDraftPlanAndVersion(app, id.caseManager.token, id.learnerId);
  return { app, db, id, planId, versionId };
}

describe("family requests", () => {
  it("parent request → case-manager queue → acknowledge → respond → parent tracking", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db, id, versionId } = await world();
    const create = cid("create");
    const payload = { clientRequestId: create, topic: "support", concern: "Extra reading time is not happening in science.", evidence: "Two worksheets came home unfinished.", versionId };

    const res = await app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token), payload });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.headers["cache-control"]).toBe("private, no-store");
    const created = res.json();
    expect(created.request).toMatchObject({ state: "submitted", version: 1, topic: "support", routed: true, requesterRelationship: "guardian" });
    expect(created.request.reference).toMatch(/^FR-[A-Z2-9]{8}$/);
    expect(created.request).not.toHaveProperty("routedToPersonId");
    expect(created.history.map((e: { kind: string }) => e.kind)).toEqual(["submitted"]);
    const requestId = created.request.id as string;

    // Lost response → same id again: one request, the recorded answer.
    const retry = await app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token), payload });
    expect(retry.statusCode).toBe(200);
    expect(retry.json()).toMatchObject({ replayed: true, request: { id: requestId } });
    const reused = await app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token), payload: { ...payload, concern: "something else" } });
    expect(reused.statusCode).toBe(409);
    expect(reused.json().code).toBe("idempotency_key_conflict");

    // The case manager's queue carries it, with staff-side routing detail.
    const queue = (await app.inject({ method: "GET", url: "/api/iep/family-requests/queue", headers: H(id.caseManager.token) })).json();
    expect(queue.requests.map((r: { id: string }) => r.id)).toContain(requestId);
    expect(queue.requests.find((r: { id: string }) => r.id === requestId).routedToPersonId).toBe(id.caseManager.id);

    const ackId = cid("ack");
    const ack = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/acknowledge`, headers: H(id.caseManager.token), payload: { expectedVersion: 1, clientRequestId: ackId } });
    expect(ack.statusCode, ack.body).toBe(200);
    expect(ack.json()).toMatchObject({ replayed: false, request: { state: "acknowledged", version: 2 }, event: { seq: 2, kind: "acknowledged", actorSide: "staff" } });
    const ackRetry = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/acknowledge`, headers: H(id.caseManager.token), payload: { expectedVersion: 1, clientRequestId: ackId } });
    expect(ackRetry.json()).toMatchObject({ replayed: true, event: { seq: 2 } });
    const stale = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/respond`, headers: H(id.caseManager.token), payload: { expectedVersion: 1, body: "x" } });
    expect(stale.statusCode).toBe(409);
    expect(stale.json()).toMatchObject({ code: "stale_version", currentVersion: 2 });

    const respond = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/respond`, headers: H(id.caseManager.token), payload: { expectedVersion: 2, body: "Thank you. The science teacher now has the accommodation list; we will check in Friday." } });
    expect(respond.json().request).toMatchObject({ state: "responded", version: 3 });

    // Parent tracking: authoritative state + the full history, in order.
    const detail = (await app.inject({ method: "GET", url: `/api/iep/family-requests/${requestId}`, headers: H(id.guardian.token) })).json();
    expect(detail.request).toMatchObject({ state: "responded", reference: created.request.reference });
    expect(detail.history.map((e: { kind: string }) => e.kind)).toEqual(["submitted", "acknowledged", "staff_response"]);
    expect(detail.history[2].body).toMatch(/science teacher/);

    // The family answers back; it returns to review; staff close it.
    const reply = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/reply`, headers: H(id.guardian.token), payload: { expectedVersion: 3, body: "Thanks — Friday works." } });
    expect(reply.json().request).toMatchObject({ state: "in_review", version: 4 });
    const close = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/close`, headers: H(id.caseManager.token), payload: { expectedVersion: 4 } });
    expect(close.json().request.state).toBe("closed");
    const after = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/withdraw`, headers: H(id.guardian.token), payload: { expectedVersion: 5 } });
    expect(after.statusCode).toBe(409);
    expect(after.json().code).toBe("illegal_transition");

    // One outbox row per recorded transition (retries published nothing extra).
    const out = await db.select({ eventType: spedOutbox.eventType }).from(spedOutbox).where(eq(spedOutbox.tenantId, id.tenantId));
    const familyEvents = out.map((o) => o.eventType).filter((t) => t.startsWith("iep.family_request."));
    expect(familyEvents.sort()).toEqual(
      ["iep.family_request.submitted", "iep.family_request.acknowledged", "iep.family_request.staff_response", "iep.family_request.family_reply", "iep.family_request.closed"].sort(),
    );
  }, 60_000);

  it("concurrent duplicate submits create one request", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, id } = await world();
    const payload = { clientRequestId: cid("dup"), topic: "meeting", concern: "Can we meet before the review?" };
    const results = await Promise.all([1, 2, 3].map(() => app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token), payload })));
    const ids = new Set(results.map((r) => r.json().request?.id));
    expect(ids.size).toBe(1);
    expect(results.filter((r) => r.statusCode === 201)).toHaveLength(1);
    const list = (await app.inject({ method: "GET", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token) })).json();
    expect(list.requests).toHaveLength(1);
  }, 60_000);

  it("withdraw, amend rules, and who may act", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db, id } = await world();
    const created = (await app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token), payload: { clientRequestId: cid("w"), topic: "goal", concern: "The reading goal seems too easy." } })).json();
    const rid = created.request.id as string;

    const amend = await app.inject({ method: "POST", url: `/api/iep/family-requests/${rid}/amend`, headers: H(id.guardian.token), payload: { expectedVersion: 1, concern: "The reading goal seems too easy for her now." } });
    expect(amend.json().request).toMatchObject({ concern: "The reading goal seems too easy for her now.", state: "submitted", version: 2 });

    // A classroom teacher cannot see it at all; the guardian cannot act as staff.
    expect((await app.inject({ method: "GET", url: `/api/iep/family-requests/${rid}`, headers: H(id.teacher.token) })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: `/api/iep/family-requests/${rid}/acknowledge`, headers: H(id.teacher.token), payload: { expectedVersion: 2 } })).statusCode).toBe(404);
    const selfAck = await app.inject({ method: "POST", url: `/api/iep/family-requests/${rid}/acknowledge`, headers: H(id.guardian.token), payload: { expectedVersion: 2 } });
    expect(selfAck.statusCode).toBe(403);
    // Staff cannot withdraw on the family's behalf.
    expect((await app.inject({ method: "POST", url: `/api/iep/family-requests/${rid}/withdraw`, headers: H(id.caseManager.token), payload: { expectedVersion: 2 } })).statusCode).toBe(403);

    // A same-tenant stranger and another tenant's guardian are refused without learning anything.
    const [stranger] = await db.insert(users).values({ tenantId: id.tenantId, name: "Stranger", role: "PARENT", email: `stranger-${crypto.randomUUID()}@test.local`, emailVerified: true }).returning();
    const strangerToken = await signJWT({ sub: stranger!.id, tenantId: id.tenantId, role: "PARENT" }, "30m");
    expect((await app.inject({ method: "GET", url: `/api/iep/family-requests/${rid}`, headers: H(strangerToken) })).statusCode).toBe(404);
    expect((await app.inject({ method: "GET", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(strangerToken) })).statusCode).toBe(403);
    expect((await app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(strangerToken), payload: { clientRequestId: cid("s"), topic: "other", concern: "x" } })).statusCode).toBe(403);
    const other = await seedIdentity(db);
    expect((await app.inject({ method: "GET", url: `/api/iep/family-requests/${rid}`, headers: H(other.guardian.token) })).statusCode).toBe(404);

    const withdraw = await app.inject({ method: "POST", url: `/api/iep/family-requests/${rid}/withdraw`, headers: H(id.guardian.token), payload: { expectedVersion: 2, reason: "Talked to the teacher directly." } });
    expect(withdraw.json().request).toMatchObject({ state: "withdrawn" });
    const late = await app.inject({ method: "POST", url: `/api/iep/family-requests/${rid}/amend`, headers: H(id.guardian.token), payload: { expectedVersion: 3, concern: "again" } });
    expect(late.json().code).toBe("illegal_transition");
  }, 60_000);

  it("after an age-of-majority transfer the guardian loses the request; the eligible student can file", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db, id, planId } = await world();
    const created = (await app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token), payload: { clientRequestId: cid("t"), topic: "child", concern: "Before the transfer." } })).json();
    await db.update(spedIepPlans).set({ rightsTransferredAt: new Date() }).where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, id.tenantId)));

    expect((await app.inject({ method: "GET", url: `/api/iep/family-requests/${created.request.id}`, headers: H(id.guardian.token) })).statusCode).toBe(404);
    expect((await app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token), payload: { clientRequestId: cid("t2"), topic: "other", concern: "x" } })).statusCode).toBe(403);

    const [learner] = await db.select().from(learners).where(eq(learners.id, id.learnerId));
    const studentToken = await signJWT({ sub: learner!.userId!, tenantId: id.tenantId, role: "LEARNER", learnerId: id.learnerId }, "30m");
    const own = await app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(studentToken), payload: { clientRequestId: cid("t3"), topic: "goal", concern: "I want to work on my own schedule goal." } });
    expect(own.statusCode, own.body).toBe(201);
    expect(own.json().request.requesterRelationship).toBe("self");
    // The case manager still sees both on the learner.
    const all = (await app.inject({ method: "GET", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.caseManager.token) })).json();
    expect(all.requests).toHaveLength(2);
  }, 60_000);
  it("attachments: only the sender's own scan-clean attachment uploads for this learner are accepted; the record keeps what was attached after the document is deleted", async (ctx) => {
    if (!stack) return ctx.skip(skipReason);
    const { app, db, id } = await world();
    const other = await seedIdentity(db);
    /** A row as assessment-svc's scanned upload leaves it. */
    const document = async (over: Partial<typeof iepSourceDocuments.$inferInsert> = {}) => {
      const [doc] = await db
        .insert(iepSourceDocuments)
        .values({ tenantId: id.tenantId, learnerId: id.learnerId, uploadedBy: id.guardian.id, fileName: "evaluation-letter.pdf", mimeType: "application/pdf", sizeBytes: 2048, sha256: "a".repeat(64), storageKey: `test/${crypto.randomUUID()}`, scanStatus: "clean", extractionStatus: "skipped", retentionMode: "record_attachment", ...over })
        .returning();
      return doc!.id;
    };
    const good = await document();
    const refused: [string, string][] = [
      [await document({ scanStatus: "pending_scan" }), "not_scanned_clean"],
      [await document({ scanStatus: "infected" }), "not_scanned_clean"],
      [await document({ retentionMode: "transient_delete" }), "not_an_attachment_upload"], // an IEP import, not an attachment
      [await document({ uploadedBy: id.caseManager.id }), "not_uploaded_by_you"],
      [await document({ learnerId: other.learnerId, tenantId: other.tenantId }), "not_found"], // another family's document
      [await document({ deletedAt: new Date(), scanStatus: "deleted" }), "not_found"],
      [crypto.randomUUID(), "not_found"],
      ["not-an-id", "not_found"],
    ];
    const create = (evidenceRefs: string[], clientRequestId = cid("attach")) =>
      app.inject({ method: "POST", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token), payload: { clientRequestId, topic: "service", concern: "Speech sessions were missed in March.", evidenceRefs } });

    // One bad reference refuses the whole message; nothing is created.
    for (const [documentId, reason] of refused) {
      const res = await create([good, documentId]);
      expect(res.statusCode, res.body).toBe(400);
      expect(res.json()).toMatchObject({ code: "evidence_ref_invalid", issues: [{ documentId, reason }] });
    }
    expect((await app.inject({ method: "GET", url: `/api/iep/learners/${id.learnerId}/family-requests`, headers: H(id.guardian.token) })).json().requests).toHaveLength(0);
    expect((await create(Array.from({ length: 6 }, () => crypto.randomUUID()))).statusCode).toBe(400); // more than five

    const key = cid("attach");
    const created = await create([good], key);
    expect(created.statusCode, created.body).toBe(201);
    const requestId = created.json().request.id as string;
    expect(created.json().history[0].attachments).toEqual([
      { documentId: good, fileName: "evaluation-letter.pdf", mimeType: "application/pdf", sizeBytes: 2048, sha256: "a".repeat(64), available: true, downloadPath: `/api/iep/documents/${good}/download` },
    ]);
    // A retry is the same request; the same id with different attachments is not.
    expect((await create([good], key)).json()).toMatchObject({ replayed: true, request: { id: requestId } });
    expect((await create([], key)).json().code).toBe("idempotency_key_conflict");

    // The case manager sees the same attachment on the routed request.
    const staffView = await app.inject({ method: "GET", url: `/api/iep/family-requests/${requestId}`, headers: H(id.caseManager.token) });
    expect(staffView.json().history[0].attachments[0]).toMatchObject({ documentId: good, available: true });

    // A reply can carry another; staff messages never carry attachments.
    const second = await document({ fileName: "attendance-log.pdf" });
    const ack = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/acknowledge`, headers: H(id.caseManager.token), payload: { expectedVersion: 1, evidenceRefs: [good] } });
    expect(ack.statusCode, ack.body).toBe(200);
    expect(ack.json().event.attachments).toEqual([]);
    const badReply = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/reply`, headers: H(id.guardian.token), payload: { expectedVersion: 2, body: "Here is the log.", evidenceRefs: [refused[0]![0]] } });
    expect(badReply.statusCode, badReply.body).toBe(400);
    const reply = await app.inject({ method: "POST", url: `/api/iep/family-requests/${requestId}/reply`, headers: H(id.guardian.token), payload: { expectedVersion: 2, body: "Here is the log.", evidenceRefs: [second] } });
    expect(reply.statusCode, reply.body).toBe(200);
    expect(reply.json().event.attachments[0]).toMatchObject({ documentId: second, fileName: "attendance-log.pdf", available: true });

    // The guardian deletes the first document: the request still names it, as no longer available.
    await db.update(iepSourceDocuments).set({ deletedAt: new Date(), scanStatus: "deleted" }).where(eq(iepSourceDocuments.id, good));
    const after = await app.inject({ method: "GET", url: `/api/iep/family-requests/${requestId}`, headers: H(id.guardian.token) });
    expect(after.json().history[0].attachments[0]).toMatchObject({ documentId: good, fileName: "evaluation-letter.pdf", available: false, downloadPath: null });
    expect(after.json().history.at(-1).attachments[0]).toMatchObject({ documentId: second, available: true });

    // What is stored is the reference, never the bytes or a storage location.
    const events = await db.select().from(spedFamilyRequestEvents).where(eq(spedFamilyRequestEvents.requestId, requestId));
    expect(JSON.stringify(events.map((e) => e.evidenceRefs))).not.toMatch(/storageKey|test\//);
  });
});
