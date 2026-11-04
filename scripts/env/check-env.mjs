#!/usr/bin/env node
/**
 * check-env.mjs — Environment & credential validator.
 *
 * Reads docs/devops/environment-credential-matrix.json (the source of truth) and
 * verifies that the variables REQUIRED for a target environment are present and
 * shaped correctly. It NEVER prints a secret value — only the variable name and a
 * status token (FOUND / MISSING / INVALID FORMAT / OPTIONAL-ABSENT).
 *
 * Two modes:
 *
 *   default  presence + format only (unchanged legacy behavior).
 *
 *   STRICT   semantic gating on top of presence + format. Enabled by --strict,
 *            ENV_CHECK_STRICT=1, or AUTOMATICALLY when --env production.
 *            Additional FAILURES (for required, non-optional matrix entries):
 *              unsafe_default     entry status is "unsafe_default" — code ships an
 *                                 insecure fallback; provision the real value and
 *                                 update the matrix status before production.
 *              missing_status     entry status is "missing" — required but not
 *                                 provisioned anywhere per the matrix.
 *              requires_decision  entry status is "requires_decision" and the entry
 *                                 carries no `decision` field recording the call.
 *              placeholder_value  the LIVE value matches a known dev placeholder
 *                                 (dev-*, changeme, secret, aivo-internal-dev-token…).
 *              localhost_url      a url-shaped var points at localhost/127.0.0.1/
 *                                 0.0.0.0 — a local development address.
 *
 * Usage:
 *   node scripts/env/check-env.mjs --env development|staging|production
 *   node scripts/env/check-env.mjs --env staging --strict
 *   node scripts/env/check-env.mjs --inventory            # list everything, grouped
 *   node scripts/env/check-env.mjs --env production --json # machine-readable result
 *   node scripts/env/check-env.mjs --env staging --category billing,identity
 *
 * Exit code: 0 if all REQUIRED present+valid (and, in strict mode, semantically
 * clean), 1 otherwise. Optional vars never fail.
 *
 * This is a thin, dependency-free checker. Per-service fail-fast validation still
 * lives in each service (zod for Node, pydantic for Python; Fastify services
 * additionally boot-guard via @aivo/security assertServiceProductionEnv) — see
 * docs/devops/env-validation-runbook.md.
 *
 * Row semantics are SHARED with scripts/ci/secret-preflight-live.mjs (SEC-3,
 * red team 2026-11-04) so the two never disagree about what production needs:
 *   - a row's status may be a per-environment object — the effective status
 *     for --env decides (it used to be compared as a plain string, so a row
 *     {production: "optional"} counted as required and {production:
 *     "missing"} escaped the strict gate);
 *   - deprecated / documented_but_unused rows and conditional rows whose
 *     condition does not hold are not required (isRowRequired);
 *   - bundled display names expand through ROW_NAME_OVERRIDES (e.g. ID-015
 *     "Clever / ClassLink OAuth (client id + secret)" used to expand to NO
 *     variable at all and was silently never checked).
 * scripts/env/boot-contract-parity.mjs separately proves the production rows
 * agree with the services' boot contracts and the committed helm env.
 *
 *   --matrix <path>   check against another matrix file (tests).
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import {
  effectiveStatus,
  expandNames as expandMatrixNames,
  isRowRequired,
  ROW_NAME_OVERRIDES,
} from "../ci/secret-preflight-live.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MATRIX_PATH = resolve(__dirname, "../../docs/devops/environment-credential-matrix.json");

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const val = (f) => {
  const i = argv.indexOf(f);
  return i >= 0 ? argv[i + 1] : undefined;
};

const ENV = val("--env");
const MATRIX_PATH = val("--matrix") ? resolve(val("--matrix")) : DEFAULT_MATRIX_PATH;
const INVENTORY = has("--inventory");
const JSON_OUT = has("--json");
const CATEGORY_FILTER = (val("--category") || "").split(",").filter(Boolean);

const VALID_ENVS = ["development", "staging", "production"];

// Strict semantic gating: opt in via --strict / ENV_CHECK_STRICT=1; always on
// when the target environment is production.
const STRICT = has("--strict") || process.env.ENV_CHECK_STRICT === "1" || ENV === "production";

// Known development placeholder values that must never reach production.
// Mirrors DEV_PLACEHOLDER_PATTERNS in packages/security/src/http-hardening.ts
// (reimplemented here because this checker stays dependency-free plain mjs).
const DEV_PLACEHOLDER_PATTERNS = [
  /^dev([-_]|$)/i,
  /^change[-_ ]?me/i,
  /^changeit$/i,
  /^placeholder/i,
  /^example/i,
  /^test[-_]secret/i,
  /^secret$/i,
  /^password$/i,
  /^aivo-internal-dev-token$/,
  /^dev-secret/i,
  /^insecure/i,
];

// Local development addresses that must never appear in url-shaped production vars.
const LOCALHOST_RE = /(?:^|@|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/;
const URL_SHAPED = new Set(["url", "postgres", "redis", "nats"]);

// Lightweight format validators. We only assert SHAPE, never inspect meaning.
const FORMAT_CHECKS = {
  url: (v) => /^https?:\/\//.test(v) || /^postgres(ql)?:\/\//.test(v) || /^redis(s)?:\/\//.test(v) || /^nats:\/\//.test(v),
  postgres: (v) => /^postgres(ql)?:\/\//.test(v),
  redis: (v) => /^redis(s)?:\/\//.test(v),
  nats: (v) => /^nats:\/\//.test(v),
  email: (v) => /.+@.+\..+/.test(v),
  min32: (v) => v.length >= 32,
  stripe_secret: (v) => /^sk_(test|live)_/.test(v),
  stripe_pub: (v) => /^pk_(test|live)_/.test(v),
  stripe_whsec: (v) => /^whsec_/.test(v),
  anthropic: (v) => /^sk-ant-/.test(v),
  boolean: (v) => /^(true|false|1|0|yes|no|on|off)$/i.test(v),
};

// Per-variable shapes that the name heuristics would get wrong.
const NAME_FORMATS = {
  // SEC-004: an allowlisted endpoint or the explicit "no provider" decision.
  OCR_SVC_URL: (v) => v === "disabled" || /^https?:\/\//.test(v),
};

function inferFormat(name, format) {
  const f = (format || "").toLowerCase();
  if (/database_url|postgres/.test(name.toLowerCase()) || f.includes("postgres")) return "postgres";
  if (/redis_url/.test(name.toLowerCase()) || f.includes("redis")) return "redis";
  if (/nats_url/.test(name.toLowerCase()) || f.includes("nats")) return "nats";
  if (name === "STRIPE_SECRET_KEY") return "stripe_secret";
  if (name === "STRIPE_PUBLISHABLE_KEY") return "stripe_pub";
  if (name === "STRIPE_WEBHOOK_SECRET") return "stripe_whsec";
  if (name === "ANTHROPIC_API_KEY") return "anthropic";
  if (/_url$/i.test(name) || f.includes("url")) return "url";
  if (/email/.test(name.toLowerCase()) || f.includes("email")) return "email";
  if (/secret|key|token/i.test(name) && f.includes("32")) return "min32";
  if (f.includes("boolean")) return "boolean";
  return null;
}

// A matrix entry may bundle several names ("A / B / C" or "A (+ secret)");
// rows whose display name does not machine-expand use the preflight's
// explicit overrides.
function rowNames(c) {
  return ROW_NAME_OVERRIDES[c.id] || expandMatrixNames(c.name);
}

let matrix;
try {
  matrix = JSON.parse(readFileSync(MATRIX_PATH, "utf8"));
} catch (e) {
  console.error(`FATAL: cannot read matrix at ${MATRIX_PATH}: ${e.message}`);
  process.exit(2);
}

const creds = matrix.credentials.filter(
  (c) => CATEGORY_FILTER.length === 0 || CATEGORY_FILTER.includes(c.category),
);

if (INVENTORY) {
  const byCat = {};
  for (const c of creds) (byCat[c.category] ||= []).push(c);
  if (JSON_OUT) {
    console.log(JSON.stringify({ total: creds.length, byCategory: byCat }, null, 2));
  } else {
    console.log(`AIVO environment/credential inventory — ${creds.length} provisioning-relevant entries\n`);
    for (const cat of Object.keys(byCat).sort()) {
      console.log(`## ${cat} (${byCat[cat].length})`);
      for (const c of byCat[cat]) {
        const tag = c.secret ? "secret" : "config ";
        const envs = (c.requiredEnvironments || []).join(",");
        const status = typeof c.status === "string" ? c.status : JSON.stringify(c.status);
        console.log(`  [${tag}] ${c.name}  — ${envs}  (${status})`);
      }
      console.log("");
    }
    console.log("Bulk categories (not enumerated per-var):");
    for (const k of Object.keys(matrix.bulkCategories || {})) {
      console.log(`  - ${k}: ${matrix.bulkCategories[k].examples.length} example vars`);
    }
  }
  process.exit(0);
}

if (!ENV || !VALID_ENVS.includes(ENV)) {
  console.error(`Usage: check-env.mjs --env <${VALID_ENVS.join("|")}> [--category x,y] [--json]`);
  console.error(`       check-env.mjs --inventory`);
  process.exit(2);
}

const results = [];
const strictFailures = []; // { reason, id, name, category, detail }
for (const c of creds) {
  const rowStatus = effectiveStatus(c.status, ENV);
  const gated = isRowRequired(c, ENV, process.env);

  // Strict semantic gating on the MATRIX ENTRY itself: a var whose matrix row
  // says "unsafe_default" / "missing" / undecided "requires_decision" is not
  // production-ready no matter what the live shell happens to contain.
  if (STRICT && gated) {
    if (rowStatus === "unsafe_default") {
      strictFailures.push({
        reason: "unsafe_default",
        id: c.id,
        name: c.name,
        category: c.category,
        detail: "code ships an insecure fallback; provision + update matrix status",
      });
    } else if (rowStatus === "missing") {
      strictFailures.push({
        reason: "missing_status",
        id: c.id,
        name: c.name,
        category: c.category,
        detail: c.provisioningAction || "not provisioned anywhere per the matrix",
      });
    } else if (rowStatus === "requires_decision" && !c.decision) {
      strictFailures.push({
        reason: "requires_decision",
        id: c.id,
        name: c.name,
        category: c.category,
        detail: "no `decision` recorded in the matrix entry",
      });
    }
  }

  for (const name of rowNames(c)) {
    const present = typeof process.env[name] === "string" && process.env[name].length > 0;
    let status;
    if (!present) {
      status = gated ? "MISSING" : "OPTIONAL-ABSENT";
    } else {
      const fmtKey = inferFormat(name, c.format);
      const check = NAME_FORMATS[name] || (fmtKey && FORMAT_CHECKS[fmtKey]);
      const fmtOk = !check || check(process.env[name]);
      status = fmtOk ? "FOUND" : "INVALID FORMAT";

      // Strict semantic gating on the LIVE VALUE: never a dev placeholder, and
      // url-shaped vars must not point at local development addresses. Only the
      // variable NAME is ever printed — never the value.
      if (STRICT && gated) {
        const value = process.env[name];
        if (DEV_PLACEHOLDER_PATTERNS.some((p) => p.test(value))) {
          strictFailures.push({
            reason: "placeholder_value",
            id: c.id,
            name,
            category: c.category,
            detail: "live value matches a known development placeholder",
          });
        }
        if (fmtKey && URL_SHAPED.has(fmtKey) && LOCALHOST_RE.test(value)) {
          strictFailures.push({
            reason: "localhost_url",
            id: c.id,
            name,
            category: c.category,
            detail: "live value points at a local development address",
          });
        }
      }
    }
    results.push({ id: c.id, name, category: c.category, required: gated, status });
  }
}

const failures = results.filter((r) => r.required && (r.status === "MISSING" || r.status === "INVALID FORMAT"));

const STRICT_REASON_HEADERS = {
  unsafe_default: "matrix status `unsafe_default` — insecure code fallback would be live",
  missing_status: "matrix status `missing` — required but not provisioned anywhere",
  requires_decision: "matrix status `requires_decision` with no `decision` recorded",
  placeholder_value: "live value is a known development placeholder",
  localhost_url: "live url-shaped value points at a local development address",
};

if (JSON_OUT) {
  console.log(
    JSON.stringify(
      {
        env: ENV,
        strict: STRICT,
        total: results.length,
        failures: failures.length,
        strictFailures: strictFailures.length,
        results,
        strictFailureDetails: strictFailures,
      },
      null,
      2,
    ),
  );
} else {
  console.log(`Env check for "${ENV}" — ${results.length} variable checks${STRICT ? " (STRICT mode)" : ""}\n`);
  const order = { MISSING: 0, "INVALID FORMAT": 1, "OPTIONAL-ABSENT": 2, FOUND: 3 };
  for (const r of results.sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name))) {
    const flag = r.required ? "REQ" : "opt";
    console.log(`  ${r.status.padEnd(15)} [${flag}] ${r.name}  (${r.category})`);
  }
  console.log("");

  if (STRICT && strictFailures.length) {
    console.log(`STRICT failures — ${strictFailures.length} finding(s), grouped by reason:\n`);
    const byReason = {};
    for (const f of strictFailures) (byReason[f.reason] ||= []).push(f);
    for (const reason of Object.keys(STRICT_REASON_HEADERS)) {
      const group = byReason[reason];
      if (!group) continue;
      console.log(`  ## ${reason} (${group.length}) — ${STRICT_REASON_HEADERS[reason]}`);
      const nameWidth = Math.min(48, Math.max(...group.map((f) => f.name.length)) + 2);
      for (const f of group.sort((a, b) => a.name.localeCompare(b.name))) {
        console.log(`     ${f.id.padEnd(10)} ${f.name.padEnd(nameWidth)} ${f.detail}`);
      }
      console.log("");
    }
  }

  if (failures.length || strictFailures.length) {
    const parts = [];
    if (failures.length) parts.push(`${failures.length} MISSING/INVALID`);
    if (strictFailures.length) parts.push(`${strictFailures.length} strict semantic`);
    console.log(`FAIL: ${parts.join(" + ")} failure(s) for ${ENV}.`);
    console.log("No values were read or printed — provision the names above via the matrix's provisioning location.");
    if (strictFailures.length) {
      console.log("Strict findings clear only when the matrix entry is provisioned and its status/decision updated.");
    }
  } else {
    console.log(`PASS: all required variables for ${ENV} are present and well-formed${STRICT ? " and semantically production-ready" : ""}.`);
  }
}

process.exit(failures.length || strictFailures.length ? 1 : 0);
