import type { BootEnvContract } from "@aivo/security";

/**
 * Boot environment contract (validated via @aivo/security assertBootEnv
 * before the server binds a port; fatal in production/staging).
 *
 * BILLING_TEST_MODE needs no forbidden-value entry: routes/test-helpers.ts
 * already refuses to register the helpers when NODE_ENV === "production".
 */
export const bootEnvContract: BootEnvContract = {
  service: "billing-svc",
  vars: [
    // Subscriptions/coupons/seats are relational; there is no fallback store.
    { name: "DATABASE_URL", kind: "postgres-url" },
    // Billing requires a live Stripe account in production — checkout and
    // webhook verification throw StripeNotConfiguredError at request time
    // otherwise, which must surface at boot instead.
    { name: "STRIPE_SECRET_KEY", kind: "secret" },
    { name: "STRIPE_WEBHOOK_SECRET", kind: "secret" },
    // Signs outbox/reminder calls to comms-svc and seat lookups against
    // identity-svc (reminder services fall back to the dev key otherwise).
    { name: "INTERNAL_SERVICE_KEY", kind: "secret" },
    // Guards /internal/jobs/:jobName/run-now — when unset the route skips
    // auth entirely, so production must always configure it.
    { name: "AIVO_INTERNAL_SECRET", kind: "secret" },
    // Verifies every bearer JWT (requirePlatformAdmin, redeem, seats, …) via
    // @aivo/security verifyJWT. Without it initKeys throws at REQUEST time in
    // production-like envs and every authenticated call collapses to an opaque
    // 401 while the pod reports healthy (how the coupon-create HTTP_401
    // incident stayed invisible) — so the missing key must fail the BOOT.
    // kind "string": a PEM is config, not secret material, and must not be
    // subjected to placeholder/weak-secret heuristics.
    {
      name: "JWT_PUBLIC_KEY",
      kind: "string",
      validate: (v) =>
        v.includes("BEGIN PUBLIC KEY") ? null : "JWT_PUBLIC_KEY must be a PEM (SPKI) public key",
    },
    // Shared secret on the Google Play RTDN Pub/Sub push URL (?token=…).
    // Without it the RTDN route cannot tell Google's push from anyone's, so
    // production must configure it (B15, G-055); routes/google-play.ts also
    // refuses every push in production while it is unset.
    { name: "RTDN_PUSH_TOKEN", kind: "secret" },
    // Peer URLs — jobs degrade without them; validated when set.
    { name: "IDENTITY_SVC_URL", kind: "url", required: false },
    { name: "COMMS_SVC_URL", kind: "url", required: false },
  ],
};
