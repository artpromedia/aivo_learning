import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { installAuditing } from "@aivo/audit-client";
import { registerEnterpriseAuthHook, registerEnterpriseHealth } from "@aivo/enterprise-core";
import { registerObservabilityPlugin } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { registerDistrictRoutes } from "./routes/districts.js";
import { registerSchoolRoutes } from "./routes/schools.js";
import { registerClassRoutes } from "./routes/classes.js";
import { registerRosterRoutes } from "./routes/rosters.js";
import { registerGovernanceRoutes } from "./routes/governance.js";

export interface BuildAppOptions {
  skipAuth?: boolean;
  /**
   * Drizzle handle to use. `undefined` (absent) resolves from DATABASE_URL;
   * an explicit `null` forces the in-memory stores (test-only — production
   * still refuses to boot without a db).
   */
  db?: any;
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerObservabilityPlugin(app, "tenant-svc");
  installAuditing(app, {
    defaultAllowlist: ["tenantId", "name", "externalId", "role"],
  });
  // Shared CORS posture: explicit allowlist from CORS_ORIGINS/APP_URL,
  // deny-all when unconfigured in production/staging (CorsConfigError on
  // wildcard/localhost/non-TLS entries), reflect only in dev.
  await app.register(cors, corsPluginOptions());
  registerEnterpriseHealth(app, "tenant-svc");
  if (!options.skipAuth) {
    registerEnterpriseAuthHook(app, { sourceService: "tenant-svc" });
  }
  const db =
    options.db !== undefined
      ? options.db
      : process.env.DATABASE_URL
        ? createDb(process.env.DATABASE_URL)
        : null;
  if (!db && process.env.NODE_ENV === "production") {
    throw new Error("tenant-svc: DATABASE_URL is required in production; process-local authority stores are forbidden");
  }
  registerDistrictRoutes(app, db);
  registerSchoolRoutes(app, db);
  registerClassRoutes(app, db);
  registerRosterRoutes(app, db);
  registerGovernanceRoutes(app, db);
  return app;
}
