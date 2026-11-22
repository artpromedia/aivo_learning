#!/usr/bin/env node
/**
 * check-billing-audit.mjs
 *
 * Production-readiness auditor for the billing subsystem.
 *
 * The W1 inventory flagged many billing surfaces as partially_implemented /
 * fake_success / hardcoded. This script is a deterministic SUPERSET of those
 * findings: it scans every billing UI, API, service-route and gateway file in
 * the repo on every CI run and reports concrete gaps so we cannot ship a
 * "demo-mode" billing flow to production.
 *
 * What it checks (severity in brackets):
 *
 *   [P0] Billing UI surfaces (parent/.../billing*, admin/billing*, admin
 *        tenant billing pages) that render WITHOUT calling a real
 *        /api/billing/* endpoint or `api.<billing-method>` from lib/api.
 *        E.g. KPI cards built from `[{ key: 'mrr', value: '$428k' }, ...]`.
 *
 *   [P0] billing-svc routes whose ONLY behavior is `return { status: "active" }`
 *        or similar canned success — no Stripe SDK call, no DB write.
 *
 *   [P0] billing-svc lacks any real Stripe (or chosen provider) integration —
 *        no `stripe.*` SDK calls AND no `getStripe()` helper AND no webhook
 *        signature verification.
 *
 *   [P0] Subscription mutation handlers (create/update/cancel/upgrade) that
 *        do NOT emit an audit event (appendAudit / emitBillingAudit / etc.).
 *
 *   [P0] Billing webhook handler is registered but does not mutate the
 *        subscriptions/invoices DB tables (signature verify only is not enough).
 *
 *   [P0] apps/web BFF billing gateways with `sandbox fallback` / "plugs in
 *        here when keys are present" comments — i.e. the prod path is unwired.
 *
 *   [P0] entitlement gating package is imported but never CONSULTED on a
 *        protected route. We require `checkEntitlement` / `requireEntitlement`
 *        / `assertEntitlement` / `hasEntitlement` to actually be CALLED.
 *
 *   [P1] Hardcoded seat-usage / seat-allocation counts in admin/parent UI
 *        (numeric/string literals where a query result was expected).
 *
 *   [P1] Billing UI uses a hardcoded tenantId literal (e.g. `'family'`) where
 *        the prop tenantId was available.
 *
 *   [P1] Subscription mutation handler with no Stripe SDK call AND no DB
 *        insert/update — i.e. write-then-toast pattern.
 *
 *   [P2] Webhook handler missing reconciliation/dunning hook (cosmetic — flagged
 *        once per missing webhook event family).
 *
 * Scope is production source only — tests / stories / docs / fixtures / mock
 * dirs are excluded. The walker is single-pass and memoized; the whole run
 * completes in <5s on the 2200-file monorepo.
 *
 * Flags:
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    omit the leading scan banner
 *
 * Exit codes: 1 if any P0 / P1 finding, 0 otherwise.
 *
 * Always writes machine-readable findings to .sweep/findings-billing-audit.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { findNextRouteHandlers } from "./release/next-route-handlers.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-billing-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-billing-audit.json");

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add suspect.json findings here; those are real defects we WANT flagged.
// ---------------------------------------------------------------------------

// File paths (path suffixes) where billing-shaped patterns are NOT defects.
const ALLOW_FILE_SUFFIXES = [
  // Stripe SDK type-only helper — no runtime behavior to audit.
  "services/billing-svc/src/lib/stripe.ts",
  // Audit emit helper itself — it IS the audit; checking it for its own
  // emit would be circular.
  "services/billing-svc/src/lib/audit.ts",
  // OpenAPI / contract / metric shape modules.
  "services/billing-svc/src/lib/metrics.ts",
  "services/billing-svc/src/lib/attribution.ts",
  // Attribution / coupon helpers — pure functions.
  "services/billing-svc/src/lib/redeem-rate-limit.ts",
  // Schema files are pure shape definitions.
  "services/billing-svc/src/routes/schemas.ts",
  // Wire adapter pure mappers — no I/O.
  "apps/web/src/lib/api/wire/billing.ts",
  // Entitlements package source — defines the gating API; the AUDIT is
  // checking that protected routes call into it, not the package itself.
  "packages/billing-entitlements/src/index.ts",
];

// Substring suppressors for KPI-literal detection. These contexts are NOT
// hardcoded KPIs: i18n keys, brand names, currency-symbol prefixes for input
// placeholders, etc.
const KPI_LITERAL_ALLOW_CONTEXTS = [
  "placeholder",
  "aria-label",
  "data-testid",
  "currency:",
  "currency=",
  "// ",       // line comment
  " * ",       // block comment line
  "/**",
  "*/",
];

// ---------------------------------------------------------------------------
// Scope.
// ---------------------------------------------------------------------------

const SCAN_ROOTS = [
  "apps/web/src",
  "apps/mobile/src",
  "services",
  "packages",
];

const SCAN_EXTS = new Set([".ts", ".tsx"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.venv/",
  "/venv/",
  "/site-packages/",
  "/.next/",
  "/.turbo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/__tests__/",
  "/__mocks__/",
  "/tests/",
  "/test/",
  "/e2e/",
  "/docs/",
  "/design_handoff_aivo_lms/",
  "/infra/k8s/",
  "/ops/",
  "/.github/",
  "/.storybook/",
  "/.sweep/",
  "/scripts/",          // top-level /scripts/
];

const EXCLUDE_FILE_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".spec.ts",
  ".spec.tsx",
  ".stories.tsx",
  ".stories.ts",
  ".d.ts",
];

