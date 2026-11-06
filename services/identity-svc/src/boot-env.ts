import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * COMMS_SVC_URL is load-bearing for account recovery: verification,
 * password-reset, and MFA emails all dispatch through it. It was previously
 * guarded only by a module-load throw inside routes/auth.ts that keyed on
 * NODE_ENV === "production" exactly — this contract makes the requirement
 * explicit and staging-inclusive.
 *
 * Intentionally absent: INTERNAL_SERVICE_KEY / INTERNAL_SERVICE_TOKEN — the
 * shared secret is resolvable under EITHER name (@aivo/security
 * internal-service-token), which a single-var contract cannot express;
 * senders fail closed (empty header → comms 401 → durable outbox row).
 * WEB_APP_URL optionally overrides APP_URL. canonicalWebOrigin owns their
 * combined requiredness and canonical HTTPS validation in production/staging.
 *
 * Also intentionally absent: AUTH_PROVIDER and the CLERK_* family (ADR 0022 —
 * CLERK_SECRET_KEY, CLERK_JWT_KEY, CLERK_ISSUER, CLERK_AUTHORIZED_PARTIES,
 * CLERK_AUDIENCE, CLERK_WEBHOOK_SIGNING_SECRET, CLERK_*_ENABLED). Their
 * requiredness is MODE-DEPENDENT — none are needed while AUTH_PROVIDER=legacy
 * (the shipped-dark default), and all of them become hard boot requirements in
 * staging/production the moment the switch is non-legacy — which a static
 * per-var contract cannot express. assertClerkBootConfig (lib/clerk/config.ts,
 * called from buildApp) owns that conditional fail-closed contract, including
 * rejecting AUTH_PROVIDER typos and sk_test_ keys in production. Deployment
 * wiring: infra/helm/aivo-service/values-{staging,production}.yaml (env +
 * externalSecrets) and the credential matrix rows ID-017..ID-023.
 */
export const bootEnvContract: BootEnvContract = {
  service: "identity-svc",
  vars: [
    { name: "DATABASE_URL", kind: "postgres-url" },
    { name: "COMMS_SVC_URL", kind: "url" },
    { name: "WEB_APP_URL", kind: "url", required: false },
  ],
};
