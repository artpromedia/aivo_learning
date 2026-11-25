import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions, matchesLegacyInternalSecret } from "@aivo/security";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { InMemoryAuditStore, type AuditStore } from "./services/audit-store.js";
import { InMemoryEventStore, type EventStore } from "./services/event-store.js";
import { InMemoryReceiptStore, type ReceiptStore } from "./services/receipt-store.js";
import { registerAuditEventRoutes } from "./routes/audit-events.js";
import { registerAuditReportRoutes } from "./routes/reports.js";
import { registerEventRoutes } from "./routes/events.js";
import { registerReceiptRoutes } from "./routes/receipts.js";
import { registerStaffAuditRoutes } from "./routes/staff-audit.js";
import { registerGovernanceRoutes } from "./routes/governance.js";

const logger = createLogger("audit-svc");

export interface BuildAppOptions {
  store?: AuditStore;
  /** Sprint 3 canonical hash-chained event store (the `/events` surface). */
  eventStore?: EventStore;
  /** Packet A5 operation receipt store (the `/receipts` surface). */
  receiptStore?: ReceiptStore;
  skipAuth?: boolean;
  db?: import("@aivo/db").Database | null;
  staffDb?: import("@aivo/db").Database | null;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const store = options.store ?? new InMemoryAuditStore();
  const eventStore = options.eventStore ?? new InMemoryEventStore();
  const receiptStore = options.receiptStore ?? new InMemoryReceiptStore();
  const db = options.db !== undefined ? options.db : null;
  registerObservabilityPlugin(app, "audit-svc");
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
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
        // Constant-time compare; an unset token never matches (SEC-2).
        if (matchesLegacyInternalSecret(token, process.env.INTERNAL_SERVICE_TOKEN)) {
          return { sub: "internal-service", role: "service" };
        }
        const { verifyJWT } = await import("@aivo/security");
        return (await verifyJWT(token)) as Record<string, unknown>;
      },
    });
  }
  registerStaffAuditRoutes(app, options.staffDb ?? db);
  registerAuditEventRoutes(app, store);
  registerAuditReportRoutes(app, store);
  registerEventRoutes(app, eventStore);
  registerReceiptRoutes(app, receiptStore, eventStore);
  registerGovernanceRoutes(app, db);
  return app;
}
