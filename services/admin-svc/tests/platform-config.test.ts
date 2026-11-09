/**
 * Versioned platform-config domains (design doc 05 §C; packet A5/C).
 *
 * Pure tests (always run): the six-domain registry and the typed
 * validate/diff helpers. DB-backed tests (skipped without DATABASE_URL):
 * GET registry envelope, dry-run validate, step-up-gated apply with
 * justification/changeRef + audited before/after diff, and rollback as a
 * NEW version with rolled_back_to.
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

test("GET lists the registry; validate is a dry run; unknown domain 404s", { skip: SKIP }, async () => {
  const { app, db, auth } = await bootstrap();
  try {
    const res = await app.inject({ method: "GET", url: "/api/admin-svc/platform-config", headers: auth });
    assert.equal(res.statusCode, 200, res.body);
    const { domains } = res.json() as any;
    assert.equal(domains.length, 6);
    for (const d of domains) {
      assert.ok(d.key && d.label);
      assert.ok(typeof d.version === "number");
      assert.ok(d.values && typeof d.values === "object");
      assert.ok(Array.isArray(d.history));
    }

    const unknown = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/not-a-domain/validate",
      headers: auth,
      payload: { values: {} },
    });
    assert.equal(unknown.statusCode, 404, unknown.body);

    const bad = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/validate",
      headers: auth,
      payload: { values: { maxLearnersPerTenant: -5, nope: 1 } },
    });
    assert.equal(bad.statusCode, 200, bad.body);
    assert.equal((bad.json() as any).ok, false);
    assert.equal((bad.json() as any).errors.length, 2);

    const good = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/validate",
      headers: auth,
      payload: { values: { maxLearnersPerTenant: 75 } },
    });
    assert.deepEqual(good.json(), { ok: true, errors: [] });
  } finally {
    await teardown(app, db);
  }
});

test("apply: step-up gated, justification/changeRef required, version bump audited with diff", { skip: SKIP }, async () => {
  const { app, db, auth, stepUp, wrongScopeStepUp } = await bootstrap();
  const { adminAuditLog } = await import("@aivo/db");
  const { eq, desc } = await import("drizzle-orm");
  try {
    const before = (
      await app.inject({ method: "GET", url: "/api/admin-svc/platform-config", headers: auth })
    )
      .json()
      .domains.find((d: any) => d.key === "platform-limits");
    const payload = {
      values: { maxLearnersPerTenant: before.values.maxLearnersPerTenant + 25 },
      justification: "Pilot district needs headroom",
      changeRef: "CHG-1042",
    };

    // No step-up / wrong scope → 401 step_up_required, nothing written.
    const noStepUp = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/apply",
      headers: auth,
      payload,
    });
    assert.equal(noStepUp.statusCode, 401, noStepUp.body);
    assert.equal((noStepUp.json() as any).error, "step_up_required");
    const wrongScope = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/apply",
      headers: { ...auth, "x-step-up-token": wrongScopeStepUp },
      payload,
    });
    assert.equal(wrongScope.statusCode, 401, wrongScope.body);

    // Step-up ok but justification too short / changeRef missing → 400.
    const shortJust = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/apply",
      headers: { ...auth, "x-step-up-token": stepUp },
      payload: { ...payload, justification: "ok" },
    });
    assert.equal(shortJust.statusCode, 400, shortJust.body);
    const noRef = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/apply",
      headers: { ...auth, "x-step-up-token": stepUp },
      payload: { ...payload, changeRef: "" },
    });
    assert.equal(noRef.statusCode, 400, noRef.body);

    // Invalid values fail closed even with step-up.
    const invalid = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/apply",
      headers: { ...auth, "x-step-up-token": stepUp },
      payload: { ...payload, values: { maxLearnersPerTenant: -1 } },
    });
    assert.equal(invalid.statusCode, 400, invalid.body);
    assert.equal((invalid.json() as any).error, "validation_failed");

    const ok = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/platform-limits/apply",
      headers: { ...auth, "x-step-up-token": stepUp },
      payload,
    });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal((ok.json() as any).version, before.version + 1);

    const after = (
      await app.inject({ method: "GET", url: "/api/admin-svc/platform-config", headers: auth })
    )
      .json()
      .domains.find((d: any) => d.key === "platform-limits");
    assert.equal(after.version, before.version + 1);
    assert.equal(after.values.maxLearnersPerTenant, payload.values.maxLearnersPerTenant);
    assert.ok(after.history.some((h: any) => h.version === after.version && h.changeRef === "CHG-1042"));

    const [audit] = await db
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.action, "PLATFORM_CONFIG_APPLIED"))
      .orderBy(desc(adminAuditLog.seq))
      .limit(1);
    assert.ok(audit, "apply audited");
    const details = audit.details as any;
    assert.equal(details.domain, "platform-limits");
    assert.equal(details.changeRef, "CHG-1042");
    assert.ok(
      details.diff.some(
        (d: any) => d.field === "maxLearnersPerTenant" && d.after === payload.values.maxLearnersPerTenant,
      ),
      "before/after diff recorded",
    );
  } finally {
    await teardown(app, db);
  }
});

test("rollback: NEW version with rolled_back_to, step-up gated, audited", { skip: SKIP }, async () => {
  const { app, db, auth, stepUp } = await bootstrap();
  const { adminAuditLog } = await import("@aivo/db");
  const { eq, desc } = await import("drizzle-orm");
  try {
    const domain = () =>
      app
        .inject({ method: "GET", url: "/api/admin-svc/platform-config", headers: auth })
        .then((r: any) => r.json().domains.find((d: any) => d.key === "billing-policy"));

    const d0 = await domain();
    // Two applies so there is a version to roll back to.
    const applied1 = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/billing-policy/apply",
      headers: { ...auth, "x-step-up-token": stepUp },
      payload: { values: { trialDays: 21 }, justification: "Longer pilot trials", changeRef: "CHG-2001" },
    });
    assert.equal(applied1.statusCode, 200, applied1.body);
    const v1 = (applied1.json() as any).version;
    const applied2 = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/billing-policy/apply",
      headers: { ...auth, "x-step-up-token": stepUp },
      payload: { values: { trialDays: 30 }, justification: "Extended again", changeRef: "CHG-2002" },
    });
    assert.equal(applied2.statusCode, 200, applied2.body);

    const noStepUp = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/billing-policy/rollback",
      headers: auth,
      payload: { toVersion: v1 },
    });
    assert.equal(noStepUp.statusCode, 401, noStepUp.body);

    const missingVersion = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/billing-policy/rollback",
      headers: { ...auth, "x-step-up-token": stepUp },
      payload: { toVersion: 99999 },
    });
    assert.equal(missingVersion.statusCode, 404, missingVersion.body);

    const rolled = await app.inject({
      method: "POST",
      url: "/api/admin-svc/platform-config/billing-policy/rollback",
      headers: { ...auth, "x-step-up-token": stepUp },
      payload: { toVersion: v1 },
    });
    assert.equal(rolled.statusCode, 200, rolled.body);
    const v3 = (rolled.json() as any).version;
    assert.equal(v3, (applied2.json() as any).version + 1, "rollback is a NEW version");

    const dAfter = await domain();
    assert.equal(dAfter.version, v3);
    assert.equal(dAfter.values.trialDays, 21, "values restored from the named version");
    assert.ok(
      dAfter.history.some((h: any) => h.version === v3 && h.rolledBackTo === v1),
      "history names the restored version",
    );
    assert.ok(d0.version < v3, "history grew, never rewritten");

    const [audit] = await db
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.action, "PLATFORM_CONFIG_ROLLED_BACK"))
      .orderBy(desc(adminAuditLog.seq))
      .limit(1);
    assert.ok(audit, "rollback audited");
    assert.equal((audit.details as any).toVersion, v1);
  } finally {
    await teardown(app, db);
  }
});
