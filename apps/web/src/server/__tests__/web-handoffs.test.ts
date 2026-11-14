import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "../core/rbac";
import type { Db } from "../db/client";
import { createTestDb } from "../db/client";
import { auditEvents, webHandoffs } from "../db/schema";
import { and, asc, eq, sql } from "drizzle-orm";
import { verifyAuditChain } from "../core/audit";
import { createHandoff, readHandoff, completeHandoff } from "../services/handoffs";
import { POST as create } from "../../app/api/handoffs/route";
import { GET as get } from "../../app/api/handoffs/[id]/route";
import { POST as complete } from "../../app/api/handoffs/[id]/complete/route";

let db: Db;
let actor: Actor | null;
const owner: Actor = { id: "teacher-1", role: "teacher", tenantId: "tenant-1" };
vi.mock("../db/client", async (original) => ({ ...await original<typeof import("../db/client")>(), getDb: async () => db }));
vi.mock("../core/http", async (original) => ({ ...await original<typeof import("../core/http")>(), getActor: async () => actor }));
const request = (body?: unknown) => new Request("https://example.test/api/handoffs", { method: "POST", body: JSON.stringify(body ?? { destination: "/teacher/access" }) });
const context = (id: string) => ({ params: Promise.resolve({ id }) });
beforeAll(async () => {
  db = await createTestDb();
  // Failure injection lives in the database: a refused write fails the real
  // statement inside the real transaction, so what is asserted afterwards is
  // what the database actually kept.
  await db.execute(sql`CREATE FUNCTION test_refuse_write() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'injected failure: % on % refused', TG_OP, TG_TABLE_NAME; END; $$ LANGUAGE plpgsql`);
});
beforeEach(() => { actor = { ...owner }; vi.restoreAllMocks(); });

