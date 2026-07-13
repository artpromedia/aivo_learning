import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { resolveCorsOrigins } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { InMemoryAuditStore, type AuditStore } from "./services/audit-store.js";
import { InMemoryEventStore, type EventStore } from "./services/event-store.js";
import { registerAuditEventRoutes } from "./routes/audit-events.js";
import { registerAuditReportRoutes } from "./routes/reports.js";
import { registerEventRoutes } from "./routes/events.js";
import { registerGovernanceRoutes } from "./routes/governance.js";

const logger = createLogger("audit-svc");

export interface BuildAppOptions {
  store?: AuditStore;
  /** Sprint 3 canonical hash-chained event store (the `/events` surface). */
  eventStore?: EventStore;
  skipAuth?: boolean;
  db?: import("@aivo/db").Database | null;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const store = options.store ?? new InMemoryAuditStore();
  const eventStore = options.eventStore ?? new InMemoryEventStore();
  const db = options.db !== undefined ? options.db : null;
  registerObservabilityPlugin(app, "audit-svc");
  // Fail-closed CORS (shared policy): explicit CORS_ORIGINS allowlist wins;
  // dev reflects for local tooling; production/staging falls back to APP_URL
  // or serves no cross-origin access at all. Never `origin: true` in prod.
  const corsPolicy = resolveCorsOrigins();
  await app.register(cors, { origin: corsPolicy.origin, credentials: true });
  logger.info({ source: corsPolicy.source }, "CORS origin policy resolved");
  registerEnterpriseHealth(app, "audit-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, {
      sourceService: "audit-svc",
      // Producers authenticate with the static INTERNAL_SERVICE_TOKEN
      // (HttpAuditTransport sends it as the bearer). It is not a JWT, so
      // without this override the default verifier rejected every
      // service emit with 401 — and emission being best-effort, events
      // were silently dropped. Match it first, then fall back to real
      // JWT verification for human principals.
      verify: async (token) => {
        const serviceToken = process.env.INTERNAL_SERVICE_TOKEN;
        if (serviceToken && token === serviceToken) {
          return { sub: "internal-service", role: "service" };
        }
        const { verifyJWT } = await import("@aivo/security");
        return (await verifyJWT(token)) as Record<string, unknown>;
      },
    });
  }
  registerAuditEventRoutes(app, store);
  registerAuditReportRoutes(app, store);
  registerEventRoutes(app, eventStore);
  registerGovernanceRoutes(app, db);
  return app;
}
