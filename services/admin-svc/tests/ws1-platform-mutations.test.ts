/**
 * Redesign addendum C2/C3/C4 (workstream WS1) — admin-svc.
 *
 * Mutations (DB-backed, real Postgres):
 *   - platform config apply/rollback, collaboration limits PUT and email
 *     retry return the OperationReceipt `{operationId, actor:{id,
 *     displayName}, at, result, auditStatus, auditRef}` next to their
 *     unchanged body fields; the receipt row, the hash-chained audit row and
 *     the mutation commit together;
 *   - an audit failure (forced with a targeted BEFORE INSERT trigger on
 *     admin_audit_log) rolls the mutation back and answers 503;
 *   - collaboration limits PUT refuses without a fresh step-up (typed 401
 *     step_up_required naming the HIGH_RISK_OPERATIONS key) and persists
 *     reason / reference / effectiveDate;
 *   - email retry supersedes the failed row and writes a NEW attempt row;
 *   - platform-scoped receipts are re-readable at their receiptPath.
 * Reads (no database needed for the failure half):
 *   - settings reads answer 503 temporarily_unavailable on read failure,
 *     never 200 + [], and carry readAt on success.
 *
 * Set WS1_FIXTURE_DIR to capture server-produced payloads as JSON files.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const SKIP = !process.env.DATABASE_URL;
const FIXTURE_DIR = process.env.WS1_FIXTURE_DIR;
const FAIL_MARKER = "ws1-fail-audit";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function capture(name: string, res: { statusCode: number; json: () => unknown }) {
  if (!FIXTURE_DIR) return;
  mkdirSync(FIXTURE_DIR, { recursive: true });
  writeFileSync(
    path.join(FIXTURE_DIR, `${name}.json`),
    JSON.stringify({ status: res.statusCode, body: res.json() }, null, 2) + "\n",
  );
}

/** A db handle whose every query throws — the read-failure case. */
const brokenDb: any = new Proxy(
  {},
  {
    get: () => () => {
      throw new Error("db down");
    },
  },
);

function assertReceipt(receipt: any, expect: { actorId: string; displayName: string | null }) {
  assert.ok(receipt, "receipt present");
  assert.match(receipt.operationId, UUID_RE);
  assert.equal(receipt.actor.id, expect.actorId);
  assert.equal(receipt.actor.displayName, expect.displayName);
  assert.notEqual(receipt.actor.displayName, expect.actorId, "displayName is never the id");
  assert.ok(!Number.isNaN(Date.parse(receipt.at)), "at is ISO");
  assert.equal(receipt.result, "ok");
  assert.equal(receipt.auditStatus, "confirmed");
  assert.match(String(receipt.auditRef), UUID_RE);
}

let shared: Awaited<ReturnType<typeof boot>> | null = null;