describe("web handoffs service and session routes", () => {
  it("creates a pending receipt with a server UUID and a 30 minute expiry, ignoring body identity", async () => {
    const response = await create(request({ destination: "/teacher/access?learner=a", tenantId: "forged", actorUserId: "other" }));
    expect(response.status).toBe(201);
    const { data: { handoff } } = await response.json();
    expect(handoff).toMatchObject({ status: "pending", completedAt: null, destination: "/teacher/access?learner=a" });
    expect(handoff.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(Date.parse(handoff.expiresAt) - Date.parse(handoff.issuedAt)).toBe(30 * 60 * 1000);
    expect(await readHandoff(owner, handoff.id, db)).toEqual(handoff);
    expect(await readHandoff({ ...owner, tenantId: "forged" }, handoff.id, db)).toBeNull();
  });
  it.each(["/teacher/quizzes/q/submissions/s?learner=l", "/teacher/review-queue?pendingOnly=1", "/therapist/iep-input/r?learner=l", "/teacher/access", "/teacher/syllabus?versionId=5b0c8c7e-1f1c-4a55-9d0f-2a4b8f6f0a11"])("accepts the approved destination %s", async (destination) => {
    expect((await create(request({ destination }))).status).toBe(201);
  });
  // The curriculum deep link is version-bound: no bare page, no extra or foreign query.
  it.each(["/teacher/syllabus", "/teacher/syllabus?versionId=", "/teacher/syllabus?versionId=a&next=/admin", "/teacher/syllabus?tab=mine", "/teacher/syllabus/x?versionId=a"])("rejects the unbound curriculum destination %s", async (destination) => {
    expect((await create(request({ destination }))).status).toBe(400);
  });
  it.each([null, 4, "", "https://evil.test/teacher/access", "//evil.test/teacher/access", "/teacher/access#hash", "/teacher/../admin", "/teacher/access\\evil", "/admin", "/teacher/access?x=" + "a".repeat(512)])("rejects an invalid destination %j with 400", async (destination) => {
    const response = await create(request({ destination }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ status: "error", error: { code: "invalid_destination" } });
  });
  it("rejects malformed JSON with 400", async () => {
    expect((await create(new Request("https://example.test", { method: "POST", body: "{" }))).status).toBe(400);
  });
  it.each([{ ...owner, tenantId: "tenant-2" }, { ...owner, id: "teacher-2" }])("hides receipts from a different tenant or actor", async (other) => {
    const handoff = (await createHandoff(owner, "/teacher/access", db))!;
    actor = other;
    for (const route of [get, complete]) {
      const response = await route(request(), context(handoff.id));
      expect(response.status).toBe(404);
      expect(await response.json()).toMatchObject({ error: { code: "handoff_not_found" } });
    }
  });
  it("returns 404 for an unknown receipt", async () => {
    expect((await get(request(), context("unknown"))).status).toBe(404);
  });
  it("completes a pending receipt through the route using database time", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", db))!;
    const response = await complete(request(), context(handoff.id));
    expect(response.status).toBe(200);
    const confirmed = (await response.json()).data.handoff;
    expect(confirmed).toMatchObject({ id: handoff.id, status: "completed" });
    expect(Date.parse(confirmed.completedAt)).toBeGreaterThanOrEqual(Date.parse(handoff.issuedAt));
    expect((await (await get(request(), context(handoff.id))).json()).data.handoff).toEqual(confirmed);
  });
  it("completes once and preserves the first completedAt across repeats and expiry", async () => {
    const now = new Date("2026-10-01T10:00:00.000Z");
    const handoff = (await createHandoff(owner, "/teacher/access", db, now))!;
    const first = await completeHandoff(owner, handoff.id, db, new Date(now.getTime() + 1000));
    expect(first?.status).toBe("completed");
    const response = await complete(request(), context(handoff.id));
    expect(response.status).toBe(200);
    expect((await response.json()).data.handoff).toEqual(first);
    expect(await completeHandoff(owner, handoff.id, db, new Date(now.getTime() + 60 * 60 * 1000))).toEqual(first);
  });
  it("returns 409 for an expired incomplete receipt and GET shows expired", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", db, new Date(Date.now() - 31 * 60 * 1000)))!;
    const response = await complete(request(), context(handoff.id));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "handoff_expired" } });
    const read = await get(request(), context(handoff.id));
    expect(read.headers.get("cache-control")).toBe("no-store");
    expect((await read.json()).data.handoff).toMatchObject({ status: "expired", completedAt: null });
  });
  it("uses the therapist layout's signed-in role too", async () => {
    actor = { ...owner, id: "therapist-1", role: "therapist" };
    expect((await create(request({ destination: "/therapist/iep-input/r?learner=l" }))).status).toBe(201);
  });
  it("requires a signed-in teacher or therapist", async () => {
    actor = null;
    expect((await create(request())).status).toBe(401);
    expect((await get(request(), context("unknown"))).status).toBe(401);
    expect((await complete(request(), context("unknown"))).status).toBe(401);
    actor = { ...owner, role: "parent" };
    expect((await create(request())).status).toBe(403);
  });
  it("audits the issue and the first completion only, without the destination's query", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access?learner=secret-learner", db))!;
    await completeHandoff(owner, handoff.id, db);
    await completeHandoff(owner, handoff.id, db);
    const rows = await db.select().from(auditEvents)
      .where(and(eq(auditEvents.tenantId, owner.tenantId), eq(auditEvents.subjectId, handoff.id)));
    expect(rows.map((r) => r.action).sort()).toEqual(["handoff.completed", "handoff.issued"]);
    for (const row of rows) {
      expect(row).toMatchObject({ actorId: owner.id, actorRole: "teacher", resource: `handoffs/${handoff.id}` });
      expect(row.details).toEqual({ destination: "/teacher/access" });
    }
  });
  it("returns unavailable on database failure", async () => {
    vi.spyOn(db, "select").mockImplementationOnce(() => { throw new Error("offline"); });
    const response = await get(request(), context("unknown"));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "temporarily_unavailable" } });
  });
});

