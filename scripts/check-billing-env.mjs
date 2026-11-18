#!/usr/bin/env node
/**
 * check-billing-env.mjs — Stripe live-mode preflight for the billing surface
 * (services/billing-svc and the apps/web BFF fallback).
 *
 * An operator runs this BEFORE and AFTER flipping the deployment to Stripe live
 * mode. It reads process.env ONLY and NEVER prints a secret value — output is
 * limited to presence, key MODE (classified from the sk_live_/sk_test_/
 * rk_live_/rk_test_/pk_…/whsec_ prefix) and a coarse length-class.
 *
 * What it checks (mirrors what the code actually reads — see
 * docs/deploy/stripe-live-mode.md for the full map):
 *
 *   STRIPE_SECRET_KEY   read by apps/web/src/server/services/billing/gateways.ts
 *                       (StripeGateway.charge — THROWS in production when unset),
 *                       apps/web/src/app/api/billing/checkout/session/route.ts
 *                       (503 CHECKOUT_UNCONFIGURED when unset),
 *                       apps/web/src/app/api/billing/portal/session/route.ts
 *                       (503 PORTAL_UNCONFIGURED when unset) and billing-svc
 *                       (boot-required: services/billing-svc/src/boot-env.ts).
 *     [P0] NODE_ENV=production and the key is MISSING (mirrors the fail-loud throw).
 *     [P0] NODE_ENV=production and the key is TEST-mode (sk_test_/rk_test_).
 *     [P1] live-mode key outside production (real charges from a dev box).
 *     [P1] present but not a recognizable Stripe secret-key prefix.
 *
 *   STRIPE_WEBHOOK_SECRET  read by StripeGateway.verifyWebhook (gateways.ts).
 *                          When unset in production, parseWebhook FAIL-CLOSES:
 *                          every webhook is rejected (400 WEBHOOK_REJECTED), so
 *                          paid checkouts never reconcile past "pending".
 *                          billing-svc lists it in its boot contract
 *                          (services/billing-svc/src/boot-env.ts), so
 *                          production refuses to boot without it.
 *     [P0] NODE_ENV=production and the secret is MISSING.
 *     [P1] non-production, missing while STRIPE_SECRET_KEY is set (webhooks
 *          silently unverifiable).
 *     [P1] present but not whsec_-prefixed.
 *
 *   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY / STRIPE_PUBLISHABLE_KEY
 *     apps/web does NOT read a publishable key (Checkout is a server-created
 *     redirect), but the env templates provision one for billing-svc — if one
 *     is set, its test/live mode must MATCH the secret key's mode.
 *     [P0] publishable-key mode differs from secret-key mode (mixed test/live env).
 *
 *   Per-plan prices, monthly AND annual:
 *     STRIPE_PRICE_PRO, STRIPE_PRICE_PREMIUM            priceIdForPlan() in
 *       checkout/session/route.ts and billing-svc getPriceIdForPlan()
 *     STRIPE_PRICE_PRO_ANNUAL, STRIPE_PRICE_PREMIUM_ANNUAL
 *       billing-svc getPriceIdForPlanInterval() (household annual checkout)
 *   There is NO shared fallback: neither checkout path reads STRIPE_PRICE_FAMILY
 *   for Pro/Premium, and annual never falls back to the monthly price. Price
 *   ids carry NO test/live prefix, so only presence + `price_` shape is
 *   checkable here — the live smoke test in the runbook confirms the id exists
 *   in live mode.
 *     [P0] production + any per-plan price missing (that plan/interval cannot
 *          be sold: checkout fails closed with 503).
 *     [P1] set to a prod_ Product id or other non-price_ value.
 *     STRIPE_PRICE_FAMILY is reported (INFO) only: the legacy grandfathered
 *     family price, never a fallback for Pro/Premium.
 *
 *   STRIPE_PRICE_FOCUS — the Focus add-on price (billing-svc getPriceIdForAddOn;
 *   no fallback, the Focus checkout answers 503 until it is set).
 *     [P1] production + secret key set but unset.
 *
 *   Household positional-discount coupons STRIPE_COUPON_HOUSEHOLD_<pct>, one per
 *   non-zero tier of HOUSEHOLD_DISCOUNT_POLICIES (billing-svc
 *   getHouseholdCouponIdForPercent — household checkout fails closed without
 *   the coupon for the learner's position). A coupon is read whenever the
 *   graduated ladder applies to a household, and billing-svc
 *   resolveEffectiveHouseholdPolicyForAccount() can apply it three ways:
 *     - the fleet flag: householdDiscountPolicyEnabled() reads
 *       AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY and, when it is absent, resolves
 *       ON outside production and OFF in production (dark launch);
 *     - a canary cohort: AIVO_HOUSEHOLD_DISCOUNT_COHORT_IDS allowlists
 *       household, account-owner or tenant ids while the fleet flag is off;
 *     - a per-tenant override: district_settings.feature_overrides
 *       .householdDiscountPolicy, which no environment variable shows.
 *   The kill switch AIVO_KILL_HOUSEHOLD_DISCOUNT_POLICY wins over all three:
 *   with it engaged every paid position prices at list and no coupon is read.
 *     [P0] production + (fleet flag ON or a cohort allowlisted) + any tier's
 *          coupon missing.
 *     [P1] production + fleet flag OFF + no cohort + any tier's coupon missing:
 *          only a per-tenant override can reach it, and this preflight cannot
 *          see one. Create the coupons before overriding any tenant.
 *     INFO otherwise (kill switch engaged, or outside production).
 *
 *   RTDN_PUSH_TOKEN — shared secret on the Google Play RTDN push URL
 *   (billing-svc routes/google-play.ts rtdnPushTokenOk). Every pushed
 *   notification is only a pointer that is re-verified against the Play API
 *   before any write. P13 (decision sheet, owner accepted 2026-11-15): it
 *   becomes a production boot requirement once the operator turns on
 *   BILLING_RTDN_PUSH_TOKEN_REQUIRED (billing-svc src/boot-env.ts), in the
 *   same change that sets the token and appends ?token= to the push URL.
 *     switch off (default): optional at boot.
 *       [P1] production + missing (the push endpoint skips the shared-secret check).
 *     switch on: a production boot requirement.
 *       [P0] production + missing (billing-svc refuses to boot).
 *     [P1] present but shorter than 16 chars (weak shared secret; P0 in
 *          production with the switch on, where the boot check refuses it).
 *     [P0] production + the switch set to a value that is not 0/1/true/false
 *          (billing-svc refuses to boot).
 *
 *   APP_URL / NEXT_PUBLIC_APP_URL  (INFO) success/cancel/return URLs fall back
 *     to the request origin when unset — verify proxy Host headers in production.
 *
 * In a dev sandbox with nothing set this reports the honest un-configured state
 * as INFO findings and exits 0 (non-production is allowed to run on the sandbox
 * seam). Exit 1 ONLY when P0 findings exist (or a selftest fixture mismatches);
 * exit 2 on a usage error — an unrecognized argument is refused, not ignored,
 * so a mistyped flag can never read as a pass.
 *
 * Flags:
 *   --json      machine-readable JSON to stdout instead of the human format
 *   --quiet     omit the leading banner
 *   --selftest  evaluate built-in env fixtures against their expected
 *               findings (no process.env read); exit 1 on any mismatch.
 *               `--self-test` is accepted as the same flag.
 */
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SCRIPT_NAME = "check-billing-env";

