/**
 * Redesign B1 — GET /api/admin-svc/platform/learning-evidence.
 *
 *  - PARITY: admin-svc's port and apps/web's pipeline (learningModels.ts +
 *    evidenceDashboard.ts) produce deep-equal EvidenceDashboardVMs from the
 *    same rows. This is the drift guard for the duplicated model.
 *  - AUTHZ: customer roles and platform roles without audit:read answer
 *    403 {code:"platform.forbidden"}.
 *  - FAIL CLOSED: an unconfigured/unreadable web store is 503
 *    temporarily_unavailable, never an empty board.
 *  - VALIDATION: days outside 1–400 and malformed filters are 422.
 *  - DB-backed (DATABASE_URL): real SQL against the web tables, tenant
 *    filter honoured, no learner ids in the body, read audited.
 */
import { test } from "node:test";
import assert from "node:assert";

process.env.WEB_DATABASE_URL = "";

const SKIP_DB = !process.env.DATABASE_URL;
const ROUTE = "/api/admin-svc/platform/learning-evidence";

type Raw = {
  name: string;
  occurredAt: Date;
  createdAt: Date;
  props: string;
  sessionKey: string | null;
  ageBand: string | null;
  profile: string | null;
  inputMethod: string | null;
  reportLocale: string | null;
  deviceClass: string | null;
  context: string | null;
  cohortKey: string | null;
};

/** A drizzle-shaped select chain resolving to `rows` (awaitable at where() or limit()). */
function fakeDb(rows: Raw[]) {
  const chain: any = {
    from: () => chain,
    leftJoin: () => chain,
    where: () => chain,
    limit: (n: number) => Promise.resolve(rows.slice(0, n)),
    then: (res: (v: Raw[]) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(rows).then(res, rej),
  };
  return { select: () => chain };
}

function sampleRows(): Raw[] {
  const out: Raw[] = [];
  const base = Date.parse("2026-10-20T10:00:00Z");
  const names = ["session_started", "help_opened", "break_started", "break_ended", "focus_exit_requested", "focus_exit_honored"];
  for (let learner = 0; learner < 14; learner += 1) {
    for (let i = 0; i < names.length; i += 1) {
      const t = new Date(base + learner * 3_600_000 + i * 60_000);
      out.push({
        name: names[i],
        occurredAt: t,
        createdAt: new Date(t.getTime() + 500),
        props: i === 1 ? '{"found":1}' : "{}",
        sessionKey: `s-${learner}`,
        ageBand: learner % 2 ? "g6_8" : "g3_5",
        profile: "standard",
        inputMethod: "touch",
        reportLocale: "en",
        deviceClass: "ios_tablet",
        context: "home",
        cohortKey: `c-${learner}`,
      });
    }
  }
  // Rows the projection must count as excluded (incomplete cohort / no key).
  out.push({ ...out[0], sessionKey: null });
  out.push({ ...out[1], cohortKey: null });
  out.push({ ...out[2], ageBand: null });
  return out;
}

test("parity: admin-svc port equals apps/web's evidence pipeline on identical rows", async () => {
  const web = await import("../../../apps/web/src/server/services/analytics/learningModels.ts");
  const webVm = await import("../../../apps/web/src/server/services/analytics/evidenceDashboard.ts");
  const port = await import("../src/lib/learning-evidence.js");

  const rows = sampleRows();
  const nowIso = "2026-11-01T00:00:00.000Z";
  for (const cohortFilter of [undefined, { ageBand: "g6_8" }, { context: "school" }] as const) {
    for (const days of [7, 42, 400]) {
      const webModels = await web.buildEvidenceModels(fakeDb(rows) as any, {
        tenantId: "t1",
        sinceDays: days,
        nowIso,
        cohortFilter: cohortFilter as any,
      });
      const portModels = port.buildEvidenceModelsFromProjection(
        port.projectRawLearnerEvents(rows, cohortFilter as any),
        days,
      );
      assert.deepStrictEqual(portModels, webModels, `models differ (days=${days}, filter=${JSON.stringify(cohortFilter)})`);

      const inputs = {
        accessibility: { sha: "abc", total: 3, satisfied: 1, complete: false, unsatisfied: [{ config: "x", surface: "y", status: "untested" }] },
        release: { gitSha: "abc", buildNumber: "7" },
        cohortFilter: (cohortFilter as Record<string, string> | undefined) ?? null,
        generatedAtIso: nowIso,
      };
      assert.deepStrictEqual(
        port.buildEvidenceDashboardViewModel({ ...inputs, models: portModels }),
        webVm.buildEvidenceDashboardViewModel({ ...inputs, models: webModels as any }),
      );
    }
  }
  assert.equal(port.isoWeek("2026-01-01T00:00:00Z"), web.isoWeek("2026-01-01T00:00:00Z"));
  // The fixture must exercise real aggregation, not only exclusions.
  const proj = port.projectRawLearnerEvents(rows);
  assert.equal(proj.excludedIncompleteCohort, 3);
  assert.equal(proj.rows.length, rows.length - 3);
});

async function boot(opts: { webDb?: unknown; db?: unknown } = {}) {
  const Fastify = (await import("fastify")).default;
  const { requirePlatformActor } = await import("../src/lib/namespace-guards.js");
  const { registerPlatformLearningEvidenceRoutes } = await import("../src/routes/platform-learning-evidence.js");
  const { _setWebEvidenceDbForTests } = await import("../src/lib/web-learner-evidence.js");
  _setWebEvidenceDbForTests(opts.webDb as any);
  const app = Fastify();
  await app.register(async (platform) => {
    platform.addHook("preHandler", requirePlatformActor);
    registerPlatformLearningEvidenceRoutes(platform, opts.db ?? null);
  });
  await app.ready();
  return app;
}

async function token(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: "00000000-0000-0000-0000-0000000000e1", email: "ops@aivo.dev", ...claims } as any);
}

