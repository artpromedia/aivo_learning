import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";

test("resuming an official review requires the same authorized uploader, role, learner and clean live source", { skip: dbSuiteSkip() }, async t => {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users, learners, learnerTeachers, iepSourceDocuments, iepIngestions,
    iepIngestionItems } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");
  const { registerIepDocumentRoutes } = await import("../src/routes/iep-documents.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  t.after(async () => {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
  });
  (app as any).db = db;
  await registerIepDocumentRoutes(app);
  const tenantId = randomUUID(), learnerId = randomUUID();
  const parent = randomUUID(), teacher = randomUUID(), student = randomUUID();
  await db.insert(tenants).values({ id: tenantId, name: "Review " + tenantId });
  await db.insert(users).values([parent, teacher, student].map((id, i) => ({
    id, tenantId, name: "Test", email: id + "@test.local", role: (["PARENT", "TEACHER", "LEARNER"] as const)[i]!,
  })));
  await db.insert(learners).values({ id: learnerId, tenantId, userId: student, parentId: parent, name: "Test" });
  await db.insert(learnerTeachers).values({
    tenantId, learnerId, teacherEmail: teacher + "@test.local", teacherUserId: teacher, invitedBy: parent, status: "ACCEPTED",
  });
  const sourceDocumentId = randomUUID(), id = randomUUID();
  await db.insert(iepSourceDocuments).values({
    id: sourceDocumentId, tenantId, learnerId, uploadedBy: parent, fileName: "test.txt", mimeType: "text/plain",
    sizeBytes: 42, sha256: "a".repeat(64), storageKey: id, scanStatus: "clean", extractionStatus: "complete",
  });
  await db.insert(iepIngestions).values({ id, tenantId, learnerId, sourceDocumentId, createdBy: parent });
  await db.insert(iepIngestionItems).values({ tenantId, ingestionId: id, kind: "goal", text: "Test statement" });

  const scope = (actor: string, role: string, learner = learnerId) => createHash("sha256")
    .update(JSON.stringify(["official-review-v1", tenantId, actor, role, learner])).digest("hex");
  const get = async (actor: string, role: "PARENT" | "TEACHER", key?: string) => {
    const token = await signJWT({ sub: actor, role, tenantId }, "5m");
    return app.inject({ method: "GET", url: `/api/iep/ingestions/${id}${key ? "?resumeScope=" + key : ""}`,
      headers: { authorization: "Bearer " + token } });
  };
  const resume = () => get(parent, "PARENT", scope(parent, "PARENT"));
  const current = await resume();
  assert.equal(current.statusCode, 200, current.body);
  assert.equal(current.json().resumeVerified, true);
  assert.equal(current.json().sourceText, "");
  assert.equal(current.json().counts.pending, 1);
  assert.match(String(current.headers["cache-control"]), /no-store/);
  assert.equal((await get(teacher, "TEACHER")).statusCode, 200);
  assert.equal((await get(teacher, "TEACHER", scope(teacher, "TEACHER"))).statusCode, 404);
  assert.equal((await get(parent, "PARENT", scope(parent, "TEACHER"))).statusCode, 404);
  assert.equal((await get(parent, "PARENT", scope(parent, "PARENT", randomUUID()))).statusCode, 404);
  for (const change of [{ privateFamily: true }, { deletedAt: new Date() }, { scanStatus: "pending_scan" },
    { uploadedBy: teacher }, { extractionStatus: "unavailable" }]) {
    await db.update(iepSourceDocuments).set({ privateFamily: false, deletedAt: null, scanStatus: "clean",
      uploadedBy: parent, extractionStatus: "complete", ...change }).where(eq(iepSourceDocuments.id, sourceDocumentId));
    const refused = await resume();
    assert.equal(refused.statusCode, 404);
    assert.doesNotMatch(refused.body, /Test statement/);
  }
  await db.update(iepSourceDocuments).set({ extractionStatus: "complete" }).where(eq(iepSourceDocuments.id, sourceDocumentId));
  await db.update(iepIngestions).set({ status: "done" }).where(eq(iepIngestions.id, id));
  assert.equal((await resume()).statusCode, 404);
});
