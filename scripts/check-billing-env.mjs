#!/usr/bin/env node
/**
 * check-billing-env.mjs — Stripe live-mode preflight for the billing surface
 * (billing-svc and the apps/web BFF).
 *
 * An operator runs this BEFORE and AFTER flipping the deployment to Stripe live
 * mode. It reads process.env ONLY and NEVER prints a secret value — output is
 * limited to presence, key MODE (classified from the sk_live_/sk_test_/
 * rk_live_/rk_test_/pk_…/whsec_ prefix) and a coarse length-class.
 *
 * What it checks (mirrors what the code actually reads — see
 * docs/deploy/stripe-live-mode.md for the full map):
 *
 *   STRIPE_SECRET_KEY   billing-svc getStripe() (boot-required in production)
 *                       and the apps/web BFF fallbacks.
 *     [P0] NODE_ENV=production and the key is MISSING.
 *     [P0] NODE_ENV=production and the key is TEST-mode (sk_test_/rk_test_).
 *     [P1] live-mode key outside production (real charges from a dev box).
 *     [P1] present but not a recognizable Stripe secret-key prefix.
 *
 *   STRIPE_WEBHOOK_SECRET  webhook signature verification.
 *     [P1] missing while STRIPE_SECRET_KEY is set (webhooks unverifiable).
 *     [P1] present but not whsec_-prefixed.
 *
 *   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY / STRIPE_PUBLISHABLE_KEY
 *     [P0] publishable-key mode differs from secret-key mode (mixed test/live env).
 *
 *   Per-plan prices, monthly AND annual — billing-svc getPriceIdForPlan /
 *   getPriceIdForPlanInterval / getPlanForPriceId and the BFF priceIdForPlan:
 *     STRIPE_PRICE_PRO, STRIPE_PRICE_PREMIUM,
 *     STRIPE_PRICE_PRO_ANNUAL, STRIPE_PRICE_PREMIUM_ANNUAL
 *   There is NO shared fallback: the old STRIPE_PRICE_FAMILY fallback was
 *   removed from both checkout paths, and an unknown price on a live
 *   subscription is stored as plan `unmapped` (Free floor) with an ops alert.
 *     [P0] production + any per-plan price missing (that plan/interval cannot
 *          be sold, and its subscriptions cannot be mapped back to a plan).
 *     [P1] set to a prod_ Product id or other non-price_ value.
 *     STRIPE_PRICE_FAMILY is reported (INFO) only: grandfathered legacy price,
 *     never a fallback for Pro/Premium.
 *
 *   STRIPE_PRICE_FOCUS — the Focus add-on price (no fallback).
 *     [P1] production + secret key set but unset.
 *
 *   Household positional-discount coupons STRIPE_COUPON_HOUSEHOLD_<pct> for
 *   every non-zero tier of HOUSEHOLD_DISCOUNT_POLICIES (billing-svc
 *   getHouseholdCouponIdForPercent — household checkout fails closed without
 *   the coupon for the learner's position).
 *     [P0] production + any tier's coupon missing.
 *
 *   RTDN_PUSH_TOKEN — shared secret on the Google Play RTDN push URL;
 *   billing-svc refuses to boot in production without it (boot-env.ts).
 *     [P0] production + missing.
 *     [P1] present but shorter than 16 chars.
 *
 *   APP_URL / NEXT_PUBLIC_APP_URL  (INFO) success/cancel/return URLs fall back
 *     to the request origin when unset.
 *
 * In a dev sandbox with nothing set this reports the honest un-configured state
 * as INFO findings and exits 0. Exit 1 ONLY when P0 findings exist.
 *
 * Flags:
 *   --json      machine-readable JSON to stdout instead of the human format
 *   --quiet     omit the leading banner
 *   --selftest  evaluate built-in env fixtures against their expected
 *               findings (no process.env read); exit 1 on any mismatch
 */
import { fileURLToPath } from "node:url";

const SCRIPT_NAME = "check-billing-env";