async function boot() {
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase, users } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  await ensureStubIdentity();
  const { registerPlatformConfigRoutes } = await import("../src/routes/platform-config.js");
  const { registerCollaborationLimitRoutes } = await import("../src/routes/collaboration-limits.js");
  const { registerSettingsRoutes } = await import("../src/routes/settings.js");
  const { registerPlatformReceiptRoutes } = await import("../src/routes/platform-receipts.js");
  const { db, teardown } = await provisionTestDatabase();

  // Targeted audit failure: only rows whose details carry the marker fail,
  // so parallel suites on the same database are unaffected.
  await db.execute(
    sql.raw(`
      CREATE OR REPLACE FUNCTION ws1_test_fail_audit() RETURNS trigger AS $$
      BEGIN
        IF NEW.details::text LIKE '%${FAIL_MARKER}%' THEN
          RAISE EXCEPTION 'ws1 test: audit store unavailable';
        END IF;
        RETURN NEW;
      END $$ LANGUAGE plpgsql;
      DROP TRIGGER IF EXISTS ws1_test_fail_audit ON admin_audit_log;
      CREATE TRIGGER ws1_test_fail_audit BEFORE INSERT ON admin_audit_log
        FOR EACH ROW EXECUTE FUNCTION ws1_test_fail_audit();
    `),
  );

  const app = Fastify({ logger: false });
  registerPlatformConfigRoutes(app, db);
  registerCollaborationLimitRoutes(app, db);
  registerSettingsRoutes(app, db);
  registerPlatformReceiptRoutes(app, db);
  await app.ready();

  const [operator] = await db
    .insert(users)
    .values({
      email: `ws1-operator-${Date.now()}-${Math.random()}@aivo.dev`,
      name: "Wren Operator",
      role: "PLATFORM_ADMIN",
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({ sub: operator.id, role: "PLATFORM_ADMIN", email: operator.email } as any);
  const stepUp = () =>
    signJWT({ purpose: "step-up", token_use: "step_up", scope: "config:update" } as any, "5m");
  const wrongScope = await signJWT(
    { purpose: "step-up", token_use: "step_up", scope: "tenant:suspend" } as any,
    "5m",
  );
  const districtToken = await signJWT({
    sub: crypto.randomUUID(),
    role: "DISTRICT_ADMIN",
    tenantId: crypto.randomUUID(),
  } as any);
  return {
    app,
    db,
    teardown,
    operator,
    auth: { authorization: `Bearer ${token}` },
    districtAuth: { authorization: `Bearer ${districtToken}` },
    stepUp,
    wrongScope,
  };
}

async function shared_() {
  if (!shared) shared = await boot();
  return shared;
}

after(async () => {
  if (!shared) return;
  const { sql } = await import("drizzle-orm");
  await shared.db.execute(sql.raw(`DROP TRIGGER IF EXISTS ws1_test_fail_audit ON admin_audit_log`));
  await shared.app.close();
  await shared.teardown();
  shared = null;
});

async function receiptRow(db: any, operationId: string) {
  const { operationReceipts } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(operationReceipts).where(eq(operationReceipts.operationId, operationId));
  return row;
}

async function auditRow(db: any, id: string) {
  const { adminAuditLog } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(adminAuditLog).where(eq(adminAuditLog.id, id));
  return row;
}

// ── Platform config apply / rollback ──────────────────────────────────────

test("platform config apply returns {version, operation, receipt}; receipt row is platform-scoped and re-readable", { skip: SKIP }, async () => {
  const { app, db, auth, operator, stepUp } = await shared_();
  const res = await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/operational/apply",
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { values: { jobRetryLimit: 4 }, justification: "Raise retries for the nightly sync", changeRef: "CHG-7001" },
  });
  assert.equal(res.statusCode, 200, res.body);
  capture("platform-config-apply.200", res);
  const body = res.json() as any;
  assert.equal(typeof body.version, "number", "existing {version} field kept");
  assertReceipt(body.receipt, { actorId: operator.id, displayName: "Wren Operator" });
  assert.equal(body.receipt.actionKey, "platform.config.apply");
  assert.equal(body.receipt.reason, "Raise retries for the nightly sync");
  assert.equal(body.receipt.reference, "CHG-7001");
  assert.equal(body.receipt.receiptPath, `/api/admin-svc/platform/receipts/${body.receipt.operationId}`);
  assert.equal(body.operation.receiptPath, body.receipt.receiptPath);
  assert.equal(body.operation.persistenceStatus, "committed");

  const row = await receiptRow(db, body.receipt.operationId);
  assert.equal(row.tenantId, null, "platform-scoped receipt never lands in a tenant index");
  assert.equal(row.auditRef, body.receipt.auditRef);
  const audit = await auditRow(db, body.receipt.auditRef);
  assert.equal(audit.action, "PLATFORM_CONFIG_APPLIED");
  assert.equal((audit.details as any).operationId, body.receipt.operationId);

  const read = await app.inject({ method: "GET", url: body.receipt.receiptPath, headers: auth });
  assert.equal(read.statusCode, 200, read.body);
  capture("platform-receipt-read.200", read);
  const r = read.json() as any;
  assert.deepEqual(r.receipt, body.receipt);
  assert.ok(r.readAt);
  assert.ok(r.diff.some((d: any) => d.field === "jobRetryLimit" && d.after === "4"));
});

