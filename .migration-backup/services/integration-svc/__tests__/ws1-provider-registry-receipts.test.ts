/**
 * Redesign addendum C2/C3 (workstream WS1) — provider registry create and
 * publish, against real Postgres (skips without a database).
 *
 *   - both refuse without a fresh step-up grant: typed 401
 *     `step_up_required` naming the HIGH_RISK_OPERATIONS key; nothing is
 *     written;
 *   - both return the OperationReceipt `{operationId, actor:{id,
 *     displayName}, at, result, auditStatus, auditRef}` next to their
 *     existing body fields; the registry write, the admin_audit_log row and
 *     the platform-scoped operation_receipts row commit together;
 *   - an audit failure (targeted BEFORE INSERT trigger) rolls the write
 *     back and answers 503.
 *
 * Set WS1_FIXTURE_DIR to capture the server-produced payloads.
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { eq, inArray, sql } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  adminAuditLog,
  closeDb,
  createDb,
  integrationProviders,
  integrationProviderTestReceipts,
  integrationProviderVersions,
  operationReceipts,
  users,
} from "@aivo/db";
import { buildApp } from "../src/server.js";
import { InMemorySyncQueue } from "../src/queue/retry.js";
import { dbSuiteDatabaseUrl } from "../src/__tests__/helpers/db-gate.js";
import { startStepUpStub, stepUpGrant } from "../src/__tests__/helpers/step-up-stub.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const describeIf = URL ? describe : describe.skip;
const RUN = randomUUID().slice(0, 8);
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

describeIf("provider registry create/publish: step-up + receipts (real Postgres)", () => {
  let db: ReturnType<typeof createDb>;
  let app: FastifyInstance;
  let stub: FastifyInstance;
  let operatorId: string;
  let auth: Record<string, string>;
  const createdIds: string[] = [];

  const definition = (canonicalId: string, extra: Record<string, unknown> = {}) => ({
    canonicalId,
    displayName: "Canvas (North District)",
    adapterFamily: "canvas_lms",
    capabilities: ["COURSE_DISCOVERY", "CLASSWORK_READ"],
    approvedOrigins: ["https://canvas-north.example.com"],
    requiredScopes: ["url:https://canvas-north.example.com"],
    secretRefs: ["canvas-north/api-token"],
    ...extra,
  });

  async function create(canonicalId: string, extra: Record<string, unknown> = {}) {
    const res = await app.inject({
      method: "POST",
      url: "/api/platform/providers",
      headers: { ...auth, "x-step-up-token": await stepUpGrant() },
      payload: definition(canonicalId, extra),
    });
    if (res.statusCode === 201) createdIds.push((res.json() as any).provider.id);
    return res;
  }

  async function validated(canonicalId: string) {
    const created = await create(canonicalId);
    expect(created.statusCode).toBe(201);
    const id = (created.json() as any).provider.id;
    const tested = await app.inject({ method: "POST", url: `/api/platform/providers/${id}/test`, headers: auth });
    expect((tested.json() as any).lifecycle).toBe("VALIDATED");
    return id as string;
  }

  beforeAll(async () => {
    stub = await startStepUpStub();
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
        DROP TRIGGER IF EXISTS ws1_test_fail_audit_ix ON admin_audit_log;
        CREATE TRIGGER ws1_test_fail_audit_ix BEFORE INSERT ON admin_audit_log
          FOR EACH ROW EXECUTE FUNCTION ws1_test_fail_audit();
      `),
    );
    const [operator] = await db
      .insert(users)
      .values({
        email: `ws1-ix-${RUN}@aivo.dev`,
        name: "Ines Integrations",
        role: "PLATFORM_ADMIN",
      } as any)
      .returning();
    operatorId = operator.id;
    auth = { authorization: `Bearer ${await signJWT({ sub: operatorId, role: "PLATFORM_ADMIN" } as any)}` };
    app = await buildApp({ skipAuth: true, db, queue: new InMemorySyncQueue() });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ws1_test_fail_audit_ix ON admin_audit_log`));
    if (createdIds.length > 0) {
      await db.delete(integrationProviderTestReceipts).where(inArray(integrationProviderTestReceipts.providerId, createdIds));
      await db.delete(integrationProviderVersions).where(inArray(integrationProviderVersions.providerId, createdIds));
      await db.delete(integrationProviders).where(inArray(integrationProviders.id, createdIds));
    }
    await closeDb(db);
    await stub.close();
  });

  it("create: refuses without (or with a wrong-scope) step-up — typed, nothing written", async () => {
    const canonicalId = `ws1-nostepup-${RUN}`;
    const none = await app.inject({
      method: "POST",
      url: "/api/platform/providers",
      headers: auth,
      payload: definition(canonicalId),
    });
    expect(none.statusCode).toBe(401);
    capture("provider-create.401-step-up", none);
    expect(none.json()).toEqual({
      error: "step_up_required",
      code: "step_up_required",
      scope: "config:update",
      operation: "integration.provider.create",
    });
    const wrong = await app.inject({
      method: "POST",
      url: "/api/platform/providers",
      headers: { ...auth, "x-step-up-token": await stepUpGrant("tenant:suspend") },
      payload: definition(canonicalId),
    });
    expect(wrong.statusCode).toBe(401);
    const rows = await db.select().from(integrationProviders).where(eq(integrationProviders.canonicalId, canonicalId));
    expect(rows.length).toBe(0);
  });

  it("create: 201 keeps {provider}, adds {operation, receipt}; audit + platform receipt commit with it", async () => {
    const res = await create(`ws1-create-${RUN}`, { reason: "Onboard North District Canvas", reference: "IMPL-88" });
    expect(res.statusCode).toBe(201);
    capture("provider-create.201", res);
    const body = res.json() as any;
    expect(body.provider.canonicalId).toBe(`ws1-create-${RUN}`);
    expect(body.provider.lifecycle).toBe("NEEDS_CONFIGURATION");
    expect(body.receipt.operationId).toMatch(UUID_RE);
    expect(body.receipt.actor).toEqual({ id: operatorId, displayName: "Ines Integrations" });
    expect(body.receipt.result).toBe("ok");
    expect(body.receipt.auditStatus).toBe("confirmed");
    expect(body.receipt.auditRef).toMatch(UUID_RE);
    expect(body.receipt.reason).toBe("Onboard North District Canvas");
    expect(body.receipt.reference).toBe("IMPL-88");
    expect(body.receipt.receiptPath).toBe(`/api/admin-svc/platform/receipts/${body.receipt.operationId}`);
    const [row] = await db
      .select()
      .from(operationReceipts)
      .where(eq(operationReceipts.operationId, body.receipt.operationId));
    expect(row.tenantId).toBeNull();
    expect(row.resourceId).toBe(body.provider.id);
    const [audit] = await db.select().from(adminAuditLog).where(eq(adminAuditLog.id, body.receipt.auditRef));
    expect(audit.action).toBe("integration.provider.created");

    const dup = await create(`ws1-create-${RUN}`);
    expect(dup.statusCode).toBe(409);
    capture("provider-create.409-duplicate", dup);
    expect((dup.json() as any).error).toBe("canonical_id_taken");
    expect((dup.json() as any).code).toBe("canonical_id_taken");
  });

  it("create: an audit failure rolls the provider back (503)", async () => {
    const canonicalId = `ws1-auditfail-${RUN}`;
    const res = await create(canonicalId, { reason: `audit down ${FAIL_MARKER}` });
    expect(res.statusCode).toBe(503);
    capture("provider-create.503-audit", res);
    expect((res.json() as any).code).toBe("temporarily_unavailable");
    const rows = await db.select().from(integrationProviders).where(eq(integrationProviders.canonicalId, canonicalId));
    expect(rows.length).toBe(0);
  });

  it("publish: step-up refusal is typed; with step-up the receipt sits next to {provider, affectedConnections, scopeDelta}", async () => {
    const id = await validated(`ws1-publish-${RUN}`);
    const refused = await app.inject({ method: "POST", url: `/api/platform/providers/${id}/publish`, headers: auth });
    expect(refused.statusCode).toBe(401);
    capture("provider-publish.401-step-up", refused);
    expect((refused.json() as any).operation).toBe("integration.provider.publish");
    const still = await db.select().from(integrationProviders).where(eq(integrationProviders.id, id));
    expect(still[0].lifecycle).toBe("VALIDATED");

    const res = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${id}/publish`,
      headers: { ...auth, "x-step-up-token": await stepUpGrant() },
      payload: { reason: "Pilot sign-off received" },
    });
    expect(res.statusCode).toBe(200);
    capture("provider-publish.200", res);
    const body = res.json() as any;
    expect(body.provider.lifecycle).toBe("PUBLISHED");
    expect(body.affectedConnections).toBe(0);
    expect(body.scopeDelta.added).toContain("url:https://canvas-north.example.com");
    expect(body.receipt.actor).toEqual({ id: operatorId, displayName: "Ines Integrations" });
    expect(body.receipt.auditStatus).toBe("confirmed");
    expect(body.receipt.reason).toBe("Pilot sign-off received");
    const [audit] = await db.select().from(adminAuditLog).where(eq(adminAuditLog.id, body.receipt.auditRef));
    expect(audit.action).toBe("integration.provider.published");
    expect((audit.details as any).operationId).toBe(body.receipt.operationId);
  });

  it("publish: an audit failure leaves the provider VALIDATED with no published snapshot (503)", async () => {
    const id = await validated(`ws1-pubfail-${RUN}`);
    const res = await app.inject({
      method: "POST",
      url: `/api/platform/providers/${id}/publish`,
      headers: { ...auth, "x-step-up-token": await stepUpGrant() },
      payload: { reason: `audit down ${FAIL_MARKER}` },
    });
    expect(res.statusCode).toBe(503);
    const [row] = await db.select().from(integrationProviders).where(eq(integrationProviders.id, id));
    expect(row.lifecycle).toBe("VALIDATED");
    const versions = await db
      .select()
      .from(integrationProviderVersions)
      .where(eq(integrationProviderVersions.providerId, id));
    expect(versions.length).toBe(0);
  });
});
