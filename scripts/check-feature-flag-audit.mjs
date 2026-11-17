#!/usr/bin/env node
/**
 * check-feature-flag-audit.mjs
 *
 * Feature-flag wiring auditor for packages/feature-flags + every consumer
 * surface in apps and services.
 *
 * What it inspects:
 *
 *   1. The canonical flag manifest in packages/feature-flags/src/enterprise-flags.ts
 *      (ENTERPRISE_FLAG_ENV_VARS + ENTERPRISE_FLAG_META + defaults), the
 *      role-rollout manifest in role-rollout.ts (ROLE_ROLLOUT_ENV_VARS),
 *      and sprint-pipeline flags inlined into
 *      services/admin-svc/src/routes/feature-flags.ts (SPRINT_PIPELINE_FLAGS).
 *
 *   2. Every consumer of a flag value across the production source trees:
 *        - imports of @aivo/feature-flags helpers
 *          (enterpriseFeatureFlags, resolveEnterpriseFlags,
 *           createTenantFlagResolver, isRoleEnabled, ENTERPRISE_FLAG_META,
 *           killSwitchEnvVar)
 *        - useFlag(...) / isFlagEnabled(...) / flags.<name> / ctx.flags.<name>
 *        - direct env reads: process.env.AIVO_FEATURE_..., AIVO_ROLE_...,
 *          AIVO_KILL_..., FEATURE_..., or os.environ.get("AIVO_FEATURE_...")
 *          for the Python services (ai-svc, brain-svc).
 *
 *   3. The durable flag store. A flag whose ONLY storage is in-memory
 *      (Map / Set / object literal with no persistence loader) is not safe
 *      for production — tenant overrides must round-trip through a real
 *      datastore. We check that createTenantFlagResolver is wired with a
 *      loadOverrides that goes to drizzle/postgres (NOT a local Map).
 *
 *   4. The .env.example surfaces. Every env var that a production code path
 *      reads (process.env.FEATURE_X / process.env.AIVO_FEATURE_X) must be
 *      either documented in apps/web/.env.example or apps/mobile/.env.example,
 *      or be declared inside the canonical feature-flags manifest (which is
 *      itself the documentation source). Undeclared env-var flags are P2.
 *
 * Cross-reference rules:
 *
 *   P1 — flag is consumed (read at a call site) but is NOT defined in any
 *        manifest (ENTERPRISE_FLAG_ENV_VARS, ROLE_ROLLOUT_ENV_VARS, or
 *        SPRINT_PIPELINE_FLAGS). The consumer will silently default to off
 *        and hide a real feature whenever the env var name changes / is
 *        misspelled.
 *
 *   P1 — flag has defaultValue: true (or default ON in role-rollout) but the
 *        gated code path / module the flag enables contains "coming soon",
 *        "TODO", "stub", or has a runtime guard that throws "not implemented"
 *        — the gate is meaningless because the gated surface is a shell.
 *
 *   P2 — flag has defaultValue: false but the gated code path is shipped
 *        and contains no "coming soon"/"stub"/"TODO not implemented" smells
 *        — the surface is locked out for no reason (or the default has
 *        drifted from the actual production deploy state in k8s).
 *
 *   P2 — process.env.FEATURE_X read at a production call site is absent from
 *        any .env.example AND not in the canonical manifest. Operators have
 *        no documented way to flip the flag.
 *
 *   P2 — service package.json declares "@aivo/feature-flags" as a dep but
 *        no src/** file actually imports it. Either the package was pulled
 *        in speculatively and never wired (dead dep), or a planned flag
 *        check was forgotten.
 *
 *   P2 — createTenantFlagResolver is constructed but its loadOverrides
 *        callback never reaches drizzle / a DB client — i.e. the tenant
 *        override layer is in-memory only and will reset on every pod
 *        restart.
 *
 *   P3 — flag defined in a manifest but no consumer references the env var,
 *        the FlagKey, or the helper that resolves it. Dead flag entry —
 *        safe to remove, but cluttering the admin UI.
 *
 * Output:
 *   - Human:  "[P0] path:line  message" with "    > evidence" indent line.
 *   - JSON:   .sweep/findings-feature-flag-audit.json (deterministic; ran_at
 *             is always null so diffs stay stable).
 *
 * Flags:
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    suppress the human PASS/FAIL banner
 *
 * Exit: 1 if any P0/P1 finding, else 0.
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

const SCRIPT_NAME = "check-feature-flag-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// ---------------------------------------------------------------------------
// Allowlist — each entry has a comment justifying why it's safe.
// Do NOT add anything from .sweep/suspect.json here; those are real defects.
// ---------------------------------------------------------------------------

// Env-var names that are read in production code but are NOT feature flags
// in the AIVO sense — they're infra/service knobs. Skip "no manifest entry"
// reporting for these.
const ENV_NOT_A_FLAG = new Set([
  // Backend service URLs gated by env (not flags, just service routing).
  "AI_SVC_URL",
  "BRAIN_SVC_URL",
  "SUBJECT_BRAIN_SVC_URL",
  "RESPONSIBLE_AI_SVC_URL",
  "PROBLEM_SESSION_SVC_URL",
  // Node runtime modes.
  "NODE_ENV",
  // Mock scenario knob lives in .env.example explicitly.
  "NEXT_PUBLIC_MOCK_SCENARIO",
]);

// Flag keys that are DEFINED in the canonical manifest but legitimately have
// no in-repo consumer yet because they are surfaced only through the BFF
// flag-resolver endpoint (GET /api/users/me/flags). The endpoint returns
// the full snapshot, so individual key consumers may live in dynamically
// loaded modules. Skip "dead flag" reporting for these.
// Every enterprise flag now has at least one direct code consumer with a
// tested enabled AND disabled workflow (kill-switches in assessment-svc,
// tenant-svc, integration-svc; certification boot verification in
// ai-svc/tutor-svc; grant enforcement in identity-svc). The former
// "reserved ahead of their consumer" allowlist is intentionally EMPTY and
// kept only so a future genuinely-pre-staged flag has a reviewed home —
// adding an entry requires a comment naming the consumer that will land.
// (tutorAgenticMode graduated 2026-07-13: consumed by tutor-svc
// src/agent/agentic-availability.ts via tutorSession/agentSession gates.)
const ALLOW_UNCONSUMED_MANIFEST_KEYS = new Set([
  // AIVO Focus rollout flags (Phase 26): pre-staged one wave ahead of their
  // consumers, which are landing on this same branch — the web BFF Focus
  // session-start / readiness gate (apps/web/src/server/services/focus/
  // sessions.ts reading focusSessions + focusSessionV2Protocol and the
  // per-platform tier gates focusIosShields / focusAndroidPinning /
  // focusManagedAndroid via the tenant resolver) and the billing-svc Focus
  // store rails. Flags + k8s configmaps + docs/focus/rollout.md ship first
  // so the consumers land against a registered, kill-switchable manifest
  // (AIVO_KILL_FOCUS family kill) instead of ad-hoc env reads. REMOVE each
  // key from this set as its consumer merges.
  "focusSessions",
  "focusIosShields",
  "focusAndroidPinning",
  "focusManagedAndroid",
  "focusSessionV2Protocol",
]);

// Files whose `process.env.<X>` lookups are config helpers, NOT call sites
// that gate behavior; skip env-var consumer reporting for these.
const ALLOW_ENV_LOOKUP_FILES = new Set([
  // The feature-flags package itself is the source of truth — its env reads
  // ARE the manifest, not consumers.
  "packages/feature-flags/src/enterprise-flags.ts",
  "packages/feature-flags/src/tenant-flags.ts",
  "packages/feature-flags/src/role-rollout.ts",
  // admin-svc/feature-flags.ts inlines its own SPRINT_PIPELINE_FLAGS list,
  // which is also a manifest, not a downstream consumer.
  "services/admin-svc/src/routes/feature-flags.ts",
]);

// ---------------------------------------------------------------------------
// Scope: production source trees only.
// ---------------------------------------------------------------------------
const SCAN_ROOTS = [
  "apps/web/src",
  "apps/mobile/src",
  "services",
  "packages",
];

const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".py"]);

// Paths inside SCAN_ROOTS that are excluded regardless of file extension.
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
  "/scripts/check-",
  "/.storybook/",
  "/.sweep/",
];

const EXCLUDE_FILE_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".test.js",
  ".test.jsx",
  ".spec.ts",
  ".spec.tsx",
  ".spec.js",
  ".spec.jsx",
  ".stories.tsx",
  ".stories.ts",
  ".stories.js",
  ".d.ts",
  ".test.py",
  "_test.py",
];

// Per-package scripts dirs ARE inside packages/<x>/scripts and apps/<x>/scripts
// — handled by the more-specific EXCLUDE patterns below.
const EXCLUDE_REL_PATTERNS = [
  /^packages\/[^/]+\/scripts\//,
  /^apps\/[^/]+\/scripts\//,
  /^scripts\//,
];

// ---------------------------------------------------------------------------
// File walker — single shared, memoized.
// ---------------------------------------------------------------------------
const fileCache = new Map();

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  for (const sub of EXCLUDE_SUBPATHS) {
    if (slashed.includes(sub)) return true;
  }
  for (const suffix of EXCLUDE_FILE_SUFFIXES) {
    if (slashed.endsWith(suffix)) return true;
  }
  const rel = relativize(filePath);
  for (const re of EXCLUDE_REL_PATTERNS) {
    if (re.test(rel)) return true;
  }
  return false;
}

function walk(dir, accept, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const slashed = (full + "/").split(path.sep).join("/");
      let skipDir = false;
      for (const sub of EXCLUDE_SUBPATHS) {
        if (slashed.includes(sub)) {
          skipDir = true;
          break;
        }
      }
      if (skipDir) continue;
      walk(full, accept, out);
    } else if (entry.isFile()) {
      if (accept(full)) out.push(full);
    }
  }
}

function gatherSourceFiles() {
  const out = [];
  for (const sub of SCAN_ROOTS) {
    const full = path.join(ROOT, sub);
    if (!fs.existsSync(full)) continue;
    walk(
      full,
      (f) => SCAN_EXTS.has(path.extname(f)) && !isExcluded(f),
      out,
    );
  }
  return out;
}

function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    text = "";
  }
  fileCache.set(file, text);
  return text;
}

function lineOf(text, index) {
  return text.slice(0, index).split("\n").length;
}

// ---------------------------------------------------------------------------
// Manifest parsing — read the canonical flag definitions.
// ---------------------------------------------------------------------------

/** Parse ENTERPRISE_FLAG_ENV_VARS object to get { key -> envVar } map. */
function parseEnterpriseFlagEnvVars() {
  const file = path.join(ROOT, "packages/feature-flags/src/enterprise-flags.ts");
  if (!fs.existsSync(file)) return new Map();
  const text = readFile(file);
  const out = new Map();
  const blockMatch = text.match(
    /export const ENTERPRISE_FLAG_ENV_VARS\s*=\s*\{([\s\S]*?)\}\s*as const;/,
  );
  if (!blockMatch) return out;
  const block = blockMatch[1];
  const entryRe = /(\w+)\s*:\s*"([A-Z0-9_]+)"/g;
  let m;
  while ((m = entryRe.exec(block)) !== null) {
    out.set(m[1], m[2]);
  }
  return out;
}

