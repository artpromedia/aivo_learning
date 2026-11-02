import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "../core/rbac";
import type { Db } from "../db/client";
import { createTestDb } from "../db/client";
import { and, eq } from "drizzle-orm";
import { auditEvents } from "../db/schema";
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
beforeAll(async () => { db = await createTestDb(); });
beforeEach(() => { actor = { ...owner }; vi.restoreAllMocks(); });
const auditsFor = (id: string) => db.select().from(auditEvents).where(and(eq(auditEvents.tenantId, owner.tenantId), eq(auditEvents.subjectId, id)));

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
  it.each(["/teacher/quizzes/q/submissions/s?learner=l", "/teacher/review-queue?pendingOnly=1", "/therapist/iep-input/r?learner=l", "/teacher/access"])("accepts the approved destination %s", async (destination) => {
    expect((await create(request({ destination }))).status).toBe(201);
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
  it("audits issuance and the first completion only, without the destination query", async () => {
    const response = await create(request({ destination: "/teacher/access?learner=l-9" }));
    const { data: { handoff } } = await response.json();
    expect(await auditsFor(handoff.id)).toEqual([expect.objectContaining({ action: "issue_web_handoff", resource: "web/handoff", actorId: owner.id, actorRole: "teacher", details: { destinationPath: "/teacher/access" } })]);
    await complete(request(), context(handoff.id));
    await complete(request(), context(handoff.id));
    expect((await auditsFor(handoff.id)).map((row) => row.action).sort()).toEqual(["complete_web_handoff", "issue_web_handoff"]);
    expect((await verifyAuditChain(db, owner.tenantId)).ok).toBe(true);
  });
  it("writes no audit event for an expired or foreign completion", async () => {
    const handoff = (await createHandoff(owner, "/teacher/access", db, new Date(Date.now() - 31 * 60 * 1000)))!;
    expect((await complete(request(), context(handoff.id))).status).toBe(409);
    actor = { ...owner, id: "teacher-2" };
    expect((await complete(request(), context(handoff.id))).status).toBe(404);
    expect((await auditsFor(handoff.id)).map((row) => row.action)).toEqual(["issue_web_handoff"]);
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
  it("returns unavailable on database failure", async () => {
    vi.spyOn(db, "select").mockImplementationOnce(() => { throw new Error("offline"); });
    const response = await get(request(), context("unknown"));
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "temporarily_unavailable" } });
  });
});
