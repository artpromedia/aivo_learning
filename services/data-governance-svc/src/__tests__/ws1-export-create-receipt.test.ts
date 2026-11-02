/**
 * Redesign addendum C2 (workstream WS1) — export job create, durable path.
 *
 * Against real Postgres (skips without DATABASE_URL): the export_jobs row,
 * the hash-chained admin_audit_log append (its id stored in
 * export_jobs.audit_ref) and the operation receipt commit in ONE
 * transaction. The 201 keeps `{ id }` and adds `{ operation, receipt }`.
 * An audit failure (forced by a targeted BEFORE INSERT trigger) leaves no
 * job and answers 503; a refused step-up is typed and writes nothing; an
 * Idempotency-Key replays the committed response.
 *
 * Set WS1_FIXTURE_DIR to capture the server-produced payloads.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import { sql, eq } from "drizzle-orm";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { signJWT } from "@aivo/security";
import {
  adminAuditLog,
  closeDb,
  createDb,
  exportJobs,
  operationReceipts,
  tenants,
  users,
} from "@aivo/db";
import { registerExportJobRoutes } from "../routes/export-jobs.js";
import { initExportJobStoreFromDb, clearExportJobStoreForTest } from "../services/export-job-store.js";

const URL = process.env.DATABASE_URL ?? "";
const describeIf = URL ? describe : describe.skip;
const FAIL_MARKER = "ws1-fail-audit";
const FIXTURE_DIR = process.env.WS1_FIXTURE_DIR;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function capture(name: string, res: { statusCode: number; json: () => unknown }) {
  if (!FIXTURE_DIR) return;
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(FIXTURE_DIR, `${name}.json`),
    JSON.stringify({ status: res.statusCode, body: res.json() }, null, 2) + "\n",
  );
}

describeIf("export job create: synchronous audit + receipt (real Postgres)", () => {
  let db: ReturnType<typeof createDb>;
  let app: FastifyInstance;
  let stub: FastifyInstance;
  let tmpDir: string;
  let tenantId: string;
  let actorId: string;
  let operatorId: string;
  let customer: Record<string, string>;
  let platform: Record<string, string>;

  const stepUpFor = (sub: string) =>
    signJWT({ sub, purpose: "step-up", token_use: "step_up", scope: "data:export" } as any);

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ws1-export-"));
    process.env.DGOV_EXPORT_LOCAL_DIR = tmpDir;
    delete process.env.DGOV_EXPORT_S3_BUCKET;

    stub = Fastify({ logger: false });
    stub.post("/api/auth/step-up/verify-internal", async (req: any) => {
      const b = (req.body || {}) as { token?: string; scope?: string; callerSub?: string };
      if (!b.token || !b.scope || !b.callerSub) return { valid: false };
      try {
        const p: any = await (await import("@aivo/security")).verifyJWT(b.token, { tokenUse: "exchange" });
        if (p?.purpose !== "step-up" || p?.scope !== b.scope) return { valid: false };
        return { valid: true, jti: p.jti, scope: p.scope };
      } catch {
        return { valid: false };
      }
    });
    await stub.listen({ port: 0, host: "127.0.0.1" });
    process.env.IDENTITY_SVC_URL = `http://127.0.0.1:${(stub.server.address() as { port: number }).port}`;
    process.env.INTERNAL_SERVICE_KEY = process.env.INTERNAL_SERVICE_KEY || "aivo-internal-dev-key";

    db = createDb(URL);
    await db.execute(
      sql.raw(`
        CREATE OR REPLACE FUNCTION ws1_test_fail_audit() RETURNS trigger AS $$
        BEGIN
          IF NEW.details::text LIKE '%${FAIL_MARKER}%' THEN
            RAISE EXCEPTION 'ws1 test: audit store unavailable';
          END IF;
          RETURN NEW;
        END $$ LANGUAGE plpgsql;
        DROP TRIGGER IF EXISTS ws1_test_fail_audit_dg ON admin_audit_log;
        CREATE TRIGGER ws1_test_fail_audit_dg BEFORE INSERT ON admin_audit_log
          FOR EACH ROW EXECUTE FUNCTION ws1_test_fail_audit();
      `),
    );
    const [t] = await db
      .insert(tenants)
      .values({ name: `ws1-dg-${Date.now()}`, type: "B2B_DISTRICT" } as any)
      .returning();
    tenantId = t.id;
    const [u] = await db
      .insert(users)
      .values({
        tenantId,
        email: `ws1-da-${Date.now()}@district.test`,
        name: "Dana District",
        role: "DISTRICT_ADMIN",
      } as any)
      .returning();
    actorId = u.id;
    operatorId = crypto.randomUUID(); // a platform principal with no users row
    customer = { "x-actor-id": actorId, "x-actor-role": "district_admin", "x-tenant-id": tenantId };
    platform = { "x-actor-id": operatorId, "x-actor-role": "platform_admin", "x-tenant-id": tenantId };

    initExportJobStoreFromDb(db);
    app = Fastify({ logger: false });
    registerEnterpriseAuthHook(app, {
      sourceService: "data-governance-svc",
      skipPaths: ["/api/governance/exports/download"],
    });
    registerExportJobRoutes(app as any, db);
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await db?.execute(sql.raw(`DROP TRIGGER IF EXISTS ws1_test_fail_audit_dg ON admin_audit_log`));
    clearExportJobStoreForTest();
    await closeDb(db);
    await stub?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("customer create: 201 keeps {id}, adds {operation, receipt}; audit_ref and receipt commit with the job", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: customer,
      payload: { dataset: "org.staff", fields: ["name", "email"], reason: "Quarterly staff roster review" },
    });
    expect(res.statusCode).toBe(201);
    capture("export-create-customer.201", res);
    const body = res.json() as any;
    expect(body.id).toMatch(UUID_RE);
    expect(body.receipt.operationId).toMatch(UUID_RE);
    expect(body.receipt.actor).toEqual({ id: actorId, displayName: "Dana District" });
    expect(body.receipt.result).toBe("ok");
    expect(body.receipt.auditStatus).toBe("confirmed");
    expect(body.receipt.auditRef).toMatch(UUID_RE);
    expect(body.receipt.reason).toBe("Quarterly staff roster review");
    expect(body.receipt.receiptPath).toBe(`/admin/receipts/${body.receipt.operationId}`);
    expect(body.operation.persistenceStatus).toBe("committed");

    const [job] = await db.select().from(exportJobs).where(eq(exportJobs.id, body.id));
    expect(job.auditRef).toBe(body.receipt.auditRef);
    const [audit] = await db.select().from(adminAuditLog).where(eq(adminAuditLog.id, body.receipt.auditRef));
    expect(audit.action).toBe("export_job_requested");
    expect(audit.tenantId).toBe(tenantId);
    const [row] = await db
      .select()
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, body.receipt.operationId));
    expect(row.tenantId).toBe(tenantId);
    expect(row.resourceId).toBe(body.id);

    const list = await app.inject({ method: "GET", url: "/api/governance/org/exports", headers: customer });
    const listed = (list.json() as any).jobs.find((j: any) => j.id === body.id);
    expect(listed.auditRef).toBe(body.receipt.auditRef);
  });

  it("platform create: step-up refusal is typed and writes nothing; with step-up the receipt is platform-scoped", async () => {
    const before = await db.select().from(exportJobs).where(eq(exportJobs.requestedBy, operatorId));
    const refused = await app.inject({
      method: "POST",
      url: "/api/governance/exports",
      headers: platform,
      payload: { dataset: "platform.tenants", reason: "Board pack tenant list" },
    });
    expect(refused.statusCode).toBe(401);
    capture("export-create-platform.401-step-up", refused);
    expect(refused.json()).toEqual({
      error: "step_up_required",
      code: "step_up_required",
      scope: "data:export",
      operation: "data.export",
    });
    const mid = await db.select().from(exportJobs).where(eq(exportJobs.requestedBy, operatorId));
    expect(mid.length).toBe(before.length);

    const res = await app.inject({
      method: "POST",
      url: "/api/governance/exports",
      headers: { ...platform, "x-step-up-token": await stepUpFor(operatorId) },
      payload: { dataset: "platform.tenants", reason: "Board pack tenant list" },
    });
    expect(res.statusCode).toBe(201);
    capture("export-create-platform.201", res);
    const body = res.json() as any;
    // No users row for this principal: displayName is null, never the id.
    expect(body.receipt.actor).toEqual({ id: operatorId, displayName: null });
    expect(body.receipt.receiptPath).toBe(`/api/admin-svc/platform/receipts/${body.receipt.operationId}`);
    const [row] = await db
      .select()
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, body.receipt.operationId));
    expect(row.tenantId).toBeNull();
  });

  it("an audit failure leaves no job and answers 503", async () => {
    const reason = `Audit outage check ${FAIL_MARKER} ${crypto.randomUUID()}`;
    const res = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: customer,
      payload: { dataset: "org.staff", reason },
    });
    expect(res.statusCode).toBe(503);
    capture("export-create-customer.503-audit", res);
    expect((res.json() as any).code).toBe("temporarily_unavailable");
    const rows = await db.select().from(exportJobs).where(eq(exportJobs.reason, reason));
    expect(rows.length).toBe(0);
  });

  it("Idempotency-Key replays the committed job instead of creating a second", async () => {
    const key = `ws1-${crypto.randomUUID()}`;
    const reason = `Idempotent export check ${key}`;
    const payload = { dataset: "org.staff", reason };
    const first = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: { ...customer, "idempotency-key": key },
      payload,
    });
    const second = await app.inject({
      method: "POST",
      url: "/api/governance/org/exports",
      headers: { ...customer, "idempotency-key": key },
      payload,
    });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect((second.json() as any).id).toBe((first.json() as any).id);
    expect((second.json() as any).operation.replayed).toBe(true);
    const rows = await db.select().from(exportJobs).where(eq(exportJobs.reason, reason));
    expect(rows.length).toBe(1);
  });
});
