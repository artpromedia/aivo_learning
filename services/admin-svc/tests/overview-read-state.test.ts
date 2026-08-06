/**
 * Overview read-state envelope — degraded-read honesty (SPEC §3/§18-2).
 *
 * The redesign's binding rule 1: a failed read NEVER renders as 0 — and never
 * 500s the page. These tests drive both overview routes against a Drizzle
 * stub whose every query REJECTS, and assert:
 *   - the route still answers 200 (one failed source degrades one card,
 *     never the page);
 *   - every queried source in the envelope reports `unavailable` with
 *     retryable:true (never `ok`/`empty` — a dead read must not masquerade
 *     as a truthful zero);
 *   - the district compliance source stays `not_configured` (P0-1: it is a
 *     gate, not a read — even a dead database cannot change it);
 *   - identity fields fall back to null, never a canned name.
 *
 * DB-free by construction; runs everywhere the suite runs.
 */
import { test } from "node:test";
import assert from "node:assert";

/** A Drizzle stub whose every awaited chain rejects (dead database). */
function failingDbStub(): unknown {
  const target = () => undefined;
  const proxy: any = new Proxy(target, {
    get(_t, prop) {
      if (prop === "then") {
        return (_resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
          reject(new Error("db_down"));
        };
      }
      if (prop === Symbol.toPrimitive || prop === "toString") return () => "[stub]";
      return () => proxy;
    },
    apply: () => proxy,
  });
  return proxy;
}

async function bootDistrict() {
  const Fastify = (await import("fastify")).default;
  const { registerDistrictOverviewRoutes } = await import("../src/routes/district-overview");
  const { requireEnterpriseActor } = await import("../src/lib/namespace-guards");
  const app = Fastify();
  await app.register(async (ent: any) => {
    ent.addHook("preHandler", requireEnterpriseActor);
    registerDistrictOverviewRoutes(ent, failingDbStub() as never);
  });
  await app.ready();
  return app;
}

async function bootSchool() {
  const Fastify = (await import("fastify")).default;
  const { registerSchoolOverviewRoutes } = await import("../src/routes/school-overview");
  const app = Fastify();
  registerSchoolOverviewRoutes(app, failingDbStub() as never);
  await app.ready();
  return app;
}

const TENANT = "11111111-1111-1111-1111-111111111111";

async function tokenFor(role: string) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({
    sub: "00000000-0000-0000-0000-000000000000",
    role,
    tenantId: TENANT,
  } as any);
}

test("district overview: dead database degrades every source, never the page", async () => {
  const app = await bootDistrict();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/districts/${TENANT}/overview`,
      headers: { Authorization: `Bearer ${await tokenFor("DISTRICT_ADMIN")}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as {
      districtName: string | null;
      compliance: { state: string };
      hasTrend: boolean;
      readState: { contractVersion: number; sources: Record<string, { state: string; retryable?: boolean }> };
    };
    assert.equal(body.readState.contractVersion, 1);
    for (const key of [
      "identity", "roster", "pilots", "trend", "activity", "rosterSync", "setup", "sped",
    ]) {
      assert.equal(
        body.readState.sources[key]?.state,
        "unavailable",
        `dead source ${key} must report unavailable, got ${body.readState.sources[key]?.state}`,
      );
      assert.equal(body.readState.sources[key]?.retryable, true, `${key} retryable`);
    }
    // P0-1: the compliance gate is not a read — a dead database cannot
    // change `not_configured` into anything else.
    assert.equal(body.readState.sources.compliance?.state, "not_configured");
    assert.equal(body.compliance.state, "not_configured");
    // No canned identity: the name is null and the client localizes a
    // generic workspace label.
    assert.equal(body.districtName, null);
    // No fabricated evidence: a dead trend read is not "has trend".
    assert.equal(body.hasTrend, false);
  } finally {
    await app.close();
  }
});

test("school overview: dead database degrades every served source, never the page", async () => {
  const app = await bootSchool();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${TENANT}/overview`,
      headers: { Authorization: `Bearer ${await tokenFor("SCHOOL_ADMIN")}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as {
      schoolName: string | null;
      completionObserved: boolean;
      hasTermTrend: boolean;
      readState: { sources: Record<string, { state: string }> };
    };
    for (const key of [
      "identity", "roster", "sessions", "mastery", "iep",
      "assignments", "imports", "sis", "caseload", "interventions", "consent",
    ]) {
      assert.equal(
        body.readState.sources[key]?.state,
        "unavailable",
        `dead source ${key} must report unavailable`,
      );
    }
    assert.equal(body.schoolName, null);
    // P0-3: a dead session read is "not observed", never a real 0%.
    assert.equal(body.completionObserved, false);
    assert.equal(body.hasTermTrend, false);
  } finally {
    await app.close();
  }
});

test("school overview: SPED role-exclusions hold even against a dead database", async () => {
  const app = await bootSchool();
  try {
    const res = await app.inject({
      method: "GET",
      url: `/admin/schools/${TENANT}/overview`,
      headers: { Authorization: `Bearer ${await tokenFor("SPED_LEAD")}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json() as {
      readState: { sources: Record<string, { state: string }> };
    };
    // Role exclusion wins over failure: the reads were never attempted.
    for (const excluded of ["sessions", "mastery", "assignments", "imports", "sis"]) {
      assert.equal(body.readState.sources[excluded]?.state, "permission_limited");
    }
    for (const served of ["identity", "roster", "iep", "caseload", "interventions", "consent"]) {
      assert.equal(body.readState.sources[served]?.state, "unavailable");
    }
  } finally {
    await app.close();
  }
});

test("overview routes: raw PLATFORM_ADMIN tokens are refused (403, SPEC P0-4)", async () => {
  const districtApp = await bootDistrict();
  const schoolApp = await bootSchool();
  try {
    const auth = { Authorization: `Bearer ${await tokenFor("PLATFORM_ADMIN")}` };
    const districtRes = await districtApp.inject({
      method: "GET",
      url: `/admin/districts/${TENANT}/overview`,
      headers: auth,
    });
    assert.equal(districtRes.statusCode, 403, districtRes.body);
    const schoolRes = await schoolApp.inject({
      method: "GET",
      url: `/admin/schools/${TENANT}/overview`,
      headers: auth,
    });
    assert.equal(schoolRes.statusCode, 403, schoolRes.body);
    const drilldownRes = await schoolApp.inject({
      method: "GET",
      url: `/admin/schools/${TENANT}/caseload/22222222-2222-2222-2222-222222222222`,
      headers: auth,
    });
    assert.equal(drilldownRes.statusCode, 403, drilldownRes.body);
  } finally {
    await districtApp.close();
    await schoolApp.close();
  }
});