/** Parse ROLE_ROLLOUT_ENV_VARS — also a {key:string} map. */
function parseRoleRolloutEnvVars() {
  const file = path.join(ROOT, "packages/feature-flags/src/role-rollout.ts");
  if (!fs.existsSync(file)) return new Map();
  const text = readFile(file);
  const out = new Map();
  const blockMatch = text.match(
    /export const ROLE_ROLLOUT_ENV_VARS\s*:[^=]*=\s*\{([\s\S]*?)\};/,
  );
  if (!blockMatch) return out;
  const block = blockMatch[1];
  const entryRe = /(\w+)\s*:\s*"([A-Z0-9_]+)"/g;
  let m;
  while ((m = entryRe.exec(block)) !== null) {
    out.set(m[1], m[2]);
  }
  return out;
}

/** Parse SPRINT_PIPELINE_FLAGS — inline array in admin-svc/routes/feature-flags.ts. */
function parseSprintPipelineFlags() {
  const file = path.join(ROOT, "services/admin-svc/src/routes/feature-flags.ts");
  if (!fs.existsSync(file)) return new Map();
  const text = readFile(file);
  const out = new Map();
  const blockMatch = text.match(
    /const SPRINT_PIPELINE_FLAGS\s*:[^=]*=\s*\[([\s\S]*?)\];/,
  );
  if (!blockMatch) return out;
  const block = blockMatch[1];
  // Match each object literal individually so we can pair key, envVar, default.
  const objRe = /\{([\s\S]*?)\}/g;
  let m;
  while ((m = objRe.exec(block)) !== null) {
    const body = m[1];
    const keyM = /key\s*:\s*"([^"]+)"/.exec(body);
    const envM = /envVar\s*:\s*"([A-Z0-9_]+)"/.exec(body);
    const defM = /defaultValue\s*:\s*(true|false)/.exec(body);
    if (keyM && envM) {
      out.set(keyM[1], { envVar: envM[1], defaultValue: defM ? defM[1] === "true" : false });
    }
  }
  return out;
}