test("authz: customer roles get platform.forbidden; platform roles without audit:read get permission_required", async () => {
  const app = await boot({ webDb: null });
  const anon = await app.inject({ method: "GET", url: ROUTE });
  assert.equal(anon.statusCode, 401);
  // The admin-svc owner route policy (lib/owner-route-policy.ts) answers ahead
  // of the route: a customer role is not a platform caller at all; a platform
  // role is one, but lacks audit:read and is told which permission it needs.
  for (const claims of [
    { role: "DISTRICT_ADMIN", tenantId: "00000000-0000-0000-0000-00000000d001" },
    { role: "SCHOOL_ADMIN", tenantId: "00000000-0000-0000-0000-00000000d001" },
  ]) {
    const res = await app.inject({ method: "GET", url: ROUTE, headers: { authorization: `Bearer ${await token(claims)}` } });
    assert.equal(res.statusCode, 403, JSON.stringify(claims));
    assert.equal(res.json().code, "platform.forbidden", JSON.stringify(claims));
  }
  for (const claims of [{ role: "SALES" }, { role: "PLATFORM_ADMIN", permissions: [] }]) {
    const res = await app.inject({ method: "GET", url: ROUTE, headers: { authorization: `Bearer ${await token(claims)}` } });
    assert.equal(res.statusCode, 403, JSON.stringify(claims));
    assert.equal(res.json().code, "permission_required", JSON.stringify(claims));
    assert.equal(res.json().required_permission, "audit:read", JSON.stringify(claims));
  }
  await app.close();
});

test("fail closed: unconfigured or unreadable store is 503 temporarily_unavailable", async () => {
  const auth = { authorization: `Bearer ${await token({ role: "ENGINEERING" })}` };
  const unconfigured = await boot({ webDb: null });
  const a = await unconfigured.inject({ method: "GET", url: ROUTE, headers: auth });
  assert.equal(a.statusCode, 503);
  assert.equal(a.json().code, "temporarily_unavailable");
  await unconfigured.close();

  const broken = { select: () => { throw new Error("relation \"web_learner_events\" does not exist"); } };
  const unreadable = await boot({ webDb: broken });
  const b = await unreadable.inject({ method: "GET", url: ROUTE, headers: auth });
  assert.equal(b.statusCode, 503);
  assert.equal(b.json().code, "temporarily_unavailable");
  assert.equal(b.json().metrics, undefined, "no board on failure");
  await unreadable.close();
});

test("validation: days range, tenantId and cohort values; window bound refuses instead of truncating", async () => {
  const app = await boot({ webDb: fakeDb(sampleRows()) });
  const auth = { authorization: `Bearer ${await token({ role: "DEVOPS" })}` };
  for (const qs of ["days=0", "days=401", "days=abc", "days=1.5", "tenantId=a%20b", "ageBand=%3Cscript%3E"]) {
    const res = await app.inject({ method: "GET", url: `${ROUTE}?${qs}`, headers: auth });
    assert.equal(res.statusCode, 422, qs);
  }
  await app.close();

  process.env.PLATFORM_EVIDENCE_MAX_ROWS = "5";
  try {
    const capped = await boot({ webDb: fakeDb(sampleRows()) });
    const res = await capped.inject({ method: "GET", url: ROUTE, headers: auth });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().code, "evidence_window_too_large");
    await capped.close();
  } finally {
    delete process.env.PLATFORM_EVIDENCE_MAX_ROWS;
  }
});