/**
 * Non-zero tiers of HOUSEHOLD_DISCOUNT_POLICIES
 * (packages/billing-entitlements/src/household-discount.ts). Pinned to that
 * source by scripts/__tests__/check-billing-env.test.mjs.
 */
export const HOUSEHOLD_COUPON_PERCENTS = [15, 25, 35, 40];

/** Rollout flag for the graduated household ladder (services/billing-svc/src/lib/household-billing.ts). */
export const HOUSEHOLD_DISCOUNT_FLAG_ENV = "AIVO_FEATURE_HOUSEHOLD_DISCOUNT_POLICY";

/** Kill switch for the ladder (@aivo/feature-flags killSwitchEnvVar("householdDiscountPolicy")). */
export const HOUSEHOLD_DISCOUNT_KILL_ENV = "AIVO_KILL_HOUSEHOLD_DISCOUNT_POLICY";

/** Canary cohort allowlist (services/billing-svc/src/lib/household-billing.ts). */
export const HOUSEHOLD_DISCOUNT_COHORT_ENV = "AIVO_HOUSEHOLD_DISCOUNT_COHORT_IDS";

/** P13 switch (services/billing-svc/src/boot-env.ts RTDN_TOKEN_REQUIRED_SWITCH). */
export const RTDN_TOKEN_REQUIRED_SWITCH = "BILLING_RTDN_PUSH_TOKEN_REQUIRED";

export const PLAN_PRICE_ENVS = [
  { name: "STRIPE_PRICE_PRO", plan: "pro", interval: "monthly" },
  { name: "STRIPE_PRICE_PREMIUM", plan: "premium", interval: "monthly" },
  { name: "STRIPE_PRICE_PRO_ANNUAL", plan: "pro", interval: "annual" },
  { name: "STRIPE_PRICE_PREMIUM_ANNUAL", plan: "premium", interval: "annual" },
];

/** Mirror of @aivo/feature-flags readBooleanFromSource(env, <kill switch>, false). */
export function householdDiscountKilled(env) {
  const raw = typeof env[HOUSEHOLD_DISCOUNT_KILL_ENV] === "string" ? env[HOUSEHOLD_DISCOUNT_KILL_ENV] : "";
  return ["1", "true", "yes", "on"].includes(raw.trim().toLowerCase());
}

/**
 * Mirror of billing-svc householdDiscountPolicyEnabled(): the kill switch
 * wins; then explicit truthy / falsy values; an absent (or unrecognized) value
 * resolves ON outside production and OFF in production.
 */
export function householdDiscountPolicyEnabled(env) {
  if (householdDiscountKilled(env)) return false;
  const raw = (typeof env[HOUSEHOLD_DISCOUNT_FLAG_ENV] === "string" ? env[HOUSEHOLD_DISCOUNT_FLAG_ENV] : "")
    .trim()
    .toLowerCase();
  if (raw === "1" || raw === "true" || raw === "on" || raw === "yes") return true;
  if (raw === "0" || raw === "false" || raw === "off" || raw === "no") return false;
  return env.NODE_ENV !== "production";
}

