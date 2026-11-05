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
 * WEB_APP_URL is optional: link building falls back to the canonical site
 * origin in production (webOriginFor in routes/auth.ts).
 * WEB_INTERNAL_URL is optional: the in-cluster web app base URL that
 * lib/web-session-revocation.ts calls to revoke a user's web sessions on
 * deactivation, role change, password reset and revoke-all. Unset, nothing is
 * sent and production logs one warning (web sessions then end only at their
 * own expiry or refresh).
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
    { name: "WEB_INTERNAL_URL", kind: "url", required: false },
    // SEC-3 (credential matrix ID-026 / ID-010): required in production by
    // the matrix and delivered by helm in staging AND production. Before,
    // SURFACE_COOKIE_SECRET failed only at request time (the post-login
    // surface cookie was silently skipped) and the WebAuthn relying party was
    // checked by assertProductionEnv in production only.
    { name: "SURFACE_COOKIE_SECRET", kind: "secret" },
    { name: "WEBAUTHN_RP_ID", kind: "string" },
    { name: "WEBAUTHN_ORIGINS", kind: "string" },
  ],
};
