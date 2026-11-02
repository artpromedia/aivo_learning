/**
 * Addendum C6 (WS2) — compliance filters, vendor-risk / vulnerability
 * reads, the Security "Resolved (N days)" count, and the audit-verify
 * authority matrix.
 *
 *  - /compliance/controls: category + evidenceState filters; summary stays
 *    over every control; 422 on unknown values;
 *  - /compliance/vendor-risk, /compliance/vulnerabilities: security.read
 *    (FINANCE holds compliance.read but NOT security.read → typed 403);
 *    cursor pages disjoint + exhaustive; totals independent of page and
 *    filters; 503 when the register cannot be read;
 *  - /security/incidents/summary: resolved count over an explicit, echoed
 *    range; a reopened incident with a stale resolved_at is not counted;
 *  - /audit-log/verify: exactly PLATFORM_ADMIN, DEVOPS, ENGINEERING,
 *    SECURITY reach the handler; every other role (and customer roles) is a
 *    typed 403; a store failure is 503.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { bearer, capture, throwingDb } from "./ws2-helpers.js";

const url = process.env.DATABASE_URL;
const SUB = "c6d10000-3333-4000-8000-0000000000c1";

async function buildApp(db: unknown) {
  const { registerComplianceRoutes } = await import("../src/routes/compliance.js");
  const { registerSecurityRoutes } = await import("../src/routes/security.js");
  const { registerAuditVerifyRoutes } = await import("../src/routes/audit-verify.js");
  const app = Fastify({ logger: false });
  registerComplianceRoutes(app, db);
  registerSecurityRoutes(app, db);
  registerAuditVerifyRoutes(app, db);
  await app.ready();
  return app;
}

const as = (role: string) => bearer({ sub: SUB, role, email: `ws2-${role.toLowerCase()}@aivo.dev` });

test("audit verify: authority matrix and 503 (no db needed)", async () => {
  const app = await buildApp(throwingDb());
  try {
    for (const role of ["PLATFORM_ADMIN", "DEVOPS", "ENGINEERING", "SECURITY"]) {
      const res = await app.inject({ method: "GET", url: "/api/admin-svc/audit-log/verify", headers: await as(role) });
      assert.equal(res.statusCode, 503, `${role} reaches the handler (db down → 503)`);
      assert.equal(res.json().code, "temporarily_unavailable");
      if (role === "PLATFORM_ADMIN") capture("audit-verify.503", res);
    }
    for (const role of ["SALES", "MARKETING", "CUSTOMER_CARE", "SUPPORT", "FINANCE", "DISTRICT_ADMIN", "SCHOOL_ADMIN"]) {
      const res = await app.inject({ method: "GET", url: "/api/admin-svc/audit-log/verify", headers: await as(role) });
      assert.equal(res.statusCode, 403, role);
      assert.equal(res.json().code, "capability_required", role);
      assert.equal(res.json().required_capability, "audit.read");
      if (role === "FINANCE") capture("audit-verify.403", res);
    }
  } finally {
    await app.close();
  }
});

test("compliance + security reads: 403/422/503 (no db needed)", async () => {
  const app = await buildApp(throwingDb());
  try {
    const finance = await as("FINANCE");
    const denied = await app.inject({ method: "GET", url: "/api/admin-svc/compliance/vendor-risk", headers: finance });
    assert.equal(denied.statusCode, 403);
    assert.equal(denied.json().code, "capability_required");
    assert.equal(denied.json().required_capability, "security.read");
    capture("compliance-vendor-risk.403", denied);

    const sec = await as("SECURITY");
    for (const [path, code] of [
      ["/api/admin-svc/compliance/controls?category=Nope", "invalid_category"],
      ["/api/admin-svc/compliance/controls?evidenceState=proven", "invalid_evidence_state"],
      ["/api/admin-svc/compliance/vendor-risk?riskTier=tier9", "invalid_risk_tier"],
      ["/api/admin-svc/compliance/vendor-risk?cursor=zz", "invalid_cursor"],
      ["/api/admin-svc/compliance/vulnerabilities?severity=urgent", "invalid_severity"],
      ["/api/admin-svc/compliance/vulnerabilities?limit=500", "invalid_limit"],
      ["/api/admin-svc/security/incidents/summary?days=0", "invalid_days"],
      ["/api/admin-svc/security/incidents/summary?from=2026-10-01&days=5", "invalid_range"],
      ["/api/admin-svc/security/incidents/summary?from=2026-10-02&to=2026-10-01", "invalid_range"],
    ] as const) {
      const res = await app.inject({ method: "GET", url: path, headers: sec });
      assert.equal(res.statusCode, 422, path);
      assert.equal(res.json().code, code, path);
    }
    for (const path of [
      "/api/admin-svc/compliance/vendor-risk",
      "/api/admin-svc/compliance/vulnerabilities",
      "/api/admin-svc/security/incidents/summary",
    ]) {
      const res = await app.inject({ method: "GET", url: path, headers: sec });
      assert.equal(res.statusCode, 503, path);
      assert.equal(res.json().code, "temporarily_unavailable");
      if (path.endsWith("summary")) capture("security-incidents-summary.503", res);
      if (path.endsWith("vulnerabilities")) capture("compliance-vulnerabilities.503", res);
    }
  } finally {
    await app.close();
  }
});

test("compliance controls: category/evidenceState filters", { skip: !url }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(url!);
  const app = await buildApp(db);
  try {
    const auth = await as("SECURITY");
    const all = await app.inject({ method: "GET", url: "/api/admin-svc/compliance/controls", headers: auth });
    assert.equal(all.statusCode, 200);
    const total = all.json().controls.length;
    const auth2 = await app.inject({
      method: "GET",
      url: "/api/admin-svc/compliance/controls?category=Auth,Audit&evidenceState=configured",
      headers: auth,
    });
    const b = auth2.json();
    assert.ok(b.controls.length > 0);
    assert.ok(b.controls.every((c: any) => ["Auth", "Audit"].includes(c.category) && c.evidenceState === "configured"));
    assert.equal(b.matched, b.controls.length);
    assert.deepEqual(b.summary, all.json().summary, "summary stays over every control");
    assert.ok(b.controls.length < total);
    assert.deepEqual(b.filters, { category: ["Auth", "Audit"], evidenceState: ["configured"] });
    capture("compliance-controls.200", auth2);
  } finally {
    await app.close();
    await closeDb(db);
  }
});

test("vendor-risk + vulnerabilities: cursor, filters, register totals", { skip: !url }, async () => {
  const { createDb, closeDb, securityVendors, securityVulnerabilities } = await import("@aivo/db");
  const { like } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await buildApp(db);
  const marker = `ws2sec${Date.now()}`;
  try {
    await db.insert(securityVendors).values([
      { name: `${marker}-a`, riskTier: "tier1", approved: true, processesLearnerData: true, dpaSigned: false },
      { name: `${marker}-b`, riskTier: "tier2", approved: false },
      { name: `${marker}-c`, riskTier: "tier1", approved: true },
      { name: `${marker}-d`, riskTier: "tier3", approved: true, lastReviewedAt: new Date(Date.now() - 400 * 86_400_000) },
      { name: `${marker}-e`, riskTier: "tier1", approved: false },
    ] as never);
    const base = Date.now() - 86_400_000;
    await db.insert(securityVulnerabilities).values(
      ["critical", "high", "high", "low", "medium"].map((severity, i) => ({
        title: `${marker} vuln ${i}`,
        severity,
        status: i === 3 ? "fixed" : i === 4 ? "triaged" : "open",
        affectedComponent: "ws2-component",
        discoveredAt: new Date(base + (i < 2 ? 0 : i) * 1000),
      })) as never,
    );
    const auth = await as("SECURITY");
    const get = (path: string) => app.inject({ method: "GET", url: path, headers: auth });

    const before = await get("/api/admin-svc/compliance/vendor-risk?limit=1");
    const vendorTotals = before.json().totals;
    assert.equal(before.json().state, "available");

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res = await get(`/api/admin-svc/compliance/vendor-risk?q=${marker}&limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.json().totals, vendorTotals, "register totals independent of page/filter");
      seen.push(...res.json().items.map((v: any) => v.name));
      if (pages === 0) capture("compliance-vendor-risk.200", res);
      cursor = res.json().nextCursor;
      pages += 1;
    } while (cursor && pages < 6);
    assert.equal(pages, 3);
    assert.deepEqual(seen, ["a", "b", "c", "d", "e"].map((x) => `${marker}-${x}`), "ordered, disjoint, exhaustive");

    const tier1Unapproved = await get(`/api/admin-svc/compliance/vendor-risk?q=${marker}&riskTier=tier1&approved=false`);
    assert.deepEqual(tier1Unapproved.json().items.map((v: any) => v.name), [`${marker}-e`]);

    const vSeen: string[] = [];
    cursor = null;
    pages = 0;
    do {
      const res = await get(`/api/admin-svc/compliance/vulnerabilities?q=${marker}&limit=2${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
      assert.equal(res.statusCode, 200);
      vSeen.push(...res.json().items.map((v: any) => v.id));
      if (pages === 0) capture("compliance-vulnerabilities.200", res);
      cursor = res.json().nextCursor;
      pages += 1;
    } while (cursor && pages < 6);
    assert.equal(pages, 3);
    assert.equal(new Set(vSeen).size, 5);
    const openHigh = await get(`/api/admin-svc/compliance/vulnerabilities?q=${marker}&severity=high,critical&status=open`);
    assert.equal(openHigh.json().items.length, 3);
    assert.ok(openHigh.json().totals.openBySeverity.critical >= 1);
  } finally {
    await db.delete(securityVendors).where(like(securityVendors.name, `${marker}%`));
    await db.delete(securityVulnerabilities).where(like(securityVulnerabilities.title, `${marker}%`));
    await app.close();
    await closeDb(db);
  }
});

test("security incidents summary: resolved count over an explicit, echoed range", { skip: !url }, async () => {
  const { createDb, closeDb, securityIncidents } = await import("@aivo/db");
  const { like } = await import("drizzle-orm");
  const db = createDb(url!);
  const app = await buildApp(db);
  const marker = `ws2inc${Date.now()}`;
  try {
    // Use a far-past fixed range so other rows in the shared table cannot
    // land in it.
    const at = (iso: string) => new Date(iso);
    await db.insert(securityIncidents).values([
      { title: `${marker} 1`, status: "resolved", resolvedAt: at("2001-01-10T00:00:00Z"), detectedAt: at("2001-01-01T00:00:00Z") },
      { title: `${marker} 2`, status: "post_mortem", resolvedAt: at("2001-02-10T00:00:00Z"), detectedAt: at("2001-01-01T00:00:00Z") },
      // Reopened: resolved_at is stale, status is open → not resolved.
      { title: `${marker} 3`, status: "investigating", resolvedAt: at("2001-01-20T00:00:00Z"), detectedAt: at("2001-01-01T00:00:00Z") },
      // Outside the range (to is exclusive).
      { title: `${marker} 4`, status: "resolved", resolvedAt: at("2001-03-01T00:00:00Z"), detectedAt: at("2001-01-01T00:00:00Z") },
    ] as never);
    const auth = await as("SECURITY");
    const res = await app.inject({
      method: "GET",
      url: "/api/admin-svc/security/incidents/summary?from=2001-01-01T00:00:00Z&to=2001-03-01T00:00:00Z",
      headers: auth,
    });
    assert.equal(res.statusCode, 200);
    const b = res.json();
    assert.equal(b.resolved.count, 2);
    assert.deepEqual(b.resolved.range, { from: "2001-01-01T00:00:00.000Z", to: "2001-03-01T00:00:00.000Z", days: null });
    assert.ok(b.open.count >= 1);
    assert.ok(b.readAt);

    const def = await app.inject({ method: "GET", url: "/api/admin-svc/security/incidents/summary", headers: auth });
    assert.equal(def.json().resolved.range.days, 90, "default window is 90 days, echoed");
    assert.equal(
      Date.parse(def.json().resolved.range.to) - Date.parse(def.json().resolved.range.from),
      90 * 86_400_000,
    );
    capture("security-incidents-summary.200", def);
  } finally {
    await db.delete(securityIncidents).where(like(securityIncidents.title, `${marker}%`));
    await app.close();
    await closeDb(db);
  }
});
