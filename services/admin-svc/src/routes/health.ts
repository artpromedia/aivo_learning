import { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { createCounter } from "@aivo/observability";
import { adminHealthRootSchema, getAdminSvcHealthSchema } from "./schemas.js";
import {
  resolveDistrictCapability,
  type DistrictCapabilityState,
} from "../lib/district-capability.js";

/**
 * admin-svc health surfaces (2026-08 /admin outage repair, P0-C).
 *
 * /health, /api/admin-svc/health — LIVENESS, dependency-free by design: a
 * database or config problem must drain readiness, not crash-loop pods that
 * can still answer. Unchanged contract (status/service/timestamp + build sha).
 *
 * /ready — READINESS: 200 only when this pod can actually serve the district
 * reporting suite. The 2026-08 outage shipped pods whose /health was green
 * while every district route 404'd; each condition that made that invisible
 * is now a named check:
 *
 *   process             — event loop serving, uptime
 *   database_url        — DATABASE_URL configured (value never echoed)
 *   database            — bounded `SELECT 1` (2s budget)
 *   district_schema     — district-overview relations present (to_regclass)
 *   migrations          — drizzle bookkeeping at/above the district
 *                         read-model floor (0120_pilot_programs_and_
 *                         district_mastery)
 *   district_capability — kill-switch resolution internally consistent;
 *                         an INVALID flag value fails readiness with the
 *                         configuration error (fail closed, loud)
 *   district_routes     — the overview routes are genuinely registered
 *   enterprise_config   — production/staging pods prove the enterprise
 *                         flags ConfigMap actually mounted (the exact
 *                         mount whose absence caused the outage)
 *   build               — build/version metadata present (GIT_SHA)
 *
 * Structured checks only — no credentials, no connection strings, no PII.
 * 503 (status: not_ready) when any check fails, so `helm --wait` +
 * maxUnavailable:0 stalls a bad rollout with the previous ReplicaSet still
 * serving.
 */

const buildSha = (): string | null =>
  process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null;

/** SELECT 1 budget — readiness must answer fast even when the DB is gone. */
const DB_PROBE_TIMEOUT_MS = 2_000;
/** Schema/migration probe budget (single round-trips on a healthy DB). */
const SCHEMA_PROBE_TIMEOUT_MS = 3_000;

/**
 * The relations the district overview read model actually joins
 * (src/routes/district-overview.ts). Names only — the check reports which
 * are missing, never row data.
 */
const DISTRICT_OVERVIEW_RELATIONS = [
  "tenants",
  "schools",
  "learners",
  "pilot_programs",
  "pilot_program_schools",
  "district_mastery_daily",
  "district_activity_log",
  "integration_connections",
  "district_admin_invites",
  "district_settings",
  "iep_goals",
  "iep_profiles",
  "caseload_assignments",
  "interventions",
  "admin_audit_log",
  // 0231 (scale rebuild): last-known-good serving + the tenant compliance
  // evidence model — the overview's stale fallback and compliance section
  // both read these.
  "district_overview_snapshots",
  "district_compliance_controls",
  "district_compliance_evidence",
  "district_compliance_score_snapshots",
] as const;

/**
 * Migration floor: 0231_district_overview_scale introduced the LKG snapshot
 * store and the tenant compliance model this pod's read path serves from.
 * The `when` value is the journal timestamp drizzle records as
 * `created_at` in drizzle.__drizzle_migrations.
 */
const REQUIRED_MIGRATION_TAG = "0231_district_overview_scale";
const REQUIRED_MIGRATION_WHEN = 1787950000000;

interface ReadyCheck {
  ok: boolean;
  latencyMs?: number;
  /** Identifier-level detail only (table names, counts) — never data. */
  error?: string;
  [extra: string]: unknown;
}

function withTimeout<T>(run: () => Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms}ms`)), ms);
    run().then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/** Strip anything that could carry credentials out of a driver error. */
function safeError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/postgres(ql)?:\/\/\S+/gi, "<database-url>").slice(0, 300);
}

// Readiness observability: probes and per-check failures, so an alert can
// fire on a pod that keeps answering 503 (release certification WS-I).
const readyProbes = createCounter("admin_ready_probe_total", ["status"]);
const readyCheckFailures = createCounter("admin_ready_check_failures_total", ["check"]);

export function registerHealthRoutes(app: FastifyInstance, db?: unknown) {
  const liveness = async () => ({
    status: "ok",
    service: "admin-svc",
    timestamp: new Date().toISOString(),
    sha: buildSha(),
  });
  app.get("/health", { schema: adminHealthRootSchema }, liveness);
  app.get("/api/admin-svc/health", { schema: getAdminSvcHealthSchema }, liveness);

  const startedAt = Date.now();

  const readiness = async (_req: unknown, reply: any) => {
    const checks: Record<string, ReadyCheck> = {};
    const dbHandle = db as { execute: (q: unknown) => Promise<any> } | undefined;

    // process — the handler running proves the loop serves; report uptime.
    checks.process = { ok: true, uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) };

    // database_url — configured, never echoed.
    const dbUrl = process.env.DATABASE_URL ?? "";
    checks.database_url = dbUrl
      ? { ok: true }
      : { ok: false, error: "DATABASE_URL is not configured" };

    // database — bounded SELECT 1.
    if (dbHandle && dbUrl) {
      const t0 = Date.now();
      try {
        await withTimeout(() => dbHandle.execute(sql`SELECT 1`), DB_PROBE_TIMEOUT_MS, "SELECT 1");
        checks.database = { ok: true, latencyMs: Date.now() - t0 };
      } catch (err) {
        checks.database = { ok: false, latencyMs: Date.now() - t0, error: safeError(err) };
      }
    } else {
      checks.database = { ok: false, error: "no database handle" };
    }

    // district_schema + migrations — only meaningful when the DB answers.
    if (checks.database.ok && dbHandle) {
      const t0 = Date.now();
      try {
        const rows: any = await withTimeout(
          () =>
            dbHandle.execute(sql`
              SELECT r.name
              FROM unnest(${sql.raw(
                `ARRAY[${DISTRICT_OVERVIEW_RELATIONS.map((n) => `'${n}'`).join(",")}]`,
              )}::text[]) AS r(name)
              WHERE to_regclass('public.' || r.name) IS NULL
            `),
          SCHEMA_PROBE_TIMEOUT_MS,
          "district schema probe",
        );
        const missing: string[] = (rows.rows ?? rows).map((r: any) => String(r.name));
        checks.district_schema =
          missing.length === 0
            ? { ok: true, latencyMs: Date.now() - t0, relations: DISTRICT_OVERVIEW_RELATIONS.length }
            : {
                ok: false,
                latencyMs: Date.now() - t0,
                error: `missing district-overview relations: ${missing.join(", ")}`,
              };
      } catch (err) {
        checks.district_schema = { ok: false, latencyMs: Date.now() - t0, error: safeError(err) };
      }

      const t1 = Date.now();
      try {
        const rows: any = await withTimeout(
          () =>
            dbHandle.execute(sql`
              SELECT count(*)::int AS applied
              FROM drizzle.__drizzle_migrations
              WHERE created_at >= ${REQUIRED_MIGRATION_WHEN}
            `),
          SCHEMA_PROBE_TIMEOUT_MS,
          "migration floor probe",
        );
        const applied = Number((rows.rows ?? rows)[0]?.applied ?? 0);
        checks.migrations =
          applied >= 1
            ? { ok: true, latencyMs: Date.now() - t1, floor: REQUIRED_MIGRATION_TAG }
            : {
                ok: false,
                latencyMs: Date.now() - t1,
                error: `migration floor not met: ${REQUIRED_MIGRATION_TAG} (or later) is not applied`,
              };
      } catch (err) {
        // A missing drizzle bookkeeping table IS a migration failure.
        checks.migrations = { ok: false, latencyMs: Date.now() - t1, error: safeError(err) };
      }
    } else {
      checks.district_schema = { ok: false, error: "skipped: database unreachable" };
      checks.migrations = { ok: false, error: "skipped: database unreachable" };
    }

    // district_capability — the boot-time decision the routes enforce must
    // agree with a fresh resolution of the pod environment, and neither may
    // carry a configuration error. An explicit, VALID kill (enabled:false)
    // is a consistent, ready state.
    const bootState = (app as FastifyInstance & { districtCapability?: DistrictCapabilityState })
      .districtCapability;
    const fresh = resolveDistrictCapability(
      process.env as Record<string, string | undefined>,
    );
    if (fresh.resolution.configError) {
      checks.district_capability = {
        ok: false,
        enabled: false,
        error: fresh.resolution.configError,
      };
    } else if (bootState && bootState.enabled !== fresh.enabled) {
      checks.district_capability = {
        ok: false,
        enabled: bootState.enabled,
        error:
          "district capability state drifted since boot " +
          `(boot=${bootState.enabled}, env=${fresh.enabled}); restart to converge`,
      };
    } else {
      checks.district_capability = {
        ok: true,
        enabled: (bootState ?? fresh).enabled,
        source: fresh.resolution.source,
        // The raw flag value, verbatim (configuration, not a secret): what
        // release certification asserts against the web console's state.
        rawValue: process.env.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE ?? null,
      };
    }

    // district_routes — the capability's routes are genuinely registered
    // (registration is unconditional post-P0-B; this proves it stays so).
    const hasRoute = (app as any).hasRoute?.bind(app);
    const overviewRegistered = hasRoute
      ? hasRoute({ method: "GET", url: "/admin/districts/:districtId/overview" }) &&
        hasRoute({ method: "GET", url: "/admin/schools/:schoolId/overview" })
      : false;
    checks.district_routes = overviewRegistered
      ? { ok: true }
      : { ok: false, error: "district/school overview routes are not registered" };

    // enterprise_config — in production/staging the enterprise flags
    // ConfigMap must have actually mounted: the district flag key is always
    // present in aivo-enterprise-flags, so its ABSENCE from the pod env
    // means the mount is missing (the exact condition behind the outage).
    // Elsewhere (dev/test) absence is the documented default.
    const nodeEnv = process.env.NODE_ENV ?? "";
    const requiresMount = nodeEnv === "production" || nodeEnv === "staging";
    const flagPresent = process.env.AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE !== undefined;
    checks.enterprise_config =
      !requiresMount || flagPresent
        ? { ok: true, mounted: flagPresent }
        : {
            ok: false,
            error:
              "aivo-enterprise-flags ConfigMap not mounted: AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE " +
              "is absent from the pod environment (envFrom missing?)",
          };

    // build — version metadata; required in production/staging images.
    const sha = buildSha();
    checks.build = sha
      ? { ok: true, sha }
      : requiresMount
        ? { ok: false, error: "build metadata missing (GIT_SHA/AGENT_BUILD_SHA unset)" }
        : { ok: true, sha: null };

    const ok = Object.values(checks).every((c) => c.ok);
    readyProbes.increment(1, { status: ok ? "ready" : "not_ready" });
    for (const [name, check] of Object.entries(checks)) {
      if (!check.ok) readyCheckFailures.increment(1, { check: name });
    }
    reply.code(ok ? 200 : 503).send({
      status: ok ? "ready" : "not_ready",
      service: "admin-svc",
      timestamp: new Date().toISOString(),
      sha,
      checks,
    });
  };

  app.get("/ready", readiness);
  app.get("/api/admin-svc/ready", readiness);
}
