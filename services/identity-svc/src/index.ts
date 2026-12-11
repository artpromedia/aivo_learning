import { registerSupportConsentRoutes } from "./routes/support-consents.js";
import { registerAuthAbuseGuard } from "./lib/auth-abuse.js";
import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import IORedis from "ioredis";
import swagger from "@fastify/swagger";
import swaggerUI from "@fastify/swagger-ui";
import { apiDocsEnabled } from "@aivo/security";
import multipart from "@fastify/multipart";
import fastifyStatic from "@fastify/static";
import { promises as fsp } from "node:fs";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createLogger, registerObservabilityPlugin } from "@aivo/observability";
import { installAuditing } from "@aivo/audit-client";
import { createDb, installPlatformAuthority } from "@aivo/db";
import { bootstrapOpsAlerts } from "@aivo/ops-alerts";
import {
  initKeys,
  logAdminEnterpriseFlags,
  assertAdminEnterpriseProdGuards,
  assertMfaKeyConfigured,
  registerAdminIpAllowlist,
  assertBootEnv,
} from "@aivo/security";
import { bootEnvContract } from "./boot-env.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerWorkforceScim } from "./routes/workforce-scim.js";
import { registerWorkforceSuspensions } from "./routes/workforce-suspensions.js";
import { registerWorkforceRoutes } from "./routes/workforce.js";
import { registerPlatformSessionRoute } from "./routes/platform-session.js";
import { registerTestHelperRoutes } from "./routes/test-helpers.js";
import { registerUserRoutes } from "./routes/users.js";
import { registerLanguagePreferenceRoutes } from "./routes/language-preferences.js";
import { registerUserRoleRoutes } from "./routes/user-roles.js";
import { registerAdminGrantRoutes } from "./routes/admin-grants.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerConsentRoutes } from "./routes/consent.js";
import { registerCurriculumRoutes } from "./routes/curriculum.js";
import { registerAffiliationRoutes } from "./routes/affiliation.js";
import { registerInternalAffiliationRoutes } from "./routes/internal-affiliation.js";
import { registerInternalSalesTenantRoutes } from "./routes/internal-sales-tenants.js";
import { registerAdminRoutes } from "./routes/admin.js";
import { registerPilotRoutes } from "./routes/pilots.js";
import { registerParentRoutes } from "./routes/parents.js";
import { registerStepUpRoutes, impersonationStepUpVerifier } from "./routes/step-up.js";
import { configureStepUpReplayStore } from "./services/step-up.js";
import { registerImpersonationRoutes } from "./routes/impersonation.js";
import { buildImpersonationDeps } from "./lib/impersonation-wiring.js";
import { registerDistrictRoutes } from "./routes/district.js";
import { registerDistrictLaunchRoutes } from "./routes/district-launch.js";
import { registerDistrictWholeLearnerPolicyRoutes } from "./routes/district-whole-learner-policy.js";
import { registerAdminWholeLearnerPackRoutes } from "./routes/admin-whole-learner-packs.js";
import { ensureWholeLearnerSeedPacks } from "./lib/whole-learner-packs.js";
import { registerPublicBrandingRoutes } from "./routes/branding-public.js";
import { registerDistrictAdminRoutes } from "./routes/district-admins.js";
import { registerDistrictInvitationRoutes } from "./routes/district-invitations.js";
import { registerDistrictCurriculumRoutes } from "./routes/district-curriculum.js";
import { registerDistrictCurriculumLibraryRoutes } from "./routes/district-curriculum-library.js";
import { registerPlatformCurriculumSourceRoutes } from "./routes/platform-curriculum-sources.js";
import { registerIntelCurriculumSummary } from "./routes/intel-curriculum-summary.js";
import { registerPlatformCurriculumSyncRoutes } from "./routes/platform-curriculum-sync.js";
import { registerDistrictProvisioningRoutes } from "./routes/district-provisioning.js";
import { registerDistrictSchoolAssignmentRoutes } from "./routes/district-school-assignments.js";
import { registerSchoolRoutes } from "./routes/school.js";
import { registerSafeguardingContactRoutes } from "./routes/safeguarding-contacts.js";
import { registerRosteringRoutes } from "./routes/rostering.js";
import { registerSsoRoutes } from "./routes/sso.js";
import { registerOrgSsoRoutes } from "./routes/org-sso.js";
import { registerOidcRpRoutes } from "./routes/oidc-rp.js";
import { registerLearnerSsoRoutes } from "./routes/learner-sso.js";
import { registerFeatureFlagRoutes } from "./routes/feature-flags.js";
import { registerScimRoutes } from "./routes/scim.js";
import { registerInternalRosterRoutes } from "./routes/internal-roster.js";
import { registerInternalLmsRoutes } from "./routes/internal-lms.js";
import { identityRateLimitOptions } from "./lib/rate-limit-options.js";
import { registerInternalReportsRoutes } from "./routes/internal-reports.js";
import { registerInternalIepCutoverRoutes } from "./routes/internal-iep-cutover.js";
import { registerAccountLinkRoutes } from "./routes/account-links.js";
import { registerOidcProviderRoutes } from "./routes/oidc-provider.js";
import { registerAvatarRoutes } from "./routes/avatars.js";
import { registerGovernanceRoutes } from "./routes/governance.js";
import { registerStaffRoutes } from "./routes/staff.js";
import { registerStaffV1Routes } from "./routes/staff-v1.js";
import {
  AVATAR_MAX_BYTES,
  AVATAR_STORAGE_ROOT,
  AVATAR_S3_ENABLED,
  getAvatarObjectFromS3,
} from "./lib/avatar-storage.js";
import { registerDistrictTenantScope } from "./hooks/require-district-admin.js";
import { assertClerkBootConfig, clerkEnabled } from "./lib/clerk/config.js";
import { clerkSchemaGate } from "./lib/clerk/schema-readiness.js";
import { registerRecoveryPhoneRoutes } from "./routes/recovery-phone.js";
import { registerClerkExchangeRoutes } from "./routes/clerk-exchange.js";
import { registerClerkReviewRoutes } from "./routes/clerk-review.js";
import { registerClerkWebhookRoutes } from "./routes/clerk-webhooks.js";

