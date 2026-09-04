/**
 * Curriculum-mapping proxy tests.
 *
 * The jurisdiction routes forward to curriculum-svc's authoring API, but every
 * route is gated by requirePlatformAdmin BEFORE any proxying. The role-gating
 * tests need neither a database nor a running curriculum-svc. A second group
 * (skipped unless DATABASE_URL is set) stands up a stub curriculum-svc and
 * proves the proxy forwards, triggers reload, and writes the admin_audit_log
 * row — mirroring production (CURRICULUM_SVC_URL is bound at import time, so the
 * stub URL is set before the route module loads).
 */
import { test } from "node:test";
import assert from "node:assert";

const SKIP = !process.env.DATABASE_URL;

// ── Role gating (no DB, no upstream) ────────────────────────────────────────

async function bootstrapGate() {
  const Fastify = (await import("fastify")).default;
  const { signJWT } = await import("@aivo/security");
  const { registerCurriculumMappingRoutes } = await import("../src/routes/curriculum-mappings");
  const app = Fastify();
  registerCurriculumMappingRoutes(app, undefined);
  await app.ready();
  const parentToken = await signJWT({
    sub: "u_parent",
    role: "PARENT",
    email: "parent@aivo.dev",
    tenantId: "t_demo",
    name: "Parent",
  } as any);
  return { app, parentToken };
}

const ROUTES: Array<{ method: "GET" | "POST" | "PATCH" | "DELETE"; url: string; payload?: unknown }> = [
  { method: "GET", url: "/api/admin-svc/curriculum/jurisdictions" },
  { method: "POST", url: "/api/admin-svc/curriculum/jurisdictions", payload: { id: "x", name: "X" } },
  { method: "PATCH", url: "/api/admin-svc/curriculum/jurisdictions/x", payload: { name: "X" } },
  { method: "DELETE", url: "/api/admin-svc/curriculum/jurisdictions/x" },
  { method: "POST", url: "/api/admin-svc/curriculum/jurisdictions/preview", payload: { country: "US" } },
];

test("curriculum proxy rejects missing token with 401 on every route", async () => {
  const { app } = await bootstrapGate();
  try {
    for (const r of ROUTES) {
      const res = await app.inject({ method: r.method, url: r.url, payload: r.payload as any });
      assert.equal(res.statusCode, 401, `${r.method} ${r.url} should be 401`);
    }
  } finally {
    await app.close();
  }
});

test("curriculum proxy rejects non-platform-admin with 403 on every route", async () => {
  const { app, parentToken } = await bootstrapGate();
  try {
    for (const r of ROUTES) {
      const res = await app.inject({
        method: r.method,
        url: r.url,
        headers: { Authorization: `Bearer ${parentToken}` },
        payload: r.payload as any,
      });
      assert.equal(res.statusCode, 403, `${r.method} ${r.url} should be 403`);
    }
  } finally {
    await app.close();
  }
});

// ── Proxy behaviour against a stub curriculum-svc (DB-backed for the audit) ──

