/**
 * Release certification (WS-I): metrics label hygiene + the district
 * observability series. After driving real traffic — a readiness probe,
 * an unauthenticated read, a cross-tenant refusal — the exported metrics
 * must carry the certification series AND no label may leak PII, JWTs,
 * identifiers-in-query-strings, or SQL. DATABASE_URL required.
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const FORBIDDEN_LABEL_VALUE = [
  { name: "email", re: /@/ },
  { name: "uuid (tenant/user id)", re: UUID_RE },
  { name: "bearer/JWT", re: /Bearer|eyJ[A-Za-z0-9_-]{10,}/ },
  { name: "database url", re: /postgres(ql)?:\/\// },
  { name: "query string", re: /\?[a-z]+=/i },
  { name: "SQL", re: /\b(SELECT|INSERT|UPDATE|DELETE)\b/ },
];

test("metrics: certification series present, labels carry no PII/JWT/SQL/identifiers", { skip: SKIP }, async () => {
  const { buildApp } = await import("../src/index");
  const { createDb, closeDb, tenants, users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const db = createDb(process.env.DATABASE_URL!);
  const app = await buildApp({}, db as never);
  try {
    await app.ready();
    const stamp = Date.now();
    const [tenantA] = await db
      .insert(tenants)
      .values({ name: `Metrics A ${stamp}`, type: "B2B_DISTRICT" } as never)
      .returning();
    const [tenantB] = await db
      .insert(tenants)
      .values({ name: `Metrics B ${stamp}`, type: "B2B_DISTRICT" } as never)
      .returning();
    const [admin] = await db
      .insert(users)
      .values({
        email: `metrics-admin-${stamp}@aivo.dev`,
        name: "Metrics Admin",
        role: "DISTRICT_ADMIN",
        tenantId: tenantA.id,
        passwordHash:
          "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      } as never)
      .returning();
    const token = await signJWT({
      sub: admin.id,
      role: "DISTRICT_ADMIN",
      email: admin.email,
      tenantId: tenantA.id,
    } as never);

    // Drive the series: readiness, unauthenticated 401, cross-tenant 403,
    // and one authorized read (request-id echo asserted along the way).
    await app.inject({ method: "GET", url: "/ready" });
    await app.inject({ method: "GET", url: `/admin/districts/${tenantA.id}/overview?period=7d` });
    await app.inject({
      method: "GET",
      url: `/admin/districts/${tenantB.id}/overview?period=7d`,
      headers: { authorization: `Bearer ${token}` },
    });
    const authorized = await app.inject({
      method: "GET",
      url: `/admin/districts/${tenantA.id}/overview?period=7d`,
      headers: { authorization: `Bearer ${token}`, "x-request-id": `cert-${stamp}` },
    });
    assert.strictEqual(authorized.statusCode, 200, authorized.body);
    // Correlation: the web-minted request id survives into the response —
    // one trace identity across web and admin-svc (WS-I).
    assert.strictEqual(authorized.headers["x-request-id"], `cert-${stamp}`);

    const metricsRes = await app.inject({ method: "GET", url: "/metrics" });
    assert.strictEqual(metricsRes.statusCode, 200);
    const text = metricsRes.body;

    for (const series of [
      "district_overview_authz_denials_total",
      "admin_ready_probe_total",
      "district_overview_source_read_seconds",
      "district_overview_snapshot_events_total",
    ]) {
      assert.ok(text.includes(series), `metrics must export ${series}`);
    }
    // cross_tenant is the series the isolation alert rides on. The owner
    // route policy refuses the foreign-tenant read before the route's own
    // guard runs, and its refusal must still land on this series. (Missing/
    // invalid tokens are refused earlier, at the enterprise namespace wall —
    // requireDistrictAdmin's other reasons are defense in depth.)
    assert.match(text, /district_overview_authz_denials_total\{[^}]*reason="cross_tenant"[^}]*\} [1-9]/);

    // Label hygiene over EVERY exported sample.
    const labelBlocks = text.match(/\{[^}]*\}/g) ?? [];
    for (const block of labelBlocks) {
      for (const rule of FORBIDDEN_LABEL_VALUE) {
        assert.ok(
          !rule.re.test(block),
          `metric labels must not contain ${rule.name}: ${block.slice(0, 120)}`,
        );
      }
    }
    // And no metric NAME embeds an identifier either.
    for (const line of text.split("\n")) {
      if (!line || line.startsWith("#")) continue;
      const name = line.split(/[{ ]/)[0];
      assert.ok(!UUID_RE.test(name), `metric name must not embed an id: ${name}`);
    }
  } finally {
    await app.close();
    await closeDb(db);
  }
});
