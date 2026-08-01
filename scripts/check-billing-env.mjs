#!/usr/bin/env node
/**
 * check-billing-env.mjs — Stripe live-mode preflight for the apps/web billing surface.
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
 *                       (503 CHECKOUT_UNCONFIGURED when unset) and
 *                       apps/web/src/app/api/billing/portal/session/route.ts
 *                       (503 PORTAL_UNCONFIGURED when unset).
 *     [P0] NODE_ENV=production and the key is MISSING (mirrors the fail-loud throw).
 *     [P0] NODE_ENV=production and the key is TEST-mode (sk_test_/rk_test_).
 *     [P1] live-mode key outside production (real charges from a dev box).
 *     [P1] present but not a recognizable Stripe secret-key prefix.
 *
 *   STRIPE_WEBHOOK_SECRET  read by StripeGateway.verifyWebhook (gateways.ts).
 *                          When unset in production, parseWebhook FAIL-CLOSES:
 *                          every webhook is rejected (400 WEBHOOK_REJECTED), so
 *                          paid checkouts never reconcile past "pending".
 *     [P1] missing while STRIPE_SECRET_KEY is set (webhooks silently unverifiable).
 *     [P1] present but not whsec_-prefixed.
 *
 *   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY / STRIPE_PUBLISHABLE_KEY
 *     apps/web does NOT read a publishable key (Checkout is a server-created
 *     redirect), but the env templates provision one for billing-svc — if one
 *     is set, its test/live mode must MATCH the secret key's mode.
 *     [P0] publishable-key mode differs from secret-key mode (mixed test/live env).
 *
 *   STRIPE_PRICE_PRO / STRIPE_PRICE_PREMIUM / STRIPE_PRICE_FAMILY
 *     read by priceIdForPlan() in checkout/session/route.ts (pro falls back to
 *     FAMILY, premium falls back to FAMILY). Price ids carry NO test/live
 *     prefix, so only presence + `price_` shape is checkable here — the live
 *     smoke test in the runbook confirms the id exists in live mode.
 *     [P1] production + secret key set but a self-serve plan resolves no price
 *          (checkout 503 STRIPE_PRICE_UNCONFIGURED).
 *     [P1] set to a prod_ Product id or other non-price_ value.
 *
 *   APP_URL / NEXT_PUBLIC_APP_URL  (INFO) success/cancel/return URLs fall back
 *     to the request origin when unset — verify proxy Host headers in production.
 *
 * In a dev sandbox with nothing set this reports the honest un-configured state
 * as INFO findings and exits 0 (non-production is allowed to run on the sandbox
 * seam). Exit 1 ONLY when P0 findings exist.
 *
 * Flags:
 *   --json    machine-readable JSON to stdout instead of the human format
 *   --quiet   omit the leading banner
 */

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-billing-env";

const nodeEnv = process.env.NODE_ENV ?? "";
const isProduction = nodeEnv === "production";

// ---------------------------------------------------------------------------
// Safe descriptors — presence, prefix-derived mode, coarse length-class only.
// NO code path below ever places an env VALUE into the output.
// ---------------------------------------------------------------------------

function envValue(name) {
  const raw = process.env[name];
  // Match the routes' own reading style: `(process.env.X || "").trim()`.
  return typeof raw === "string" ? raw.trim() : "";
}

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

/** One safe status record per variable we inspect. Non-credential vars (plain
 *  config like APP_URL) skip prefix classification — only presence + length. */
function inspect(name, { credential = true } = {}) {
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
}

// ---------------------------------------------------------------------------
// Findings.
// ---------------------------------------------------------------------------

const findings = [];
function add(severity, name, message, evidence = "") {
  findings.push({ severity, name, message, evidence });
}

const secret = inspect("STRIPE_SECRET_KEY");
const webhook = inspect("STRIPE_WEBHOOK_SECRET");
const publishableNext = inspect("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY");
const publishablePlain = inspect("STRIPE_PUBLISHABLE_KEY");
const pricePro = inspect("STRIPE_PRICE_PRO");
const pricePremium = inspect("STRIPE_PRICE_PREMIUM");
const priceFamily = inspect("STRIPE_PRICE_FAMILY");
// AIVO Focus per-learner ADD-ON price (billing-svc getPriceIdForAddOn — the
// Focus checkout answers 503 STRIPE_PRICE_FOCUS until it is set; there is
// deliberately NO fallback to another price).
const priceFocus = inspect("STRIPE_PRICE_FOCUS");
const appUrl = inspect("APP_URL", { credential: false });
const appUrlPublic = inspect("NEXT_PUBLIC_APP_URL", { credential: false });

const vars = [
  secret,
  webhook,
  publishableNext,
  publishablePlain,
  pricePro,
  pricePremium,
  priceFamily,
  priceFocus,
  appUrl,
  appUrlPublic,
];

// --- STRIPE_SECRET_KEY ------------------------------------------------------
const SECRET_KEY_KINDS = new Set(["secret-key", "restricted-key"]);

