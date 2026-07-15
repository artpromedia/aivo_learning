import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { registerObservabilityPlugin } from "@aivo/observability";
import { registerOtelPlugin } from "@aivo/otel-bootstrap";
import { createDb } from "@aivo/db";
import { registerReportRoutes } from "./routes/reports.js";
import { hydrateReportsStore, persistReportsStore } from "./persistence.js";
import {
  createArtifactStoreFromEnv,
  isProductionLike,
  setArtifactStore,
  type S3ArtifactStore,
} from "./artifact-store.js";

export interface BuildAppOptions {
  skipAuth?: boolean;
  /**
   * Inject a drizzle client; defaults to DATABASE_URL-backed Postgres.
   * Pass an explicit `null` to disable persistence even when DATABASE_URL
   * is set (request-time hydration would otherwise clobber store state that
   * tests stage directly on the in-memory singleton).
   */
  db?: unknown | null;
  /**
   * Inject an artifact store (tests); defaults to env config
   * (REPORTS_S3_BUCKET + REPORTS_KMS_KEY_ID). Pass an explicit `null` for
   * the dev in-memory fallback — only honoured outside production/staging.
   */
  artifactStore?: S3ArtifactStore | null;
  /** Disable the daily retention sweep timer (tests). Default: enabled. */
  retentionSweep?: boolean;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  // Artifact storage: resolve BEFORE anything else so production/staging
  // refuses to boot without REPORTS_S3_BUCKET + REPORTS_KMS_KEY_ID
  // (createArtifactStoreFromEnv throws). Dev/test may run without a store,
  // falling back to in-memory result buffers.
  const artifactStore =
    options.artifactStore !== undefined ? options.artifactStore : createArtifactStoreFromEnv();
  if (!artifactStore && isProductionLike()) {
    // Covers an explicitly injected `null` too: the in-memory buffer fallback
    // is dev/test-only and must never reach production or staging.
    throw new Error(
      "reports-svc: an artifact store is required in production/staging " +
        "(REPORTS_S3_BUCKET + REPORTS_KMS_KEY_ID); the in-memory report buffer fallback is dev-only.",
    );
  }
  setArtifactStore(artifactStore);

  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "reports-svc");
  registerOtelPlugin(app, "reports-svc");
  await app.register(cors, { origin: true, credentials: true });
  registerEnterpriseHealth(app, "reports-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "reports-svc" });
  }

  // Persistence: in production the run/schedule/quota counters live in
  // Postgres so a restart does not reset the per-tenant daily quota
  // throttle. In dev/tests the in-memory singleton remains.
  const db =
    options.db !== undefined
      ? options.db
      : process.env.DATABASE_URL
        ? createDb(process.env.DATABASE_URL)
        : null;
  if (!db && process.env.NODE_ENV === "production") {
    throw new Error(
      "reports-svc: DATABASE_URL is required in production; the in-memory store " +
        "loses per-tenant daily quota counters on restart.",
    );
  }
  if (db) {
    app.addHook("onRequest", async () => {
      await hydrateReportsStore(db);
    });
    app.addHook("onSend", async (request) => {
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
        await persistReportsStore(db);
      }
    });
  }

  // Retention: purge artifacts older than REPORTS_RETENTION_DAYS (default 90).
  // reports-svc has no cron of its own, so follow the learning-svc sweeper
  // pattern: run once shortly after boot (catches anything missed while the
  // service was down), then daily; unref'd so timers never hold the process,
  // cleared on close. Errors are logged, never fatal.
  if (artifactStore && options.retentionSweep !== false) {
    const sweep = () =>
      artifactStore
        .purgeExpiredArtifacts()
        .then((r) => {
          if (r.deleted > 0) app.log.info({ deleted: r.deleted }, "report artifact retention purge");
        })
        .catch((err: unknown) =>
          app.log.warn({ err: String(err) }, "report artifact retention purge failed"),
        );
    const bootSweep = setTimeout(sweep, 30_000);
    bootSweep.unref?.();
    const dailySweep = setInterval(sweep, 24 * 60 * 60 * 1000);
    dailySweep.unref?.();
    app.addHook("onClose", async () => {
      clearTimeout(bootSweep);
      clearInterval(dailySweep);
    });
  }

  registerReportRoutes(app, {
    db: (db as { select: (...args: never[]) => unknown } | null) ?? undefined,
  });
  return app;
}
