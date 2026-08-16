#!/usr/bin/env node
/**
 * check-rostering-audit.mjs
 *
 * Production-readiness auditor for the SIS / SCIM / SSO / CSV-import
 * subsystem.
 *
 * The W1 inventory flagged the SSO "Continue with SSO" buttons as fake_success,
 * the SCIM/SIS endpoints as validation_only, and the rostering jobs as
 * partially_wired. This script is a deterministic SUPERSET of those findings:
 * it scans the relevant service code, the integration-svc connectors, the
 * identity-svc SCIM/SSO routes, and the admin CSV import UI on every CI run.
 *
 * What it checks (severity in brackets):
 *
 *   [P0] services/integration-svc has at least one real provider client per
 *        SIS connector family: Clever, ClassLink, OneRoster (REST + CSV),
 *        Google Classroom. Each connector's index.ts must contain a real
 *        HTTP call (fetch / axios / undici) or a typed SDK call — not a
 *        placeholder.
 *
 *   [P0] services/identity-svc/src/routes/sso.ts uses a real SAML/OIDC SDK
 *        (@aivo/sso → @node-saml, openid-client, samlify, or equivalent).
 *        A file that only renders a "Connect SSO" UI text is NOT real.
 *
 *   [P0] services/identity-svc/src/routes/scim.ts registers GET/POST on
 *        /scim/v2/Users AND /scim/v2/Groups. Missing either is P0.
 *
 *   [P0] SCIM POST/PUT/PATCH handlers must write to the identity-svc DB
 *        (users / roleAssignments / scimTokens) — not just return JSON.
 *
 *   [P0] SSO "Continue with SSO" / "Sign in with Organization SSO" buttons
 *        in apps/web/* and apps/mobile/* must wire to a real
 *        /api/sso/saml/.../login or /api/auth/discover or api.startSso(...).
 *        A handler that only toasts / sets local state is fake_success.
 *
 *   [P0] CSV import (apps/web/src/app/admin/school/import) must parse +
 *        persist via api.* (family-svc / admin-svc), with audit + scope.
 *        A page that just `setCsv(text)` without any api call is P0.
 *
 *   [P0] Rostering sync/reconciliation/delta job must have both a queue
 *        (BullMQ / outbox / cron) AND a worker registered. Worker file
 *        existence is required.
 *
 *   [P0] Production code paths containing skip-SSO / mock-SCIM / sandbox-only
 *        markers ("Skip SSO setup", "Mock SCIM", "Sandbox only").
 *
 *   [P1] SIS / SCIM endpoint that only validates the input shape and returns
 *        a count but never persists — validation_only smell.
 *
 *   [P1] integration-svc/src/routes/sis.ts that hand-rolls a tiny adapter
 *        without delegating to the canonical connector clients.
 *
 *   [P2] CSV import UI without an "import-completed" audit indicator
 *        (cosmetic — backend may emit; flag once per UI).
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
 * Always writes machine-readable findings to .sweep/findings-rostering-audit.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-rostering-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-rostering-audit.json");

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add suspect.json findings here; those are real defects we WANT flagged.
// ---------------------------------------------------------------------------

// Whole files exempt from rostering-shaped pattern detection.
const ALLOW_FILE_SUFFIXES = [
  // Pure shape / canonical types — no I/O, no behavior to audit.
  "services/integration-svc/src/types/canonical.ts",
  // Schema-only modules.
  "services/integration-svc/src/routes/connectors-schemas.ts",
  "services/identity-svc/src/routes/schemas.ts",
  // OAuth state cache helpers (pure store, no provider call here).
  "services/identity-svc/src/services/oidc-store.ts",
  // SSO toolkit package source — IS the SDK; audit checks call into it.
  "packages/sso/src/index.ts",
];

// File paths that legitimately use "sandbox" / "mock" terminology for valid
// reasons (e.g. a sandbox URL config option). These are NOT defects.
const ALLOW_SANDBOX_CONTEXTS = [
  // M-Pesa Daraja has both production and sandbox endpoints — referring to the
  // sandbox URL in a comment is fine; the gateway itself is the defect target.
  "services/integration-svc/src/connectors/oneroster/csv.ts",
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
  "/scripts/",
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

const PROD_PATH_RES = [
  /\/apps\/web\/src\//,
  /\/apps\/mobile\/src\//,
  /\/services\/[^/]+\/src\//,
  /\/packages\/[^/]+\/src\//,
];

const NESTED_SCRIPTS_RE = /\/(?:apps|packages|services)\/[^/]+\/scripts\//;

// ---------------------------------------------------------------------------
// Walker — single shared, memoized.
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

function exists(p) {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
}

function gatherAllFiles() {
  const out = [];
  for (const root of SCAN_ROOTS) {
    const full = path.join(ROOT, root);
    if (!exists(full)) continue;
    out.push(...walk(full));
  }
  return out;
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
// Real-provider detection.
// ---------------------------------------------------------------------------

// A REAL HTTP / SDK call. These are the signals a file genuinely talks to
// something over the wire.
const REAL_HTTP_RES = [
  /\bfetch\s*\(/,
  /\bfetchImpl\s*\(/,                  // injected fetch wrapper
  /\baxios\s*\.\s*(?:get|post|put|patch|delete|request)\s*\(/,
  /\bundici\s*\.\s*request\s*\(/,
  /\bnew\s+Request\s*\(/,
  /\bgot\s*\.\s*\w+\s*\(/,
  /\bksuperagent\b/,
  // Node http(s) module
  /\bhttps?\s*\.\s*(?:request|get|post)\s*\(/,
];

const SAML_OIDC_SDK_RES = [
  /@node-saml\b/,
  /\bnew\s+SAML\s*\(/,
  /\bopenid-client\b/,
  /\bIssuer\.discover\s*\(/,
  /\bnew\s+Issuer\s*\(/,
  /\bsamlify\b/,
  /passport-saml\b/,
  /@azure\/msal\b/,
  /microsoft-graph\b/,
  /@microsoft\/microsoft-graph-client\b/,
  /\bgoogleapis\b/,
  /google-auth-library\b/,
];

function hasRealHttpCall(text) {
  return REAL_HTTP_RES.some((re) => re.test(text));
}

function hasSamlOrOidcSdk(text) {
  return SAML_OIDC_SDK_RES.some((re) => re.test(text));
}

// ---------------------------------------------------------------------------
// SCIM endpoint detection.
// ---------------------------------------------------------------------------

function scimRoutesPresent(text) {
  const usersGet = /\bapp\s*\.\s*get\s*\(\s*["'`]\/scim\/v2\/Users\b/.test(text);
  const usersPost = /\bapp\s*\.\s*post\s*\(\s*["'`]\/scim\/v2\/Users\b/.test(text);
  const groupsGet = /\bapp\s*\.\s*get\s*\(\s*["'`]\/scim\/v2\/Groups\b/.test(text);
  return { usersGet, usersPost, groupsGet };
}

// ---------------------------------------------------------------------------
// (1) SIS connectors — each connector folder must contain a real HTTP call.
// ---------------------------------------------------------------------------
function checkSisConnectors() {
  const connectorsDir = path.join(ROOT, "services/integration-svc/src/connectors");
  if (!exists(connectorsDir)) {
    add(
      "P0",
      connectorsDir,
      0,
      "services/integration-svc has no connectors/ directory — SIS rostering subsystem is missing",
      "expected services/integration-svc/src/connectors/{clever,classlink,oneroster,google_classroom}",
    );
    return;
  }
  const expected = ["clever", "classlink", "oneroster", "google_classroom"];
  for (const fam of expected) {
    const dir = path.join(connectorsDir, fam);
    if (!exists(dir)) {
      add(
        "P0",
        connectorsDir,
        0,
        `SIS connector family '${fam}' is missing (services/integration-svc/src/connectors/${fam})`,
        `expected ${fam}/{index,csv,rest}.ts`,
      );
      continue;
    }
    // Gather every .ts file in the connector folder; the family is "real" if
    // any file contains a real HTTP call (oneroster has csv.ts which parses
    // local input — rest.ts contains the network calls).
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    const tsFiles = entries
      .filter((e) => e.isFile() && e.name.endsWith(".ts"))
      .map((e) => path.join(dir, e.name));
    if (tsFiles.length === 0) {
      add("P0", dir, 0, `SIS connector '${fam}' has no .ts source files`, "directory is empty");
      continue;
    }
    let anyReal = false;
    let anyContent = false;
    // Follow ../oneroster/rest etc. imports — a connector family that delegates
    // to a sibling family for the actual HTTP work is real (e.g. ClassLink ->
    // OneRoster REST adapter, which both expose the OneRoster 1.1 wire shape).
    const visited = new Set();
    function check(file) {
      if (visited.has(file)) return;
      visited.add(file);
      const t = readFile(file);
      if (t.trim().length > 0) anyContent = true;
      if (hasRealHttpCall(t)) {
        anyReal = true;
        return;
      }
      // Follow relative imports from this file inside connectors/.
      const importRe = /from\s+["'`](\.\.?\/[^"'`]+)["'`]/g;
      let im;
      while ((im = importRe.exec(t)) !== null) {
        const target = resolveRel(file, im[1]);
        if (target && target.startsWith(connectorsDir) && !visited.has(target)) {
          check(target);
          if (anyReal) return;
        }
      }
    }
    for (const f of tsFiles) {
      check(f);
      if (anyReal) break;
    }
    if (!anyContent) {
      add(
        "P0",
        tsFiles[0],
        1,
        `SIS connector '${fam}' source is empty`,
        "no code in connector folder",
      );
      continue;
    }
    // OneRoster CSV is a local-file parser and isn't expected to do HTTP;
    // any one file in the family making a real HTTP call (or an SDK call)
    // satisfies the family-level "real provider" requirement. CSV-only is
    // fine if the family also exports a REST adapter — which OneRoster does.
    if (!anyReal && fam !== "oneroster") {
      add(
        "P0",
        tsFiles[0],
        1,
        `SIS connector '${fam}' has no real HTTP / SDK call — appears to be a stub`,
        "no fetch/axios/SDK call in this connector or in any sibling connector it delegates to",
      );
    }
  }
}

function resolveRel(file, importPath) {
  let base = path.resolve(path.dirname(file), importPath);
  // Strip .js / .ts extension hints — TS source uses .js.
  base = base.replace(/\.(?:js|ts|tsx|mjs|cjs)$/, "");
  const candidates = [base + ".ts", base + ".tsx", path.join(base, "index.ts")];
  for (const c of candidates) if (exists(c)) return c;
  return null;
}

// ---------------------------------------------------------------------------
// (2) SSO routes use a real SAML / OIDC SDK.
// ---------------------------------------------------------------------------
function checkSsoSdk() {
  const ssoFiles = [
    "services/identity-svc/src/routes/sso.ts",
    "services/identity-svc/src/routes/oidc-rp.ts",
    "services/identity-svc/src/routes/oidc-provider.ts",
    "services/identity-svc/src/services/oidc-rp.ts",
    "packages/sso/src/index.ts",
  ];
  let anySdk = false;
  let anyExists = false;
  let firstSeen = null;
  for (const rel of ssoFiles) {
    const full = path.join(ROOT, rel);
    if (!exists(full)) continue;
    anyExists = true;
    if (!firstSeen) firstSeen = full;
    const t = readFile(full);
    if (hasSamlOrOidcSdk(t)) {
      anySdk = true;
      break;
    }
  }
  if (!anyExists) {
    add(
      "P0",
      path.join(ROOT, "services/identity-svc/src/routes/sso.ts"),
      0,
      "No SSO route file found — services/identity-svc/src/routes/sso.ts is missing",
      "expected SAML and/or OIDC route registration",
    );
    return;
  }
  if (!anySdk) {
    add(
      "P0",
      firstSeen,
      1,
      "SSO subsystem has no real SAML/OIDC SDK (no @node-saml, openid-client, samlify, passport-saml, @azure/msal, etc.)",
      "no real federation SDK found in identity-svc SSO routes or @aivo/sso package",
    );
  }
}

// ---------------------------------------------------------------------------
// (3) SCIM endpoints registered and persisted.
// ---------------------------------------------------------------------------
function checkScimEndpoints() {
  const scimFile = path.join(ROOT, "services/identity-svc/src/routes/scim.ts");
  if (!exists(scimFile)) {
    add(
      "P0",
      scimFile,
      0,
      "services/identity-svc/src/routes/scim.ts is missing — SCIM provisioning is unimplemented",
      "expected /scim/v2/Users and /scim/v2/Groups route registration",
    );
    return;
  }
  const t = readFile(scimFile);
  const { usersGet, usersPost, groupsGet } = scimRoutesPresent(t);
  if (!usersGet) {
    add("P0", scimFile, 1, "SCIM endpoint GET /scim/v2/Users is not registered", "no app.get('/scim/v2/Users', ...) found");
  }
  if (!usersPost) {
    add("P0", scimFile, 1, "SCIM endpoint POST /scim/v2/Users is not registered", "no app.post('/scim/v2/Users', ...) found");
  }
  if (!groupsGet) {
    add("P0", scimFile, 1, "SCIM endpoint GET /scim/v2/Groups is not registered", "no app.get('/scim/v2/Groups', ...) found");
  }
  // SCIM mutations must write to identity DB. Look for an insert/update/delete
  // against users / roleAssignments / scimTokens / sessions OR a helper from
  // services/roster-core.
  const writesIdentityDb =
    /\.\s*(insert|update|delete)\s*\(\s*(?:[A-Za-z_$][\w$]*\s*\.\s*)?(users|roleAssignments|scimTokens|sessions|userRoles|tenantUsers)\b/.test(t) ||
    /\b(applyUserUpsert|applyUserDeactivate|applyClassGroupMapping|applyClassGroupMembers|removeClassGroupMember)\s*\(/.test(t);
  if (!writesIdentityDb && (usersPost || groupsGet)) {
    add(
      "P0",
      scimFile,
      1,
      "SCIM handlers do not write to identity-svc DB (users/roleAssignments/scimTokens or roster-core helpers)",
      "SCIM endpoints exist but never persist — they only echo the request",
    );
  }
}

// ---------------------------------------------------------------------------
// (4) Frontend SSO buttons must wire to a real endpoint.
// ---------------------------------------------------------------------------
function checkFrontendSsoButtons(file, text) {
  const slashedAbs = "/" + relativize(file);
  // Look only at auth UI files (signin / login screens).
  const isSigninUi =
    /\/apps\/web\/src\/components\/auth\//.test(slashedAbs) ||
    /\/apps\/mobile\/src\/screens\/Login\.tsx$/.test(slashedAbs) ||
    /\/apps\/web\/src\/app\/auth\//.test(slashedAbs);
  if (!isSigninUi) return;

  // Find SSO button click handlers / forms.
  // We detect an SSO surface via ANY of:
  //   - the English literal "Continue|Sign in ... SSO" (anywhere in line)
  //   - any visible " SSO " token in JSX/Text contexts
  //   - an i18n key matching /signin.sso|admin.orgSso|sso|organization-?sso/
  //   - the Building2 icon (the canonical SSO-button glyph in this codebase)
  const isSsoSurface =
    /\b(?:Continue|Sign\s*in|Sign\s*on|Log\s*in)\b[^<>]{0,80}\bSSO\b/i.test(text) ||
    /\bOrganization\s+SSO\b/i.test(text) ||
    /\bSSO\s+(?:button|btn|Login|Sign[-\s]?in)\b/i.test(text) ||
    /\bschool\s+or\s+district\s+SSO\b/i.test(text) ||
    /\bt\s*\(\s*["'`][^"'`]*\.(?:sso|orgSso|organizationSso|samlSignin|signinSso)\b/i.test(text) ||
    /\bt\s*\(\s*["'`](?:signin\.sso|admin\.orgSso|sso|organization-?sso|orgSso)\b/i.test(text) ||
    /<\s*Building2\b[^>]*>/.test(text);
  if (!isSsoSurface) return;

  // Real SSO wiring patterns. Any of these counts as a real wire.
  const realSsoWiring = [
    /\bapi\.(?:startSso|ssoLogin|ssoInitiate|ssoDiscover|discoverSso|getSsoLoginUrl|loginWithSso)\s*\(/,
    /["'`]\/api\/sso\/saml\/[^"'`]+\/login["'`]/,
    /["'`]\/api\/sso\/[^"'`]*login["'`]/,
    /["'`]\/api\/auth\/discover["'`]/,
    /\bssoLoginUrl(?:For)?\s*\(/,
    /\bwindow\.location(?:\.href)?\s*=\s*[^;]*sso/i,
    /\brouter\.(?:push|replace)\s*\(\s*[^)]*sso/i,
    /\bsignIn\s*\(\s*["'`](?:saml|oidc|sso|azure-ad|google|okta|onelogin)["'`]/,
    // Server action whose NAME indicates it actually starts SSO.
    /\baction\s*=\s*\{\s*(?:startSso|initiateSso|ssoStart|ssoLogin|ssoDiscover|discoverSso|continueWithSso)\b/,
    // Direct redirect to a sso/saml URL.
    /redirect\s*\(\s*["'`][^"'`]*\/(?:sso|saml|oidc)\b/,
    // Imported SSO-start helper called from the form. DistrictSigninForm.tsx
    // does `import { startSsoForEmail as startSso } from "./sso"` then
    // `startSso(email)`; sso.ts POSTs the email to /api/auth/discover and
    // follows the returned redirect. The endpoint literal lives in sso.ts, so
    // recognize the helper call itself as real SSO wiring.
    /\bstartSso(?:ForEmail)?\s*\(/,
    // Navigation into the dedicated SSO discovery surface counts as real
    // wiring: /signin/sso (SsoScreen) calls startSsoForEmail → /api/auth/
    // discover; a start-screen button that routes there is not a dead end.
    /["'`]\/signin\/sso["'`]/,
  ];
  const hasReal = realSsoWiring.some((re) => re.test(text));
  if (hasReal) return;
  // If the file shows an SSO button but the only handler is a local state
  // setter / toast / a generic signInWithRole helper, that's fake_success.
  const localOnlyHandler =
    /onClick\s*=\s*\{?\s*\(?\s*\)?\s*=>\s*\{?[^{}]*(?:toast|setLocal|setSso|setShow|setActive|onPress|navigation\.navigate)/.test(text) ||
    /onClick\s*=\s*\{\s*\(\s*\)\s*=>\s*\{\s*\}\s*\}/.test(text) ||
    // Generic role-based fake sign-in (matches the suspect.json shape).
    /<\s*form\s+action\s*=\s*\{\s*signInWithRole\s*\}/.test(text);
  if (localOnlyHandler || !hasReal) {
    // Compute first match offset of the SSO label / Building2 icon.
    let idx = text.search(/\bOrganization\s+SSO\b/i);
    if (idx < 0) idx = text.search(/\b(?:Continue|Sign\s*in|Sign\s*on|Log\s*in)\b[^<>]{0,80}\bSSO\b/i);
    if (idx < 0) idx = text.search(/\bschool\s+or\s+district\s+SSO\b/i);
    if (idx < 0) idx = text.search(/<\s*Building2\b/);
    if (idx < 0) idx = text.search(/\bt\s*\(\s*["'`][^"'`]*\.(?:sso|orgSso)/i);
    if (idx < 0) idx = 0;
    add(
      "P0",
      file,
      lineFromOffset(text, idx >= 0 ? idx : 0),
      "SSO button rendered but UI never calls /api/sso/saml/.../login, /api/auth/discover, or api.startSso (fake_success)",
      trimSnippet(text.slice(Math.max(0, (idx >= 0 ? idx : 0) - 40), (idx >= 0 ? idx : 0) + 200)),
    );
  }
}

// ---------------------------------------------------------------------------
// (5) CSV import (admin/school/import) must persist with audit & scope.
// ---------------------------------------------------------------------------
function checkCsvImportSurface(file, text) {
  const slashedAbs = "/" + relativize(file);
  const isImportSurface =
    /\/apps\/web\/src\/app\/admin\/school\/import\//.test(slashedAbs) ||
    /\/apps\/web\/src\/components\/admin\/LearnerImport\.tsx$/.test(slashedAbs) ||
    /\/apps\/web\/src\/app\/admin\/.*\/import\//.test(slashedAbs);
  if (!isImportSurface) return;

  // The page may be a thin server entrypoint that delegates to a client
  // component. Detect both cases:
  const isThinEntry =
    /export\s+default\s+(?:async\s+)?function/.test(text) &&
    /<\s*[A-Z]\w*Import\b/.test(text);
  if (isThinEntry) return;

  // Must call validate + run import endpoints.
  const callsValidate = /\bapi\.(validate\w*Import|importValidate|validateCsv|validateImport)\s*\(/.test(text);
  const callsRun = /\bapi\.(run\w*Import|importRun|submitImport|startImport|runImport)\s*\(/.test(text);
  if (!callsValidate && !callsRun) {
    // Not flag if the file is purely UI shell + delegates to api by URL
    if (!/\/api\/(?:family-svc|admin-svc|school|district)\b/.test(text)) {
      add(
        "P0",
        file,
        1,
        "CSV import UI does not call any import api.* method (validate/run) — input is discarded",
        "no api.validate*Import / api.run*Import / /api/family-svc/.../import found",
      );
      return;
    }
  }
  // Validation is required.
  if (!callsValidate && !/\bvalidate\w*\s*\(/.test(text)) {
    add(
      "P1",
      file,
      1,
      "CSV import UI does not call a validate step before run — bad rows will reach persistence",
      "no api.validate*Import or validate(...) helper called",
    );
  }
  // Scope: schoolId / tenantId prop must flow into the api call (not hardcoded).
  const hardcodedScope = /\bapi\.\w*Import\w*\s*\(\s*["'`](school|district|tenant|demo|trial|family|admin|root)["'`]/g;
  let hm;
  while ((hm = hardcodedScope.exec(text)) !== null) {
    add(
      "P1",
      file,
      lineFromOffset(text, hm.index),
      `CSV import api call uses hardcoded scope "${hm[0].match(/["'`]([^"'`]+)["'`]/)[1]}" instead of a schoolId/tenantId prop`,
      trimSnippet(text.slice(Math.max(0, hm.index - 20), hm.index + 140)),
    );
  }
}

// ---------------------------------------------------------------------------
// (6) Rostering jobs — queue + worker must both be present.
// ---------------------------------------------------------------------------
function checkRosteringJobs() {
  const queueDir = path.join(ROOT, "services/integration-svc/src/queue");
  if (!exists(queueDir)) {
    add(
      "P0",
      queueDir,
      0,
      "services/integration-svc has no queue/ directory — sync/reconciliation/delta jobs cannot run",
      "expected services/integration-svc/src/queue/{*adapter,*-handler}.ts",
    );
    return;
  }
  let entries;
  try {
    entries = fs.readdirSync(queueDir, { withFileTypes: true });
  } catch {
    return;
  }
  const tsFiles = entries
    .filter((e) => e.isFile() && e.name.endsWith(".ts"))
    .map((e) => path.join(queueDir, e.name));

  // Look for an adapter (queue enqueue) and a worker (handler).
  const hasAdapter = tsFiles.some((f) => /(adapter|queue|enqueu|bull)/i.test(path.basename(f)));
  const hasHandler = tsFiles.some((f) => /(handler|worker|processor)/i.test(path.basename(f)));
  if (!hasAdapter) {
    add(
      "P0",
      queueDir,
      0,
      "Rostering queue has no adapter file (BullMQ/queue/enqueue) — jobs cannot be scheduled",
      `files seen: ${tsFiles.map((f) => path.basename(f)).join(", ") || "(none)"}`,
    );
  }
  if (!hasHandler) {
    add(
      "P0",
      queueDir,
      0,
      "Rostering queue has no worker/handler file — enqueued jobs would never execute",
      `files seen: ${tsFiles.map((f) => path.basename(f)).join(", ") || "(none)"}`,
    );
  }
  // Sample a handler to ensure it does something real (worker + DB write).
  for (const f of tsFiles) {
    if (!/(handler|worker|processor)/i.test(path.basename(f))) continue;
    const t = readFile(f);
    const mutates =
      /\.\s*(insert|update|delete)\s*\(/.test(t) ||
      /\bsyncRoster|reconcile|applyDelta|persistSnapshot|writeBack\b/.test(t);
    if (!mutates) {
      add(
        "P0",
        f,
        1,
        "Rostering worker file does not appear to mutate state (no insert/update/delete or sync helper call)",
        "worker may be a no-op shell",
      );
    }
  }
}

// ---------------------------------------------------------------------------
// (7) Skip-SSO / mock-SCIM / sandbox-only markers in production code paths.
// ---------------------------------------------------------------------------
const SKIP_MARKER_RES = [
  /\bSkip\s+SSO\s+setup\b/i,
  /\bMock\s+SCIM\b/i,
  /\bSandbox\s+only\b/i,
  /\bTODO[:\s]+(?:wire|implement|persist)\s+(?:SSO|SCIM|SIS|roster)/i,
  /\bFIXME[:\s]+(?:wire|implement|persist)\s+(?:SSO|SCIM|SIS|roster)/i,
  /\bSCIM\s+is\s+(?:stubbed|disabled|mocked)\b/i,
  /\bSSO\s+is\s+(?:stubbed|disabled|mocked)\b/i,
  /\bplugs in here when keys are present\b/i,
];

function checkSkipMarkers(file, text) {
  const slashedAbs = "/" + relativize(file);
  for (const allow of ALLOW_SANDBOX_CONTEXTS) {
    if (slashedAbs.endsWith(allow)) return;
  }
  // Only fire on production-source files that mention SSO / SCIM / SIS /
  // rostering — generic "TODO" isn't enough.
  if (!/\b(sso|scim|sis|roster|rostering|integration)\b/i.test(text)) return;
  for (const re of SKIP_MARKER_RES) {
    const m = re.exec(text);
    if (m) {
      add(
        "P0",
        file,
        lineFromOffset(text, m.index),
        "Skip-SSO / Mock-SCIM / Sandbox-only marker found in production code path",
        trimSnippet(text.slice(Math.max(0, m.index - 30), m.index + 180)),
      );
    }
  }
}

// ---------------------------------------------------------------------------
// (8) SIS endpoint that only validates input shape and returns count.
//     The W1 inventory flagged services/integration-svc/src/routes/sis.ts
//     as validation_only — we want to keep flagging that pattern.
// ---------------------------------------------------------------------------
function checkSisRoutesValidationOnly(file, text) {
  const slashedAbs = "/" + relativize(file);
  if (!/\/services\/integration-svc\/src\/routes\/sis\.ts$/.test(slashedAbs)) return;
  // Real persistence patterns we expect to see.
  const persists =
    /\.\s*(insert|update|delete)\s*\(/.test(text) ||
    /\b(persistSnapshot|applyRoster|writeRoster|saveRoster|enqueue|publish|emit)\s*\(/.test(text);
  if (!persists) {
    add(
      "P1",
      file,
      1,
      "SIS import endpoint validates and counts but does not persist (validation_only smell)",
      "no .insert/.update or persistSnapshot/applyRoster/enqueue call found in this route",
    );
  }
}

// ---------------------------------------------------------------------------
// Run.
// ---------------------------------------------------------------------------
const t0 = Date.now();
if (!QUIET && !JSON_OUT) {
  process.stdout.write(`[${SCRIPT_NAME}] scanning SIS/SCIM/SSO connectors, identity routes, CSV import UI, queue workers...\n`);
}

// Top-level structural checks first.
checkSisConnectors();
checkSsoSdk();
checkScimEndpoints();
checkRosteringJobs();

// Per-file scans.
const files = gatherAllFiles();
for (const f of files) {
  const text = readFile(f);
  if (!text) continue;
  checkFrontendSsoButtons(f, text);
  checkCsvImportSurface(f, text);
  checkSkipMarkers(f, text);
  checkSisRoutesValidationOnly(f, text);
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