const logger = createLogger("identity-svc");
const PORT = Number.parseInt(process.env.PORT || "3001", 10);

/**
 * Build the configured Fastify app without binding to a port. Exposed
 * so tests can mount the same route surface and run boot-time checks
 * (route coverage, hook installation) against it.
 */
/**
 * Sprint 12.7 — fail-closed production env validation. Refuses to boot
 * the identity service in production with unsafe defaults or missing
 * shared secrets. In dev / test these checks are still run but only log
 * warnings so the local workflow remains unblocked.
 */
function assertProductionEnv(): void {
  const isProd = process.env.NODE_ENV === "production";
  const problems: string[] = [];

  const authSecret = process.env.AUTH_SECRET || "";
  if (
    !authSecret ||
    authSecret.length < 32 ||
    authSecret === "change-me-to-a-random-32-char-secret"
  ) {
    problems.push(
      "AUTH_SECRET is missing, shorter than 32 chars, or still set to the placeholder. " +
        "Generate a fresh secret with `openssl rand -hex 32`.",
    );
  }

  if (!process.env.INTERNAL_SERVICE_TOKEN) {
    problems.push(
      "INTERNAL_SERVICE_TOKEN is unset. Service-to-service auth would silently fail open.",
    );
  }

  if (!process.env.INTERNAL_AI_TOKEN) {
    problems.push("INTERNAL_AI_TOKEN is unset. tutor-svc -> ai-svc calls would fail at runtime.");
  }

  if (
    !process.env.COOKIE_SECRET ||
    process.env.COOKIE_SECRET === "aivo-dev-cookie-secret-change-me"
  ) {
    problems.push(
      "COOKIE_SECRET is missing or still set to the dev placeholder. Session cookies would " +
        "be signed with a known-public value.",
    );
  }

  // identity-svc issues the access tokens the whole fleet verifies. Without
  // JWT keys, @aivo/security.initKeys would (before its own prod guard) mint an
  // ephemeral throwaway keypair — sessions die on restart and other replicas
  // reject the tokens. Require an explicit key source here so the failure is a
  // clear boot error naming the missing secret, caught before initKeys runs.
  const hasEnvKeys = Boolean(process.env.JWT_PRIVATE_KEY && process.env.JWT_PUBLIC_KEY);
  const keyDir =
    process.env.JWT_KEY_DIR || path.resolve(process.cwd(), "..", "..", ".local", "jwt-keys");
  const hasKeyDirKeys =
    fs.existsSync(path.join(keyDir, "private.pem")) &&
    fs.existsSync(path.join(keyDir, "public.pem"));
  if (!hasEnvKeys && !hasKeyDirKeys) {
    problems.push(
      "JWT signing keys are not configured. Set JWT_PRIVATE_KEY + JWT_PUBLIC_KEY (or provide " +
        "private.pem/public.pem in JWT_KEY_DIR). Without them, tokens would be signed with an " +
        "ephemeral key that dies on restart and is rejected by other replicas.",
    );
  }

  // WebAuthn routes are always mounted by identity-svc; require the RP
  // configuration. If we ever gate the routes behind a feature flag,
  // this check should follow the same gate.
  const webauthnMounted = true;
  if (webauthnMounted && (!process.env.WEBAUTHN_ORIGINS || !process.env.WEBAUTHN_RP_ID)) {
    problems.push(
      "WebAuthn routes are mounted but WEBAUTHN_ORIGINS / WEBAUTHN_RP_ID are not configured. " +
        "Passkey registration would silently fall back to the request origin.",
    );
  }

  if (!problems.length) return;

  if (isProd) {
    console.error("[identity-svc] FATAL: production environment validation failed:");
    for (const p of problems) console.error(`  - ${p}`);
    console.error(
      "Fix the deployment secrets and redeploy. See docs/auth/scim-provisioning.md and " +
        "docs/deploy/rollback-runbook.md for guidance.",
    );

    process.exit(1);
  }
  for (const p of problems) logger.warn(`[env] ${p}`);
}