test("platform config apply: step-up refusal is typed and writes nothing", { skip: SKIP }, async () => {
  const { app, auth, wrongScope } = await shared_();
  const before = (await app.inject({ method: "GET", url: "/api/admin-svc/platform-config", headers: auth })).json() as any;
  const res = await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/operational/apply",
    headers: { ...auth, "x-step-up-token": wrongScope },
    payload: { values: { jobRetryLimit: 9 }, justification: "Should not land", changeRef: "CHG-7002" },
  });
  assert.equal(res.statusCode, 401, res.body);
  capture("platform-config-apply.401-step-up", res);
  assert.deepEqual(res.json(), {
    error: "step_up_required",
    code: "step_up_required",
    scope: "config:update",
    operation: "config.write",
  });
  const after_ = (await app.inject({ method: "GET", url: "/api/admin-svc/platform-config", headers: auth })).json() as any;
  const v = (b: any) => b.domains.find((d: any) => d.key === "operational").version;
  assert.equal(v(after_), v(before));
});

test("platform config apply: an audit failure rolls the version back and answers 503", { skip: SKIP }, async () => {
  const { app, auth, stepUp } = await shared_();
  const version = async () =>
    ((await app.inject({ method: "GET", url: "/api/admin-svc/platform-config", headers: auth })).json() as any)
      .domains.find((d: any) => d.key === "operational").version;
  const v0 = await version();
  const res = await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/operational/apply",
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { values: { jobRetryLimit: 7 }, justification: `fail please ${FAIL_MARKER}`, changeRef: "CHG-7003" },
  });
  assert.equal(res.statusCode, 503, res.body);
  capture("platform-config-apply.503-audit", res);
  assert.equal((res.json() as any).code, "temporarily_unavailable");
  assert.equal((res.json() as any).persisted, false);
  assert.equal(await version(), v0, "no version row survived the failed audit");
});

test("platform config apply: Idempotency-Key replays the committed response", { skip: SKIP }, async () => {
  const { app, auth, stepUp } = await shared_();
  const key = `ws1-${crypto.randomUUID()}`;
  const payload = { values: { jobRetryLimit: 5 }, justification: "Idempotent apply check", changeRef: "CHG-7004" };
  const first = await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/operational/apply",
    headers: { ...auth, "x-step-up-token": await stepUp(), "idempotency-key": key },
    payload,
  });
  assert.equal(first.statusCode, 200, first.body);
  const second = await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/operational/apply",
    headers: { ...auth, "x-step-up-token": await stepUp(), "idempotency-key": key },
    payload,
  });
  assert.equal(second.statusCode, 200, second.body);
  const a = first.json() as any;
  const b = second.json() as any;
  assert.equal(b.version, a.version, "no second version");
  assert.deepEqual(b.receipt, a.receipt);
  assert.equal(b.operation.replayed, true);
});

test("platform config rollback returns a receipt naming the restored version", { skip: SKIP }, async () => {
  const { app, auth, operator, stepUp } = await shared_();
  const applied = await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/ai-config/apply",
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { values: { budgetWarnPct: 70 }, justification: "Warn earlier this term", changeRef: "CHG-7101" },
  });
  assert.equal(applied.statusCode, 200, applied.body);
  const v1 = (applied.json() as any).version;
  await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/ai-config/apply",
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { values: { budgetWarnPct: 90 }, justification: "Warn later again", changeRef: "CHG-7102" },
  });
  const res = await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/ai-config/rollback",
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { toVersion: v1, justification: "Revert the late warning" },
  });
  assert.equal(res.statusCode, 200, res.body);
  capture("platform-config-rollback.200", res);
  const body = res.json() as any;
  assertReceipt(body.receipt, { actorId: operator.id, displayName: "Wren Operator" });
  assert.equal(body.receipt.actionKey, "platform.config.rollback");
  assert.equal(body.receipt.reference, `rollback:v${v1}`);
  assert.equal(body.receipt.reason, `Rollback to v${v1}: Revert the late warning`);

  const missing = await app.inject({
    method: "POST",
    url: "/api/admin-svc/platform-config/ai-config/rollback",
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { toVersion: 999999 },
  });
  assert.equal(missing.statusCode, 404);
  capture("platform-config-rollback.404", missing);
  assert.equal((missing.json() as any).code, "version_not_found");
});

test("platform receipt read: unknown id is a typed 404; customer roles are refused", { skip: SKIP }, async () => {
  const { app, auth, districtAuth } = await shared_();
  const missing = await app.inject({
    method: "GET",
    url: `/api/admin-svc/platform/receipts/${crypto.randomUUID()}`,
    headers: auth,
  });
  assert.equal(missing.statusCode, 404);
  capture("platform-receipt-read.404", missing);
  assert.equal((missing.json() as any).code, "receipt_not_found");
  const denied = await app.inject({
    method: "GET",
    url: `/api/admin-svc/platform/receipts/${crypto.randomUUID()}`,
    headers: districtAuth,
  });
  assert.equal(denied.statusCode, 403);
  assert.equal((denied.json() as any).code, "permission_required");
});

