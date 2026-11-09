#!/usr/bin/env node
/**
 * staging-readiness.mjs — gate that staging is ISOLATED before it is used.
 * Prints a checklist derived from the staging-infrastructure-recommendation.
 * Where a condition is machine-checkable from the current shell, it is checked;
 * otherwise it is reported as MANUAL (confirm against the cluster/console).
 *
 * No secret values are read or printed. Exit 1 if any auto-checkable gate fails.
 *
 * Usage: node scripts/env/staging-readiness.mjs
 */
const env = process.env;
let fail = 0;

function line(status, label, detail = "") {
  const pad = status.padEnd(7);
  console.log(`  ${pad} ${label}${detail ? ` — ${detail}` : ""}`);
}

// auto(name, predicate) -> PASS/FAIL based on shell env shape only.
function auto(label, ok, detail) {
  if (ok) line("PASS", label, detail);
  else { line("FAIL", label, detail); fail = 1; }
}

console.log("== Staging isolation readiness ==");
console.log("(auto-checks shell env shape; MANUAL items must be confirmed on the cluster)\n");

// 1. Stripe must be TEST mode in staging.
const stripe = env.STRIPE_SECRET_KEY || "";
auto("Stripe is TEST mode", !stripe || stripe.startsWith("sk_test_"),
  stripe ? "" : "STRIPE_SECRET_KEY not set in this shell");
if (stripe.startsWith("sk_live_")) line("FAIL", "Stripe NOT live in staging", "found sk_live_ — forbidden");

// 2. SMS must not be live.
auto("SMS provider is mock/sink", (env.SMS_PROVIDER || "mock") === "mock",
  `SMS_PROVIDER=${env.SMS_PROVIDER || "mock"}`);

// 3. Email points at a sandbox/sink (heuristic: FROM_EMAIL on a staging domain).
auto("Email From is non-production",
  !env.FROM_EMAIL || /staging|localhost|example|sink/i.test(env.FROM_EMAIL),
  env.FROM_EMAIL ? `FROM_EMAIL=${env.FROM_EMAIL}` : "FROM_EMAIL unset");

// 4. Object storage bucket is a staging bucket.
auto("Object storage is staging bucket",
  !env.AVATAR_S3_BUCKET || /staging|dev/i.test(env.AVATAR_S3_BUCKET),
  env.AVATAR_S3_BUCKET ? `AVATAR_S3_BUCKET=${env.AVATAR_S3_BUCKET}` : "unset");

// 5. APNs sandbox host if push configured.
auto("APNs uses sandbox host",
  !env.APNS_HOST || /sandbox/i.test(env.APNS_HOST),
  env.APNS_HOST ? `APNS_HOST=${env.APNS_HOST}` : "unset");

// 6. DB must not look like the production DB host (10.0.0.1).
auto("DATABASE_URL is not the prod DB host",
  !env.DATABASE_URL || !env.DATABASE_URL.includes("10.0.0.1"),
  env.DATABASE_URL ? "checked host" : "DATABASE_URL unset in shell");

console.log("");
console.log("Manual gates (confirm on the dedicated staging cluster):");
[
  "Separate staging PostgreSQL (own host/instance, NOT 10.0.0.1)",
  "Separate staging Redis + NATS",
  "Separate Vault path/policies for staging secrets",
  "NetworkPolicy ENABLED in aivo-staging (staging.yaml ships it OFF)",
  "ResourceQuota + LimitRange on aivo-staging",
  "staging-*.aivolearning.com ingress + own origin cert + Access for staging-admin",
  "From a staging pod: 10.0.0.1:5432 unreachable; aivo-prod-* buckets denied",
  "STAGING_KUBE_CONFIG points at the dedicated staging cluster, not aivo-prod",
].forEach((m) => line("MANUAL", m));

console.log("");
if (fail) {
  console.log("RESULT: FAIL — one or more auto-checkable staging-isolation gates failed.");
  process.exit(1);
}
console.log("RESULT: auto-checks PASS — complete the MANUAL gates before using staging.");
console.log("See docs/devops/staging-infrastructure-recommendation.md");