test("audit failure refuses the read (no unaudited disclosure)", async () => {
  const failingAuditDb = new Proxy({}, { get: () => { throw new Error("audit down"); } });
  const app = await boot({ webDb: fakeDb(sampleRows()), db: failingAuditDb });
  const res = await app.inject({
    method: "GET",
    url: ROUTE,
    headers: { authorization: `Bearer ${await token({ role: "PLATFORM_ADMIN" })}` },
  });
  assert.equal(res.statusCode, 503);
  assert.equal(res.json().reason, "audit_unavailable");
  await app.close();
});

test("db-backed: real SQL, tenant filter, aggregates only, read audited", { skip: SKIP_DB }, async () => {
  const { createDb, adminAuditLog } = await import("@aivo/db");
  const { desc, eq } = await import("drizzle-orm");
  const db = createDb(process.env.DATABASE_URL!);
  const exec = (q: string) => (db as any).execute(q);
  // The web store lives in its own database in production; here the two
  // tables are created in a throwaway schema on the test database.
  const schema = `b1_web_${Date.now()}`;
  await exec(`CREATE SCHEMA ${schema}`);
  try {
    await exec(`CREATE TABLE ${schema}.web_learner_events (
      id text primary key, tenant_id text not null, learner_id text not null, name text not null,
      schema_version text not null default '1', surface text not null default 'web',
      occurred_at timestamptz not null, props text not null default '{}', idempotency_key text not null,
      session_key text, age_band text, profile text, input_method text, report_locale text,
      device_class text, context text, created_at timestamptz not null default now())`);
    await exec(`CREATE TABLE ${schema}.learning_cohort_keys (
      id text primary key, tenant_id text not null, learner_id text not null, cohort_key text not null,
      salt_epoch text not null default '1', created_at timestamptz not null default now())`);
    const recent = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const old = new Date(Date.now() - 100 * 86_400_000).toISOString();
    const ins = (id: string, tenant: string, learner: string, at: string) =>
      exec(`INSERT INTO ${schema}.web_learner_events (id, tenant_id, learner_id, name, occurred_at, idempotency_key,
        session_key, age_band, profile, input_method, report_locale, device_class, context)
        VALUES ('${id}', '${tenant}', '${learner}', 'session_started', '${at}', '${id}', 'sk-${learner}',
        'g6_8', 'standard', 'touch', 'en', 'ios_tablet', 'home')`);
    await ins("e1", "tenant-a", "learner-secret-1", recent);
    await ins("e2", "tenant-a", "learner-secret-2", recent);
    await ins("e3", "tenant-b", "learner-secret-3", recent);
    await ins("e4", "tenant-a", "learner-secret-1", old);
    await exec(`INSERT INTO ${schema}.learning_cohort_keys (id, tenant_id, learner_id, cohort_key)
      VALUES ('k1', 'tenant-a', 'learner-secret-1', 'ck1'), ('k2', 'tenant-a', 'learner-secret-2', 'ck2')`);

    const webDb = createDb(`${process.env.DATABASE_URL}${process.env.DATABASE_URL!.includes("?") ? "&" : "?"}options=-c%20search_path%3D${schema}`);
    const app = await boot({ webDb, db });
    const auth = { authorization: `Bearer ${await token({ role: "PLATFORM_ADMIN" })}` };

    const all = await app.inject({ method: "GET", url: `${ROUTE}?days=42`, headers: auth });
    assert.equal(all.statusCode, 200, all.body);
    const vm = all.json();
    assert.equal(vm.dataQuality.totalEvents, 3, "window excludes the 100-day-old row; all tenants included");
    assert.equal(vm.dataQuality.excludedIncompleteCohort, 1, "tenant-b row has no cohort key");
    assert.ok(vm.metrics.length > 0 && vm.scorecard && vm.provenance.kAnonymity > 0);
    assert.ok(vm.generatedAt && "sourceAsOf" in vm && "release" in vm);
    assert.ok(!all.body.includes("learner-secret"), "no learner ids on the wire");
    assert.ok(!all.body.includes("ck1") && !all.body.includes("sk-learner"), "no cohort/session keys on the wire");

    const one = await app.inject({ method: "GET", url: `${ROUTE}?tenantId=tenant-b&days=7`, headers: auth });
    assert.equal(one.statusCode, 200);
    assert.equal(one.json().dataQuality.totalEvents, 1);

    const [row] = await (db as any)
      .select()
      .from(adminAuditLog)
      .where(eq(adminAuditLog.action, "PLATFORM_LEARNING_EVIDENCE_READ"))
      .orderBy(desc(adminAuditLog.createdAt))
      .limit(1);
    assert.ok(row, "read audited");
    assert.equal(row.actorId, "00000000-0000-0000-0000-0000000000e1");
    assert.equal(row.resourceId, "tenant-b");
    assert.equal((row.details as any).tenantFilter, "tenant-b");
    assert.equal((row.details as any).days, 7);
    await app.close();
  } finally {
    await exec(`DROP SCHEMA ${schema} CASCADE`);
  }
});