/**
 * How the graduated ladder can reach a household in this environment, in the
 * precedence billing-svc resolveEffectiveHouseholdPolicyForAccount() applies:
 *   "killed"          the kill switch is engaged; nothing reads a coupon.
 *   "fleet"           the fleet flag is ON.
 *   "cohort"          the fleet flag is OFF and a canary cohort is allowlisted.
 *   "tenant-override" the fleet flag is OFF and no cohort is allowlisted; only
 *                     a per-tenant override in district_settings can turn the
 *                     ladder on, which the environment does not show.
 */
export function householdLadderReach(env) {
  if (householdDiscountKilled(env)) return "killed";
  if (householdDiscountPolicyEnabled(env)) return "fleet";
  const cohort = typeof env[HOUSEHOLD_DISCOUNT_COHORT_ENV] === "string" ? env[HOUSEHOLD_DISCOUNT_COHORT_ENV] : "";
  if (cohort.split(",").some((id) => id.trim().length > 0)) return "cohort";
  return "tenant-override";
}

// ---------------------------------------------------------------------------
// Safe descriptors — presence, prefix-derived mode, coarse length-class only.
// NO code path below ever places an env VALUE into the output.
// ---------------------------------------------------------------------------

/** Classify a Stripe credential by prefix. Returns { kind, mode } — mode is
 *  "live" | "test" | null (null = the prefix carries no mode, e.g. whsec_). */
function classify(value) {
  if (value.startsWith("sk_live_")) return { kind: "secret-key", mode: "live" };
  if (value.startsWith("sk_test_")) return { kind: "secret-key", mode: "test" };
  if (value.startsWith("rk_live_")) return { kind: "restricted-key", mode: "live" };
  if (value.startsWith("rk_test_")) return { kind: "restricted-key", mode: "test" };
  if (value.startsWith("pk_live_")) return { kind: "publishable-key", mode: "live" };
  if (value.startsWith("pk_test_")) return { kind: "publishable-key", mode: "test" };
  if (value.startsWith("whsec_")) return { kind: "webhook-signing-secret", mode: null };
  if (value.startsWith("price_")) return { kind: "price-id", mode: null };
  if (value.startsWith("prod_")) return { kind: "product-id", mode: null };
  return { kind: "unrecognized", mode: null };
}

/** Coarse length bucket — enough to spot a truncated paste, never the value. */
function lengthClass(value) {
  const n = value.length;
  if (n === 0) return "empty";
  if (n < 20) return "1-19";
  if (n < 60) return "20-59";
  if (n < 120) return "60-119";
  return "120+";
}

/**
 * Evaluate a billing env. Pure: reads only `env`, returns safe descriptors
 * and findings (no values).
 */
