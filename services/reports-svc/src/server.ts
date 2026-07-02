import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { registerObservabilityPlugin } from "@aivo/observability";
import { registerOtelPlugin } from "@aivo/otel-bootstrap";
import { createDb } from "@aivo/db";
import { registerReportRoutes } from "./routes/reports.js";
import { hydrateReportsStore, persistReportsStore } from "./persistence.js";

export interface BuildAppOptions {
  skipAuth?: boolean;
  /**
   * Inject a drizzle client; defaults to DATABASE_URL-backed Postgres.
   * Pass an explicit `null` to disable persistence even when DATABASE_URL
   * is set (request-time hydration would otherwise clobber store state that
   * tests stage directly on the in-memory singleton).
   */
  db?: unknown | null;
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

  registerReportRoutes(app, {
    db: (db as { select: (...args: never[]) => unknown } | null) ?? undefined,
  });
  return app;
}
