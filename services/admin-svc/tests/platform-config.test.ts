/**
 * Versioned platform-config domains (design doc 05 §C; packet A5/C).
 *
 * Pure tests (always run): the six-domain registry and the typed
 * validate/diff helpers. DB-backed tests (skipped without DATABASE_URL):
 * the legacy (non-workforce) plane's contract since the workforce authority
 * landed —
 *   - the registry read and the dry-run validate answer only live workforce
 *     authority (legacy-register dispositions configRegistry /
 *     configValidation): a legacy PLATFORM_ADMIN bearer is refused 403 and
 *     served nothing; the workforce-authorized half (masked values, bounded
 *     history, audit in the same transaction) is
 *     workforce-config-transaction.test.ts;
 *   - apply and rollback are RETIRED (disposition "retired"): every caller
 *     gets 403 governed_workflow_required before step-up, validation or the
 *     domain lookup runs, and no version / audit row is written.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

// ── Pure helpers (always run) ───────────────────────────────────────────────

test("registry: exactly the six design domains, unique keys, typed defaults", async () => {
  const { CONFIG_DOMAINS } = await import("../src/routes/platform-config.js");
  const keys = CONFIG_DOMAINS.map((d) => d.key);
  assert.deepEqual(
    [...keys].sort(),
    ["ai-config", "billing-policy", "feature-flags-link", "operational", "platform-limits", "security-policy"],
  );
  assert.equal(new Set(keys).size, 6);
  for (const d of CONFIG_DOMAINS) {
    assert.ok(d.label, `${d.key} has a label`);
    assert.ok(Object.keys(d.defaults).length > 0, `${d.key} has defaults`);
    for (const v of Object.values(d.defaults)) {
      assert.ok(["string", "number", "boolean"].includes(typeof v));
    }
  }
});

test("validateConfigValues: unknown keys, type mismatches, negatives are named errors", async () => {
  const { validateConfigValues } = await import("../src/routes/platform-config.js");
  const defaults = { maxSeats: 100, mfaRequired: true, supportEmail: "x@y.z" };

  const ok = validateConfigValues(defaults, { maxSeats: 250, mfaRequired: false });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.normalized, { maxSeats: 250, mfaRequired: false });

  const unknown = validateConfigValues(defaults, { nope: 1 });
  assert.ok(unknown.errors.some((e: string) => e.includes("unknown field: nope")));

  const mismatch = validateConfigValues(defaults, { maxSeats: { nested: true } });
  assert.ok(mismatch.errors.some((e: string) => e.includes("maxSeats must be a number")));

  const negative = validateConfigValues(defaults, { maxSeats: -1 });
  assert.ok(negative.errors.some((e: string) => e.includes("maxSeats must be >= 0")));

  const notObject = validateConfigValues(defaults, "wat");
  assert.deepEqual(notObject.errors, ["values must be an object"]);
});

test("validateConfigValues: console text inputs — numeric/boolean strings normalise, junk does not", async () => {
  const { validateConfigValues } = await import("../src/routes/platform-config.js");
  const defaults = { maxSeats: 100, mfaRequired: true };

  const coerced = validateConfigValues(defaults, { maxSeats: "250", mfaRequired: "false" });
  assert.deepEqual(coerced.errors, []);
  assert.deepEqual(coerced.normalized, { maxSeats: 250, mfaRequired: false });

  const junk = validateConfigValues(defaults, { maxSeats: "many", mfaRequired: "yep" });
  assert.equal(junk.errors.length, 2);
});

test("diffConfigValues names only changed fields with before/after", async () => {
  const { diffConfigValues } = await import("../src/routes/platform-config.js");
  const diff = diffConfigValues({ a: 1, b: "x", c: true }, { a: 2, b: "x", c: true });
  assert.deepEqual(diff, [{ field: "a", before: 1, after: 2 }]);
});

// ── DB-backed route tests ───────────────────────────────────────────────────

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  // Round 9: config:update step-up is verified via identity-svc verify-internal.
  const { ensureStubIdentity } = await import("./step-up-stub.js");
  await ensureStubIdentity();
  const { registerPlatformConfigRoutes } = await import("../src/routes/platform-config.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerPlatformConfigRoutes(app, db);
  await app.ready();

  // applied_by has an FK to users — the operator must be a real users row.
  const [operator] = await db
    .insert(users)
    .values({
      email: `config-operator-${Date.now()}-${Math.random()}@aivo.dev`,
      name: "Config Operator",
      role: "PLATFORM_ADMIN",
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({
    sub: operator.id,
    role: "PLATFORM_ADMIN",
    email: operator.email,
  } as any);
  const stepUp = await signJWT({ purpose: "step-up", token_use: "step_up", scope: "config:update" } as any, "5m");
  const wrongScopeStepUp = await signJWT({ purpose: "step-up", token_use: "step_up", scope: "tenant:suspend" } as any, "5m");
  return {
    app,
    db,
    operator,
    auth: { Authorization: `Bearer ${token}` },
    stepUp,
    wrongScopeStepUp,
  };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("reads require a bearer token", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  try {
    const res = await app.inject({ method: "GET", url: "/api/admin-svc/platform-config" });
    assert.equal(res.statusCode, 401, res.body);
  } finally {
    await teardown(app, db);
  }
});

/** Version rows and apply/rollback audit rows for one domain — the writes a retired route must never make. */
async function configWrites(db: any, domain: string): Promise<{ versions: number; audits: number }> {
  const { sql } = await import("drizzle-orm");
  const raw = await db.execute(sql`
    SELECT
      (SELECT count(*)::int FROM platform_config_versions WHERE domain = ${domain}) AS versions,
      (SELECT count(*)::int FROM admin_audit_log
        WHERE action IN ('PLATFORM_CONFIG_APPLIED', 'PLATFORM_CONFIG_ROLLED_BACK')
          AND resource_id = ${domain}) AS audits`);
  const [row] = Array.isArray(raw) ? raw : raw.rows;
  return { versions: Number(row.versions), audits: Number(row.audits) };
}