test("create forwards to curriculum-svc, reloads, and audits", async (t) => {
  if (SKIP) return t.skip("DATABASE_URL not set");
  const Fastify = (await import("fastify")).default;

  // Stub curriculum-svc.
  let reloaded = false;
  let lastCreate: any = null;
  const stub = Fastify();
  stub.get("/api/curriculum/admin/districts", async () => ({
    districts: [{ id: "us-ca-x", name: "X USD", state: "CA", country: "US", region: "CA", zipCodes: ["90001"], frameworkCode: "US-CCSS", frameworkName: "Common Core" }],
  }));
  stub.post("/api/curriculum/admin/districts", async (req, reply) => {
    lastCreate = req.body;
    reply.code(201);
    return { status: "ok", kind: "district", id: (req.body as any)?.id };
  });
  stub.post("/api/curriculum/admin/reload", async () => {
    reloaded = true;
    return { status: "reloaded", districts: 1, skills: 0, contentPacks: 0 };
  });
  await stub.listen({ port: 0, host: "127.0.0.1" });
  const addr = stub.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  process.env.CURRICULUM_SVC_URL = `http://127.0.0.1:${port}`;
  process.env.INTERNAL_SERVICE_TOKEN = "aivo-internal-dev-token";

  const { createDb, closeDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerCurriculumMappingRoutes } = await import("../src/routes/curriculum-mappings");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  registerCurriculumMappingRoutes(app, db);
  await app.ready();

  const adminId = "00000000-0000-0000-0000-0000000000ab";
  const token = await signJWT({ sub: adminId, role: "PLATFORM_ADMIN", email: "admin@aivo.dev", tenantId: null, name: "Admin" } as any);

  try {
    // List proxies through.
    const list = await app.inject({
      method: "GET",
      url: "/api/admin-svc/curriculum/jurisdictions",
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().districts[0].id, "us-ca-x");

    // Create forwards + reloads.
    const create = await app.inject({
      method: "POST",
      url: "/api/admin-svc/curriculum/jurisdictions",
      headers: { Authorization: `Bearer ${token}` },
      payload: { id: "us-ca-new", name: "New USD", country: "us", region: "CA", zipCodes: ["90002"] },
    });
    assert.equal(create.statusCode, 201, create.body);
    assert.equal(create.json().reloaded, true);
    assert.equal(reloaded, true);
    assert.equal(lastCreate.id, "us-ca-new");
    assert.equal(lastCreate.country, "US"); // normalised to uppercase

    // Audit row written.
    const { sql } = await import("drizzle-orm");
    const rows: any = await db.execute(
      sql`SELECT action FROM admin_audit_log WHERE action = 'curriculum.jurisdiction.created' AND resource_id = 'us-ca-new'`,
    );
    const audits = Array.isArray(rows) ? rows : rows.rows;
    assert.ok(audits.length >= 1, "curriculum.jurisdiction.created audit present");
  } finally {
    await app.close();
    await stub.close();
    await closeDb(db);
  }
});

// ── Preview verdicts (CC-12; no DB — the preview route audits nothing) ───────
//
// curriculum-svc answers EXACT pins (200, `status: "resolved"`, `districtId`
// nullable, `authority` + `coverage`) or an explicit `status: "unresolved"`
// verdict carried as the HTTP error `detail` (409 selection required, 404
// unknown). The preview route passes resolved bodies through untouched and
// unwraps unresolved verdicts to a 200 with `reason`, `message`,
// `availableLanguages`, `candidates` and `upstreamStatus` at the top level, so
// the console can render the verdict instead of "nothing resolved". Non-verdict
// errors keep passing through verbatim.

async function bootstrapPreview() {
  const Fastify = (await import("fastify")).default;
  const seen: Array<Record<string, string>> = [];
  const stub = Fastify();
  stub.get("/api/curriculum/jurisdictions/resolve", async (req, reply) => {
    const q = req.query as Record<string, string>;
    seen.push({ ...q });
    if (q.country === "SA") {
      return {
        status: "resolved",
        country: "SA",
        region: null,
        districtId: null,
        districtName: null,
        frameworkCode: "SA-MOE",
        frameworkName: "Saudi Ministry of Education",
        authority: { authorityId: "sa-moe", edition: "2023", language: "ar", availableLanguages: ["ar"] },
        coverage: { state: "registered", contentServed: false },
        graphVersion: "cag-test",
      };
    }
    if (q.country === "AE" && !q.language) {
      reply.code(409);
      return {
        detail: {
          status: "unresolved",
          reason: "language_selection_required",
          selectionRequired: true,
          candidates: [{ authorityId: "ae-moe", displayName: "UAE MoE" }],
          availableLanguages: ["ar", "en"],
          message: "edition ae-moe:2024 is published in ar, en — pass `language`",
          warnings: [],
          graphVersion: "cag-test",
        },
      };
    }
    if (q.country === "AE") {
      return {
        status: "resolved",
        country: "AE",
        region: "Dubai",
        districtId: "ae-dubai",
        districtName: "Dubai (KHDA)",
        frameworkCode: "UAE-MOE",
        frameworkName: "UAE Ministry of Education",
        authority: { authorityId: "ae-moe", edition: "2024", language: q.language },
        coverage: { state: "registered", contentServed: false },
        graphVersion: "cag-test",
      };
    }
    if (q.country === "ZZ") {
      reply.code(404);
      return {
        detail: {
          status: "unresolved",
          reason: "country_unknown",
          selectionRequired: false,
          candidates: [],
          availableLanguages: [],
          message: "no authority registered for ZZ",
          graphVersion: "cag-test",
        },
      };
    }
    reply.code(401);
    return { detail: "service token required" };
  });
  await stub.listen({ port: 0, host: "127.0.0.1" });
  const addr = stub.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  process.env.CURRICULUM_SVC_URL = `http://127.0.0.1:${port}`;
  process.env.INTERNAL_SERVICE_TOKEN = "aivo-internal-dev-token";

  const { signJWT } = await import("@aivo/security");
  const { registerCurriculumMappingRoutes } = await import("../src/routes/curriculum-mappings");
  const app = Fastify();
  registerCurriculumMappingRoutes(app, undefined);
  await app.ready();
  const token = await signJWT({
    sub: "00000000-0000-0000-0000-0000000000ab",
    role: "PLATFORM_ADMIN",
    email: "admin@aivo.dev",
    tenantId: null,
    name: "Admin",
  } as any);
  const preview = (payload: Record<string, unknown>) =>
    app.inject({
      method: "POST",
      url: "/api/admin-svc/curriculum/jurisdictions/preview",
      headers: { Authorization: `Bearer ${token}` },
      payload,
    });
  return { app, stub, seen, preview };
}

test("preview passes a resolved authority through — districtId null is a real answer", async () => {
  const { app, stub, seen, preview } = await bootstrapPreview();
  try {
    const res = await preview({ country: "sa" });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.status, "resolved");
    assert.equal(body.districtId, null);
    assert.equal(body.authority.authorityId, "sa-moe");
    assert.equal(body.authority.edition, "2023");
    assert.equal(body.authority.language, "ar");
    assert.equal(body.coverage.state, "registered");
    assert.equal(body.upstreamStatus, undefined);
    assert.equal(seen[0].country, "SA"); // normalised to uppercase
  } finally {
    await app.close();
    await stub.close();
  }
});