if (!secret.present) {
  if (isProduction) {
    add(
      "P0",
      "STRIPE_SECRET_KEY",
      "missing in production — StripeGateway.charge throws 'STRIPE_SECRET_KEY is required in production' (gateways.ts); POST /api/billing/checkout/session returns 503 CHECKOUT_UNCONFIGURED; POST /api/billing/portal/session returns 503 PORTAL_UNCONFIGURED",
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

// --- STRIPE_WEBHOOK_SECRET ---------------------------------------------------
if (webhook.present && webhook.kind !== "webhook-signing-secret") {
  add(
    "P1",
    "STRIPE_WEBHOOK_SECRET",
    `set but not whsec_-prefixed (classified as ${webhook.kind}) — Stripe endpoint signing secrets always start with whsec_`,
    `len-class=${webhook.lengthClass}; every Stripe-Signature check will fail → 400 WEBHOOK_REJECTED`,
  );
}
if (!webhook.present && secret.present) {
  add(
    "P1",
    "STRIPE_WEBHOOK_SECRET",
    "missing while STRIPE_SECRET_KEY is set — webhooks are unverifiable. In production parseWebhook FAIL-CLOSES (every event rejected 400 WEBHOOK_REJECTED), so paid checkouts stay 'pending' forever; in non-production unsigned events are trusted (sandbox seam)",
    "copy the endpoint's whsec_… from Stripe dashboard → Developers → Webhooks",
  );
}

// --- Publishable key mode cross-check ---------------------------------------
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

// --- Price ids (no live/test prefix — presence + shape only) ------------------
for (const price of [pricePro, pricePremium, priceFamily, priceFocus]) {
  if (!price.present) continue;
  if (price.kind === "product-id") {
    add(
      "P1",
      price.name,
      "set to a prod_ Product id — checkout/session/route.ts sends this as line_items[0][price], which requires a price_ Price id; session creation will fail (502 STRIPE_CHECKOUT_FAILED)",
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

// Plan → price resolution mirrors priceIdForPlan() in checkout/session/route.ts:
// pro ← STRIPE_PRICE_PRO || STRIPE_PRICE_FAMILY; premium ← STRIPE_PRICE_PREMIUM || STRIPE_PRICE_FAMILY.
const planResolution = [
  { plan: "pro", resolved: pricePro.present || priceFamily.present, envs: "STRIPE_PRICE_PRO (or STRIPE_PRICE_FAMILY)" },
  { plan: "premium", resolved: pricePremium.present || priceFamily.present, envs: "STRIPE_PRICE_PREMIUM (or STRIPE_PRICE_FAMILY)" },
];
for (const { plan, resolved, envs } of planResolution) {
  if (resolved || !secret.present) continue;
  add(
    isProduction ? "P1" : "INFO",
    plan === "pro" ? "STRIPE_PRICE_PRO" : "STRIPE_PRICE_PREMIUM",
    `STRIPE_SECRET_KEY is set but the "${plan}" plan resolves no Stripe Price — POST /api/billing/checkout/session returns 503 STRIPE_PRICE_UNCONFIGURED for it`,
    `set ${envs}; price ids carry no test/live prefix, so run the live smoke test after cutover`,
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

// --- Redirect base URL (INFO only) -------------------------------------------
if (isProduction && !appUrl.present && !appUrlPublic.present) {
  add(
    "INFO",
    "APP_URL",
    "neither APP_URL nor NEXT_PUBLIC_APP_URL is set — Stripe success/cancel/return URLs fall back to the request origin (appBaseUrl in checkout/session + portal/session routes)",
    "fine when the proxy preserves Host; set APP_URL=https://<host> to pin it",
  );
}

// ---------------------------------------------------------------------------
// Report.
// ---------------------------------------------------------------------------

const order = { P0: 0, P1: 1, INFO: 2 };
findings.sort((a, b) => order[a.severity] - order[b.severity] || a.name.localeCompare(b.name));

const summary = {
  total: findings.length,
  p0: findings.filter((f) => f.severity === "P0").length,
  p1: findings.filter((f) => f.severity === "P1").length,
  info: findings.filter((f) => f.severity === "INFO").length,
};

function varLine(v) {
  if (!v.present) return `${v.name.padEnd(36)} absent`;
  const kind = v.kind ? `  kind=${v.kind}` : "";
  const mode = v.mode ? ` mode=${v.mode}` : "";
  return `${v.name.padEnd(36)} present${kind}${mode}  len-class=${v.lengthClass}`;
}

if (JSON_OUT) {
  process.stdout.write(
    JSON.stringify(
      {
        script: SCRIPT_NAME,
        nodeEnv: nodeEnv || null,
        production: isProduction,
        vars,
        findings,
        summary,
      },
      null,
      2,
    ) + "\n",
  );
} else {
  if (!QUIET) {
    process.stdout.write(
      `[${SCRIPT_NAME}] Stripe live-mode preflight — presence/mode/length-class only, secret VALUES are never printed\n`,
    );
    process.stdout.write(
      `[${SCRIPT_NAME}] NODE_ENV=${nodeEnv || "(unset)"} → ${isProduction ? "PRODUCTION rules (fail-loud)" : "non-production rules (informational)"}\n\n`,
    );
  }
  for (const v of vars) process.stdout.write(`  ${varLine(v)}\n`);
  process.stdout.write("\n");
  for (const f of findings) {
    process.stdout.write(`[${f.severity}] ${f.name}  ${f.message}\n`);
    if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
  }
  const fail = summary.p0 > 0;
  process.stdout.write(
    `\n${fail ? "FAIL" : "PASS"} — ${summary.total} finding(s) [${summary.p0} P0, ${summary.p1} P1, ${summary.info} INFO]${
      fail ? " — resolve every P0 before serving live traffic" : ""
    }\n`,
  );
}

process.exit(summary.p0 > 0 ? 1 : 0);
