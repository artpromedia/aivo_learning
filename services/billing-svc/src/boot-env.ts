import type { BootEnvContract, BootEnvVar } from "@aivo/security";

/**
 * P13, RTDN half (gap G-055; owner accepted the recommended default on
 * 2026-11-15): billing-svc requires RTDN_PUSH_TOKEN at production boot, but
 * only after the operator has set the token in the production secret store
 * and appended `?token=<it>` to the Google Play Pub/Sub push subscription
 * URL. That order is encoded by this switch:
 *
 *   unset / "false" / "0"  today's behaviour: the token is optional at boot
 *                          and a missing token is a P1 preflight finding
 *                          (scripts/check-billing-env.mjs);
 *   "true" / "1"           with NODE_ENV=production the token is a boot
 *                          requirement (a 16+ character secret) and a missing
 *                          token is a P0 preflight finding.
 *
 * The operator sets the switch to "true" in the SAME change that delivers
 * the token to the production pods, never before (billing-svc would not
 * boot). Staging and development are unaffected by the switch.
 */
export const RTDN_TOKEN_REQUIRED_SWITCH = "BILLING_RTDN_PUSH_TOKEN_REQUIRED";

export function rtdnPushTokenRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return /^(1|true)$/i.test((env[RTDN_TOKEN_REQUIRED_SWITCH] ?? "").trim());
}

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
    // Peer URLs — jobs degrade without them; validated when set.
    { name: "IDENTITY_SVC_URL", kind: "url", required: false },
    { name: "COMMS_SVC_URL", kind: "url", required: false },
    // P13 switch (see RTDN_TOKEN_REQUIRED_SWITCH): validated as a boolean
    // when set; billingBootEnvContract() adds the token requirement.
    { name: RTDN_TOKEN_REQUIRED_SWITCH, kind: "boolean", required: false },
  ],
};

/** The RTDN push secret entry, added only while the P13 switch is on in production. */
const RTDN_PUSH_TOKEN_REQUIRED_VAR: BootEnvVar = {
  name: "RTDN_PUSH_TOKEN",
  kind: "secret",
  minLength: 16,
};

/**
 * PR1 / B6: Apple's production StoreKit verifier refuses every receipt when
 * APPLE_APP_APPLE_ID is missing or non-numeric. Surface that at boot instead
 * of failing at request time whenever APPLE_ENVIRONMENT=production.
 */
const APPLE_APP_APPLE_ID_REQUIRED_VAR: BootEnvVar = {
  name: "APPLE_APP_APPLE_ID",
  kind: "string",
  validate: (v) =>
    /^\d{6,15}$/.test(v.trim())
      ? null
      : "APPLE_APP_APPLE_ID must be the numeric App Store Connect app id when APPLE_ENVIRONMENT=production (also ensure ASC_APP_ID and NEXT_PUBLIC_APPLE_TEAM_ID are provisioned for production mobile release)",
};

/**
 * The contract start() asserts. It is bootEnvContract, plus RTDN_PUSH_TOKEN
 * when the P13 switch is on in production, and APPLE_APP_APPLE_ID when
 * APPLE_ENVIRONMENT=production in production.
 */
export function billingBootEnvContract(env: NodeJS.ProcessEnv = process.env): BootEnvContract {
  const extra: BootEnvVar[] = [];
  if (!(env.NODE_ENV !== "production" || !rtdnPushTokenRequired(env))) {
    extra.push(RTDN_PUSH_TOKEN_REQUIRED_VAR);
  }
  if (
    env.NODE_ENV === "production" &&
    (env.APPLE_ENVIRONMENT ?? "").trim().toLowerCase() === "production"
  ) {
    extra.push(APPLE_APP_APPLE_ID_REQUIRED_VAR);
  }
  if (extra.length === 0) return bootEnvContract;
  return { ...bootEnvContract, vars: [...bootEnvContract.vars, ...extra] };
}
