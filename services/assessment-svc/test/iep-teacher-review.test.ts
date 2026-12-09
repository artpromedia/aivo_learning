import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dbSuiteSkip } from "./helpers/db-gate.js";

test("teacher IEP upload and review require a live grant even with an accepted roster link", { skip: dbSuiteSkip() }, async (t) => {
  const { createDb, tenants, users, learners, learnerTeachers, learnerAccessGrants } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { eq } = await import("drizzle-orm");
  const Fastify = (await import("fastify")).default;
  const multipart = (await import("@fastify/multipart")).default;
  const { registerIepDocumentRoutes } = await import("../src/routes/iep-documents.js");
  const dir = await mkdtemp(join(tmpdir(), "teacher-record-"));
  const scanner = createServer(socket => {
    socket.on("error", () => {});
    socket.once("data", () => socket.write("stream: OK\0"));
  });
  await new Promise<void>(resolve => scanner.listen(0, "127.0.0.1", resolve));
  const env = {
    IEP_DOCS_DATA_DIR: dir, IEP_AV_REQUIRED: "true", CLAMAV_HOST: "127.0.0.1",
    CLAMAV_PORT: String((scanner.address() as AddressInfo).port),
  };
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  t.after(async () => {
    await app.close();
    await (db as any).$client?.end?.({ timeout: 2 });
    scanner.close();
    await rm(dir, { recursive: true, force: true });
  });
  for (const [key, value] of Object.entries(env)) {
    const before = process.env[key];
    t.after(() => { if (before === undefined) delete process.env[key]; else process.env[key] = before; });
    process.env[key] = value;
  }
  await app.register(multipart);
  (app as any).db = db;
  await registerIepDocumentRoutes(app);
  const stamp = crypto.randomUUID();
  const [tenant] = await db.insert(tenants).values({ name: stamp, type: "B2B_DISTRICT" }).returning();
  const tenantId = tenant!.id;
  const [adult, teacher, student] = await db.insert(users).values(
    (["PARENT", "TEACHER", "LEARNER"] as const).map(role => ({ tenantId, role, name: role, email: role + stamp + "@test.local" })),
  ).returning();
  const [child] = await db.insert(learners).values({
    tenantId, userId: student!.id, parentId: adult!.id, name: "Test learner", gradeLevel: "3",
  }).returning();
  const learnerId = child!.id;
  const userId = teacher!.id;
  await db.insert(learnerTeachers).values({
    tenantId, learnerId, teacherUserId: userId, teacherEmail: teacher!.email!, invitedBy: adult!.id,
    source: "parent_invited", status: "ACCEPTED",
  });
  const [grant] = await db.insert(learnerAccessGrants).values({
    tenantId, learnerId, userId, grantedBy: adult!.id, invitationSource: "parent_invited",
    relationship: "parent_invited_teacher", status: "ACCEPTED",
  }).returning();
  const token = await signJWT({ sub: userId, role: "TEACHER", tenantId }, "5m");
  const headers = { authorization: `Bearer ${token}` };
  const form = new FormData();
  form.append("learnerId", learnerId);
  form.append("text", "Accommodations: extended time (1.5x), text-to-speech.");
  const request = new Request("http://localhost/", { method: "POST", body: form });
  const payload = Buffer.from(await request.arrayBuffer());
  const upload = () => app.inject({
    method: "POST", url: "/api/iep/documents", payload,
    headers: { ...headers, "content-type": request.headers.get("content-type")! },
  });
  const response = await upload();
  assert.equal(response.statusCode, 200, response.body);
  const { ingestion, document } = response.json();
  assert.equal(document.scanStatus, "clean");
  const url = `/api/iep/ingestions/${ingestion.id}`;
  const decide = () => app.inject({
    method: "POST", url: `${url}/items/${ingestion.items[0].id}/decision`, headers, payload: { decision: "accepted" },
  });
  const review = await decide();
  assert.equal(review.statusCode, 200, review.body);
  await db.update(learnerAccessGrants).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(learnerAccessGrants.id, grant!.id));
  assert.equal((await upload()).statusCode, 403);
  assert.equal((await app.inject({ method: "GET", url, headers })).statusCode, 404);
  assert.equal((await decide()).statusCode, 404);
  const finalize = await app.inject({
    method: "POST", url: `${url}/finalize`, headers, payload: { expectedReview: review.json().reviewToken },
  });
  assert.equal(finalize.statusCode, 404);

  // A renewed grant allows the same review to finish, with no duplicate evidence on retry.
  await db.update(learnerAccessGrants).set({ expiresAt: null }).where(eq(learnerAccessGrants.id, grant!.id));
  let current = review.json();
  for (const item of current.items.slice(1)) {
    const rejected = await app.inject({
      method: "POST", url: `${url}/items/${item.id}/decision`, headers, payload: { decision: "rejected" },
    });
    assert.equal(rejected.statusCode, 200, rejected.body);
    current = rejected.json();
  }
  const save = () => app.inject({
    method: "POST", url: `${url}/finalize`, headers, payload: { expectedReview: current.reviewToken },
  });
  const recorded = await save();
  assert.equal(recorded.statusCode, 200, recorded.body);
  const saved = recorded.json();
  assert.equal(saved.learnerId, learnerId);
  assert.equal(saved.acceptedItems.length, 1);
  assert.ok(saved.officialEvidence.bundleSnapshotId);
  const replay = (await save()).json();
  assert.equal(replay.officialEvidence.bundleSnapshotId, saved.officialEvidence.bundleSnapshotId);
  assert.equal(replay.officialEvidence.inserted, 0);
});