describe("a hand-off write and its audit event commit together or not at all", () => {
  /** Every audit append fails in the database until `acceptWrites`. */
  const refuseAuditWrites = () => db.execute(sql`CREATE TRIGGER test_audit_refused BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION test_refuse_write()`);
  /** Every receipt write is accepted by its statement and refused when its transaction commits. */
  const refuseHandoffCommits = () => db.execute(sql`CREATE CONSTRAINT TRIGGER test_handoff_commit_refused AFTER INSERT OR UPDATE ON web_handoffs DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION test_refuse_write()`);
  const acceptWrites = async () => {
    await db.execute(sql`DROP TRIGGER IF EXISTS test_audit_refused ON audit_events`);
    await db.execute(sql`DROP TRIGGER IF EXISTS test_handoff_commit_refused ON web_handoffs`);
  };
  afterEach(acceptWrites);

  /** The stored receipt row itself, not the service's view of it. */
  const stored = async (id: string) => (await db.select().from(webHandoffs).where(eq(webHandoffs.id, id)))[0];
  /** Audit actions about one receipt in ANY tenant's chain, oldest first. */
  const actionsAbout = async (id: string) =>
    (await db.select({ action: auditEvents.action }).from(auditEvents).where(eq(auditEvents.subjectId, id)).orderBy(asc(auditEvents.occurredAt), asc(auditEvents.seq))).map((row) => row.action);
  /** Row counts across every tenant: nothing may land anywhere on a refused write. */
  const totals = async () => {
    const [{ receipts }] = await db.select({ receipts: sql<number>`count(*)::int` }).from(webHandoffs);
    const [{ audits }] = await db.select({ audits: sql<number>`count(*)::int` }).from(auditEvents);
    return { receipts, audits };
  };
  /** The tenant's chain verifies and has no gap or repeat left by a rolled-back append. */
  const expectIntactChain = async (tenantId = owner.tenantId) => {
    expect(await verifyAuditChain(db, tenantId)).toEqual({ ok: true });
    const seqs = (await db.select({ seq: auditEvents.seq }).from(auditEvents).where(eq(auditEvents.tenantId, tenantId)).orderBy(asc(auditEvents.seq))).map((row) => row.seq);
    expect(seqs).toEqual(seqs.map((_, index) => index + 1));
  };
  const unavailable = async (response: Response) => {
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ status: "error", error: { code: "temporarily_unavailable" } });
  };

  it("issues no receipt when its audit write fails, and a retry issues exactly one", async () => {
    const before = await totals();
    await refuseAuditWrites();
    await unavailable(await create(request({ destination: "/teacher/access?learner=a" })));
    await expect(createHandoff(owner, "/teacher/access", db)).rejects.toThrow(/injected failure: INSERT on audit_events refused/);
    expect(await totals()).toEqual(before);

    await acceptWrites();
    const retried = await create(request({ destination: "/teacher/access?learner=a" }));
    expect(retried.status).toBe(201);
    const { data: { handoff } } = await retried.json();
    expect(await totals()).toEqual({ receipts: before.receipts + 1, audits: before.audits + 1 });
    expect(await stored(handoff.id)).toMatchObject({ tenantId: owner.tenantId, actorUserId: owner.id, completedAt: null });
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);
    await expectIntactChain();
  });

  it("leaves the receipt pending when the completion's audit write fails, and a retry completes it exactly once", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access?learner=a", db))!;
    const pending = await stored(handoff.id);
    const before = await totals();
    await refuseAuditWrites();
    await unavailable(await complete(request(), context(handoff.id)));
    await expect(completeHandoff(owner, handoff.id, db)).rejects.toThrow(/injected failure: INSERT on audit_events refused/);
    expect(await stored(handoff.id)).toEqual(pending);
    expect(pending.completedAt).toBeNull();
    expect(await totals()).toEqual(before);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);

    await acceptWrites();
    const retried = await complete(request(), context(handoff.id));
    expect(retried.status).toBe(200);
    const confirmed = (await retried.json()).data.handoff;
    expect(confirmed).toMatchObject({ id: handoff.id, status: "completed" });
    const repeated = await complete(request(), context(handoff.id));
    expect(repeated.status).toBe(200);
    expect((await repeated.json()).data.handoff).toEqual(confirmed);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
    expect(await totals()).toEqual({ receipts: before.receipts, audits: before.audits + 1 });
    await expectIntactChain();
  });

  it("keeps no audit event when the receipt write is refused at commit", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", db))!;
    const pending = await stored(handoff.id);
    const before = await totals();
    await refuseHandoffCommits();
    await unavailable(await create(request()));
    await unavailable(await complete(request(), context(handoff.id)));
    expect(await totals()).toEqual(before);
    expect(await stored(handoff.id)).toEqual(pending);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);

    await acceptWrites();
    expect((await complete(request(), context(handoff.id))).status).toBe(200);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
    expect(await totals()).toEqual({ receipts: before.receipts, audits: before.audits + 1 });
    await expectIntactChain();
  });

  it("answers a repeat completion from the stored receipt without a second audit event", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", db))!;
    const first = await complete(request(), context(handoff.id));
    expect(first.status).toBe(200);
    const confirmed = (await first.json()).data.handoff;
    const completed = await stored(handoff.id);
    const after = await totals();
    // A repeat appends nothing, so it still answers while the audit store refuses writes.
    await refuseAuditWrites();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const repeat = await complete(request(), context(handoff.id));
      expect(repeat.status).toBe(200);
      expect((await repeat.json()).data.handoff).toEqual(confirmed);
    }
    expect(await completeHandoff(owner, handoff.id, db, new Date(Date.now() + 60 * 60 * 1000))).toEqual(confirmed);
    expect(await stored(handoff.id)).toEqual(completed);
    expect(await totals()).toEqual(after);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
    await acceptWrites();
    await expectIntactChain();
  });

  it.each<[string, Actor | null, number, string]>([
    ["no session", null, 401, "UNAUTHENTICATED"],
    ["a signed-in parent", { ...owner, role: "parent" }, 403, "FORBIDDEN"],
    ["the same user id in another tenant", { ...owner, tenantId: "tenant-2" }, 404, "handoff_not_found"],
    ["another teacher in the same tenant", { ...owner, id: "teacher-2" }, 404, "handoff_not_found"],
    ["another tenant's therapist", { id: "therapist-9", role: "therapist", tenantId: "tenant-2" }, 404, "handoff_not_found"],
  ])("refuses a completion by %s without an audit event or a state change", async (_who, other, status, code) => {
    const handoff = (await createHandoff(owner, "/teacher/access?learner=a", db))!;
    const pending = await stored(handoff.id);
    const before = await totals();
    actor = other;
    const refused = await complete(request(), context(handoff.id));
    expect(refused.status).toBe(status);
    expect(await refused.json()).toMatchObject({ status: "error", error: { code } });
    // The role gate is the route's; the service itself hides a receipt outside the actor's tenant and user id.
    if (other && (other.tenantId !== owner.tenantId || other.id !== owner.id)) expect(await completeHandoff(other, handoff.id, db)).toBeNull();
    expect(await stored(handoff.id)).toEqual(pending);
    expect(await totals()).toEqual(before);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);

    // The refusal consumed nothing: the receipt's own actor still completes it, once.
    actor = { ...owner };
    expect((await complete(request(), context(handoff.id))).status).toBe(200);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued", "handoff.completed"]);
    await expectIntactChain();
    await expectIntactChain("tenant-2");
  });

  it.each<[string, Actor | null, unknown, number, string]>([
    ["no session", null, { destination: "/teacher/access" }, 401, "UNAUTHENTICATED"],
    ["a signed-in parent", { ...owner, role: "parent" }, { destination: "/teacher/access" }, 403, "FORBIDDEN"],
    ["a destination outside the approved set", { ...owner }, { destination: "/admin" }, 400, "invalid_destination"],
  ])("refuses to issue for %s without a receipt or an audit event", async (_who, who, body, status, code) => {
    const before = await totals();
    actor = who;
    const refused = await create(request(body));
    expect(refused.status).toBe(status);
    expect(await refused.json()).toMatchObject({ status: "error", error: { code } });
    expect(await totals()).toEqual(before);
    await expectIntactChain();
  });

  it("refuses an expired completion without an audit event or a state change", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", db, new Date(Date.now() - 31 * 60 * 1000)))!;
    const expired = await stored(handoff.id);
    const before = await totals();
    const refused = await complete(request(), context(handoff.id));
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ status: "error", error: { code: "handoff_expired" } });
    // Database time and a caller-supplied time agree on the boundary: at the expiry instant it is already expired.
    expect(await completeHandoff(owner, handoff.id, db, expired.expiresAt)).toMatchObject({ status: "expired", completedAt: null });
    expect(await stored(handoff.id)).toEqual(expired);
    expect(expired.completedAt).toBeNull();
    expect(await totals()).toEqual(before);
    expect(await actionsAbout(handoff.id)).toEqual(["handoff.issued"]);
    await expectIntactChain();
  });
});
