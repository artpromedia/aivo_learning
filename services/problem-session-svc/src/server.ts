import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin, registerSafeErrorHandler } from "@aivo/observability";
import { adaptiveOutboxBacklog, drainAdaptiveOutboxOnce } from "@aivo/db";
import {
  createDrizzleAdvisoryLock,
  createDrizzleLedger,
  startSafeCron,
} from "@aivo/scheduling";
import {
  InMemoryProblemSessionStore,
  type ProblemSessionStore,
} from "./services/problem-session-store.js";
import { deliverProblemSessionOutboxRow } from "./services/recommendation-signal-emitter.js";
import { registerSessionRoutes } from "./routes/sessions.js";
import { registerEventRoutes } from "./routes/events.js";
import { problemSessionRouteLog } from "./lib/route-log.js";

const logger = createLogger("problem-session-svc");

export interface BuildAppOptions {
  store?: ProblemSessionStore;
  /** When true, skip auth hook (used by unit tests). */
  skipAuth?: boolean;
  /** When true, skip background jobs (outbox drain) — unit tests. */
  skipJobs?: boolean;
  /**
   * Optional drizzle client. Required for the per-learner scope check on
   * routes that accept tenantId/learnerId/problemSessionId from caller
   * input. When not provided (in-process tests), the scope helpers return
   * 503 so the guard is never silently dropped.
   */
  db?: any;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const store = options.store ?? new InMemoryProblemSessionStore();
  const db = options.db ?? null;

  registerObservabilityPlugin(app, "problem-session-svc");
  registerSafeErrorHandler(app, logger);
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());

  registerEnterpriseHealth(app, "problem-session-svc");

  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "problem-session-svc" });
  }

  registerSessionRoutes(app, store, db);
  registerEventRoutes(app, store, db);

  // Adaptive-evidence outbox drain (ADR 0011 Phase 8): deliver session
  // signals to recommendation-svc with service auth + retry — fleet-safe.
  if (db && !options.skipJobs) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dbAny = db as any;
    const outboxHandle = startSafeCron({
      jobName: "problem-session-outbox-drain",
      periodMs: 60 * 1000,
      tickIntervalMs: 30 * 1000,
      lock: createDrizzleAdvisoryLock(dbAny),
      ledger: createDrizzleLedger(dbAny),
      log: problemSessionRouteLog.logger as never,
      run: async () => {
        const stats = await drainAdaptiveOutboxOnce(db, {
          sourceService: "problem-session-svc",
          log: problemSessionRouteLog.logger,
          deliver: deliverProblemSessionOutboxRow,
        });
        return {
          status: stats.deadLettered > 0 ? ("partial" as const) : ("ok" as const),
          sent: stats.delivered,
          failed: stats.retried + stats.deadLettered,
        };
      },
    });
    app.addHook("onClose", async () => outboxHandle.stop());
    app.get("/internal/outbox-backlog", async () =>
      adaptiveOutboxBacklog(db, "problem-session-svc"),
    );
  }

  return app;
}