export async function buildApp() {
  assertProductionEnv();
  assertBootEnv(bootEnvContract);
  await initKeys();
  // Fail fast at boot — never let an MFA-encryption-key misconfiguration
  // become a latent issue that only surfaces when a user tries to enroll
  // their first TOTP secret. In production a missing key will throw here
  // and stop the service from starting.
  try {
    assertMfaKeyConfigured();
  } catch (e) {
    logger.error(e, "MFA encryption key validation failed at boot");
    throw e;
  }
  logAdminEnterpriseFlags(logger);
  // Step-up enforcement (requireStepUp) is a no-op while ADMIN_ENTERPRISE_
  // STEP_UP_AUTH is off — surface that at boot in production (throws when
  // ADMIN_ENTERPRISE_ENFORCE_PROD_GUARDS=1).
  assertAdminEnterpriseProdGuards(logger);
  // Clerk adult auth (ADR 0022): fail closed in prod-like environments when
  // AUTH_PROVIDER is dual/clerk but the Clerk configuration is absent/typo'd.
  assertClerkBootConfig(logger);

  const dbUrl = process.env.DATABASE_URL || "";
  if (
    process.env.NODE_ENV === "production" &&
    dbUrl &&
    !/[?&]sslmode=(require|verify-ca|verify-full)(?:&|$)/i.test(dbUrl)
  ) {
    logger.warn(
      "DATABASE_URL is missing sslmode=require in production. PII " +
        "(emails, password hashes, MFA codes) is being transmitted over " +
        "an unencrypted database connection. Append `?sslmode=require` " +
        "(or stronger) to your connection string immediately.",
    );
  }

  const db = createDb(dbUrl);
  // R7: every access-token verification in this process re-reads session,
  // account and membership state (packages/db platform-authority.ts), so a
  // session deletion, deactivation, role change or membership revocation
  // takes effect on the next request instead of at the next refresh.
  installPlatformAuthority(db);

  // Clerk schema gate, boot edition (workstream 3): when the Clerk door is
  // open, name any missing 0228_clerk_adult_authentication object in the
  // boot log immediately — the /ready probe refuses readiness on the same
  // report, so a rollout onto an unmigrated database stalls loudly instead
  // of 500ing the first adult exchange. Deliberately non-fatal here: the
  // legacy door must keep serving, and readiness (not a crash loop) is the
  // enforcement point.
  if (clerkEnabled() && dbUrl) {
    void clerkSchemaGate(db).then((report) => {
      if (report.ok) {
        logger.info("clerk schema gate: all 0228_clerk_adult_authentication objects present");
      } else {
        logger.error(
          { missing: report.missing },
          "clerk schema gate: REQUIRED SCHEMA MISSING — /ready will refuse until " +
            "migration 0228_clerk_adult_authentication is applied to this DATABASE_URL",
        );
      }
    });
  }

  // Secret-key boot check (2026-08-21 outage class): session tokens verify
  // networkless in prod-like environments, so a revoked/foreign
  // CLERK_SECRET_KEY otherwise boots clean and first surfaces as every
  // unlinked adult stuck on the exchange retry card. Advisory by design —
  // never fatal, never gating readiness (an api.clerk.com blip must not
  // evict pods); recordSecretKeyCheck feeds the first-occurrence
  // ClerkSecretKeyRejected page. Prod-like only (unit suites configure
  // throwaway sk_test_ keys), with an off-switch for hermetic environments.
  if (
    clerkEnabled() &&
    (process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging") &&
    process.env.AIVO_CLERK_BOOT_KEY_CHECK !== "off"
  ) {
    void (async () => {
      const { checkClerkSecretKey } = await import("./lib/clerk/client.js");
      const { recordSecretKeyCheck } = await import("./lib/clerk-observability.js");
      const result = await checkClerkSecretKey();
      recordSecretKeyCheck(result.outcome, result.status);
    })();
  }

  // Durable single-use step-up jti ledger (replay protection). Must be
  // wired before any route can verify a step-up token: in production and
  // staging checkAndConsumeJti refuses to run without it (fail closed —
  // a process-local cache would forgive replays across replicas/restarts).
  configureStepUpReplayStore(db);

  const app = Fastify({
    logger: false,
    // Behind ingress-nginx + Cloudflare, request.ip would otherwise be
    // the proxy's address — collapsing all users into one rate-limit
    // bucket and triggering 429 storms on the parent dashboard. Trust
    // X-Forwarded-For so request.ip resolves to the real client IP.
    trustProxy: process.env.IDENTITY_TRUSTED_PROXY_CIDRS?.split(",").map(v => v.trim()).filter(Boolean) ?? false,
    // Correlation (workstream 6): adopt the web bridge's x-request-id as
    // req.id so one id threads browser → bridge → this service's logs, and
    // the support reference (lib/support-ref.ts) hashes identically on both
    // tiers. Shape-validated — an arbitrary header value must never reach
    // logs — and anything else falls back to a fresh UUID.
    genReqId: (req) => {
      const h = req.headers["x-request-id"];
      return typeof h === "string" && /^[A-Za-z0-9._-]{8,64}$/.test(h)
        ? h
        : randomUUID();
    },
  });

  // Structured request logging + /metrics for Prometheus scrape (Supp A).
  registerObservabilityPlugin(app, "identity-svc");

  // Fail closed on unhandled route errors: Fastify's default handler echoes
  // err.message, which leaked raw Drizzle "Failed query: select …" SQL (full
  // column list) to unauthenticated callers when a query threw. 5xx bodies
  // are generic; intentional 4xx (validation, rate limit, auth) keep their
  // meaning. The real error goes to the structured log only.
  app.setErrorHandler((err, req, reply) => {
    const e = err as { statusCode?: unknown; message?: unknown };
    const statusCode = typeof e.statusCode === "number" ? e.statusCode : NaN;
    const status = statusCode >= 400 && statusCode <= 599 ? statusCode : 500;
    if (status >= 500) {
      logger.error({ err, method: req.method, url: req.url }, "unhandled route error");
      return reply.status(500).send({ error: "Internal Server Error" });
    }
    return reply.status(status).send({ error: typeof e.message === "string" ? e.message : "Request failed" });
  });

  // Sprint 3 — wire the audit-client onResponse hook. NoopTransport is
  // used unless AUDIT_SVC_URL + INTERNAL_SERVICE_TOKEN are both set, so
  // dev/tests stay quiet while prod ships events to audit-svc.
  installAuditing(app, {
    defaultAllowlist: ["tenantId", "method", "protocol", "role", "reason"],
  });

  const isDev = process.env.NODE_ENV === "development" || !process.env.NODE_ENV;
  let corsOrigin: boolean | string[];
  if (process.env.CORS_ORIGINS) {
    corsOrigin = process.env.CORS_ORIGINS.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  } else if (isDev) {
    corsOrigin = true;
  } else {
    corsOrigin = process.env.APP_URL ? [process.env.APP_URL] : [];
  }
  logger.info({ origins: corsOrigin }, "CORS origins");

  await app.register(cors, {
    origin: corsOrigin,
    credentials: true,
  });

  await app.register(cookie, {
    secret: process.env.COOKIE_SECRET || "aivo-dev-cookie-secret-change-me",
  });

  // When REDIS_URL is set, back the limiter with Redis so the buckets are
  // shared across replicas — the default in-memory store multiplies the
  // effective ceiling by the replica count and forgets everything on a
  // rollout. Without REDIS_URL (dev, tests, single-pod) behavior is
  // identical to before: the plugin's in-memory store. connectTimeout +
  // maxRetriesPerRequest=1 follow the plugin's ioredis guidance so a Redis
  // outage fails fast (the plugin skips the limiter rather than 500ing).
  const rateLimitRedis = process.env.REDIS_URL
    ? new IORedis(process.env.REDIS_URL, { connectTimeout: 500, maxRetriesPerRequest: 1 })
    : undefined;
  if (rateLimitRedis) {
    app.addHook("onClose", async () => {
      try {
        await rateLimitRedis.quit();
      } catch {
        rateLimitRedis.disconnect();
      }
    });
  }

  // Options (incl. the IX04 service-token exemption for /internal/lms/* and
  // /internal/roster/*) live in lib/rate-limit-options.ts so a test can pin
  // the exact limiter registered here.
  await app.register(rateLimit, identityRateLimitOptions(rateLimitRedis) as any);

  // Profile-photo upload pipeline: bound the request size to the avatar
  // limit (5 MB) so an oversized upload is rejected at the framework
  // boundary rather than buffered into memory by a route handler.
  await app.register(multipart, {
    limits: { fileSize: AVATAR_MAX_BYTES, files: 1 },
  });

  // Static read-only delivery of the re-encoded WebP avatars. Writes are
  // gated through POST /api/users/me/avatar; this prefix is read-only.
  if (AVATAR_S3_ENABLED) {
    // S3-backed avatars (e.g. in-cluster MinIO): stream objects through
    // identity-svc so the bucket can stay private and replicas share state.
    app.get<{ Params: { userId: string; file: string } }>(
      "/api/avatars/:userId/:file",
      async (req, reply) => {
        const { userId, file } = req.params;
        if (!/^[0-9a-fA-F-]{36}$/.test(userId) || !/^[a-zA-Z0-9._-]+\.webp$/.test(file)) {
          return reply.status(400).send({ error: "Invalid avatar path." });
        }
        const obj = await getAvatarObjectFromS3(userId, file);
        if (!obj) return reply.status(404).send({ error: "Not found" });
        reply
          .header("content-type", obj.contentType)
          .header("cache-control", "public, max-age=604800");
        if (obj.contentLength != null) reply.header("content-length", String(obj.contentLength));
        if (obj.etag) reply.header("etag", obj.etag);
        return reply.send(obj.body);
      },
    );
  } else {
    await fsp.mkdir(AVATAR_STORAGE_ROOT, { recursive: true }).catch(() => undefined);
    await app.register(fastifyStatic, {
      root: AVATAR_STORAGE_ROOT,
      prefix: "/api/avatars/",
      decorateReply: false,
      cacheControl: true,
      maxAge: "7d",
      immutable: false,
    });
  }

  let swaggerServers: { url: string }[];
  if (process.env.SWAGGER_SERVER_URL) {
    swaggerServers = [{ url: process.env.SWAGGER_SERVER_URL }];
  } else if (process.env.NODE_ENV === "production") {
    swaggerServers = [];
  } else {
    swaggerServers = [{ url: `http://localhost:${PORT}` }];
  }

  await app.register(swagger, {
    openapi: {
      info: {
        title: "AIVO Identity Service",
        version: "1.0.0",
        description:
          "Authentication, authorization, and user management for AIVO Learning Platform",
      },
      servers: swaggerServers,
      components: {
        securitySchemes: {
          bearerAuth: {
            type: "http",
            scheme: "bearer",
            bearerFormat: "JWT",
          },
        },
      },
    },
  });

  // Swagger UI (/docs, /docs/json) is never served in production and in
  // staging only with IDENTITY_SVC_DOCS_ENABLED=1 (X11, @aivo/security api-docs).
  if (apiDocsEnabled("identity-svc")) {
    await app.register(swaggerUI, {
      routePrefix: "/docs",
    });
  }

  app.decorate("db", db);
  registerSupportConsentRoutes(app, db);
  registerAuthAbuseGuard(app, db);

  // Sprint 4: enforce ADMIN_IP_ALLOWLIST on /api/admin/** before any handler.
  registerAdminIpAllowlist(app);

  await registerHealthRoutes(app);
  await registerAuthRoutes(app);
  registerPlatformSessionRoute(app);
  registerWorkforceRoutes(app);
  registerWorkforceSuspensions(app, db);
  registerWorkforceScim(app, db);
  // ADR 0022: Clerk → AIVO identity exchange + lifecycle webhooks. Inert
  // (503) while AUTH_PROVIDER=legacy; learner PIN and every legacy route
  // above are untouched by these registrations.
  await registerClerkExchangeRoutes(app);
  registerRecoveryPhoneRoutes(app, db);
  await registerClerkReviewRoutes(app);
  await registerClerkWebhookRoutes(app);
  await registerUserRoutes(app);
  await registerLanguagePreferenceRoutes(app);
  await registerUserRoleRoutes(app);
  await registerAdminGrantRoutes(app);
  await registerConsentRoutes(app);
  await registerCurriculumRoutes(app);
  await registerAffiliationRoutes(app);
  registerInternalAffiliationRoutes(app);
  // RT-08: service-only customer-tenant creation for sales orders (admin-svc).
  registerInternalSalesTenantRoutes(app);
  await registerStepUpRoutes(app);
  await registerAdminRoutes(app);
  // Whole-learner policy packs: the platform lifecycle (import / legal review /
  // activate / rollback) counsel drives before any district can propose.
  await registerAdminWholeLearnerPackRoutes(app);
  // Sprint 1 (district pilot): platform-admin "Provision pilot" orchestration.
  await registerPilotRoutes(app);
  // Sprint 9: secure impersonation ("View As") with hardened audit. The step-up gate
  // cryptographically verifies the x-step-up-token (purpose/scope/sub/single-use jti) rather than
  // trusting header presence; flag-gated behind ADMIN_ENTERPRISE_STEP_UP_AUTH.
  registerImpersonationRoutes(app, {
    ...buildImpersonationDeps(db),
    verifyStepUp: impersonationStepUpVerifier("user:impersonate", true),
  });
  // Sprint 8: install the global tenant-scope hook BEFORE registering
  // district routes. The hook intercepts every /api/district/* request
  // and runs requireDistrictAdmin so no future district route can ship
  // without tenant isolation. Per-route preHandlers remain idempotent
  // via the shared REQUIRE_DISTRICT_ADMIN_FLAG.
  registerDistrictTenantScope(app);
  await registerDistrictRoutes(app);
  await registerDistrictLaunchRoutes(app);
  // Whole-learner (health & SEL) district policy: view, proposals, two-person
  // approval, revoke. Inherits requireDistrictAdmin from the tenant-scope hook.
  await registerDistrictWholeLearnerPolicyRoutes(app);
  await registerPublicBrandingRoutes(app);
  await registerDistrictAdminRoutes(app);
  await registerDistrictInvitationRoutes(app);
  await registerDistrictCurriculumRoutes(app);
  await registerDistrictCurriculumLibraryRoutes(app);
  await registerPlatformCurriculumSourceRoutes(app);
  await registerPlatformCurriculumSyncRoutes(app);
  if (process.env.AIVO_PLATFORM_CONTROL_PLANE_V2 === "true") await registerIntelCurriculumSummary(app);
  await registerDistrictProvisioningRoutes(app);
  await registerDistrictSchoolAssignmentRoutes(app);
  await registerSchoolRoutes(app);
  await registerSafeguardingContactRoutes(app);
  // Sprint 2 (district pilot): invite parents into the district tenant.
  // /api/district/parents inherits requireDistrictAdmin from the tenant-scope
  // hook above; /api/school/parents uses requireSchoolAdmin per-route.
  await registerParentRoutes(app);
  await registerRosteringRoutes(app);
  await registerStaffRoutes(app);
  registerStaffV1Routes(app);
  await registerSsoRoutes(app);
  // Packet A7: org-level SSO management console (/api/org/sso/*). Lives
  // outside the /api/district/* prefix, so each route carries its own
  // requireDistrictAdmin preHandler instead of the tenant-scope hook.
  await registerOrgSsoRoutes(app);
  await registerOidcRpRoutes(app);
  await registerLearnerSsoRoutes(app);
  await registerAccountLinkRoutes(app);
  await registerFeatureFlagRoutes(app);
  await registerScimRoutes(app);
  registerInternalRosterRoutes(app, db);
  // IX04 §B1: LMS identity → AIVO teacher/learner (service-token gated).
  registerInternalLmsRoutes(app, db);
  registerInternalReportsRoutes(app, db);
  registerInternalIepCutoverRoutes(app, db);
  await registerOidcProviderRoutes(app);
  await registerAvatarRoutes(app);
  registerGovernanceRoutes(app, db);
  registerTestHelperRoutes(app);

  return app;
}

async function start() {
  const app = await buildApp();
  await bootstrapOpsAlerts({ service: "identity-svc", app, beforeExit: () => app.close() });
  await app.ready();
  // Whole-learner policy packs shipped as DRAFT data (the US federal
  // baseline): idempotent insert on (domain, jurisdiction, layer, version),
  // like iep-svc's compliance-pack seed. Never approves or activates — counsel
  // does that through /api/admin/whole-learner/packs. A failed seed is logged
  // and never blocks boot; the next boot retries.
  try {
    const seeded = await ensureWholeLearnerSeedPacks((app as any).db);
    logger.info({ inserted: seeded.inserted, packs: seeded.packIds.length }, "whole-learner policy packs seeded (draft)");
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : String(err) }, "whole-learner policy pack seed skipped");
  }
  // Boot-time fail-closed coverage: walk the registered route tree
  // and verify every /api/district/* path is reachable through the
  // tenant-scope hook. We can't introspect Fastify hooks directly, so
  // the assertion here is "the prefix has at least one registered
  // route AND the global hook was installed".
  const districtRoutes = app
    .printRoutes({ commonPrefix: false })
    .split("\n")
    .filter((l) => l.includes("/api/district/"));
  if (districtRoutes.length === 0) {
    throw new Error(
      "[boot-check] No /api/district/* routes registered — tenant-scope hook would silently no-op.",
    );
  }
  await app.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`Identity service listening on port ${PORT}`);
  // Sprint 7: fleet-wide daily housekeeping via the shared scheduler.
  try {
    const { startSafeCron, createDrizzleAdvisoryLock, createDrizzleLedger } =
      await import("@aivo/scheduling");
    const { runSessionHousekeepingOnce } = await import("./lib/session-housekeeping.js");
    const db = createDb(process.env.DATABASE_URL ?? "");
    startSafeCron({
      jobName: "identity.session-housekeeping",
      lock: createDrizzleAdvisoryLock(db as any),
      ledger: createDrizzleLedger(db as any),
      log: logger,
      run: () => runSessionHousekeepingOnce(db),
    });
    // ADR 0022: durable-by-state Clerk revocation for deactivated AIVO
    // accounts. Every tick retries any deactivated user whose Clerk link is
    // still active, so a Clerk API outage only delays convergence (the
    // exchange refuses deactivated users regardless).
    const { reconcileClerkDeactivations, reconcileClerkUnlocks } = await import(
      "./services/clerk-lifecycle.js"
    );
    startSafeCron({
      jobName: "identity.clerk-deactivation-reconcile",
      lock: createDrizzleAdvisoryLock(db as any),
      ledger: createDrizzleLedger(db as any),
      log: logger,
      periodMs: 5 * 60_000,
      tickIntervalMs: 60_000,
      run: async () => {
        const r = await reconcileClerkDeactivations(db);
        // Same tick, other direction: unlocks a reactivation could not land.
        // After the deactivation pass, so an account deactivated again is
        // locked first and never unlocked here.
        const u = await reconcileClerkUnlocks(db);
        const failed = r.failed + u.failed;
        return { status: "ok", sent: r.revoked + u.unlocked, failed, errors: failed };
      },
    });
    // Admin-estate Prompt 4: drain the identity-svc transactional outbox —
    // staff-invite emails enqueued in the same transaction as their invite
    // rows. Claims take a visibility lease (worker-restart survival via
    // requeueStaleDeliveries), failures retry with bounded backoff into a
    // dead-letter state the operation receipt's manual retry replays, and
    // the raw invite URL is scrubbed from rows once delivered.
    {
      const { createIdentityOutboxDeliver, runIdentityOutboxTick } = await import(
        "./lib/staff-invite-operations.js"
      );
      const outboxLog = {
        info: (o: object, m?: string) => logger.info(o as Record<string, unknown>, m),
        warn: (o: object, m?: string) => logger.warn(o as Record<string, unknown>, m),
      };
      const deliver = createIdentityOutboxDeliver({
        commsBaseUrl: process.env.COMMS_SVC_URL || "http://localhost:3003",
        // comms-svc x-internal-key: resolved per delivery by the deliverer
        // via @aivo/security internalServiceToken (INTERNAL_SERVICE_TOKEN or
        // INTERNAL_SERVICE_KEY); an unset secret is a logged, retryable skip.
        // Round 2 / R: learner-release coverage/seat delivery.
        billingBaseUrl: process.env.BILLING_SVC_URL || "http://localhost:3009",
        log: outboxLog,
      });
      startSafeCron({
        jobName: "identity.outbox-drain",
        lock: createDrizzleAdvisoryLock(db as any),
        ledger: createDrizzleLedger(db as any),
        log: logger,
        periodMs: 60_000,
        tickIntervalMs: 30_000,
        run: async () => {
          const r = await runIdentityOutboxTick(db, deliver, outboxLog);
          return {
            status: "ok",
            sent: r.delivered,
            failed: r.deadLettered,
            details: r as unknown as Record<string, unknown>,
          };
        },
      });
    }
    // Global Curriculum Authority Synchronization worker: schedules due
    // connectors and executes claimable sync runs, fleet-safe under the
    // same advisory-lock scheduler. AIVO_CURRICULUM_SYNC_WORKER=off is the
    // rollback lever; automation terminates at NEEDS_REVIEW by engine
    // design either way.
    const { workerEnabled, runCurriculumSyncTick } = await import(
      "./services/curriculum-sync-worker.js"
    );
    if (workerEnabled()) {
      startSafeCron({
        jobName: "identity.curriculum-source-sync",
        lock: createDrizzleAdvisoryLock(db as any),
        ledger: createDrizzleLedger(db as any),
        log: logger,
        periodMs: 5 * 60_000,
        tickIntervalMs: 60_000,
        run: async () => {
          const r = await runCurriculumSyncTick(db, logger);
          return {
            status: r.status,
            sent: r.succeeded + r.unchanged,
            failed: r.failed + r.deadLettered,
            errors: r.errors.length,
          };
        },
      });
    } else {
      logger.info("curriculum-source-sync worker disabled (AIVO_CURRICULUM_SYNC_WORKER=off)");
    }
  } catch (e) {
    logger.error(e, "failed to start session-housekeeping cron");
  }
}

// Only auto-start when invoked as the entry module (not when imported
// by tests via `buildApp`).
const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
  } catch {
    return false;
  }
})();
if (isMain) {
  try {
    await start();
  } catch (err) {
    logger.error(err, "Failed to start identity-svc");
    process.exit(1);
  }
}