/** Non-zero tiers of HOUSEHOLD_DISCOUNT_POLICIES (packages/billing-entitlements/src/household-discount.ts). */
export const HOUSEHOLD_COUPON_PERCENTS = [15, 25, 35, 40];

export const PLAN_PRICE_ENVS = [
  { name: "STRIPE_PRICE_PRO", plan: "pro", interval: "monthly" },
  { name: "STRIPE_PRICE_PREMIUM", plan: "premium", interval: "monthly" },
  { name: "STRIPE_PRICE_PRO_ANNUAL", plan: "pro", interval: "annual" },
  { name: "STRIPE_PRICE_PREMIUM_ANNUAL", plan: "premium", interval: "annual" },
];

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
  const nodeEnv = env.NODE_ENV ?? "";
  const isProduction = nodeEnv === "production";
  const envValue = (name) => (typeof env[name] === "string" ? env[name].trim() : "");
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
  const priceFocus = inspect("STRIPE_PRICE_FOCUS");
  const coupons = HOUSEHOLD_COUPON_PERCENTS.map((pct) => ({
    pct,
    v: inspect(`STRIPE_COUPON_HOUSEHOLD_${pct}`, { credential: false }),
  }));
  const rtdn = inspect("RTDN_PUSH_TOKEN", { credential: false });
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
    ...coupons.map((c) => c.v),
    rtdn,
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
        "missing in production — billing-svc refuses to boot (boot-env.ts); every checkout/portal path returns 503",
        "no live payments are possible until the key is provisioned",
      );
    } else {
      add(
        "INFO",
        "STRIPE_SECRET_KEY",
        "not set (non-production) — checkout/portal fallbacks return 503 until a key is set",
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
      `len-class=${webhook.lengthClass}; every Stripe-Signature check will fail`,
    );
  }
  if (!webhook.present && secret.present) {
    add(
      "P1",
      "STRIPE_WEBHOOK_SECRET",
      "missing while STRIPE_SECRET_KEY is set — webhooks are unverifiable, so paid checkouts, refunds and disputes never reconcile",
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
      "checkout is a server-created redirect — value is only cross-checked for provisioning consistency",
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
        "set to a prod_ Product id — Stripe needs a price_ Price id; checkout session creation will fail",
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

  // Per-plan, per-interval: no shared fallback anywhere.
  for (const { name, plan, interval, v } of planPrices) {
    if (v.present) continue;
    add(
      isProduction ? "P0" : "INFO",
      name,
      `the "${plan}" plan has no ${interval} Stripe Price — ${interval} checkout for it fails closed (503), and a live subscription on an unlisted price is stored as plan \`unmapped\` (Free floor)`,
      "there is no STRIPE_PRICE_FAMILY fallback; set this plan's own price_… id",
    );
  }
  if (priceFamily.present) {
    add(
      "INFO",
      "STRIPE_PRICE_FAMILY",
      "legacy grandfathered price — read only for existing family-plan rows, never a fallback for Pro/Premium",
    );
  }

  // Add-on → price resolution mirrors getPriceIdForAddOn() (no fallback).
  if (secret.present && !priceFocus.present) {
    add(
      isProduction ? "P1" : "INFO",
      "STRIPE_PRICE_FOCUS",
      'STRIPE_SECRET_KEY is set but the "focus" add-on resolves no Stripe Price — the Focus add-on checkout returns 503 (fail-closed)',
      "set STRIPE_PRICE_FOCUS to the $9.99/learner/month Price (must match ADDON_CATALOG in @aivo/billing-entitlements)",
    );
  }

  // --- Household discount coupons -------------------------------------------
  for (const { pct, v } of coupons) {
    if (v.present) continue;
    add(
      isProduction ? "P0" : "INFO",
      v.name,
      `no Stripe Coupon for the ${pct}% household position — household checkout for a learner at that position fails closed (HouseholdDiscountNotRepresentableError)`,
      `create a ${pct}%-off forever coupon in Stripe and set its id`,
    );
  }

  // --- Google Play RTDN push secret -----------------------------------------
  if (!rtdn.present) {
    add(
      isProduction ? "P0" : "INFO",
      "RTDN_PUSH_TOKEN",
      isProduction
        ? "missing in production — billing-svc refuses to boot (boot-env.ts), and the RTDN route refuses every push while it is unset"
        : "not set (non-production) — the RTDN route accepts unauthenticated pushes in dev/test only",
      "generate a random secret and append ?token=<it> to the Pub/Sub push subscription URL",
    );
  } else if (envValue("RTDN_PUSH_TOKEN").length < 16) {
    add(
      "P1",
      "RTDN_PUSH_TOKEN",
      "shorter than 16 characters — billing-svc boot rejects it as a weak secret in production",
      `len-class=${rtdn.lengthClass}`,
    );
  }

  // --- Redirect base URL (INFO only) ----------------------------------------
  if (isProduction && !appUrl.present && !appUrlPublic.present) {
    add(
      "INFO",
      "APP_URL",
      "neither APP_URL nor NEXT_PUBLIC_APP_URL is set — Stripe success/cancel/return URLs fall back to the request origin",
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
  return { nodeEnv: nodeEnv || null, production: isProduction, vars, findings, summary };
}

// ---------------------------------------------------------------------------
// Self-test fixtures.
// ---------------------------------------------------------------------------

/** A complete, well-formed production env (fake values, correct shapes). */
export function completeProductionEnv() {
  const env = {
    NODE_ENV: "production",
    STRIPE_SECRET_KEY: "sk_live_selftestSELFTESTselftest0001",
    STRIPE_WEBHOOK_SECRET: "whsec_selftestSELFTESTselftest0001",
    STRIPE_PUBLISHABLE_KEY: "pk_live_selftestSELFTESTselftest0001",
    STRIPE_PRICE_PRO: "price_selftest_pro_m",
    STRIPE_PRICE_PREMIUM: "price_selftest_premium_m",
    STRIPE_PRICE_PRO_ANNUAL: "price_selftest_pro_y",
    STRIPE_PRICE_PREMIUM_ANNUAL: "price_selftest_premium_y",
    STRIPE_PRICE_FOCUS: "price_selftest_focus",
    RTDN_PUSH_TOKEN: "selftest-rtdn-0123456789abcdef",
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
    env: { ...without(completeProductionEnv(), "STRIPE_PRICE_PRO", "STRIPE_PRICE_PREMIUM"), STRIPE_PRICE_FAMILY: "price_selftest_family" },
    p0: ["STRIPE_PRICE_PREMIUM", "STRIPE_PRICE_PRO"],
  },
  {
    name: "production missing a household coupon is P0",
    env: without(completeProductionEnv(), "STRIPE_COUPON_HOUSEHOLD_25"),
    p0: ["STRIPE_COUPON_HOUSEHOLD_25"],
  },
  {
    name: "production missing RTDN_PUSH_TOKEN is P0",
    env: without(completeProductionEnv(), "RTDN_PUSH_TOKEN"),
    p0: ["RTDN_PUSH_TOKEN"],
  },
  {
    name: "production on a test-mode key is P0 (and mode mismatch with the live publishable key)",
    env: { ...completeProductionEnv(), STRIPE_SECRET_KEY: "sk_test_selftestSELFTESTselftest0001" },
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
    const p0 = [...new Set(result.findings.filter((f) => f.severity === "P0").map((f) => f.name))].sort();
    const p1 = [...new Set(result.findings.filter((f) => f.severity === "P1").map((f) => f.name))].sort();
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
  if (!v.present) return `${v.name.padEnd(36)} absent`;
  const kind = v.kind ? `  kind=${v.kind}` : "";
  const mode = v.mode ? ` mode=${v.mode}` : "";
  return `${v.name.padEnd(36)} present${kind}${mode}  len-class=${v.lengthClass}`;
}

function main(argv) {
  const args = new Set(argv);
  if (args.has("--selftest")) {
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
        `[${SCRIPT_NAME}] NODE_ENV=${result.nodeEnv ?? "(unset)"} → ${result.production ? "PRODUCTION rules (fail-loud)" : "non-production rules (informational)"}\n\n`,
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

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main(process.argv.slice(2)));
}