// ── Collaboration limits PUT ──────────────────────────────────────────────

let contractN = 0;
async function makeContract(db: any) {
  const { tenants, enterpriseContracts } = await import("@aivo/db");
  contractN += 1;
  const [t] = await db
    .insert(tenants)
    .values({ name: `ws1-org-${Date.now()}-${contractN}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [c] = await db
    .insert(enterpriseContracts)
    .values({ tenantId: t.id, organizationName: "Riverbend ISD", status: "active" } as any)
    .returning();
  return { contractId: c.id as string, tenantId: t.id as string };
}

const LIMITS = {
  parentsPerLearner: 2,
  caregiversPerLearner: 3,
  parentInvitedTherapistsPerLearner: 1,
  parentInvitedTeachersPerLearner: 4,
};

test("collaboration limits PUT: step-up required (typed), reason required, nothing written", { skip: SKIP }, async () => {
  const { app, db, auth, stepUp } = await shared_();
  const { contractId } = await makeContract(db);
  const url = `/api/admin-svc/enterprise-contracts/${contractId}/collaboration-limits`;

  const noStepUp = await app.inject({
    method: "PUT",
    url,
    headers: auth,
    payload: { limits: LIMITS, reason: "Contract amendment 3" },
  });
  assert.equal(noStepUp.statusCode, 401, noStepUp.body);
  capture("collaboration-limits-put.401-step-up", noStepUp);
  assert.deepEqual(noStepUp.json(), {
    error: "step_up_required",
    code: "step_up_required",
    scope: "config:update",
    operation: "contract.collaboration_limits.write",
  });

  const noReason = await app.inject({
    method: "PUT",
    url,
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { limits: LIMITS },
  });
  assert.equal(noReason.statusCode, 400);
  assert.equal((noReason.json() as any).code, "reason_required");

  const future = await app.inject({
    method: "PUT",
    url,
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { limits: LIMITS, reason: "Scheduled change", effectiveDate: "2099-01-01" },
  });
  assert.equal(future.statusCode, 400);
  capture("collaboration-limits-put.400-future-date", future);
  assert.equal((future.json() as any).code, "effective_date_in_future");

  const get = await app.inject({ method: "GET", url, headers: auth });
  assert.equal((get.json() as any).collaborationLimitsProvisioned, false, "nothing was provisioned");

  const unknown = await app.inject({
    method: "PUT",
    url: `/api/admin-svc/enterprise-contracts/${crypto.randomUUID()}/collaboration-limits`,
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { limits: LIMITS, reason: "No such contract" },
  });
  assert.equal(unknown.statusCode, 404);
  assert.equal((unknown.json() as any).code, "contract_not_found");
});

test("collaboration limits PUT: receipt + persisted reason/reference/effectiveDate, receipt in the customer tenant", { skip: SKIP }, async () => {
  const { app, db, auth, operator, stepUp } = await shared_();
  const { contractId, tenantId } = await makeContract(db);
  const url = `/api/admin-svc/enterprise-contracts/${contractId}/collaboration-limits`;
  const res = await app.inject({
    method: "PUT",
    url,
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: {
      limits: LIMITS,
      allow: { allowTherapistInvitations: false },
      contractVersion: "2026-amend.3",
      reason: "Amendment 3 raises caregiver seats",
      reference: "SF-OPP-4411",
      effectiveDate: "2026-09-01",
    },
  });
  assert.equal(res.statusCode, 200, res.body);
  capture("collaboration-limits-put.200", res);
  const body = res.json() as any;
  // Existing fields unchanged.
  assert.equal(body.status, "provisioned");
  assert.equal(body.contractId, contractId);
  assert.equal(body.collaborationLimitsProvisioned, true);
  assert.equal(body.limits.caregiversPerLearner, 3);
  assert.equal(body.allow.allowTherapistInvitations, false);
  // Additive.
  assertReceipt(body.receipt, { actorId: operator.id, displayName: "Wren Operator" });
  assert.equal(body.receipt.actionKey, "contract.collaboration_limits.write");
  assert.equal(body.receipt.reason, "Amendment 3 raises caregiver seats");
  assert.equal(body.receipt.reference, "SF-OPP-4411");
  assert.equal(body.receipt.receiptPath, `/admin/receipts/${body.receipt.operationId}`);
  assert.equal(body.change.effectiveAt, "2026-09-01T00:00:00.000Z");
  assert.equal(body.change.operationId, body.receipt.operationId);

  const row = await receiptRow(db, body.receipt.operationId);
  assert.equal(row.tenantId, tenantId, "receipt belongs to the governed tenant");

  const get = await app.inject({ method: "GET", url, headers: auth });
  assert.equal(get.statusCode, 200);
  capture("collaboration-limits-get.200", get);
  const g = get.json() as any;
  assert.ok(g.readAt);
  assert.deepEqual(g.change, body.change);
});

test("collaboration limits PUT: an audit failure rolls the limits back (503)", { skip: SKIP }, async () => {
  const { app, db, auth, stepUp } = await shared_();
  const { contractId } = await makeContract(db);
  const url = `/api/admin-svc/enterprise-contracts/${contractId}/collaboration-limits`;
  const res = await app.inject({
    method: "PUT",
    url,
    headers: { ...auth, "x-step-up-token": await stepUp() },
    payload: { limits: LIMITS, reason: `Should roll back ${FAIL_MARKER}` },
  });
  assert.equal(res.statusCode, 503, res.body);
  capture("collaboration-limits-put.503-audit", res);
  assert.equal((res.json() as any).code, "temporarily_unavailable");
  const get = (await app.inject({ method: "GET", url, headers: auth })).json() as any;
  assert.equal(get.collaborationLimitsProvisioned, false, "provisioning rolled back with the audit");
  assert.equal(get.limits.parentsPerLearner, null);
  assert.equal(get.change.reason, null);
});

// ── Email retry ───────────────────────────────────────────────────────────

async function failedEmail(db: any, status = "failed") {
  const { emailOutbox } = await import("@aivo/db");
  const [row] = await db
    .insert(emailOutbox)
    .values({
      sendKind: "template",
      toEmail: `ws1-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`,
      templateAlias: "verify_email",
      templateModel: { name: "Sam" },
      dedupeKey: `ws1-dedupe-${crypto.randomUUID()}`,
      status,
      attempt: 3,
      lastError: "provider 503",
    } as any)
    .returning();
  return row;
}

test("email retry supersedes the failed row and queues a NEW attempt with a receipt", { skip: SKIP }, async () => {
  const { app, db, auth, operator } = await shared_();
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const original = await failedEmail(db);
  const res = await app.inject({
    method: "POST",
    url: `/api/admin-svc/settings/emails/${original.id}/retry`,
    headers: auth,
    payload: { reason: "Provider outage resolved", reference: "INC-2231" },
  });
  assert.equal(res.statusCode, 200, res.body);
  capture("email-retry.200", res);
  const body = res.json() as any;
  assert.notEqual(body.email.id, original.id, "a NEW row carries the attempt");
  assert.equal(body.email.status, "pending");
  assert.equal(body.email.attempt, 0);
  assert.equal(body.email.retryOf, original.id);
  assert.equal(body.supersededEmail.id, original.id);
  assert.equal(body.supersededEmail.status, "superseded");
  assert.equal(body.supersededEmail.supersededBy, body.email.id);
  assertReceipt(body.receipt, { actorId: operator.id, displayName: "Wren Operator" });
  assert.equal(body.receipt.reason, "Provider outage resolved");
  assert.equal(body.receipt.reference, "INC-2231");

  const [oldRow] = await db.select().from(emailOutbox).where(eq(emailOutbox.id, original.id));
  assert.equal(oldRow.lastError, "provider 503", "the failure is preserved on the superseded row");
  assert.equal(oldRow.attempt, 3);
  const [newRow] = await db.select().from(emailOutbox).where(eq(emailOutbox.id, body.email.id));
  assert.equal(newRow.retryReason, "Provider outage resolved");
  assert.equal(newRow.retryReference, "INC-2231");
  assert.equal(newRow.retryOperationId, body.receipt.operationId);
  assert.equal(newRow.dedupeKey, null);
  assert.deepEqual(newRow.templateModel, { name: "Sam" });

  // The superseded row cannot be retried again.
  const again = await app.inject({
    method: "POST",
    url: `/api/admin-svc/settings/emails/${original.id}/retry`,
    headers: auth,
  });
  assert.equal(again.statusCode, 400);
  capture("email-retry.400-not-retryable", again);
  assert.equal((again.json() as any).code, "email_not_retryable");
});

test("email retry: an audit failure leaves the failed row untouched and adds no attempt", { skip: SKIP }, async () => {
  const { app, db, auth } = await shared_();
  const { emailOutbox } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const original = await failedEmail(db);
  const res = await app.inject({
    method: "POST",
    url: `/api/admin-svc/settings/emails/${original.id}/retry`,
    headers: auth,
    payload: { reason: `audit down ${FAIL_MARKER}` },
  });
  assert.equal(res.statusCode, 503, res.body);
  assert.equal((res.json() as any).code, "temporarily_unavailable");
  const [row] = await db.select().from(emailOutbox).where(eq(emailOutbox.id, original.id));
  assert.equal(row.status, "failed");
  assert.equal(row.supersededBy, null);
  const attempts = await db.select().from(emailOutbox).where(eq(emailOutbox.retryOf, original.id));
  assert.equal(attempts.length, 0);

  const missing = await app.inject({
    method: "POST",
    url: `/api/admin-svc/settings/emails/${crypto.randomUUID()}/retry`,
    headers: auth,
  });
  assert.equal(missing.statusCode, 404);
  assert.equal((missing.json() as any).code, "email_not_found");
});

// ── C4: settings reads fail closed and carry readAt ───────────────────────

async function readApp(db: any) {
  const Fastify = (await import("fastify")).default;
  const { registerSettingsRoutes } = await import("../src/routes/settings.js");
  const { registerApiKeyRoutes } = await import("../src/routes/api-keys.js");
  const { registerPlatformRoutes } = await import("../src/routes/platform.js");
  const app = Fastify({ logger: false });
  registerSettingsRoutes(app, db);
  registerApiKeyRoutes(app, db);
  registerPlatformRoutes(app, db);
  await app.ready();
  return app;
}

async function operatorAuth() {
  const { signJWT } = await import("@aivo/security");
  const token = await signJWT({
    sub: "00000000-0000-4000-8000-00000000c4c4",
    role: "PLATFORM_ADMIN",
    email: "c4@aivo.dev",
  } as any);
  return { authorization: `Bearer ${token}` };
}

const C4_READS = [
  ["webhooks", "/api/admin-svc/settings/webhooks", "webhooks"],
  ["api-keys", "/api/admin-svc/api-keys", "keys"],
  ["notification-prefs", "/api/admin-svc/me/notification-prefs", "prefs"],
  ["emails", "/api/admin-svc/settings/emails", "rows"],
] as const;

test("C4: every settings read answers 503 temporarily_unavailable when its source fails — never 200 + []", async () => {
  const app = await readApp(brokenDb);
  const auth = await operatorAuth();
  try {
    for (const [name, url] of C4_READS) {
      const res = await app.inject({ method: "GET", url, headers: auth });
      assert.equal(res.statusCode, 503, `${name}: ${res.body}`);
      const body = res.json() as any;
      assert.equal(body.code, "temporarily_unavailable", name);
      assert.equal(body.retryable, true, name);
      capture(`settings-${name}.503`, res);
    }
  } finally {
    await app.close();
  }
});

test("C4: settings reads carry readAt on success", { skip: SKIP }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const app = await readApp(db);
  const auth = await operatorAuth();
  try {
    for (const [name, url, key] of C4_READS) {
      const res = await app.inject({ method: "GET", url, headers: auth });
      assert.equal(res.statusCode, 200, `${name}: ${res.body}`);
      const body = res.json() as any;
      assert.ok(!Number.isNaN(Date.parse(body.readAt)), `${name} readAt`);
      assert.ok(Array.isArray(body[key]), `${name} keeps its list field`);
      if (name === "notification-prefs") {
        assert.equal(body.customized, false);
        capture("settings-notification-prefs.200", res);
      }
    }
  } finally {
    await app.close();
    await closeDb(db);
  }
});
