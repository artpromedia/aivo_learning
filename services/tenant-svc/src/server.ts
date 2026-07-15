import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { corsPluginOptions } from "@aivo/security";
import { installAuditing } from "@aivo/audit-client";
import { registerEnterpriseAuthHook, registerEnterpriseHealth, DEFAULT_PUBLIC_PATHS } from "@aivo/enterprise-core";
import { registerObservabilityPlugin } from "@aivo/observability";
import { createDb } from "@aivo/db";
import { registerDistrictRoutes } from "./routes/districts.js";
import { registerSchoolRoutes } from "./routes/schools.js";
import { registerClassRoutes } from "./routes/classes.js";
import { registerRosterRoutes } from "./routes/rosters.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";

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
    registerEnterpriseAuthHook(app, {
      sourceService: "tenant-svc",
      // The internal reporting read is service-to-service only: it enforces
      // INTERNAL_SERVICE_TOKEN itself (fail-closed 503 when unset), same as
      // identity-svc's internal-roster surface, so it bypasses user auth.
      skipPaths: [...DEFAULT_PUBLIC_PATHS, "/api/internal/reports/tenants"],
    });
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
  // District enterprise mode gates the org-hierarchy surface (districts /
  // schools / classes / roster imports) at REGISTRATION time: when the mode
  // is off these routes 404 like any unknown path, so a family-only
  // deployment exposes no district rostering API at all. The gate is ON by
  // default outside production (dev/test parity with the historical
  // behavior); production requires the enterprise configmap to set
  // AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE=true. Governance + internal
  // reports stay registered — they serve DSAR/reporting for every topology.
  // Gating is route-level (the onRequest kill-switch registered by
  // registerDistrictRoutes covers /api/districts|schools|rosters): a
  // disabled surface answers 409 feature_disabled — an explicit, tested
  // off-state instead of an indistinguishable 404.
  registerDistrictRoutes(app, db);
  registerSchoolRoutes(app, db);
  registerClassRoutes(app, db);
  registerRosterRoutes(app, db);
  registerGovernanceRoutes(app, db);
  registerInternalReportsRoutes(app, db);
  return app;
}