export function evaluateBillingEnv(env) {
  const nodeEnv = typeof env.NODE_ENV === "string" ? env.NODE_ENV : "";
  const isProduction = nodeEnv === "production";
  // Match the routes' own reading style: `(process.env.X || "").trim()`.
  const envValue = (name) => (typeof env[name] === "string" ? env[name].trim() : "");
  /** One safe status record per variable. Non-credential vars (plain config
   *  like APP_URL) skip prefix classification — only presence + length. */
  const inspect = (name, { credential = true } = {}) => {
    const value = envValue(name);
    const present = value.length > 0;
    const cls = present && credential ? classify(value) : { kind: null, mode: null };
    return {
      name,
      present,
      kind: cls.kind,
      mode: cls.mode,
      lengthClass: present ? lengthClass(value) : null,
    };
  };

  const findings = [];
  const add = (severity, name, message, evidence = "") => {
    findings.push({ severity, name, message, evidence });
  };

  const secret = inspect("STRIPE_SECRET_KEY");
  const webhook = inspect("STRIPE_WEBHOOK_SECRET");
  const publishableNext = inspect("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
  const publishablePlain = inspect("STRIPE_PUBLISHABLE_KEY");
  const planPrices = PLAN_PRICE_ENVS.map((p) => ({ ...p, v: inspect(p.name) }));
  const priceFamily = inspect("STRIPE_PRICE_FAMILY");
  // AIVO Focus per-learner ADD-ON price (billing-svc getPriceIdForAddOn — the
  // Focus checkout answers 503 STRIPE_PRICE_FOCUS until it is set; there is
  // deliberately NO fallback to another price).
  const priceFocus = inspect("STRIPE_PRICE_FOCUS");
  const coupons = HOUSEHOLD_COUPON_PERCENTS.map((pct) => ({
    pct,
    v: inspect(`STRIPE_COUPON_HOUSEHOLD_${pct}`, { credential: false }),
  }));
  const householdFlag = inspect(HOUSEHOLD_DISCOUNT_FLAG_ENV, { credential: false });
  const householdKill = inspect(HOUSEHOLD_DISCOUNT_KILL_ENV, { credential: false });
  const householdCohort = inspect(HOUSEHOLD_DISCOUNT_COHORT_ENV, { credential: false });
  const householdPolicyOn = householdDiscountPolicyEnabled(env);
  const householdReach = householdLadderReach(env);
  const rtdn = inspect("RTDN_PUSH_TOKEN", { credential: false });
  const rtdnSwitch = inspect(RTDN_TOKEN_REQUIRED_SWITCH, { credential: false });
  const rtdnSwitchRaw = envValue(RTDN_TOKEN_REQUIRED_SWITCH);
  const rtdnSwitchValid = rtdnSwitchRaw === "" || /^(0|1|true|false)$/i.test(rtdnSwitchRaw);
  const rtdnRequired = /^(1|true)$/i.test(rtdnSwitchRaw);
  const appUrl = inspect("APP_URL", { credential: false });
  const appUrlPublic = inspect("NEXT_PUBLIC_APP_URL", { credential: false });

  const vars = [
    secret,
    webhook,
    publishableNext,
    publishablePlain,
    ...planPrices.map((p) => p.v),
    priceFamily,
    priceFocus,
    householdFlag,
    householdKill,
    householdCohort,
    ...coupons.map((c) => c.v),
    rtdn,
    rtdnSwitch,
    appUrl,
    appUrlPublic,
  ];

  // --- STRIPE_SECRET_KEY ----------------------------------------------------
  const SECRET_KEY_KINDS = new Set(["secret-key", "restricted-key"]);
  if (!secret.present) {
    if (isProduction) {
      add(
        "P0",
        "STRIPE_SECRET_KEY",
        "missing in production — StripeGateway.charge throws 'STRIPE_SECRET_KEY is required in production' (gateways.ts); POST /api/billing/checkout/session returns 503 CHECKOUT_UNCONFIGURED; POST /api/billing/portal/session returns 503 PORTAL_UNCONFIGURED; billing-svc refuses to boot (boot-env.ts)",
        "no live payments are possible until the key is provisioned",
      );
    } else {
      add(
        "INFO",
        "STRIPE_SECRET_KEY",
        "not set (non-production) — gateway charges use the deterministic sandbox seam; the BFF checkout/portal fallbacks return 503 until a key is set",
        "expected in a dev sandbox; set sk_test_… to exercise real test-mode Stripe",
      );
    }
  } else if (!SECRET_KEY_KINDS.has(secret.kind)) {
    add(
      "P1",
      "STRIPE_SECRET_KEY",
      `set but does not look like a Stripe secret key (prefix classified as ${secret.kind}; expected sk_live_/sk_test_/rk_live_/rk_test_)`,
      `len-class=${secret.lengthClass} — likely a paste error; Stripe API calls will 401`,
    );
  } else {
    if (isProduction && secret.mode === "test") {
      add(
        "P0",
        "STRIPE_SECRET_KEY",
        `production is running on a TEST-mode ${secret.kind} — real customers would 'pay' against test mode and no live money moves`,
        `mode=test len-class=${secret.lengthClass}; swap to the sk_live_ key from the Stripe dashboard`,
      );
    }
    if (!isProduction && secret.mode === "live") {
      add(
        "P1",
        "STRIPE_SECRET_KEY",
        `LIVE-mode ${secret.kind} present outside production (NODE_ENV=${nodeEnv || "(unset)"}) — this environment can create real charges`,
        "use sk_test_ keys everywhere except the production deployment",
      );
    }
  }

  // --- STRIPE_WEBHOOK_SECRET ------------------------------------------------
  if (webhook.present && webhook.kind !== "webhook-signing-secret") {
    add(
      "P1",
      "STRIPE_WEBHOOK_SECRET",
      `set but not whsec_-prefixed (classified as ${webhook.kind}) — Stripe endpoint signing secrets always start with whsec_`,
      `len-class=${webhook.lengthClass}; every Stripe-Signature check will fail → 400 WEBHOOK_REJECTED`,
    );
  }
  if (!webhook.present && isProduction) {
    // P13: billing-svc lists the secret in its boot contract
    // (services/billing-svc/src/boot-env.ts) and PRODUCTION_ENV_SPECS
    // (src/index.ts), so production refuses to boot without it — whether or
    // not the secret key is set.
    add(
      "P0",
      "STRIPE_WEBHOOK_SECRET",
      "missing in production — billing-svc refuses to boot (boot-env.ts); the web webhook route FAIL-CLOSES (every event rejected 400 WEBHOOK_REJECTED), so paid checkouts stay 'pending' forever",
      "copy the endpoint's whsec_… from Stripe dashboard → Developers → Webhooks",
    );
  } else if (!webhook.present && secret.present) {
    add(
      "P1",
      "STRIPE_WEBHOOK_SECRET",
      "missing while STRIPE_SECRET_KEY is set (non-production) — webhooks are unverifiable: unsigned events are trusted (sandbox seam)",
      "copy the endpoint's whsec_… from Stripe dashboard → Developers → Webhooks",
    );
  }

  // --- Publishable key mode cross-check -------------------------------------
  for (const pub of [publishableNext, publishablePlain]) {
    if (!pub.present) continue;
    if (pub.kind !== "publishable-key") {
      add(
        "P1",
        pub.name,
        `set but not pk_live_/pk_test_-prefixed (classified as ${pub.kind})`,
        `len-class=${pub.lengthClass}`,
      );
      continue;
    }
    add(
      "INFO",
      pub.name,
      "apps/web does not read a publishable key (Checkout is a server-created redirect) — value is only cross-checked for provisioning consistency",
      `mode=${pub.mode}`,
    );
    if (secret.present && SECRET_KEY_KINDS.has(secret.kind) && secret.mode && pub.mode !== secret.mode) {
      add(
        "P0",
        pub.name,
        `publishable key is ${pub.mode}-mode but STRIPE_SECRET_KEY is ${secret.mode}-mode — the environment mixes test and live Stripe credentials`,
        "re-provision both keys from the SAME Stripe mode",
      );
    }
  }

  // --- Price ids (no live/test prefix — presence + shape only) --------------
  for (const price of [...planPrices.map((p) => p.v), priceFamily, priceFocus]) {
    if (!price.present) continue;
    if (price.kind === "product-id") {
      add(
        "P1",
        price.name,
        "set to a prod_ Product id — checkout sends this as the line item's price, which requires a price_ Price id; session creation will fail (502 STRIPE_CHECKOUT_FAILED on the BFF path)",
        "copy the Price id (price_…) from the product's pricing table, not the Product id",
      );
    } else if (price.kind !== "price-id") {
      add(
        "P1",
        price.name,
        `set but not price_-prefixed (classified as ${price.kind}) — Stripe Price ids start with price_`,
        `len-class=${price.lengthClass}`,
      );
    }
  }

  // Plan → price resolution is per plan AND per interval, with no shared
  // fallback anywhere: priceIdForPlan() (checkout/session/route.ts) and
  // billing-svc getPriceIdForPlan() read only STRIPE_PRICE_PRO /
  // STRIPE_PRICE_PREMIUM, and getPriceIdForPlanInterval() reads only the
  // *_ANNUAL variable for an annual consent (never the monthly price).
  for (const { name, plan, interval, v } of planPrices) {
    if (v.present) continue;
    add(
      isProduction ? "P0" : "INFO",
      name,
      interval === "monthly"
        ? `the "${plan}" plan resolves no monthly Stripe Price — POST /api/billing/checkout/session returns 503 STRIPE_PRICE_UNCONFIGURED for it and billing-svc getPriceIdForPlan throws StripeNotConfiguredError, so the plan cannot be sold`
        : `the "${plan}" plan resolves no annual Stripe Price — billing-svc getPriceIdForPlanInterval throws StripeNotConfiguredError (it never bills the monthly price for an annual consent), so annual checkout for the plan fails closed; the web add-learner journey hides the annual option until both annual prices are set (P12)`,
      "there is no STRIPE_PRICE_FAMILY fallback — set this plan's own price_… id; price ids carry no test/live prefix, so run the live smoke test after cutover",
    );
  }
  if (priceFamily.present) {
    add(
      "INFO",
      "STRIPE_PRICE_FAMILY",
      "legacy grandfathered family price — read only for existing family-plan subscriptions, never a fallback for Pro/Premium",
    );
  }

  // Add-on → price resolution mirrors getPriceIdForAddOn() in billing-svc
  // lib/stripe.ts: focus ← STRIPE_PRICE_FOCUS ONLY (no family/plan fallback —
  // an add-on billed against a plan price would mis-charge).
  if (secret.present && !priceFocus.present) {
    add(
      isProduction ? "P1" : "INFO",
      "STRIPE_PRICE_FOCUS",
      'STRIPE_SECRET_KEY is set but the "focus" add-on resolves no Stripe Price — the Focus add-on checkout returns 503 (fail-closed; the add-on simply cannot be purchased on the web rail)',
      "set STRIPE_PRICE_FOCUS to the $9.99/learner/month Price (must match ADDON_CATALOG in @aivo/billing-entitlements)",
    );
  }

  // --- Household discount coupons -------------------------------------------
  // getHouseholdCouponIdForPercent() returns null for an unset tier and the
  // household checkout then throws HouseholdDiscountNotRepresentableError
  // instead of charging an incorrect amount. Only a non-zero position reads a
  // coupon, so what matters is whether the graduated ladder can apply to a
  // household here (householdLadderReach above).
  for (const { pct, v } of coupons) {
    if (v.present) continue;
    const create = `create a ${pct}%-off forever coupon in Stripe and set its id`;
    if (householdReach === "killed") {
      add(
        "INFO",
        v.name,
        `not set — not read while the kill switch ${HOUSEHOLD_DISCOUNT_KILL_ENV} is engaged (every paid position prices at list)`,
        `${create} BEFORE releasing ${HOUSEHOLD_DISCOUNT_KILL_ENV}`,
      );
    } else if (householdReach === "fleet") {
      add(
        isProduction ? "P0" : "INFO",
        v.name,
        `no Stripe Coupon for the ${pct}% household position while the graduated household discount is ON — household checkout for a learner at that position fails closed (HouseholdDiscountNotRepresentableError)`,
        create,
      );
    } else if (householdReach === "cohort") {
      add(
        isProduction ? "P0" : "INFO",
        v.name,
        `no Stripe Coupon for the ${pct}% household position while a canary cohort is allowlisted (${HOUSEHOLD_DISCOUNT_COHORT_ENV}) — the graduated household discount applies to those households with ${HOUSEHOLD_DISCOUNT_FLAG_ENV} off, and their checkout at that position fails closed (HouseholdDiscountNotRepresentableError)`,
        create,
      );
    } else {
      add(
        isProduction ? "P1" : "INFO",
        v.name,
        `not set — ${HOUSEHOLD_DISCOUNT_FLAG_ENV} is OFF and no cohort is allowlisted, so no coupon is read by default, but a per-tenant override (district_settings.feature_overrides.householdDiscountPolicy) turns the graduated household discount on for that tenant, and its household checkout at the ${pct}% position then fails closed; this preflight cannot see tenant overrides`,
        `${create} BEFORE enabling ${HOUSEHOLD_DISCOUNT_FLAG_ENV}, a cohort (${HOUSEHOLD_DISCOUNT_COHORT_ENV}) or any tenant override; or engage ${HOUSEHOLD_DISCOUNT_KILL_ENV} to keep every position at list`,
      );
    }
  }

  // --- Google Play RTDN push secret (P13) ----------------------------------
  // rtdnPushTokenOk() returns true for every push while RTDN_PUSH_TOKEN is
  // unset. The pushed payload is only a pointer: every notification is
  // re-verified against the Play API before any write. Until the operator
  // turns BILLING_RTDN_PUSH_TOKEN_REQUIRED on, billing-svc's boot contract
  // does not require the token and a missing token is a hardening gap (P1);
  // with the switch on, production refuses to boot without it (P0).
  const rtdnBootRequired = isProduction && rtdnRequired;
  if (isProduction && !rtdnSwitchValid) {
    add(
      "P0",
      RTDN_TOKEN_REQUIRED_SWITCH,
      "set to a value that is not 0/1/true/false — billing-svc refuses to boot (boot-env.ts validates it as a boolean)",
      "set it to true only in the change that delivers RTDN_PUSH_TOKEN and the ?token= push URL; otherwise leave it unset",
    );
  }
  if (!rtdn.present) {
    if (rtdnBootRequired) {
      add(
        "P0",
        "RTDN_PUSH_TOKEN",
        `missing in production while ${RTDN_TOKEN_REQUIRED_SWITCH} is on — billing-svc refuses to boot (boot-env.ts billingBootEnvContract)`,
        `set RTDN_PUSH_TOKEN and append ?token=<it> to the Pub/Sub push subscription URL, or turn ${RTDN_TOKEN_REQUIRED_SWITCH} off`,
      );
    } else {
      add(
        isProduction ? "P1" : "INFO",
        "RTDN_PUSH_TOKEN",
        isProduction
          ? `not set in production — POST /api/billing/google/rtdn accepts pushes without the shared-secret check (optional at boot until ${RTDN_TOKEN_REQUIRED_SWITCH} is on; every notification is still re-verified against the Play API before any write)`
          : "not set (non-production) — the RTDN route accepts pushes without the shared-secret check",
        `generate a random secret, set RTDN_PUSH_TOKEN, append ?token=<it> to the Pub/Sub push subscription URL, and turn ${RTDN_TOKEN_REQUIRED_SWITCH} on in the same change (P13)`,
      );
    }
  } else if (envValue("RTDN_PUSH_TOKEN").length < 16) {
    add(
      rtdnBootRequired ? "P0" : "P1",
      "RTDN_PUSH_TOKEN",
      rtdnBootRequired
        ? "shorter than 16 characters — billing-svc refuses to boot with a weak RTDN push secret while the switch is on"
        : "shorter than 16 characters — a weak shared secret for the RTDN push URL",
      `len-class=${rtdn.lengthClass}`,
    );
  }

  // --- Redirect base URL (INFO only) ----------------------------------------
  if (isProduction && !appUrl.present && !appUrlPublic.present) {
    add(
      "INFO",
      "APP_URL",
      "neither APP_URL nor NEXT_PUBLIC_APP_URL is set — Stripe success/cancel/return URLs fall back to the request origin (appBaseUrl in checkout/session + portal/session routes)",
      "fine when the proxy preserves Host; set APP_URL=https://<host> to pin it",
    );
  }

  const order = { P0: 0, P1: 1, INFO: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity] || a.name.localeCompare(b.name));
  const summary = {
    total: findings.length,
    p0: findings.filter((f) => f.severity === "P0").length,
    p1: findings.filter((f) => f.severity === "P1").length,
    info: findings.filter((f) => f.severity === "INFO").length,
  };
  return {
    nodeEnv: nodeEnv || null,
    production: isProduction,
    householdDiscountPolicy: householdPolicyOn ? "on" : "off",
    householdLadderReach: householdReach,
    vars,
    findings,
    summary,
  };
}