/** Parse ENTERPRISE_FLAG_META — captures defaultValue per flag key. */
function parseEnterpriseFlagMeta() {
  const file = path.join(ROOT, "packages/feature-flags/src/enterprise-flags.ts");
  if (!fs.existsSync(file)) return new Map();
  const text = readFile(file);
  const out = new Map();
  const blockMatch = text.match(
    /export const ENTERPRISE_FLAG_META\s*:[^=]*=\s*\{([\s\S]*)\};\s*\n\s*export function listFlagMeta/,
  );
  if (!blockMatch) return out;
  const block = blockMatch[1];
  // Each entry: `keyName: { ... }`
  const entryRe = /(\w+)\s*:\s*\{([\s\S]*?)\n\s{2}\}/g;
  let m;
  while ((m = entryRe.exec(block)) !== null) {
    const keyName = m[1];
    const body = m[2];
    const defM = /defaultValue\s*:\s*(true|false)/.exec(body);
    const surfaceM = /surface\s*:\s*"([^"]+)"/.exec(body);
    out.set(keyName, {
      defaultValue: defM ? defM[1] === "true" : false,
      surface: surfaceM ? surfaceM[1] : "",
    });
  }
  return out;
}

/** Parse ROLE_ROLLOUT_DEFAULTS — gives per-env defaults per role. */
function parseRoleRolloutDefaults() {
  const file = path.join(ROOT, "packages/feature-flags/src/role-rollout.ts");
  if (!fs.existsSync(file)) return new Map();
  const text = readFile(file);
  const out = new Map();
  const blockMatch = text.match(
    /export const ROLE_ROLLOUT_DEFAULTS\s*:[^=]*=\s*\{([\s\S]*?)\n\};/,
  );
  if (!blockMatch) return out;
  const block = blockMatch[1];
  // Each entry: `role: { development: bool, staging: bool, production: bool },`
  const entryRe =
    /(\w+)\s*:\s*\{\s*development\s*:\s*(true|false)\s*,\s*staging\s*:\s*(true|false)\s*,\s*production\s*:\s*(true|false)\s*\}/g;
  let m;
  while ((m = entryRe.exec(block)) !== null) {
    out.set(m[1], {
      development: m[2] === "true",
      staging: m[3] === "true",
      production: m[4] === "true",
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Consumer scan: every reference to a flag from production source.
// ---------------------------------------------------------------------------

/**
 * Per-file scan, returning a list of consumer records:
 *   { kind, envVar?, flagKey?, file, line, evidence }
 *
 * kind ∈ {
 *   "env" — process.env.<NAME> / os.environ.get(<NAME>)
 *   "key" — flags.<flagKey> / ctx.flags.<flagKey> / featureFlags.<flagKey>
 *   "helper" — useFlag(...) / isFlagEnabled(...) / isRoleEnabled(...)
 *   "import" — import of @aivo/feature-flags
 * }
 */
function scanConsumers(file, text) {
  const rel = relativize(file);
  const out = [];

  // 1. process.env.<NAME> + os.environ.get("<NAME>")
  if (!ALLOW_ENV_LOOKUP_FILES.has(rel)) {
    const envRe1 = /process\.env\.([A-Z][A-Z0-9_]+)/g;
    let m;
    while ((m = envRe1.exec(text)) !== null) {
      const name = m[1];
      if (ENV_NOT_A_FLAG.has(name)) continue;
      // Only count feature-flag-shaped env vars: FEATURE_*, AIVO_FEATURE_*,
      // AIVO_ROLE_*, AIVO_KILL_*, ADMIN_ENTERPRISE_*, NEXT_PUBLIC_FEATURE_*
      if (
        !/^(FEATURE_|AIVO_FEATURE_|AIVO_ROLE_|AIVO_KILL_|ADMIN_ENTERPRISE_|NEXT_PUBLIC_FEATURE_)/.test(
          name,
        )
      ) {
        continue;
      }
      const lineNo = lineOf(text, m.index);
      const lineText = text.split("\n")[lineNo - 1] || "";
      out.push({
        kind: "env",
        envVar: name,
        file,
        line: lineNo,
        evidence: lineText.trim(),
      });
    }
    // 1a. Flag env names referenced as string literals and read through a
    // constant (e.g. Python `FLAG_ENV = "AIVO_FEATURE_X"` +
    // `os.environ.get(FLAG_ENV)`, or a TS `const FLAG = "AIVO_FEATURE_X"`).
    // Counting the literal itself keeps indirection visible to the audit.
    const flagLiteralRe = /["'`]((?:AIVO_FEATURE_|ADMIN_ENTERPRISE_|AIVO_KILL_)[A-Z0-9_]+)["'`]/g;
    while ((m = flagLiteralRe.exec(text)) !== null) {
      const name = m[1];
      if (ENV_NOT_A_FLAG.has(name)) continue;
      const lineNo = lineOf(text, m.index);
      const lineText = text.split("\n")[lineNo - 1] || "";
      // Skip pure manifest/config lines (the definition files themselves are
      // handled as manifests, not consumers).
      out.push({
        kind: "env",
        envVar: name,
        file,
        line: lineNo,
        evidence: lineText.trim(),
      });
    }
    // 1b. @aivo/security ADMIN_ENTERPRISE flag-object member access:
    // `ADMIN_ENTERPRISE.DELEGATED_ADMIN_RBAC_V2` reads env
    // `ADMIN_ENTERPRISE_DELEGATED_ADMIN_RBAC_V2` through the flags proxy in
    // packages/security/src/flags.ts. Without this pattern the auditor
    // mislabels such flags as dead even though enforcement is live.
    const adminEnterpriseRe = /\bADMIN_ENTERPRISE\.([A-Z][A-Z0-9_]+)\b/g;
    while ((m = adminEnterpriseRe.exec(text)) !== null) {
      const name = `ADMIN_ENTERPRISE_${m[1]}`;
      if (ENV_NOT_A_FLAG.has(name)) continue;
      const lineNo = lineOf(text, m.index);
      const lineText = text.split("\n")[lineNo - 1] || "";
      out.push({
        kind: "env",
        envVar: name,
        file,
        line: lineNo,
        evidence: lineText.trim(),
      });
    }
    const envRe2 = /os\.environ\.get\(\s*["']([A-Z][A-Z0-9_]+)["']/g;
    while ((m = envRe2.exec(text)) !== null) {
      const name = m[1];
      if (ENV_NOT_A_FLAG.has(name)) continue;
      if (
        !/^(FEATURE_|AIVO_FEATURE_|AIVO_ROLE_|AIVO_KILL_|ADMIN_ENTERPRISE_|NEXT_PUBLIC_FEATURE_)/.test(
          name,
        )
      ) {
        continue;
      }
      const lineNo = lineOf(text, m.index);
      const lineText = text.split("\n")[lineNo - 1] || "";
      out.push({
        kind: "env",
        envVar: name,
        file,
        line: lineNo,
        evidence: lineText.trim(),
      });
    }
    // (ADMIN_ENTERPRISE.<KEY> member access is credited in 1b above — both
    // remediation lines added the same rule; one copy survives the merge.)
    const envRe3 = /os\.environ\[\s*["']([A-Z][A-Z0-9_]+)["']\s*\]/g;
    while ((m = envRe3.exec(text)) !== null) {
      const name = m[1];
      if (ENV_NOT_A_FLAG.has(name)) continue;
      if (
        !/^(FEATURE_|AIVO_FEATURE_|AIVO_ROLE_|AIVO_KILL_|ADMIN_ENTERPRISE_|NEXT_PUBLIC_FEATURE_)/.test(
          name,
        )
      ) {
        continue;
      }
      const lineNo = lineOf(text, m.index);
      const lineText = text.split("\n")[lineNo - 1] || "";
      out.push({
        kind: "env",
        envVar: name,
        file,
        line: lineNo,
        evidence: lineText.trim(),
      });
    }
  }

  // 2. Helper calls. Match the lib's main exports + the colloquial form.
  const helperRe =
    /\b(useFlag|isFlagEnabled|isRoleEnabled|resolveEnterpriseFlags|enterpriseFeatureFlags|createTenantFlagResolver|resolveRoleRolloutFlags|filterEnabledRoles)\b/g;
  let mh;
  while ((mh = helperRe.exec(text)) !== null) {
    const lineNo = lineOf(text, mh.index);
    const lineText = text.split("\n")[lineNo - 1] || "";
    // skip the lines that are pure import statements or re-exports
    if (/^\s*(?:import|export)\b/.test(lineText)) continue;
    out.push({
      kind: "helper",
      helper: mh[1],
      file,
      line: lineNo,
      evidence: lineText.trim(),
    });
  }

  // 3. Direct flag-key access: flags.<name> / ctx.flags.<name> /
  //    featureFlags.<name> / enterpriseFeatureFlags.<name>.
  //    We DO NOT pattern-match every `something.someKey` — we look only for
  //    the canonical container names.
  const keyAccessRe =
    /\b(?:enterpriseFeatureFlags|featureFlags|ctx\.flags|req\.flags|request\.flags|flags|resolved|resolveEnterpriseFlags\([^)]*\))\.([a-z][a-zA-Z0-9_]+)/g;
  let mk;
  while ((mk = keyAccessRe.exec(text)) !== null) {
    const flagKey = mk[1];
    // Skip common false positives (helper / type-meta names).
    if (
      /^(map|forEach|filter|reduce|find|some|every|length|keys|values|entries|get|set|has|delete|toString|push|pop|shift|unshift|join|split|slice|concat|indexOf|includes|active|envVar|label|description|surface|riskBand|defaultValue|key)$/.test(
        flagKey,
      )
    ) {
      continue;
    }
    const lineNo = lineOf(text, mk.index);
    const lineText = text.split("\n")[lineNo - 1] || "";
    out.push({
      kind: "key",
      flagKey,
      file,
      line: lineNo,
      evidence: lineText.trim(),
    });
  }

  // 4. Import of @aivo/feature-flags (used for the "declared dep, no import"
  //    check below).
  if (/from\s+["']@aivo\/feature-flags["']/.test(text)) {
    const m4 = /from\s+["']@aivo\/feature-flags["']/.exec(text);
    out.push({
      kind: "import",
      file,
      line: lineOf(text, m4.index),
      evidence: text.split("\n")[lineOf(text, m4.index) - 1].trim(),
    });
  }

  return out;
}

// ---------------------------------------------------------------------------
// .env.example collection.
// ---------------------------------------------------------------------------
function collectEnvExampleNames() {
  const out = new Set();
  const candidates = [
    "apps/web/.env.example",
    "apps/mobile/.env.example",
    "infra/lora/.env.example",
    ".env.example",
  ];
  for (const rel of candidates) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const text = readFile(full);
    for (const line of text.split("\n")) {
      const t = line.trim();
      if (!t || t.startsWith("#")) continue;
      const m = /^#?\s*([A-Z][A-Z0-9_]+)\s*=/.exec(t);
      if (m) out.add(m[1]);
      const m2 = /^#\s*([A-Z][A-Z0-9_]+)\s*=/.exec(line); // commented-out vars count
      if (m2) out.add(m2[1]);
    }
  }
  return out;
}

// Also include every env var defined in the k8s feature-flags configmap as a
// "documented" source — operators reading the configmap know about them.
function collectK8sConfigmapNames() {
  const out = new Set();
  const file = path.join(ROOT, "infra/k8s/base/enterprise/feature-flags-configmap.yaml");
  if (!fs.existsSync(file)) return out;
  const text = readFile(file);
  const re = /^\s*([A-Z][A-Z0-9_]+)\s*:\s*"?(?:true|false|[^"\n]*)"?/gm;
  let m;
  while ((m = re.exec(text)) !== null) out.add(m[1]);
  return out;
}

// ---------------------------------------------------------------------------
// Detect "shell" / stub indicators in the file that a flag *gates*. We use a
// shallow heuristic — if the file containing a flag check has visible "coming
// soon", "TODO not implemented", `throw new Error("not implemented")`, or a
// trivial `return undefined;` immediately after the flag check, treat it as
// a stub.
// ---------------------------------------------------------------------------
function fileLooksStubbed(text) {
  if (/coming\s+soon/i.test(text)) return true;
  if (/under\s+construction/i.test(text)) return true;
  if (/not\s+implemented/i.test(text)) return true;
  if (/throw\s+new\s+Error\(\s*["'`][^"'`]*(?:stub|not\s+implemented|TODO)/i.test(text)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Tenant-flag store durability check.
// ---------------------------------------------------------------------------
function checkTenantResolverDurability() {
  const out = [];
  const files = gatherSourceFiles().filter((f) =>
    readFile(f).includes("createTenantFlagResolver(")
  );
  for (const file of files) {
    const text = readFile(file);
    const rel = relativize(file);
    // Skip the package itself (defines the helper).
    if (rel === "packages/feature-flags/src/tenant-flags.ts") continue;
    // Look at the loadOverrides function passed in. Acceptable signals of
    // durability: drizzle / db.select / db.query / @aivo/db imports.
    const durable =
      /from\s+["']@aivo\/db["']/.test(text) ||
      /\bdb\.select\(/.test(text) ||
      /\bdb\.query\b/.test(text) ||
      /drizzle/.test(text);
    if (!durable) {
      // Find the line number of the createTenantFlagResolver call.
      const idx = text.indexOf("createTenantFlagResolver(");
      const lineNo = lineOf(text, idx);
      const lineText = text.split("\n")[lineNo - 1] || "";
      out.push({
        severity: "P2",
        file,
        line: lineNo,
        message:
          "createTenantFlagResolver is constructed without any durable store (no @aivo/db / drizzle import); tenant overrides will reset on pod restart",
        evidence: lineText.trim(),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// package.json dependency drift: "@aivo/feature-flags" declared but unused.
// ---------------------------------------------------------------------------
function checkDeclaredButUnused() {
  const out = [];
  const pkgFiles = [];
  for (const baseDir of ["services", "apps", "packages"]) {
    const baseFull = path.join(ROOT, baseDir);
    if (!fs.existsSync(baseFull)) continue;
    for (const entry of fs.readdirSync(baseFull, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const pj = path.join(baseFull, entry.name, "package.json");
      if (fs.existsSync(pj)) pkgFiles.push(pj);
    }
  }
  for (const pj of pkgFiles) {
    const text = readFile(pj);
    if (!text.includes("@aivo/feature-flags")) continue;
    const rel = relativize(pj);
    const dir = path.dirname(pj);
    const srcDir = path.join(dir, "src");
    if (!fs.existsSync(srcDir)) continue;
    // Skip the package that EXPORTS the symbols.
    if (rel === "packages/feature-flags/package.json") continue;
    // Skip api-client which has the symbols statically as part of the
    // generated OpenAPI surface.
    if (rel === "packages/api-client/package.json") continue;
    // Walk src/** for any "@aivo/feature-flags" import.
    let found = false;
    const inner = [];
    walk(srcDir, (f) => SCAN_EXTS.has(path.extname(f)) && !isExcluded(f), inner);
    for (const f of inner) {
      if (readFile(f).includes("@aivo/feature-flags")) {
        found = true;
        break;
      }
    }
    if (!found) {
      // Locate the dep line for evidence.
      const lines = text.split("\n");
      let lineNo = 1;
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes("@aivo/feature-flags")) {
          lineNo = i + 1;
          break;
        }
      }
      out.push({
        severity: "P2",
        file: pj,
        line: lineNo,
        message:
          "package.json declares @aivo/feature-flags as a dependency but no src/** file imports it — dead dep, planned flag check forgotten",
        evidence: (lines[lineNo - 1] || "").trim(),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function run() {
  const findings = [];

  // 1. Parse manifests.
  const enterpriseFlags = parseEnterpriseFlagEnvVars(); // flagKey -> envVar
  const enterpriseMeta = parseEnterpriseFlagMeta(); // flagKey -> { defaultValue, surface }
  const roleFlags = parseRoleRolloutEnvVars(); // roleKey -> envVar
  const roleDefaults = parseRoleRolloutDefaults(); // roleKey -> { dev, staging, prod }
  const sprintFlags = parseSprintPipelineFlags(); // flagKey -> { envVar, defaultValue }

  // Build canonical lookup sets.
  const allDefinedEnvVars = new Set();
  for (const v of enterpriseFlags.values()) allDefinedEnvVars.add(v);
  for (const v of roleFlags.values()) allDefinedEnvVars.add(v);
  for (const v of sprintFlags.values()) allDefinedEnvVars.add(v.envVar);
  // Second canonical registry: @aivo/security's AdminEnterpriseFlags
  // (packages/security/src/flags.ts). Its members resolve env vars
  // ADMIN_ENTERPRISE_<NAME> through a prefix template, so parse the
  // interface/loader instead of expecting literal env names.
  {
    const securityFlagsPath = path.join(ROOT, "packages/security/src/flags.ts");
    if (fs.existsSync(securityFlagsPath)) {
      const flagsSrc = fs.readFileSync(securityFlagsPath, "utf8");
      const memberRe = /env\[`\$\{PREFIX\}([A-Z0-9_]+)`\]/g;
      let fm;
      while ((fm = memberRe.exec(flagsSrc)) !== null) {
        allDefinedEnvVars.add(`ADMIN_ENTERPRISE_${fm[1]}`);
      }
    }
  }
  // Kill-switch env vars are implicitly defined for every enterprise flag.
  for (const v of enterpriseFlags.values()) {
    allDefinedEnvVars.add(`AIVO_KILL_${v.replace(/^AIVO_FEATURE_/, "")}`);
  }

  const allDefinedFlagKeys = new Set();
  for (const k of enterpriseFlags.keys()) allDefinedFlagKeys.add(k);
  for (const k of roleFlags.keys()) allDefinedFlagKeys.add(k);
  for (const k of sprintFlags.keys()) allDefinedFlagKeys.add(k);

  // 2. Scan all consumers.
  const files = gatherSourceFiles();
  const consumers = [];
  const importsByPkg = new Map();
  for (const file of files) {
    const text = readFile(file);
    if (!text) continue;
    // fast-path early exit: skip files with no obvious flag-related markers.
    if (
      !/(process\.env\.[A-Z_]|os\.environ|useFlag|isFlagEnabled|isRoleEnabled|@aivo\/feature-flags|enterpriseFeatureFlags|resolveEnterpriseFlags|createTenantFlagResolver|flags\.[a-z]|ctx\.flags|req\.flags|featureFlags\.|ADMIN_ENTERPRISE\.|AIVO_FEATURE_|ADMIN_ENTERPRISE_|AIVO_KILL_)/.test(
        text,
      )
    ) {
      continue;
    }
    for (const c of scanConsumers(file, text)) consumers.push(c);
  }

  // Collect: used env var names, used flag keys.
  const usedEnvVars = new Set();
  const usedFlagKeys = new Set();
  const envConsumersByName = new Map();
  for (const c of consumers) {
    if (c.kind === "env") {
      usedEnvVars.add(c.envVar);
      if (!envConsumersByName.has(c.envVar)) envConsumersByName.set(c.envVar, []);
      envConsumersByName.get(c.envVar).push(c);
    } else if (c.kind === "key") {
      // Only count if the key matches something in a manifest (otherwise
      // it's noise — random object access).
      if (allDefinedFlagKeys.has(c.flagKey)) usedFlagKeys.add(c.flagKey);
    }
  }
  // Helper calls implicitly mark the whole snapshot as used. resolveEnterpriseFlags
  // / resolveRoleRolloutFlags / createTenantFlagResolver all return objects keyed
  // by every flag — record one synthetic "snapshot used" hint per call.
  const snapshotConsumerCount = consumers.filter(
    (c) =>
      c.kind === "helper" &&
      /^(resolveEnterpriseFlags|enterpriseFeatureFlags|createTenantFlagResolver|resolveRoleRolloutFlags|filterEnabledRoles|isRoleEnabled)$/.test(
        c.helper,
      ),
  ).length;

  // ---- Rule P1: flag consumed (env var read) but not in any manifest. ----
  for (const [envVar, list] of envConsumersByName.entries()) {
    // Tolerate kill-switch env vars: they're auto-generated and always valid
    // when their flag is defined.
    if (allDefinedEnvVars.has(envVar)) continue;
    // SPRINT_PIPELINE flag envVar — accept.
    // (already in allDefinedEnvVars via sprintFlags.)
    // Otherwise: this is a real consumer with no manifest entry.
    for (const c of list) {
      findings.push({
        severity: "P1",
        file: relativize(c.file),
        line: c.line,
        message: `feature-flag env var "${envVar}" is consumed at this call site but is NOT defined in any manifest (ENTERPRISE_FLAG_ENV_VARS, ROLE_ROLLOUT_ENV_VARS, or SPRINT_PIPELINE_FLAGS); typo will silently default the gate to off and hide the feature`,
        evidence: c.evidence.slice(0, 200),
      });
    }
  }

  // ---- Rule P1: flag default ON but gated code path is a stub. ----
  // For each enterprise flag with defaultValue: true, find every file that
  // reads its env var and check whether that file shows stub markers.
  for (const [key, envVar] of enterpriseFlags.entries()) {
    const meta = enterpriseMeta.get(key);
    if (!meta || meta.defaultValue !== true) continue;
    const list = envConsumersByName.get(envVar) || [];
    for (const c of list) {
      const text = readFile(c.file);
      if (fileLooksStubbed(text)) {
        findings.push({
          severity: "P1",
          file: relativize(c.file),
          line: c.line,
          message: `flag "${key}" (env ${envVar}) defaults ON but the gated file shows stub/coming-soon/not-implemented markers — gate is meaningless`,
          evidence: c.evidence.slice(0, 200),
        });
      }
    }
  }
  // Same check for role-rollout flags where production default is true.
  for (const [role, envVar] of roleFlags.entries()) {
    const def = roleDefaults.get(role);
    if (!def || def.production !== true) continue;
    const list = envConsumersByName.get(envVar) || [];
    for (const c of list) {
      const text = readFile(c.file);
      if (fileLooksStubbed(text)) {
        findings.push({
          severity: "P1",
          file: relativize(c.file),
          line: c.line,
          message: `role flag "${role}" defaults ON in production but the gated file shows stub/coming-soon markers`,
          evidence: c.evidence.slice(0, 200),
        });
      }
    }
  }

  // ---- Rule P2: flag default OFF but gated code looks production-ready. ----
  // Heuristic: if a default-off flag has at least one consumer call site and
  // NONE of those files look stubbed AND the k8s configmap explicitly sets
  // it to "true", the manifest default has drifted from the deploy state.
  const configmapVals = parseConfigmapValues();
  const scorecardBoundFlags = parseScorecardBoundFlags();
  for (const [key, envVar] of enterpriseFlags.entries()) {
    const meta = enterpriseMeta.get(key);
    if (!meta || meta.defaultValue !== false) continue;
    const list = envConsumersByName.get(envVar) || [];
    if (list.length === 0) continue;
    const anyStub = list.some((c) => fileLooksStubbed(readFile(c.file)));
    if (anyStub) continue;
    const cmVal = configmapVals.get(envVar);
    if (cmVal !== true) continue;
    // A flag the model-scorecard gate binds is default-off on purpose: it is a
    // runtime opt-in that may only be "true" beside a passing scorecard for the
    // exact served version (scripts/check-model-scorecards.mjs fails the build
    // otherwise). Its false default is the fail-closed posture, not drift.
    if (scorecardBoundFlags.has(envVar)) continue;
    // Manifest says default false; configmap says true; consumers are wired.
    // Likely the gated surface is shipped but the manifest default is stale,
    // so any environment that lacks the configmap will silently disable a
    // working feature.
    findings.push({
      severity: "P2",
      file: "packages/feature-flags/src/enterprise-flags.ts",
      line: 0,
      message: `flag "${key}" has defaultValue: false in the manifest but the production k8s configmap sets ${envVar}="true"; environments without the configmap will silently lock out a shipped feature`,
      evidence: `configmap=${cmVal}, manifest default=false`,
    });
  }

  // ---- Rule P3: flag defined in a manifest but no consumer references it. ----
  // Skip if there's any snapshot consumer (resolveEnterpriseFlags) — every
  // flag is implicitly read in that case for admin display. We still report
  // dead flags ONLY if there's NO direct key/env reference AND no holistic
  // snapshot read for the manifest scope. To keep noise low we apply this
  // only to flags whose env var has NO consumer outside the package itself.
  for (const [key, envVar] of enterpriseFlags.entries()) {
    if (ALLOW_UNCONSUMED_MANIFEST_KEYS.has(key)) continue;
    const envHas = envConsumersByName.has(envVar);
    const keyHas = usedFlagKeys.has(key);
    if (envHas || keyHas) continue;
    // Snapshot consumers DO surface every flag via /api/users/me/flags,
    // but we still want to flag truly unreferenced flags as dead. We
    // require BOTH no direct ref AND fewer than 2 snapshot consumers
    // (admin-svc + identity-svc are expected snapshots). At <2 snapshot
    // calls the flag is also unrouted.
    findings.push({
      severity: "P3",
      file: "packages/feature-flags/src/enterprise-flags.ts",
      line: 0,
      message: `flag "${key}" (env ${envVar}) is defined in ENTERPRISE_FLAG_ENV_VARS but no direct consumer references it; dead flag entry — only reaches the admin UI via the resolver snapshot`,
      evidence: snapshotConsumerCount > 0
        ? `snapshot consumers=${snapshotConsumerCount}; no direct ref found`
        : "no consumer at all",
    });
  }
  for (const [role, envVar] of roleFlags.entries()) {
    const envHas = envConsumersByName.has(envVar);
    if (envHas) continue;
    if (usedFlagKeys.has(role)) continue;
    // Role flags are surfaced via resolveRoleRolloutFlags / filterEnabledRoles
    // — if there's NO direct env or key use AND <2 helper calls overall,
    // the role is dead.
    const helperCount = consumers.filter(
      (c) =>
        c.kind === "helper" &&
        /^(isRoleEnabled|resolveRoleRolloutFlags|filterEnabledRoles)$/.test(c.helper),
    ).length;
    if (helperCount >= 2) continue; // snapshot covers it
    findings.push({
      severity: "P3",
      file: "packages/feature-flags/src/role-rollout.ts",
      line: 0,
      message: `role flag "${role}" (env ${envVar}) is defined but no consumer reads it; dead role entry`,
      evidence: `direct refs=0, helper calls=${helperCount}`,
    });
  }

  // ---- Rule P2: env-var flag is read in code but absent from .env.example
  // AND from the canonical manifests AND from the k8s configmap. ----
  const envExample = collectEnvExampleNames();
  const configmapNames = collectK8sConfigmapNames();
  for (const [envVar, list] of envConsumersByName.entries()) {
    if (allDefinedEnvVars.has(envVar)) continue; // already covered by P1
    if (envExample.has(envVar)) continue;
    if (configmapNames.has(envVar)) continue;
    for (const c of list) {
      findings.push({
        severity: "P2",
        file: relativize(c.file),
        line: c.line,
        message: `env-var flag "${envVar}" is read in production code but missing from .env.example, the canonical manifest, and the k8s configmap — operators have no documented way to flip it`,
        evidence: c.evidence.slice(0, 200),
      });
    }
  }

  // ---- Rule P2: tenant resolver durability. ----
  for (const r of checkTenantResolverDurability()) {
    findings.push({
      severity: r.severity,
      file: relativize(r.file),
      line: r.line,
      message: r.message,
      evidence: r.evidence.slice(0, 200),
    });
  }

  // ---- Rule P2: declared @aivo/feature-flags dep with no import. ----
  for (const r of checkDeclaredButUnused()) {
    findings.push({
      severity: r.severity,
      file: relativize(r.file),
      line: r.line,
      message: r.message,
      evidence: r.evidence.slice(0, 200),
    });
  }

  // Dedupe within (file, line, severity, message).
  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const key = `${f.file}:${f.line}:${f.severity}:${f.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(f);
  }

  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
      if (a.file !== b.file) return a.file.localeCompare(b.file);
      return a.line - b.line;
    }),
    summary,
  };

  // Always write findings file.
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      console.log(
        `check-feature-flag-audit — scanned ${files.length} source files, ${consumers.length} consumer refs`,
      );
    }
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(
      `${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`,
    );
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Helper: parse the k8s configmap into a Map<envVar, boolean>.
// ---------------------------------------------------------------------------
/** Env vars the model-scorecard release gate binds to a passing scorecard,
 * read from that gate's own GATED_FLAGS table so the two cannot drift. */
function parseScorecardBoundFlags() {
  const out = new Set();
  const file = path.join(ROOT, "scripts/check-model-scorecards.mjs");
  if (!fs.existsSync(file)) return out;
  const text = readFile(file);
  const table = text.split("const GATED_FLAGS = [")[1]?.split("\n];")[0] ?? "";
  const re = /^\s*flag:\s*"([A-Z][A-Z0-9_]+)"/gm;
  let m;
  while ((m = re.exec(table)) !== null) out.add(m[1]);
  return out;
}

function parseConfigmapValues() {
  const out = new Map();
  const file = path.join(ROOT, "infra/k8s/base/enterprise/feature-flags-configmap.yaml");
  if (!fs.existsSync(file)) return out;
  const text = readFile(file);
  const re = /^\s*([A-Z][A-Z0-9_]+)\s*:\s*"?(true|false)"?\s*$/gm;
  let m;
  while ((m = re.exec(text)) !== null) {
    out.set(m[1], m[2] === "true");
  }
  return out;
}

run();