test("preview unwraps an unresolved verdict (409) to 200 with reason, availableLanguages and upstreamStatus", async () => {
  const { app, stub, preview } = await bootstrapPreview();
  try {
    const res = await preview({ country: "AE", region: "Dubai" });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.status, "unresolved");
    assert.equal(body.reason, "language_selection_required");
    assert.deepEqual(body.availableLanguages, ["ar", "en"]);
    assert.equal(body.selectionRequired, true);
    assert.equal(body.candidates[0].authorityId, "ae-moe");
    assert.match(body.message, /pass `language`/);
    assert.equal(body.upstreamStatus, 409);
    assert.equal(body.authority, null);
    assert.equal(body.districtId, null);
  } finally {
    await app.close();
    await stub.close();
  }
});

test("preview forwards `language` so a multilingual edition resolves", async () => {
  const { app, stub, seen, preview } = await bootstrapPreview();
  try {
    const res = await preview({ country: "AE", region: "Dubai", language: " en " });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.status, "resolved");
    assert.equal(body.districtId, "ae-dubai");
    assert.equal(body.authority.language, "en");
    assert.equal(seen[0].language, "en");
    assert.equal(seen[0].region, "Dubai");
  } finally {
    await app.close();
    await stub.close();
  }
});

test("preview unwraps a 404 unknown-country verdict the same way", async () => {
  const { app, stub, preview } = await bootstrapPreview();
  try {
    const res = await preview({ country: "ZZ" });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.status, "unresolved");
    assert.equal(body.reason, "country_unknown");
    assert.deepEqual(body.availableLanguages, []);
    assert.equal(body.upstreamStatus, 404);
  } finally {
    await app.close();
    await stub.close();
  }
});

test("preview passes non-verdict upstream errors through verbatim", async () => {
  const { app, stub, preview } = await bootstrapPreview();
  try {
    const res = await preview({ country: "FR" });
    assert.equal(res.statusCode, 401, res.body);
    assert.deepEqual(res.json(), { detail: "service token required" });
  } finally {
    await app.close();
    await stub.close();
  }
});

test("unresolvedVerdict normalises only explicit unresolved bodies", async () => {
  const { unresolvedVerdict } = await import("../src/routes/curriculum-mappings");
  assert.equal(unresolvedVerdict(null), null);
  assert.equal(unresolvedVerdict({ detail: "nope" }), null);
  assert.equal(unresolvedVerdict({ status: "resolved", districtId: "x" }), null);
  assert.equal(unresolvedVerdict({ detail: { status: "unresolved" } }), null); // no reason → not a verdict
  const v = unresolvedVerdict({
    detail: { status: "unresolved", reason: "selection_required", availableLanguages: ["ar", 7, "en"] },
  });
  assert.ok(v);
  assert.equal(v.reason, "selection_required");
  assert.deepEqual(v.availableLanguages, ["ar", "en"]);
  assert.equal(v.message, null);
  assert.equal(v.selectionRequired, false);
  assert.deepEqual(v.candidates, []);
  // Top-level (unwrapped) bodies are accepted too.
  assert.equal(unresolvedVerdict({ status: "unresolved", reason: "country_unknown" })?.reason, "country_unknown");
});