// ---------------------------------------------------------------------------
// Self-test fixtures.
// ---------------------------------------------------------------------------

/**
 * A complete, well-formed production env with the household ladder ON.
 * Fake values in the correct shapes; the credential-shaped ones are assembled
 * from parts so no secret-looking literal sits in this file.
 */
export function completeProductionEnv() {
  const fake = (...parts) => parts.join("_");
  const env = {
    NODE_ENV: "production",
    STRIPE_SECRET_KEY: fake("sk", "live", "selftestSELFTESTselftest0001"),
    STRIPE_WEBHOOK_SECRET: fake("whsec", "selftestSELFTESTselftest0001"),
    STRIPE_PUBLISHABLE_KEY: fake("pk", "live", "selftestSELFTESTselftest0001"),
    STRIPE_PRICE_PRO: "price_selftest_pro_m",
    STRIPE_PRICE_PREMIUM: "price_selftest_premium_m",
    STRIPE_PRICE_PRO_ANNUAL: "price_selftest_pro_y",
    STRIPE_PRICE_PREMIUM_ANNUAL: "price_selftest_premium_y",
    STRIPE_PRICE_FOCUS: "price_selftest_focus",
    [HOUSEHOLD_DISCOUNT_FLAG_ENV]: "true",
    RTDN_PUSH_TOKEN: fake("selftest", "rtdn", "0123456789abcdef"),
    APP_URL: "https://app.example.test",
  };
  for (const pct of HOUSEHOLD_COUPON_PERCENTS) env[`STRIPE_COUPON_HOUSEHOLD_${pct}`] = `selftest_hh_${pct}`;
  return env;
}

