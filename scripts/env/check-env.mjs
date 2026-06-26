#!/usr/bin/env node
/**
 * check-env.mjs — Environment & credential validator (presence + format only).
 *
 * Reads docs/devops/environment-credential-matrix.json (the source of truth) and
 * verifies that the variables REQUIRED for a target environment are present and
 * shaped correctly. It NEVER prints a secret value — only the variable name and a
 * status token (FOUND / MISSING / INVALID FORMAT / OPTIONAL-ABSENT).
 *
 * Usage:
 *   node scripts/env/check-env.mjs --env development|staging|production
 *   node scripts/env/check-env.mjs --inventory            # list everything, grouped
 *   node scripts/env/check-env.mjs --env production --json # machine-readable result
 *   node scripts/env/check-env.mjs --env staging --category billing,identity
 *
 * Exit code: 0 if all REQUIRED present+valid, 1 otherwise. Optional vars never fail.
 *
 * This is a thin, dependency-free checker. Per-service fail-fast validation still
 * lives in each service (zod for Node, pydantic for Python) — see
 * docs/devops/env-validation-runbook.md.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MATRIX_PATH = resolve(__dirname, "../../docs/devops/environment-credential-matrix.json");

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const val = (f) => {
  const i = argv.indexOf(f);
  return i >= 0 ? argv[i + 1] : undefined;
};

const ENV = val("--env");
const INVENTORY = has("--inventory");
const JSON_OUT = has("--json");
const CATEGORY_FILTER = (val("--category") || "").split(",").filter(Boolean);

const VALID_ENVS = ["development", "staging", "production"];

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

// A matrix entry may bundle several names ("A / B / C" or "A (+ secret)").
function expandNames(name) {
  return name
    .replace(/\(.*?\)/g, " ")
    .split(/[\/,]| and /i)
    .map((s) => s.trim())
    .filter((s) => /^[A-Z][A-Z0-9_]*$/.test(s));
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
        console.log(`  [${tag}] ${c.name}  — ${envs}  (${c.status})`);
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
for (const c of creds) {
  const required = (c.requiredEnvironments || []).includes(ENV);
  const optional = c.status === "optional";
  for (const name of expandNames(c.name)) {
    const present = typeof process.env[name] === "string" && process.env[name].length > 0;
    let status;
    if (!present) {
      status = required && !optional ? "MISSING" : "OPTIONAL-ABSENT";
    } else {
      const fmtKey = inferFormat(name, c.format);
      const fmtOk = !fmtKey || !FORMAT_CHECKS[fmtKey] || FORMAT_CHECKS[fmtKey](process.env[name]);
      status = fmtOk ? "FOUND" : "INVALID FORMAT";
    }
    results.push({ id: c.id, name, category: c.category, required: required && !optional, status });
  }
}

const failures = results.filter((r) => r.required && (r.status === "MISSING" || r.status === "INVALID FORMAT"));

if (JSON_OUT) {
  console.log(JSON.stringify({ env: ENV, total: results.length, failures: failures.length, results }, null, 2));
} else {
  console.log(`Env check for "${ENV}" — ${results.length} variable checks\n`);
  const order = { MISSING: 0, "INVALID FORMAT": 1, "OPTIONAL-ABSENT": 2, FOUND: 3 };
  for (const r of results.sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name))) {
    const flag = r.required ? "REQ" : "opt";
    console.log(`  ${r.status.padEnd(15)} [${flag}] ${r.name}  (${r.category})`);
  }
  console.log("");
  if (failures.length) {
    console.log(`FAIL: ${failures.length} required variable(s) MISSING or INVALID for ${ENV}.`);
    console.log("No values were read or printed — provision the names above via the matrix's provisioning location.");
  } else {
    console.log(`PASS: all required variables for ${ENV} are present and well-formed.`);
  }
}

process.exit(failures.length ? 1 : 0);
