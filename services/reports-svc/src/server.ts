import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { DEFAULT_PUBLIC_PATHS, registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { registerObservabilityPlugin } from "@aivo/observability";
import { registerOtelPlugin } from "@aivo/otel-bootstrap";
import { corsPluginOptions } from "@aivo/security";
import { createDb } from "@aivo/db";
import { registerReportRoutes } from "./routes/reports.js";
import { registerRoleExportRoutes, ROLE_EXPORT_DOWNLOAD_PATH } from "./routes/role-exports.js";
import { registerDistrictInsightsRoutes } from "./routes/district-insights.js";
import type { FamilyReadClient } from "./role-exports/family-source.js";
import { InMemoryReportsRepository, type ReportsRepository } from "./repository.js";
import { DrizzleReportsRepository } from "./db-repository.js";
import {
  assertReportArtifactStorageConfigured,
  ensureReportArtifactLifecycle,
} from "./lib/report-artifact-store.js";
import { reportsRouteLog } from "./lib/route-log.js";

export interface BuildAppOptions {
  skipAuth?: boolean;
  /**
   * Inject a drizzle client; defaults to DATABASE_URL-backed Postgres.
   * Pass an explicit `null` to run against the in-memory repository
   * (dev/test only — production refuses to boot without a database).
   */
  db?: unknown | null;
  /** Inject a repository directly (tests). Overrides `db`-derived wiring. */
  repository?: ReportsRepository;
  /** Role-report exports: the family-svc read client (tests point it at a local family-svc). */
  familyReadClient?: FamilyReadClient;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "reports-svc");
  registerOtelPlugin(app, "reports-svc");
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev. It used to be
  // `origin: true` with credentials, which let any site make credentialed
  // calls (red team 2026-11-04, SEC-2).
  await app.register(cors, corsPluginOptions());
  registerEnterpriseHealth(app, "reports-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, {
      sourceService: "reports-svc",
      // The role-report download link is its own credential (signed token).
      skipPaths: [...DEFAULT_PUBLIC_PATHS, ROLE_EXPORT_DOWNLOAD_PATH],
    });
  }

  // Persistence: runs/schedules/result-cache/quota counters live in Postgres
  // (one row per entity, optimistic locking, atomic quota increments) so
  // state survives restarts and holds across replicas. The in-memory
  // repository backs only the db-less dev/test seam.
  const db =
    options.db !== undefined
      ? options.db
      : process.env.DATABASE_URL
        ? createDb(process.env.DATABASE_URL)
        : null;
  if (!db && !options.repository && process.env.NODE_ENV === "production") {
    throw new Error(
      "reports-svc: DATABASE_URL is required in production; the in-memory repository " +
        "loses runs, schedules, and per-tenant daily quota counters on restart.",
    );
  }
  // Artifact bytes must land in durable object storage in production.
  if (process.env.NODE_ENV === "production") {
    assertReportArtifactStorageConfigured();
  }
  // Retention: apply the bucket lifecycle rule (expire artifacts after
  // REPORTS_ARTIFACT_RETENTION_DAYS, default 90). Loud on failure but
  // non-fatal — bucket-policy permissions vary by platform and artifact
  // writes themselves stay fail-closed either way.
  void ensureReportArtifactLifecycle()
    .then((applied) => {
      if (applied) reportsRouteLog.logger.info("report artifact lifecycle rule applied");
    })
    .catch((error) => {
      reportsRouteLog.logger.error({ err: error }, "failed to apply report artifact lifecycle rule");
    });

  const repo =
    options.repository ??
    (db ? new DrizzleReportsRepository(db) : new InMemoryReportsRepository());

  registerReportRoutes(app, {
    repo,
    db: (db as { select: (...args: never[]) => unknown } | null) ?? undefined,
  });
  // Role-report PDF exports (round 2 / D2): same report_runs table, Postgres only.
  registerRoleExportRoutes(app, { db, family: options.familyReadClient });
  // District/School protected aggregate insights + board exports (B14-B16).
  registerDistrictInsightsRoutes(app, db);
  return app;
}