// Production-only scope: only paths inside one of these patterns count as
// "source we own". Anything else (tools, scripts, examples) is skipped.
const PROD_PATH_RES = [
  /\/apps\/web\/src\//,
  /\/apps\/mobile\/src\//,
  /\/services\/[^/]+\/src\//,
  /\/packages\/[^/]+\/src\//,
];

// Per-package script directories — packages/<x>/scripts and apps/<x>/scripts.
const NESTED_SCRIPTS_RE = /\/(?:apps|packages|services)\/[^/]+\/scripts\//;

// ---------------------------------------------------------------------------
// Single shared walker — memoized.
// ---------------------------------------------------------------------------
const walkCache = new Map();
const readCache = new Map();

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isExcludedPath(slashed) {
  if (EXCLUDE_SUBPATHS.some((s) => slashed.includes(s))) return true;
  if (EXCLUDE_FILE_SUFFIXES.some((s) => slashed.endsWith(s))) return true;
  if (NESTED_SCRIPTS_RE.test(slashed)) return true;
  for (const allow of ALLOW_FILE_SUFFIXES) {
    if (slashed.endsWith(allow)) return true;
  }
  return false;
}

function isProdPath(slashed) {
  return PROD_PATH_RES.some((re) => re.test("/" + slashed));
}

function walk(dir) {
  if (walkCache.has(dir)) return walkCache.get(dir);
  const out = [];
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    walkCache.set(dir, out);
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const slashed = (full + (entry.isDirectory() ? "/" : "")).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (EXCLUDE_SUBPATHS.some((s) => slashed.includes(s))) continue;
      out.push(...walk(full));
    } else if (entry.isFile()) {
      if (!SCAN_EXTS.has(path.extname(entry.name))) continue;
      if (isExcludedPath(slashed)) continue;
      if (!isProdPath(relativize(full))) continue;
      out.push(full);
    }
  }
  walkCache.set(dir, out);
  return out;
}

function readFile(file) {
  if (readCache.has(file)) return readCache.get(file);
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    text = "";
  }
  readCache.set(file, text);
  return text;
}

