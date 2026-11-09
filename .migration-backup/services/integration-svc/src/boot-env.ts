/**
 * integration-svc boot-time environment contract.
 *
 * Every dependency the service needs to run correctly is declared here and
 * enforced at boot via @aivo/enterprise-core's assertBootEnv. Previously the
 * service silently degraded on missing config — a null DB, an in-memory queue,
 * or a no-op roster writer that accepted SIS imports and dropped them. In
 * production/staging that is now a hard boot failure.
 *
 * Dev/test stay permissive: `requiredIn: "production"` rules only bind when
 * NODE_ENV is production or staging.
 */
import { assertBootEnv, type EnvRule } from "@aivo/enterprise-core";

export const INTEGRATION_ENV_RULES: EnvRule[] = [
  // Datastores.
  // Required in production/staging; dev/test may run db-less (resolveDb returns
  // null and routes fall back to in-memory storage) so the shape is validated
  // when present but the value is not universally required.
  { name: "DATABASE_URL", kind: "postgres_url", requiredIn: "production" },
  { name: "REDIS_URL", kind: "redis_url", requiredIn: "production" },

  // Internal service auth + sibling services the SIS importer calls. If any of
  // these is missing the importer used to fall back to a writer that drops
  // rows — so they are required in production.
  { name: "INTERNAL_SERVICE_TOKEN", kind: "secret", requiredIn: "production" },
  { name: "IDENTITY_SVC_URL", kind: "url", requiredIn: "production" },
  { name: "TENANT_SVC_URL", kind: "url", requiredIn: "production" },

  // Ed-Fi SEDM 6.1 export adapter's canonical source (docs/iep-platform/
  // INTEROPERABILITY_PLAN.md). Shape-validated when present; NOT universally
  // required because the adapter is feature-gated OFF by default per tenant
  // (edfiSedm61) — the export route itself fails closed with a clear 409
  // when the flag is on but this is unset, rather than requiring it for
  // every deployment regardless of whether the feature is used.
  { name: "IEP_SVC_URL", kind: "url", requiredIn: "optional" },

  // IX03: brain-svc's service-only LMS calendar import route. Optional: the
  // classroom-sync calendar step is gated per tenant (classroomSyncCalendars,
  // OFF in every base configmap) and reports `brain_unconfigured` honestly
  // when this is unset instead of refusing boot for every deployment.
  { name: "BRAIN_SVC_URL", kind: "url", requiredIn: "optional" },

  // Public application URL (OAuth callbacks + LTI launch targets derive from
  // it) — must be a real https:// origin in production.
  { name: "APP_URL", kind: "https_url", requiredIn: "production" },

  // Cross-origin allowlist for the credentialed API.
  { name: "CORS_ORIGINS", kind: "origin_list", requiredIn: "production" },

  // LTI 1.3.
  { name: "LTI_SESSION_SECRET", kind: "secret", requiredIn: "production" },
  { name: "LTI_PRIVATE_KEY", kind: "string", requiredIn: "production" },
  { name: "LTI_KID", kind: "string", requiredIn: "optional" },
  // The allowlist of origins a validated launch's target_link_uri may point at.
  { name: "LTI_TARGET_ORIGIN_ALLOWLIST", kind: "origin_list", requiredIn: "production" },

  // OAuth connector credentials (Clever / ClassLink / Google). Not every
  // deployment enables every provider, so these are shape-validated when
  // present rather than universally required.
  { name: "GOOGLE_CLIENT_ID", kind: "string", requiredIn: "optional" },
  { name: "GOOGLE_CLIENT_SECRET", kind: "secret", requiredIn: "optional" },
  { name: "CLEVER_CLIENT_ID", kind: "string", requiredIn: "optional" },
  { name: "CLEVER_CLIENT_SECRET", kind: "secret", requiredIn: "optional" },
  { name: "CLASSLINK_CLIENT_ID", kind: "string", requiredIn: "optional" },
  { name: "CLASSLINK_CLIENT_SECRET", kind: "secret", requiredIn: "optional" },
  { name: "SCHOOLOGY_CLIENT_ID", kind: "string", requiredIn: "optional" },
  { name: "SCHOOLOGY_CLIENT_SECRET", kind: "secret", requiredIn: "optional" },
  // Optional per-account endpoint overrides (validated as URLs when present).
  { name: "SCHOOLOGY_AUTH_URL", kind: "url", requiredIn: "optional" },
  { name: "SCHOOLOGY_TOKEN_URL", kind: "url", requiredIn: "optional" },
  { name: "SCHOOLOGY_API_BASE", kind: "url", requiredIn: "optional" },
];

export function assertIntegrationBootEnv(env: NodeJS.ProcessEnv = process.env): void {
  assertBootEnv(INTEGRATION_ENV_RULES, { service: "integration-svc", env });
}