const without = (env, ...names) => {
  const out = { ...env };
  for (const n of names) delete out[n];
  return out;
};
const allCoupons = HOUSEHOLD_COUPON_PERCENTS.map((pct) => `STRIPE_COUPON_HOUSEHOLD_${pct}`);

export const SELFTEST_CASES = [
  { name: "dev sandbox with nothing set has no P0", env: {}, p0: [] },
  { name: "complete production env is clean", env: completeProductionEnv(), p0: [], p1: [] },
  {
    name: "production missing an annual price is P0",
    env: without(completeProductionEnv(), "STRIPE_PRICE_PRO_ANNUAL"),
    p0: ["STRIPE_PRICE_PRO_ANNUAL"],
  },
  {
    name: "STRIPE_PRICE_FAMILY is not a fallback for Pro/Premium",
    env: {
      ...without(completeProductionEnv(), "STRIPE_PRICE_PRO", "STRIPE_PRICE_PREMIUM"),
      STRIPE_PRICE_FAMILY: "price_selftest_family",
    },
    p0: ["STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PRO"],
  },
  {
    name: "production with the household ladder ON and a coupon missing is P0",
    env: without(completeProductionEnv(), "STRIPE_COUPON_HOUSEHOLD_25"),
    p0: ["STRIPE_COUPON_HOUSEHOLD_25"],
  },
  {
    name: "production with the household ladder dark (flag absent): missing coupons are P1, a tenant override can still reach them",
    env: without(completeProductionEnv(), HOUSEHOLD_DISCOUNT_FLAG_ENV, ...allCoupons),
    p0: [],
    p1: allCoupons,
  },
  {
    name: "production with the household ladder explicitly off: missing coupons are P1",
    env: { ...without(completeProductionEnv(), ...allCoupons), [HOUSEHOLD_DISCOUNT_FLAG_ENV]: "false" },
    p0: [],
    p1: allCoupons,
  },
  {
    name: "production with the flag off and a canary cohort allowlisted: a missing coupon is P0",
    env: {
      ...without(completeProductionEnv(), "STRIPE_COUPON_HOUSEHOLD_35"),
      [HOUSEHOLD_DISCOUNT_FLAG_ENV]: "false",
      [HOUSEHOLD_DISCOUNT_COHORT_ENV]: "selftest-household-0001, selftest-tenant-0002",
    },
    p0: ["STRIPE_COUPON_HOUSEHOLD_35"],
    p1: [],
  },
  {
    name: "production with the kill switch engaged needs no coupons, whatever the flag and cohort say",
    env: {
      ...without(completeProductionEnv(), ...allCoupons),
      [HOUSEHOLD_DISCOUNT_COHORT_ENV]: "selftest-household-0001",
      [HOUSEHOLD_DISCOUNT_KILL_ENV]: "true",
    },
    p0: [],
    p1: [],
  },
  {
    name: "production missing RTDN_PUSH_TOKEN is P1 while the P13 switch is off (the default)",
    env: without(completeProductionEnv(), "RTDN_PUSH_TOKEN"),
    p0: [],
    p1: ["RTDN_PUSH_TOKEN"],
  },
  {
    name: "production missing RTDN_PUSH_TOKEN is P0 once the P13 switch is on (boot requirement)",
    env: { ...without(completeProductionEnv(), "RTDN_PUSH_TOKEN"), [RTDN_TOKEN_REQUIRED_SWITCH]: "true" },
    p0: ["RTDN_PUSH_TOKEN"],
    p1: [],
  },
  {
    name: "production with the P13 switch on and the token set is clean",
    env: { ...completeProductionEnv(), [RTDN_TOKEN_REQUIRED_SWITCH]: "true" },
    p0: [],
    p1: [],
  },
  {
    name: "production missing STRIPE_WEBHOOK_SECRET is P0 (billing-svc refuses to boot)",
    env: without(completeProductionEnv(), "STRIPE_WEBHOOK_SECRET"),
    p0: ["STRIPE_WEBHOOK_SECRET"],
    p1: [],
  },
  {
    name: "production missing both Stripe secrets rates the webhook secret P0 too",
    env: without(completeProductionEnv(), "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"),
    p0: ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"],
  },
  {
    name: "non-production missing STRIPE_WEBHOOK_SECRET with a key set stays P1",
    env: {
      NODE_ENV: "development",
      STRIPE_SECRET_KEY: ["sk", "test", "selftestSELFTESTselftest0001"].join("_"),
    },
    p0: [],
    p1: ["STRIPE_WEBHOOK_SECRET"],
  },
  {
    name: "production without the Focus add-on price is P1, not P0",
    env: without(completeProductionEnv(), "STRIPE_PRICE_FOCUS"),
    p0: [],
    p1: ["STRIPE_PRICE_FOCUS"],
  },
  {
    name: "production on a test-mode key is P0 (and mode mismatch with the live publishable key)",
    env: { ...completeProductionEnv(), STRIPE_SECRET_KEY: ["sk", "test", "selftestSELFTESTselftest0001"].join("_") },
    p0: ["STRIPE_PUBLISHABLE_KEY", "STRIPE_SECRET_KEY"],
  },
  {
    name: "a prod_ Product id in a price slot is P1",
    env: { ...completeProductionEnv(), STRIPE_PRICE_PREMIUM: "prod_selftest" },
    p0: [],
    p1: ["STRIPE_PRICE_PREMIUM"],
  },
];