test("registry read and dry-run validate are workforce-only: a legacy PLATFORM_ADMIN bearer is refused 403 and served nothing", { skip: SKIP }, async () => {
  const { app, db, auth } = await bootstrap();
  try {
    const res = await app.inject({ method: "GET", url: "/api/admin-svc/platform-config", headers: auth });
    assert.equal(res.statusCode, 403, res.body);
    assert.deepEqual(res.json(), { error: "forbidden" });
    assert.equal(res.headers["cache-control"], "no-store");

    const validate = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/validate",
      headers: auth,
      payload: { values: { maxLearnersPerTenant: -5, nope: 1 } },
    });
    assert.equal(validate.statusCode, 403, validate.body);
    assert.deepEqual(validate.json(), { error: "forbidden" });

    // Authority is decided before the domain lookup: an unknown domain is
    // refused the same way, so the legacy plane cannot enumerate domains.
    const unknown = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/not-a-domain/validate",
      headers: auth,
      payload: { values: {} },
    });
    assert.equal(unknown.statusCode, 403, unknown.body);
    assert.deepEqual(unknown.json(), { error: "forbidden" });
  } finally {
    await teardown(app, db);
  }
});

test("apply is retired: 403 governed_workflow_required ahead of step-up, validation and the domain lookup; nothing written", { skip: SKIP }, async () => {
  const { app, db, auth, stepUp, wrongScopeStepUp } = await bootstrap();
  try {
    const before = await configWrites(db, "platform-limits");
    const payload = {
      values: { maxLearnersPerTenant: 75 },
      justification: "Pilot district needs headroom",
      changeRef: "CHG-1042",
    };
    const attempts = [
      // A fully formed legacy apply: platform role, fresh config:update step-up, valid body.
      { url: "/api/admin-svc/platform-config/platform-limits/apply", headers: { ...auth, "x-step-up-token": stepUp }, payload },
      { url: "/api/admin-svc/platform-config/platform-limits/apply", headers: auth, payload },
      { url: "/api/admin-svc/platform-config/platform-limits/apply", headers: { ...auth, "x-step-up-token": wrongScopeStepUp }, payload },
      {
        url: "/api/admin-svc/platform-config/platform-limits/apply",
        headers: { ...auth, "x-step-up-token": stepUp },
        payload: { ...payload, values: { maxLearnersPerTenant: -1 } },
      },
      { url: "/api/admin-svc/platform-config/not-a-domain/apply", headers: { ...auth, "x-step-up-token": stepUp }, payload },
      { url: "/api/admin-svc/platform-config/platform-limits/apply", headers: {}, payload },
    ];
    for (const attempt of attempts) {
      const res = await app.inject({ method: "POST", ...attempt });
      assert.equal(res.statusCode, 403, res.body);
      assert.deepEqual(res.json(), { error: "forbidden", code: "governed_workflow_required" });
    }
    assert.deepEqual(await configWrites(db, "platform-limits"), before, "no version or audit row written");
  } finally {
    await teardown(app, db);
  }
});

test("rollback is retired: 403 governed_workflow_required ahead of step-up and the version lookup; nothing written", { skip: SKIP }, async () => {
  const { app, db, auth, stepUp } = await bootstrap();
  try {
    const before = await configWrites(db, "billing-policy");
    const attempts = [
      { headers: { ...auth, "x-step-up-token": stepUp }, payload: { toVersion: 1, justification: "Revert trial length" } },
      { headers: auth, payload: { toVersion: 1 } },
      { headers: { ...auth, "x-step-up-token": stepUp }, payload: { toVersion: 99999 } },
      { headers: {}, payload: { toVersion: 1 } },
    ];
    for (const attempt of attempts) {
      const res = await app.inject({
        method: "POST",
        url: "/api/admin-svc/platform-config/billing-policy/rollback",
        ...attempt,
      });
      assert.equal(res.statusCode, 403, res.body);
      assert.deepEqual(res.json(), { error: "forbidden", code: "governed_workflow_required" });
    }
    assert.deepEqual(await configWrites(db, "billing-policy"), before, "no version or audit row written");
  } finally {
    await teardown(app, db);
  }
});
