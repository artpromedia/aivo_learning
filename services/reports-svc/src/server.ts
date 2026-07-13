import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { registerObservabilityPlugin } from "@aivo/observability";
import { registerOtelPlugin } from "@aivo/otel-bootstrap";
import { createDb } from "@aivo/db";
import { registerReportRoutes } from "./routes/reports.js";
import { InMemoryReportsRepository, type ReportsRepository } from "./repository.js";
import { DrizzleReportsRepository } from "./db-repository.js";
import { assertReportArtifactStorageConfigured } from "./lib/report-artifact-store.js";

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
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "reports-svc");
  registerOtelPlugin(app, "reports-svc");
  await app.register(cors, { origin: true, credentials: true });
  registerEnterpriseHealth(app, "reports-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "reports-svc" });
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

  const repo =
    options.repository ??
    (db ? new DrizzleReportsRepository(db) : new InMemoryReportsRepository());

  registerReportRoutes(app, {
    repo,
    db: (db as { select: (...args: never[]) => unknown } | null) ?? undefined,
  });
  return app;
}
