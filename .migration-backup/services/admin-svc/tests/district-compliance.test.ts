/**
 * District compliance evidence model (WS-F) — lifecycle + calculation.
 *
 * Real database, real routes. Pins:
 *   - setup state: no declared controls → not_configured KPI, score null;
 *   - declare/evidence/review lifecycle moves the score for real;
 *   - computeScore semantics: met=1 partial=0.5 missing=0, weighted; a
 *     tenant whose measurable weight is zero scores NULL, never 0;
 *   - evidence-less "met" is demoted to partial (effectiveStatus);
 *   - exclusions require a reason and appear in excludedControls;
 *   - artifact references must live under the tenant's own approved
 *     object-store prefix;
 *   - cross-tenant access is refused at every compliance endpoint;
 *   - every mutation writes a score snapshot (recalculation history).
 *
 * DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb, tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerDistrictComplianceRoutes } = await import("../src/routes/district-compliance");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictComplianceRoutes(ent, db);
  });
  await app.ready();

  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 6)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Compliance District ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [other] = await db
    .insert(tenants)
    .values({ name: `Compliance Other ${stamp}`, type: "B2B_DISTRICT" } as any)
    .returning();
  const [admin] = await db
    .insert(users)
    .values({
      email: `compliance-admin-${stamp}@aivo.dev`,
      name: "Compliance Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash:
        "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    } as any)
    .returning();
  const token = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    email: admin.email,
    tenantId: tenant.id,
  } as any);
  return { app, db, tenant, other, headers: { authorization: `Bearer ${token}` } };
}

async function teardown(app: any, db: any) {
  const { closeDb } = await import("@aivo/db");
  await app.close();
  await closeDb(db);
}

test("lifecycle: declare → evidence → review moves the score; snapshots recorded", { skip: SKIP }, async () => {
  const { app, db, tenant, headers } = await bootstrap();
  try {
    // Setup state first.
    const initial = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenant.id}/compliance`,
      headers,
    });
    assert.equal(initial.statusCode, 200, initial.body);
    assert.equal(initial.json().configured, false);
    assert.strictEqual(initial.json().score, null);

    // Declare two controls: one met (no evidence yet), one missing.
    const put1 = await app.inject({
      method: "PUT",
      url: `/admin/districts/${tenant.id}/compliance/controls/ferpa-agreement`,
      headers,
      payload: { status: "met", weight: 1 },
    });
    assert.equal(put1.statusCode, 200, put1.body);
    const put2 = await app.inject({
      method: "PUT",
      url: `/admin/districts/${tenant.id}/compliance/controls/sso-enforcement`,
      headers,
      payload: { status: "missing", weight: 1 },
    });
    assert.equal(put2.statusCode, 200, put2.body);
    // Evidence-less "met" demotes to partial: (0.5 + 0) / 2 = 25.
    assert.strictEqual(put2.json().score, 25);

    // Add + accept evidence for the met control → true met: (1 + 0)/2 = 50.
    const ev = await app.inject({
      method: "POST",
      url: `/admin/districts/${tenant.id}/compliance/evidence`,
      headers,
      payload: {
        controlId: "ferpa-agreement",
        title: "Signed FERPA agreement 2026",
        evidenceDate: new Date().toISOString(),
        source: "policy_doc",
      },
    });
    assert.equal(ev.statusCode, 201, ev.body);
    const evidenceId = ev.json().id;
    const review = await app.inject({
      method: "POST",
      url: `/admin/districts/${tenant.id}/compliance/evidence/${evidenceId}/review`,
      headers,
      payload: { decision: "accepted" },
    });
    assert.equal(review.statusCode, 200, review.body);
    assert.strictEqual(review.json().score, 50);

    // Score snapshots recorded for every mutation (4 so far).
    const { sql } = await import("drizzle-orm");
    const snaps: any = await db.execute(
      sql`SELECT count(*)::int AS c FROM district_compliance_score_snapshots WHERE tenant_id = ${tenant.id}`,
    );
    assert.ok(Number((snaps.rows ?? snaps)[0].c) >= 3, "score snapshots recorded");

    // Drawer shows evidence METADATA without artifact keys.
    const drawer = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenant.id}/compliance`,
      headers,
    });
    const body = drawer.json();
    assert.equal(body.configured, true);
    assert.strictEqual(body.score, 50);
    const evidenceRows = body.evidenceByControl["ferpa-agreement"];
    assert.ok(Array.isArray(evidenceRows) && evidenceRows.length === 1);
    assert.equal(evidenceRows[0].status, "accepted");
    assert.ok(!("artifactKey" in evidenceRows[0]), "artifact keys never leave the service");
    assert.doesNotMatch(drawer.body, /district-compliance-evidence\//);
  } finally {
    await teardown(app, db);
  }
});

test("null-not-zero: nothing measurable scores NULL; exclusions need reasons", { skip: SKIP }, async () => {
  const { app, db, tenant, headers } = await bootstrap();
  try {
    // Excluding without a reason is refused (the drawer must say why).
    const noReason = await app.inject({
      method: "PUT",
      url: `/admin/districts/${tenant.id}/compliance/controls/coppa-consent`,
      headers,
      payload: { status: "excluded" },
    });
    assert.equal(noReason.statusCode, 400);
    assert.equal(noReason.json().error, "excluded_reason_required");

    // One declared control, excluded with a reason → zero measurable weight
    // → score NULL (never 0).
    const excluded = await app.inject({
      method: "PUT",
      url: `/admin/districts/${tenant.id}/compliance/controls/coppa-consent`,
      headers,
      payload: { status: "excluded", excludedReason: "No under-13 learners in this district" },
    });
    assert.equal(excluded.statusCode, 200, excluded.body);
    assert.strictEqual(excluded.json().score, null);

    const drawer = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenant.id}/compliance`,
      headers,
    });
    const body = drawer.json();
    assert.equal(body.configured, true);
    assert.strictEqual(body.score, null);
    assert.deepEqual(body.excludedControls, [
      { id: "coppa-consent", reason: "No under-13 learners in this district" },
    ]);
  } finally {
    await teardown(app, db);
  }
});

test("unknown control ids and foreign artifact prefixes are refused", { skip: SKIP }, async () => {
  const { app, db, tenant, other, headers } = await bootstrap();
  try {
    const unknown = await app.inject({
      method: "PUT",
      url: `/admin/districts/${tenant.id}/compliance/controls/soc2-cc1.1`,
      headers,
      payload: { status: "met" },
    });
    assert.equal(unknown.statusCode, 400);
    assert.equal(unknown.json().error, "unknown_control");

    // Artifact reference outside the tenant's own approved prefix.
    for (const bad of [
      `district-compliance-evidence/${other.id}/doc.pdf`, // another tenant
      "https://exfil.example.com/doc.pdf", // absolute URL
      `district-compliance-evidence/${tenant.id}/../${other.id}/doc.pdf`, // traversal
    ]) {
      const res = await app.inject({
        method: "POST",
        url: `/admin/districts/${tenant.id}/compliance/evidence`,
        headers,
        payload: {
          controlId: "ferpa-agreement",
          title: "Bad artifact ref",
          evidenceDate: new Date().toISOString(),
          artifactKey: bad,
        },
      });
      assert.equal(res.statusCode, 400, `must refuse: ${bad}`);
      assert.equal(res.json().error, "invalid_artifact_reference");
    }
  } finally {
    await teardown(app, db);
  }
});

test("cross-tenant: every compliance endpoint refuses another tenant's admin", { skip: SKIP }, async () => {
  const { app, db, other, headers } = await bootstrap();
  try {
    for (const probe of [
      { method: "GET" as const, url: `/admin/districts/${other.id}/compliance` },
      {
        method: "PUT" as const,
        url: `/admin/districts/${other.id}/compliance/controls/ferpa-agreement`,
        payload: { status: "met" },
      },
      {
        method: "POST" as const,
        url: `/admin/districts/${other.id}/compliance/evidence`,
        payload: { controlId: "ferpa-agreement", title: "x", evidenceDate: new Date().toISOString() },
      },
      { method: "POST" as const, url: `/admin/districts/${other.id}/compliance/recalculate` },
    ]) {
      const res = await app.inject({ ...probe, headers });
      assert.equal(res.statusCode, 403, `${probe.method} ${probe.url} -> ${res.statusCode}`);
      assert.equal(res.json().error, "forbidden_cross_tenant");
    }
  } finally {
    await teardown(app, db);
  }
});

test("expired evidence stops counting at read time (accepted → effectively partial)", { skip: SKIP }, async () => {
  const { app, db, tenant, headers } = await bootstrap();
  try {
    await app.inject({
      method: "PUT",
      url: `/admin/districts/${tenant.id}/compliance/controls/staff-training`,
      headers,
      payload: { status: "met", weight: 1 },
    });
    const ev = await app.inject({
      method: "POST",
      url: `/admin/districts/${tenant.id}/compliance/evidence`,
      headers,
      payload: {
        controlId: "staff-training",
        title: "2025 training log",
        evidenceDate: "2025-08-01T00:00:00.000Z",
        expiresAt: "2025-12-31T00:00:00.000Z", // already past
      },
    });
    await app.inject({
      method: "POST",
      url: `/admin/districts/${tenant.id}/compliance/evidence/${ev.json().id}/review`,
      headers,
      payload: { decision: "accepted" },
    });
    const recalc = await app.inject({
      method: "POST",
      url: `/admin/districts/${tenant.id}/compliance/recalculate`,
      headers,
    });
    // Accepted-but-expired evidence does not back the control: met demotes
    // to partial → 50, not 100.
    assert.strictEqual(recalc.json().score, 50, recalc.body);
    assert.ok(recalc.json().missingEvidence.includes("staff-training"));
  } finally {
    await teardown(app, db);
  }
});
