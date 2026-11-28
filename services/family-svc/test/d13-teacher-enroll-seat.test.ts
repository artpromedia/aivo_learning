/**
 * D-13 (docs/qa/acceptance-ledger.md): POST /api/teacher/enroll assigns the
 * learner's contract seat through billing-svc after the enrollment commits.
 * An outcome without a seat is returned to the teacher, never silent.
 * Real Postgres on DATABASE_URL; billing-svc is a local HTTP stub.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function billingStub(status: number, body: unknown) {
  const calls: Array<{ url: string; body: any }> = [];
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      calls.push({ url: req.url ?? "", body: raw ? JSON.parse(raw) : null });
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, calls, close: () => new Promise<void>((r) => server.close(() => r())) };
}

async function enroll(stamp: string) {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerCollaborationRoutes(app);
  await app.ready();
  const [t] = await db.insert(tenants).values({ name: `d13-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const [teacher] = await db
    .insert(users)
    .values({ tenantId: t.id, name: "Ms. Seat", role: "TEACHER", email: `d13-teacher-${stamp}@test.local` } as any)
    .returning();
  const token = await signJWT({ sub: teacher.id, role: "TEACHER", tenantId: t.id, email: teacher.email }, "5m");
  const res = await app.inject({
    method: "POST",
    url: "/api/teacher/enroll",
    headers: { authorization: `Bearer ${token}` },
    payload: { learnerName: "Seat Student", gradeLevel: "Grade 4", parentEmail: `d13-parent-${stamp}@test.local` },
  });
  await app.close();
  await (db as any).$client?.end?.({ timeout: 2 });
  return { res, tenantId: t.id };
}

test("D-13: an assigned seat is returned with its contract", { skip: SKIP }, async () => {
  const stub = await billingStub(201, { ok: true, contractId: "c-1" });
  const prev = process.env.BILLING_SVC_URL;
  process.env.BILLING_SVC_URL = stub.url;
  try {
    const { res, tenantId } = await enroll(`${Date.now()}-a`);
    assert.equal(res.statusCode, 201, res.body);
    assert.deepEqual(res.json().seat, { assigned: true, contractId: "c-1" });
    assert.equal(stub.calls.length, 1);
    assert.equal(stub.calls[0].url, `/api/billing/internal/seats/${tenantId}/assign`);
    assert.equal(stub.calls[0].body.learnerId, res.json().learner.id);
  } finally {
    process.env.BILLING_SVC_URL = prev;
    await stub.close();
  }
});

test("D-13: an exhausted pool is returned to the teacher with billing-svc's code", { skip: SKIP }, async () => {
  const stub = await billingStub(409, { ok: false, code: "seat_pool_exhausted", error: "full" });
  const prev = process.env.BILLING_SVC_URL;
  process.env.BILLING_SVC_URL = stub.url;
  try {
    const { res } = await enroll(`${Date.now()}-b`);
    assert.equal(res.statusCode, 201, res.body);
    assert.deepEqual(res.json().seat, { assigned: false, reason: "seat_pool_exhausted" });
  } finally {
    process.env.BILLING_SVC_URL = prev;
    await stub.close();
  }
});

test("D-13: an unconfigured seat service is reported, not hidden", { skip: SKIP }, async () => {
  const prev = process.env.BILLING_SVC_URL;
  delete process.env.BILLING_SVC_URL;
  try {
    const { res } = await enroll(`${Date.now()}-c`);
    assert.equal(res.statusCode, 201, res.body);
    assert.deepEqual(res.json().seat, { assigned: false, reason: "seat_service_unconfigured" });
  } finally {
    if (prev !== undefined) process.env.BILLING_SVC_URL = prev;
  }
});