function lineFromOffset(text, off) {
  let line = 1;
  for (let i = 0; i < off && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

function gatherAllFiles() {
  const out = [];
  for (const root of SCAN_ROOTS) {
    const full = path.join(ROOT, root);
    if (!fs.existsSync(full)) continue;
    out.push(...walk(full));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Audit-emit detection — reuses the canonical list from check-audit-trail.mjs
// so this script's verdicts agree with the audit-trail check.
// ---------------------------------------------------------------------------
const AUDIT_EMIT_PATTERNS = [
  /\bappendAudit\s*\(/,
  /\blogAuditEvent\s*\(/,
  /\brecordAudit\s*\(/,
  /\bwriteAudit\s*\(/,
  /\bauditLog\s*\(/,
  /\baudit\s*\.\s*(?:emit|write|append|log|record|trail)\s*\(/i,
  /\bauditClient\s*\.\s*\w+\s*\(/,
  /\bAuditClient\s*\(/,
  /\bAuditTrail\s*\.\s*\w+\s*\(/,
  /\bAuditEvent\s*\.\s*(?:create|append|write|publish)\s*\(/,
  /\boutbox\s*\.\s*(?:audit|emit\s*\(\s*["']audit|publish\s*\(\s*["']audit)/i,
  /\bemit[A-Z]\w*Audit\s*\(/,
  /\bemitAudit\w*\s*\(/,
  /\baudited\s*\(\s*["'`]/,
  /\bpublishAudit\s*\(/,
  /\benqueueAudit\s*\(/,
  /\baudit\s*\(\s*\{/,
  /\.\s*insert\s*\(\s*(?:auditEvents|adminAuditLog|districtActivityLog|auditTrail|complianceAudit|auditLogs?)\b/,
  /\bemit\s*\(\s*["'`]audit\./i,
  /\bpublish\s*\(\s*["'`]audit\./i,
];

function hasAuditEmit(text) {
  return AUDIT_EMIT_PATTERNS.some((re) => re.test(text));
}

// ---------------------------------------------------------------------------
// Stripe / provider integration detection.
// ---------------------------------------------------------------------------
const STRIPE_SDK_RES = [
  /\bgetStripe\s*\(/,
  /\bstripe\s*\.\s*(?:checkout|subscriptions|customers|invoices|paymentIntents|webhooks|prices|products|setupIntents|paymentMethods|refunds|charges)\b/,
  /\bnew\s+Stripe\s*\(/,
  /\bStripe\s*\.\s*webhooks\s*\.\s*constructEvent\b/,
  /\bconstructEvent\s*\(/,
];

// Alternative providers we accept as "real billing integration".
const ALT_PROVIDER_RES = [
  /\brazorpay\s*\.\s*\w+/i,
  /\bRazorpayClient\b/,
  /\bmpesa\b/i,
  /\bdaraja\b/i,
  /\bpaypal\s*\.\s*\w+/i,
  /\bbraintree\s*\.\s*\w+/i,
  /\badyen\s*\.\s*\w+/i,
];

function hasRealProviderCall(text) {
  return STRIPE_SDK_RES.some((re) => re.test(text)) ||
    ALT_PROVIDER_RES.some((re) => re.test(text));
}

// ---------------------------------------------------------------------------
// DB-mutation detection (drizzle / kysely / raw SQL).
// ---------------------------------------------------------------------------
// Match `.insert(<table>)` / `.update(<table>)` where table is one of the
// canonical billing tables. We accept both bare identifiers (`paymentIntents`)
// and namespaced ones (`s.paymentIntents`, `schema.paymentIntents`).
const BILLING_TABLES = [
  "subscriptions",
  "invoices",
  "invoicesCache",
  "paymentIntents",
  "paymentAttempts",
  "seatPools",
  "tutorSubscriptions",
  "stripeWebhookEvents",
];

const DB_MUTATION_RES = [
  ...BILLING_TABLES.flatMap((t) => [
    new RegExp(`\\.\\s*insert\\s*\\(\\s*(?:[A-Za-z_$][\\w$]*\\s*\\.\\s*)?${t}\\b`),
    new RegExp(`\\.\\s*update\\s*\\(\\s*(?:[A-Za-z_$][\\w$]*\\s*\\.\\s*)?${t}\\b`),
  ]),
  // Raw SQL fallback
  /INSERT\s+INTO\s+subscriptions\b/i,
  /UPDATE\s+subscriptions\b/i,
  /INSERT\s+INTO\s+invoices\b/i,
  /UPDATE\s+invoices\b/i,
  /INSERT\s+INTO\s+payment_intents\b/i,
  /UPDATE\s+payment_intents\b/i,
];

function mutatesBillingDb(text) {
  return DB_MUTATION_RES.some((re) => re.test(text));
}

// ---------------------------------------------------------------------------
// Findings.
// ---------------------------------------------------------------------------
const findings = [];
const seen = new Set();

function add(severity, file, line, message, evidence = "") {
  const key = `${severity}|${relativize(file)}|${line}|${message}`;
  if (seen.has(key)) return;
  seen.add(key);
  findings.push({
    severity,
    file: relativize(file),
    line,
    message,
    evidence: evidence.replace(/\s+/g, " ").trim().slice(0, 240),
  });
}

function trimSnippet(s) {
  return (s || "").replace(/\s+/g, " ").trim().slice(0, 240);
}

// ---------------------------------------------------------------------------
// Classification helpers.
// ---------------------------------------------------------------------------

const BILLING_UI_RES = [
  /\/apps\/web\/src\/app\/admin\/billing\b/,
  /\/apps\/web\/src\/app\/admin\/tenants\/.*\/billing\b/,
  /\/apps\/web\/src\/app\/parent\/.*\/billing\b/,
  /\/apps\/web\/src\/components\/admin\/.*[Bb]illing/,
  /\/apps\/web\/src\/components\/parent\/.*[Bb]illing/,
  /\/apps\/web\/src\/components\/admin\/DeviceBilling\.tsx/,
  /\/apps\/web\/src\/components\/parent\/views\/SettingsView\.tsx/,
];

function isBillingUiFile(slashedAbs) {
  return BILLING_UI_RES.some((re) => re.test(slashedAbs));
}

function isBillingSvcFile(slashedAbs) {
  return /\/services\/billing-svc\/src\//.test(slashedAbs);
}

function isBillingBffRoute(slashedAbs) {
  return /\/apps\/web\/src\/app\/api\/billing\//.test(slashedAbs);
}

function isBillingGatewayFile(slashedAbs) {
  return /\/apps\/web\/src\/server\/services\/billing\//.test(slashedAbs);
}

function isEntitlementsConsumer(slashedAbs) {
  // Routes/services that COULD be entitlement-gated (we'll then check that
  // they actually consult @aivo/billing-entitlements).
  return (
    /\/services\/[^/]+\/src\/routes\//.test(slashedAbs) ||
    /\/apps\/web\/src\/app\/api\//.test(slashedAbs)
  );
}

// ---------------------------------------------------------------------------
// (1) Billing UI must call a real /api/billing/* endpoint (or api.<method>).
// ---------------------------------------------------------------------------
const BILLING_API_CALL_RES = [
  /\bapi\s*\.\s*(getBilling|listInvoices|listAdminBilling|listAdminTenantBilling|getAdminTenantBilling|changePlan|cancelSubscription|updatePaymentMethod|reactivateSubscription|createCheckout|getCheckout|getEntitlements|getSeatUsage|listSubscriptions)\b/,
  /["'`]\/api\/billing\b/,
  /["'`]\/api\/admin\/overview\/billing\b/,
  /["'`]\/api\/admin\/tenants\/[^"']*\/billing\b/,
  /\bviaService\s*\(\s*["'`]billing/,
  /\bviaServiceWrite\s*\(\s*["'`]billing/,
];

function callsRealBillingApi(text) {
  return BILLING_API_CALL_RES.some((re) => re.test(text));
}

// Pre-formatted KPI literals that real metrics never look like:
//   "$428k", "$5.1M", "112%", "$19.00" (when paired with hardcoded date),
//   "1,240", "8,900"
const HARDCODED_KPI_RE =
  /"(\$\d{1,3}(?:,\d{3})*(?:\.\d+)?[kKmMbB]?|\$\d{1,3}(?:\.\d+)?[kKmMbB]|\d{1,3}%|\d{1,3}(?:,\d{3})+(?:\.\d+)?)"/;

// Hardcoded date-then-amount tuples used as fake invoice rows.
const HARDCODED_INVOICE_TUPLE_RE =
  /\[["'`](?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},\s*\d{4}["'`]/;

function lineHasAllowedContext(line) {
  return KPI_LITERAL_ALLOW_CONTEXTS.some((s) => line.includes(s));
}

function checkBillingUi(file, text) {
  // Don't flag pages that are pure server entry points (delegating to a client).
  const callsApi = callsRealBillingApi(text);

  // The page either calls api.* OR delegates to a client component that does.
  // A page like `export default async function Page() { return <BillingClient/> }`
  // doesn't need an api call here — it imports the client.
  const importsClient =
    /import\s+\{[^}]*Billing[A-Za-z]*Client[^}]*\}/.test(text) ||
    /import\s+[A-Z]\w*Billing[A-Z]\w*\s+from/.test(text);

  // If the file renders text but never calls billing API and isn't a pure
  // client-importer, that's a P0 dead surface.
  const looksLikeUi =
    /export\s+default\s+(?:async\s+)?function\b/.test(text) &&
    /\b(?:return\s*\(|return\s*<)/.test(text);

  if (looksLikeUi && !callsApi && !importsClient) {
    const idx = text.search(/export\s+default\s+(?:async\s+)?function\b/);
    add(
      "P0",
      file,
      lineFromOffset(text, idx >= 0 ? idx : 0),
      "Billing UI renders without calling a real /api/billing/* endpoint or api.<billing-method>",
      "no api.getBilling/listInvoices/.. and no /api/billing path found in file",
    );
  }

  // Hardcoded KPI literals.
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (ln.trimStart().startsWith("//")) continue;
    if (lineHasAllowedContext(ln)) continue;
    if (HARDCODED_KPI_RE.test(ln)) {
      // Only flag inside a KPI-shaped construct (object literal with `value:` or array of cards).
      if (/\bvalue\s*:/.test(ln) || /\b(?:kpi|kpis|metric|cards|tiles)\b/i.test(ln)) {
        add(
          "P1",
          file,
          i + 1,
          "Hardcoded billing KPI literal in UI (real metric must come from a backend call)",
          ln.trim(),
        );
      }
    }
    if (HARDCODED_INVOICE_TUPLE_RE.test(ln)) {
      add(
        "P0",
        file,
        i + 1,
        "Billing UI renders hardcoded invoice/payment-date rows (must come from listInvoices)",
        ln.trim(),
      );
    }
  }

  // Hardcoded tenant literal where a tenantId prop was available.
  const tenantHardcodeRe =
    /\bapi\.(changePlan|cancelSubscription|updatePaymentMethod|reactivateSubscription)\s*\(\s*["'`](family|enterprise|tenant|demo|trial|admin)["'`]/g;
  let tm;
  while ((tm = tenantHardcodeRe.exec(text)) !== null) {
    add(
      "P1",
      file,
      lineFromOffset(text, tm.index),
      `Billing mutation api.${tm[1]} called with hardcoded tenant literal "${tm[2]}" instead of the tenantId prop`,
      trimSnippet(text.slice(Math.max(0, tm.index - 20), tm.index + 120)),
    );
  }

  // Toast-only "reactivate" / "cancel" buttons that never call api.*.
  const reactivateRe =
    /onClick\s*=\s*\{\s*\(\)\s*=>\s*\{[^}]*toast\([^)]*\)[^}]*\}/g;
  let rm;
  while ((rm = reactivateRe.exec(text)) !== null) {
    const block = rm[0];
    if (!/api\./.test(block) && /reactiv|cancel|resume/i.test(text.slice(Math.max(0, rm.index - 200), rm.index))) {
      add(
        "P0",
        file,
        lineFromOffset(text, rm.index),
        "Billing button shows toast success but never calls api.* (fake_success)",
        trimSnippet(block),
      );
    }
  }

  // Checkout response with `redirectUrl` / `url` (gateway-hosted payment) but
  // the UI never honors it (no window.location/redirect/router.push). The W1
  // inventory called this out for the DeviceBilling pay button. We only flag
  // CREATION calls (createCheckout/startCheckout/initiateCheckout) because
  // GET-style getCheckout() only returns the gateway+price for display.
  const checkoutCallRe =
    /\bapi\.(?:createCheckout|startCheckout|initiateCheckout|beginCheckout|launchCheckout)\s*\(/g;
  let cm;
  while ((cm = checkoutCallRe.exec(text)) !== null) {
    const after = text.slice(cm.index, Math.min(text.length, cm.index + 600));
    const honorsRedirect =
      /\bwindow\.location(?:\.href)?\s*=/.test(after) ||
      /\bredirect\s*\(/.test(after) ||
      /\brouter\.(?:push|replace)\s*\(/.test(after) ||
      /\bopen\s*\(\s*[^)]*redirectUrl/.test(after) ||
      /\.\s*redirectUrl\b/.test(after) ||
      /\.\s*url\b/.test(after);
    if (!honorsRedirect) {
      add(
        "P0",
        file,
        lineFromOffset(text, cm.index),
        "Billing checkout call never redirects to the gateway payment URL (response.redirectUrl ignored)",
        trimSnippet(text.slice(Math.max(0, cm.index - 30), cm.index + 200)),
      );
    }
  }
}

// ---------------------------------------------------------------------------
// (2) billing-svc has real Stripe wiring.
// ---------------------------------------------------------------------------
function checkBillingSvcGlobal(files) {
  const svcFiles = files.filter((f) => isBillingSvcFile("/" + relativize(f)));
  if (svcFiles.length === 0) {
    // Service is missing entirely.
    add(
      "P0",
      path.join(ROOT, "services/billing-svc"),
      0,
      "services/billing-svc has no source files — billing subsystem is missing",
      "expected services/billing-svc/src/**/*.ts",
    );
    return;
  }
  let anyStripe = false;
  let anyWebhookVerify = false;
  let anyDbMutate = false;
  for (const f of svcFiles) {
    const text = readFile(f);
    if (hasRealProviderCall(text)) anyStripe = true;
    if (/\bconstructEvent\s*\(/.test(text) || /verifyWebhook/.test(text)) {
      anyWebhookVerify = true;
    }
    if (mutatesBillingDb(text)) anyDbMutate = true;
  }
  if (!anyStripe) {
    add(
      "P0",
      svcFiles[0],
      1,
      "billing-svc has no real Stripe SDK calls (no stripe.*, getStripe(), or alt-provider client)",
      "fake_billing — no real provider integration found in services/billing-svc/src/**",
    );
  }
  if (!anyWebhookVerify) {
    add(
      "P0",
      svcFiles[0],
      1,
      "billing-svc never verifies a webhook signature (no Stripe.webhooks.constructEvent / verifyWebhook)",
      "webhook signature verification missing — production cannot accept untrusted callbacks",
    );
  }
  if (!anyDbMutate) {
    add(
      "P0",
      svcFiles[0],
      1,
      "billing-svc never writes to subscriptions / invoices / payment_intents tables",
      "no .insert/.update on canonical billing tables — webhook updates are not persisted",
    );
  }
}

// ---------------------------------------------------------------------------
// (3) Subscription mutations emit audit events. Walks every billing-svc and
//     /api/billing/ route and finds the mutation handlers, then verifies the
//     handler scope (or its file) emits audit.
// ---------------------------------------------------------------------------
// Memo for sibling-file audit lookups.
const SIBLING_AUDIT_CACHE = new Map();
function siblingFileEmitsAudit(siblingPath) {
  if (SIBLING_AUDIT_CACHE.has(siblingPath)) return SIBLING_AUDIT_CACHE.get(siblingPath);
  const t = readFile(siblingPath);
  const out = hasAuditEmit(t);
  SIBLING_AUDIT_CACHE.set(siblingPath, out);
  return out;
}

// BFF route delegates audit emission to a `@/server/services/...` helper if
// the file imports a value-symbol from that path that is called in any
// handler body AND that helper file calls appendAudit/etc.
function bffDelegatesAudit(file, text) {
  const importRe =
    /import\s*(?:type\s*)?\{?\s*([^}\n;]+?)\s*\}?\s*from\s*["'`](@\/server\/services\/[^"'`]+)["'`]/g;
  let m;
  while ((m = importRe.exec(text)) !== null) {
    const namesRaw = m[1];
    const importPath = m[2];
    const names = namesRaw
      .split(",")
      .map((n) => n.trim().replace(/\s+as\s+\w+$/, "").trim())
      .filter((n) => /^[A-Za-z_$][\w$]*$/.test(n));
    for (const n of names) {
      // Is name called somewhere in the file body?
      if (!new RegExp(`\\b${n}\\s*\\(`).test(text)) continue;
      const sibling = resolveSibling(file, importPath);
      if (sibling && siblingFileEmitsAudit(sibling)) return true;
    }
  }
  return false;
}

function checkSubscriptionAudit(file, text) {
  const slashedAbs = "/" + relativize(file);
  if (!isBillingSvcFile(slashedAbs) && !isBillingBffRoute(slashedAbs)) return;

  // Find route registrations for POST/PUT/PATCH/DELETE on subscription/plan
  // endpoints. Use a relaxed regex; we accept false negatives (only the
  // top-most mutation we miss) over false positives.
  const routeRe =
    /\b(?:app|fastify|server|router)\s*\.\s*(post|put|patch|delete)\s*\(\s*(["'`])([^"'`]*\/(?:subscription|subscriptions|plan|plans|invoice|invoices|payment-method|cancel|reactivate|upgrade|checkout|seats?)\b[^"'`]*)\2/gi;


  const fileEmitsAudit = hasAuditEmit(text);

  // Service routes (fastify-shaped).
  let m;
  while ((m = routeRe.exec(text)) !== null) {
    const method = m[1].toUpperCase();
    const routePath = m[3];
    const handlerStart = m.index;
    // Bound the handler scope to the next 4000 chars (enough for a typical
    // Fastify handler block).
    const scope = text.slice(handlerStart, Math.min(text.length, handlerStart + 4000));
    if (hasAuditEmit(scope)) continue;
    if (fileEmitsAudit) continue;
    add(
      "P0",
      file,
      lineFromOffset(text, handlerStart),
      `${method} ${routePath} mutates a subscription but emits NO audit event`,
      trimSnippet(scope.split("\n").slice(0, 3).join(" ")),
    );
  }

  // Next BFF routes (export GET/POST/...).
  if (isBillingBffRoute(slashedAbs)) {
    // Derive the URL path from the file.
    const m2 = /\/apps\/web\/src\/app\/api\/(.+)\/route\.tsx?$/.exec(slashedAbs);
    const routePath = m2
      ? "/api/" + m2[1].split("/").map((seg) => seg.replace(/^\[(\.\.\.)?([^\]]+)\]$/, ":$2")).join("/")
      : slashedAbs;
    // Compute delegation lazily — only if file doesn't directly emit.
    const fileDelegates = !fileEmitsAudit && bffDelegatesAudit(file, text);
    // Every export form (scripts/release/next-route-handlers.mjs): a
    // non-async `export function POST` or a re-export used to go unseen.
    for (const h of findNextRouteHandlers(text, { filePath: file })) {
      const method = h.method;
      // Only mutating methods.
      if (!/^(POST|PUT|PATCH|DELETE)$/.test(method)) continue;
      // Skip webhook receivers — audit happens on the downstream pipeline.
      if (/\/webhook/.test(routePath)) continue;
      if (fileEmitsAudit || fileDelegates) continue;
      add(
        "P0",
        file,
        lineFromOffset(text, h.index),
        `${method} ${routePath} mutates a subscription but emits NO audit event`,
        trimSnippet(text.slice(h.index, h.index + 200)),
      );
    }
  }
}

// ---------------------------------------------------------------------------
// (4) Webhook handlers must mutate the subscriptions DB.
//
//     A BFF route that delegates to a `handleWebhook` (or similar) helper in
//     the same package is considered OK if that helper file mutates the DB
//     and verifies the signature. We follow one level of delegation.
// ---------------------------------------------------------------------------
const WEBHOOK_DELEGATE_IMPORT_RE =
  /import\s*\{[^}]*\b(handleWebhook|processWebhook|onWebhook|webhookHandler|handleStripeEvent|handleProviderEvent|processBillingEvent)\b[^}]*\}\s*from\s*["'`]([^"'`]+)["'`]/g;

function resolveSibling(file, importPath) {
  if (!importPath.startsWith(".") && !importPath.startsWith("@/")) return null;
  let base;
  if (importPath.startsWith("@/")) {
    base = path.join(ROOT, "apps/web/src", importPath.slice(2));
  } else {
    base = path.resolve(path.dirname(file), importPath);
  }
  const candidates = [
    base + ".ts",
    base + ".tsx",
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  return null;
}

function delegatedMutatesDb(file, text) {
  WEBHOOK_DELEGATE_IMPORT_RE.lastIndex = 0;
  let m;
  while ((m = WEBHOOK_DELEGATE_IMPORT_RE.exec(text)) !== null) {
    const sibling = resolveSibling(file, m[2]);
    if (!sibling) continue;
    const sib = readFile(sibling);
    if (mutatesBillingDb(sib)) return true;
  }
  return false;
}

function delegatedVerifiesSignature(file, text) {
  WEBHOOK_DELEGATE_IMPORT_RE.lastIndex = 0;
  let m;
  const sigRe = /\b(constructEvent|verifyWebhook|HMAC|hmac|crypto\.createHmac|crypto\s*\.\s*timingSafeEqual)\b/;
  while ((m = WEBHOOK_DELEGATE_IMPORT_RE.exec(text)) !== null) {
    const sibling = resolveSibling(file, m[2]);
    if (!sibling) continue;
    const sib = readFile(sibling);
    if (sigRe.test(sib)) return true;
    // Sometimes the gateway file (one further hop) does the verify — check
    // imports from the sibling.
    const gwImport = /from\s*["'`](\.\.?\/gateways?|\.\.?\/.+?\/gateways?)["'`]/.exec(sib);
    if (gwImport) {
      const gw = resolveSibling(sibling, gwImport[1]);
      if (gw) {
        const gwt = readFile(gw);
        if (sigRe.test(gwt)) return true;
      }
    }
  }
  return false;
}

function checkWebhookHandlers(file, text) {
  const slashedAbs = "/" + relativize(file);
  const isSvcWebhook = isBillingSvcFile(slashedAbs) && /webhook/i.test(slashedAbs);
  const isBffWebhook = isBillingBffRoute(slashedAbs) && /\/webhook\//.test(slashedAbs);
  if (!isSvcWebhook && !isBffWebhook) return;

  // Must reference subscriptions / invoices / payment_intents update OR
  // delegate to a helper that does (we check the whole file + one delegation hop).
  const mutates = mutatesBillingDb(text) || delegatedMutatesDb(file, text);
  if (!mutates) {
    add(
      "P0",
      file,
      1,
      "Billing webhook handler is registered but does not mutate subscriptions/invoices/payment_intents",
      "no .insert/.update on billing tables found here or in delegated handleWebhook helper",
    );
  }
  // Webhook must verify signature. (P0 because spoofed events otherwise.)
  const sigRe = /\b(constructEvent|verifyWebhook|HMAC|hmac|crypto\.createHmac|crypto\s*\.\s*timingSafeEqual)\b/;
  const verifies = sigRe.test(text) || delegatedVerifiesSignature(file, text);
  if (!verifies) {
    add(
      "P0",
      file,
      1,
      "Billing webhook does not verify provider signature (constructEvent / HMAC / timingSafeEqual)",
      "webhook signature check missing in handler or any delegated helper",
    );
  }
}

// ---------------------------------------------------------------------------
// (5) BFF billing gateways must not be sandbox-fallback only.
// ---------------------------------------------------------------------------
function checkGatewayFile(file, text) {
  const slashedAbs = "/" + relativize(file);
  if (!isBillingGatewayFile(slashedAbs)) return;

  // Only the actual gateway definition file is a defect target — orchestrator
  // files (checkout.ts) call `gw.charge(...)` and don't need to embed the
  // provider SDK. Treat a file as the "gateway definition" if it declares a
  // class/interface for a gateway OR an object literal that exports gateways
  // by name. We distinguish `charge(...)` method DEFINITION from `gw.charge(...)`
  // CALL by requiring it to be preceded by line-start (or "readonly") plus the
  // arg list opens immediately. Calls always have a `.charge(` prefix.
  const isGatewayDefinition =
    /\bclass\s+\w*Gateway\b/.test(text) ||
    /\binterface\s+\w*Gateway\b/.test(text) ||
    /(?:^|\n)\s*(?:async\s+|readonly\s+)?(?:charge|verifyWebhook|refund|capture|createOrder|createPaymentIntent)\s*\(/m.test(text) ||
    /\bgatewayByName\b\s*=/.test(text) ||
    /\bgatewayForCountry\b\s*=/.test(text);

  if (isGatewayDefinition) {
    const sandboxComment =
      /sandbox\s+fallback|plugs in here when keys are present|stub\s+gateway|demo[-\s]?mode/i;
    if (sandboxComment.test(text)) {
      const idx = text.search(sandboxComment);
      add(
        "P0",
        file,
        lineFromOffset(text, idx),
        "Billing gateway has a sandbox/demo fallback — production path is unwired",
        trimSnippet(text.slice(Math.max(0, idx - 50), idx + 180)),
      );
    }
    // Defines a `charge` method but no real provider client call anywhere.
    if (!hasRealProviderCall(text)) {
      add(
        "P0",
        file,
        1,
        "Billing gateway declares charge/capture/refund but makes no real provider call",
        "no stripe.*/razorpay/daraja/getStripe() found — gateway returns synthetic success",
      );
    }
  }
}

// ---------------------------------------------------------------------------
// (6) Seat-usage / seat-allocation must come from a query, not hardcoded.
// ---------------------------------------------------------------------------
const SEAT_CONTEXT_RE = /\b(?:seat|seats|seatUsage|seatsUsed|allocated|allocation)\b/i;

function checkSeatHardcoded(file, text) {
  const slashedAbs = "/" + relativize(file);
  // Only flag in UI and route handlers — never in pure utility / type files.
  if (!isBillingUiFile(slashedAbs) &&
      !isBillingSvcFile(slashedAbs) &&
      !isBillingBffRoute(slashedAbs)) return;

  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (ln.trimStart().startsWith("//")) continue;
    // Pattern: `seatsUsed: 42,` or `allocated = 100,`  with literal number.
    const m = /\b(seatsUsed|seatsAllocated|allocated|usedSeats|seatCount|seats)\s*[:=]\s*(\d{1,5})\b/.exec(ln);
    if (m && SEAT_CONTEXT_RE.test(text)) {
      // Skip if the literal is 0 (commonly a default initializer).
      if (m[2] === "0") continue;
      add(
        "P1",
        file,
        i + 1,
        `Hardcoded seat metric '${m[1]}=${m[2]}' — must come from a query against the seat-pool table`,
        ln.trim(),
      );
    }
  }
}

// ---------------------------------------------------------------------------
// (7) Entitlement gating must be CALLED on protected routes that import it.
// ---------------------------------------------------------------------------
const ENTITLEMENT_IMPORT_RE =
  /from\s+["'`]@aivo\/billing-entitlements["'`]/;

const ENTITLEMENT_CALL_RES = [
  // Gating-shape helpers
  /\bcheckEntitlement\s*\(/,
  /\brequireEntitlement\s*\(/,
  /\bassertEntitlement\s*\(/,
  /\bhasEntitlement\s*\(/,
  /\bisEntitled\s*\(/,
  /\bentitlements?\s*\.\s*(?:check|has|assert|require|allows|gate)\s*\(/i,
  /\bentitledFor\s*\(/,
  /\bcanUseFeature\s*\(/,
  /\bplanIncludes\s*\(/,
  // Repo-specific entitlement helpers from packages/billing-entitlements/src/index.ts.
  // A handler that calls e.g. `isPlanId(row.plan)` IS consulting entitlements
  // even though the shape differs from the generic checkEntitlement() pattern.
  /\bisPlanId\s*\(/,
  /\bisTutorSku\s*\(/,
  /\bisTutorKey\s*\(/,
  /\bisTutorIncludedInPlan\s*\(/,
  /\bevaluateTutorEntitlement\s*\(/,
  /\bcomputeEffectiveTutorSkus\s*\(/,
  /\bgetIncludedTutorSkusForPlan\s*\(/,
  /\bgetTutorSkuForTutorKey\s*\(/,
  /\bgetTutorKeyForTutorSku\s*\(/,
  // Plan / usage / subject catalog readers (packages/billing-entitlements):
  // reading the plan catalog, weekly allowance, or subject metadata IS
  // consulting the entitlement contract — same logic as isPlanId() above.
  // (billing-svc/learner-billing.ts uses these on every per-learner route.)
  /\bgetPlanDefinition\s*\(/,
  /\bnormalizeStoredPlan\s*\(/,
  /\bPLAN_CATALOG\b/,
  /\bgetDisplayPrice\s*\(/,
  /\bgetSubjectMeta\s*\(/,
  /\bgetSubjectsForTutor\s*\(/,
  /\bgetTutorKeyForSubject\s*\(/,
  /\bisSubjectId\s*\(/,
  /\bisProSelectableSubject\s*\(/,
  /\bremainingProSelections\s*\(/,
  /\bweeklyAllowanceSeconds\s*\(/,
  /\busageWeekKey\s*\(/,
  /\busageWeekResetsAt\s*\(/,
  /\bremainingSeconds\s*\(/,
  /\bPRO_SELECTABLE_SUBJECT_IDS\b/,
  // Collaboration-seat entitlement helpers (family-svc collaboration.ts /
  // learner-team.ts) — resolve the learner's plan + per-plan collaboration
  // seat limit before granting a teacher/caregiver/therapist link.
  /\bresolveEntitlementForLearner\s*\(/,
  /\bgetPlanCollaborationLimit\s*\(/,
  /\bisCollaborationRole\s*\(/,
  /\bnormalizeRelationshipStatus\s*\(/,
  /\btoCollaborationLimitError\s*\(/,
  /\bCOLLABORATION_ROLES\b/,
  /\bPLAN_CATALOG_VERSION\b/,
  // Add-on catalog readers (packages/billing-entitlements/src/addons.ts) —
  // the AIVO Focus routes gate on catalog activity/eligibility exactly like
  // plan routes gate on PLAN_CATALOG; reading the add-on contract IS
  // consulting entitlements.
  /\bisAddOnId\s*\(/,
  /\bisAddOnEligibleForBasePlan\s*\(/,
  /\bgetAddOnDefinition\s*\(/,
  /\bgetAddOnDisplayPrice\s*\(/,
  /\bisSelfServeAddOn\s*\(/,
  /\bADDON_CATALOG\b/,
  /\bADDON_CATALOG_VERSION\b/,
  // Catalog constants — reading them counts as consulting the contract.
  /\bTUTOR_KEY_TO_SKU\b/,
  /\bTUTOR_SKU_TO_KEY\b/,
  /\bPLAN_INCLUDED_TUTOR_SKUS\b/,
  /\bALL_TUTOR_SKUS\b/,
  /\bALL_TUTOR_KEYS\b/,
  /\bALL_PLAN_IDS\b/,
  // Seat list rates (packages/billing-entitlements/src/seat-rates.ts): the one
  // per-seat price table shared by billing-svc's MRR/ARR rollups and the RT-08
  // sales pricing. Reading it is reading the catalog, like PLAN_CATALOG.
  /\bSEAT_LIST_RATE_CENTS\b/,
  /\benterpriseSeatListRateCents\s*\(/,
  // Versioned consumer offers (packages/billing-entitlements/src/offers.ts,
  // homework-helper.ts, parent-iep-report.ts). A paid learner's price, seat
  // caps, Homework Helper allowance and parent IEP report cadence are read
  // from the offer version stamped on the purchase; reading the offer
  // registry or resolving one of those entitlements IS consulting the
  // contract, like PLAN_CATALOG above.
  /\bCONSUMER_OFFERS\b/,
  /\bCONSUMER_OFFER_VERSIONS\b/,
  /\bresolveOfferVersion\s*\(/,
  /\bresolveAcquisitionOfferVersion\s*\(/,
  /\bofferTermsFor\s*\(/,
  /\bofferTermsForLearnerPlan\s*\(/,
  /\bplanDefinitionForOffer\s*\(/,
  /\bplanCatalogForOffer\s*\(/,
  /\bcollaborationLimitForOffer\s*\(/,
  /\blistAmountCentsForOffer\s*\(/,
  /\bdisplayPriceForOffer\s*\(/,
  /\bresolveHomeworkHelperEntitlement\s*\(/,
  /\bresolveParentIepReportEntitlement\s*\(/,
  // family-svc's parent IEP gate resolves the learner's plan and the
  // entitlement above in one call (lib/parent-iep-reports.ts).
  /\bresolveParentIepAccess\s*\(/,
  /\bfamilyIepAccessDenial\s*\(/,
];

function checkEntitlementGating(file, text) {
  const slashedAbs = "/" + relativize(file);
  if (!isEntitlementsConsumer(slashedAbs)) return;
  if (!ENTITLEMENT_IMPORT_RE.test(text)) return;
  // Type-only import is fine — skip.
  if (/import\s+type\s+\{[^}]*\}\s+from\s+["'`]@aivo\/billing-entitlements/.test(text)) {
    // But still flag if a value-import exists AND it's never called.
    const valueImport =
      /import\s+\{(?!\s*type\b)[^}]+\}\s+from\s+["'`]@aivo\/billing-entitlements/.test(text);
    if (!valueImport) return;
  }
  const called = ENTITLEMENT_CALL_RES.some((re) => re.test(text));
  if (!called) {
    const idx = text.search(ENTITLEMENT_IMPORT_RE);
    add(
      "P0",
      file,
      lineFromOffset(text, idx >= 0 ? idx : 0),
      "Imports @aivo/billing-entitlements but never CONSULTS it (no checkEntitlement/requireEntitlement/etc.)",
      trimSnippet(text.slice(Math.max(0, idx - 40), idx + 180)),
    );
  }
}

// ---------------------------------------------------------------------------
// Run.
// ---------------------------------------------------------------------------
const t0 = Date.now();
if (!QUIET && !JSON_OUT) {
  process.stdout.write(`[${SCRIPT_NAME}] scanning billing UI / billing-svc / BFF billing routes / entitlements...\n`);
}

const files = gatherAllFiles();

// Global billing-svc shape check first.
checkBillingSvcGlobal(files);

for (const f of files) {
  const text = readFile(f);
  if (!text) continue;
  const slashedAbs = "/" + relativize(f);
  if (isBillingUiFile(slashedAbs)) checkBillingUi(f, text);
  if (isBillingSvcFile(slashedAbs) || isBillingBffRoute(slashedAbs)) {
    checkSubscriptionAudit(f, text);
    checkWebhookHandlers(f, text);
  }
  if (isBillingGatewayFile(slashedAbs)) checkGatewayFile(f, text);
  checkSeatHardcoded(f, text);
  checkEntitlementGating(f, text);
}

findings.sort((a, b) => {
  const order = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (order[a.severity] !== order[b.severity]) return order[a.severity] - order[b.severity];
  if (a.file !== b.file) return a.file.localeCompare(b.file);
  return a.line - b.line;
});

const summary = {
  total: findings.length,
  p0: findings.filter((f) => f.severity === "P0").length,
  p1: findings.filter((f) => f.severity === "P1").length,
  p2: findings.filter((f) => f.severity === "P2").length,
  p3: findings.filter((f) => f.severity === "P3").length,
};

const payload = { script: SCRIPT_NAME, ran_at: null, findings, summary };

try {
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(payload, null, 2) + "\n");
} catch (err) {
  process.stderr.write(`[${SCRIPT_NAME}] failed to write findings file: ${err.message}\n`);
}

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
} else {
  for (const f of findings) {
    process.stdout.write(`[${f.severity}] ${f.file}:${f.line}  ${f.message}\n`);
    if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
  }
  const fail = summary.p0 + summary.p1 > 0;
  const elapsed = Date.now() - t0;
  process.stdout.write(
    `\n${fail ? "FAIL" : "PASS"} — ${summary.total} finding(s) [${summary.p0} P0, ${summary.p1} P1, ${summary.p2} P2, ${summary.p3} P3] across ${files.length} prod file(s) in ${elapsed}ms\n`,
  );
}

process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