/** Run every fixture; returns the list of failures (empty = pass). */
export function runSelftest() {
  const failures = [];
  for (const c of SELFTEST_CASES) {
    const result = evaluateBillingEnv(c.env);
    const names = (severity) =>
      [...new Set(result.findings.filter((f) => f.severity === severity).map((f) => f.name))].sort();
    const p0 = names("P0");
    const p1 = names("P1");
    if (JSON.stringify(p0) !== JSON.stringify([...c.p0].sort())) {
      failures.push(`${c.name}: expected P0 ${JSON.stringify(c.p0)}, got ${JSON.stringify(p0)}`);
    }
    if (c.p1 && JSON.stringify(p1) !== JSON.stringify([...c.p1].sort())) {
      failures.push(`${c.name}: expected P1 ${JSON.stringify(c.p1)}, got ${JSON.stringify(p1)}`);
    }
    // The output must never carry an env value.
    const serialized = JSON.stringify(result);
    for (const [k, v] of Object.entries(c.env)) {
      if (k === "NODE_ENV" || typeof v !== "string" || v.length < 6) continue;
      if (serialized.includes(v)) failures.push(`${c.name}: output leaked the value of ${k}`);
    }
  }
  return failures;
}

// ---------------------------------------------------------------------------
// CLI.
// ---------------------------------------------------------------------------

function varLine(v) {
  if (!v.present) return `${v.name.padEnd(38)} absent`;
  const kind = v.kind ? `  kind=${v.kind}` : "";
  const mode = v.mode ? ` mode=${v.mode}` : "";
  return `${v.name.padEnd(38)} present${kind}${mode}  len-class=${v.lengthClass}`;
}

const KNOWN_FLAGS = new Set(["--json", "--quiet", "--selftest", "--self-test"]);

function main(argv) {
  // An unrecognized argument is a usage error, never ignored: most gates in
  // scripts/ spell the flag `--self-test`, and ignoring it would evaluate the
  // caller's env instead and print PASS in a clean shell — a self-test request
  // that never ran a fixture. The argument itself is NOT echoed (it could be
  // a pasted credential).
  const unknown = argv.filter((a) => !KNOWN_FLAGS.has(a));
  if (unknown.length > 0) {
    process.stderr.write(
      `[${SCRIPT_NAME}] ${unknown.length} unrecognized argument(s) — nothing was checked. Usage: node scripts/check-billing-env.mjs [--json] [--quiet] | --selftest\n`,
    );
    return 2;
  }
  const args = new Set(argv);
  if (args.has("--selftest") || args.has("--self-test")) {
    const failures = runSelftest();
    for (const f of failures) process.stdout.write(`[${SCRIPT_NAME}] SELFTEST FAIL ${f}\n`);
    process.stdout.write(
      `[${SCRIPT_NAME}] selftest ${failures.length ? "FAIL" : "PASS"} — ${SELFTEST_CASES.length} case(s), ${failures.length} failure(s)\n`,
    );
    return failures.length ? 1 : 0;
  }
  const result = evaluateBillingEnv(process.env);
  if (args.has("--json")) {
    process.stdout.write(JSON.stringify({ script: SCRIPT_NAME, ...result }, null, 2) + "\n");
  } else {
    if (!args.has("--quiet")) {
      process.stdout.write(
        `[${SCRIPT_NAME}] Stripe live-mode preflight — presence/mode/length-class only, secret VALUES are never printed\n`,
      );
      process.stdout.write(
        `[${SCRIPT_NAME}] NODE_ENV=${result.nodeEnv ?? "(unset)"} → ${result.production ? "PRODUCTION rules (fail-loud)" : "non-production rules (informational)"}; household discount ladder ${result.householdDiscountPolicy.toUpperCase()} (reach: ${result.householdLadderReach})\n\n`,
      );
    }
    for (const v of result.vars) process.stdout.write(`  ${varLine(v)}\n`);
    process.stdout.write("\n");
    for (const f of result.findings) {
      process.stdout.write(`[${f.severity}] ${f.name}  ${f.message}\n`);
      if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
    }
    const fail = result.summary.p0 > 0;
    process.stdout.write(
      `\n${fail ? "FAIL" : "PASS"} — ${result.summary.total} finding(s) [${result.summary.p0} P0, ${result.summary.p1} P1, ${result.summary.info} INFO]${
        fail ? " — resolve every P0 before serving live traffic" : ""
      }\n`,
    );
  }
  return result.summary.p0 > 0 ? 1 : 0;
}

/**
 * True when this file is the program being run (not imported by the test).
 * Both sides are resolved through symlinks: Node resolves the main module's
 * URL to its real path but leaves argv[1] as typed, and a preflight that
 * silently did nothing behind a symlinked checkout would read as a pass.
 */
function isMain() {
  if (!process.argv[1]) return false;
  const self = fileURLToPath(import.meta.url);
  try {
    return realpathSync(process.argv[1]) === realpathSync(self);
  } catch {
    return process.argv[1] === self;
  }
}

if (isMain()) {
  process.exit(main(process.argv.slice(2)));
}
