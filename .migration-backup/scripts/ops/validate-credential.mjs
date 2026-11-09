#!/usr/bin/env node
/**
 * validate-credential.mjs — live-validate credential rows and flip the matrix
 * status HONESTLY.
 *
 * Runs the SAME live probes as scripts/ci/secret-preflight-live.mjs against a
 * target environment and, ONLY on success, updates the row in
 * docs/devops/environment-credential-matrix.json:
 *
 *   * appends a validation evidence record
 *       { validatedAt, environment, method }
 *     to the row's `validations` array (schema:
 *     docs/devops/environment-credential-matrix.schema.json), and
 *   * sets the row's status to "present" — per environment: a row validated
 *     in staging but not production becomes the per-env object
 *     { staging: "present", default: "<previous>" }; once every environment
 *     in requiredEnvironments has a successful validation the status
 *     collapses back to the plain string "present".
 *
 * A row is NEVER flipped on a failed, skipped, or WEAK (TCP-reachability
 * fallback) probe. Rows without a live probe (locally-generated secrets,
 * non-secret config) flip on presence + semantic shape only, and the method
 * records that explicitly. No secret value is ever printed.
 *
 * The credentials must be in the process environment (source them the same
 * way the preflight workflow maps them, or run from a shell with the env's
 * values exported — e.g. via `vault kv get` into env vars, never files).
 *
 * Usage:
 *   node scripts/ops/validate-credential.mjs --env <staging|production|development>
 *        (--id ROW-ID[,ROW-ID…] | --all) [--matrix <path>] [--dry-run] [--help]
 *
 * Exit code: 0 if every targeted row validated (and the matrix was updated),
 * 1 if any targeted row failed validation (matrix untouched for that row).
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_MATRIX,
  VALID_ENVS,
  planChecks,
  shapeIssue,
  buildProbeRegistry,
} from "../ci/secret-preflight-live.mjs";

function parseArgs(argv) {
  const args = { env: null, ids: null, all: false, matrix: DEFAULT_MATRIX, dryRun: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    switch (argv[i]) {
      case "--env":
        args.env = argv[++i];
        break;
      case "--id":
        args.ids = String(argv[++i] || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        break;
      case "--all":
        args.all = true;
        break;
      case "--matrix":
        args.matrix = argv[++i];
        break;
      case "--dry-run":
        args.dryRun = true;
        break;
      case "--help":
      case "-h":
        args.help = true;
        break;
      default:
        throw new Error(`unknown argument: ${argv[i]}`);
    }
  }
  return args;
}

const HELP = `validate-credential.mjs — live-validate rows, flip matrix status honestly (values never printed)

Usage:
  node scripts/ops/validate-credential.mjs --env <staging|production|development> --id DB-001[,CACHE-001…]
  node scripts/ops/validate-credential.mjs --env production --all
Options:
  --matrix <path>  matrix file (default docs/devops/environment-credential-matrix.json)
  --dry-run        report what would change, write nothing
  --help           this text`;

/** Flip a row's status for one environment. String-or-object semantics match
 * effectiveStatus() in secret-preflight-live.mjs. Exported shape documented in
 * the matrix schema. */
export function flipStatus(row, env) {
  const prev = row.status;
  if (typeof prev === "string") {
    if (prev === "present") return;
    row.status = { [env]: "present", default: prev };
  } else if (prev && typeof prev === "object") {
    row.status = { ...prev, [env]: "present" };
  } else {
    row.status = { [env]: "present" };
  }
  // Collapse: every required environment validated -> plain "present".
  const required = row.requiredEnvironments || [];
  const st = row.status;
  if (required.length > 0 && required.every((e) => st[e] === "present")) {
    row.status = "present";
  }
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(String(e.message));
    console.error(HELP);
    process.exit(2);
  }
  if (args.help) {
    console.log(HELP);
    return;
  }
  if (!args.env || !VALID_ENVS.includes(args.env)) {
    console.error(`--env must be one of: ${VALID_ENVS.join(", ")}`);
    process.exit(2);
  }
  if (!args.all && (!args.ids || args.ids.length === 0)) {
    console.error("pass --id ROW-ID[,ROW-ID…] or --all");
    process.exit(2);
  }

  const matrixPath = resolve(args.matrix);
  const matrix = JSON.parse(readFileSync(matrixPath, "utf8"));
  const checks = planChecks(matrix, args.env, process.env).filter(
    (c) => (args.all ? c.required : args.ids.includes(c.id)),
  );
  if (checks.length === 0) {
    console.error("no matching credential rows to validate");
    process.exit(2);
  }

  const registry = await buildProbeRegistry();
  const probeCache = new Map();
  let failures = 0;
  let flipped = 0;

  console.log(`== AIVO credential validation :: environment=${args.env} :: ${checks.length} row(s) ==`);
  console.log("(row ids, names and methods only — no secret values)\n");

  for (const check of checks) {
    // presence + shape first — a live probe against absent creds is meaningless
    let blocked = null;
    for (const name of check.names) {
      const value = process.env[name];
      if (!(typeof value === "string" && value.length > 0)) {
        blocked = `${name} not present in the validation environment`;
        break;
      }
      const issue = shapeIssue(name, value, args.env);
      if (issue) {
        blocked = `${name}: ${issue}`;
        break;
      }
    }
    if (blocked) {
      console.log(`FAIL      ${check.id.padEnd(10)} ${blocked}`);
      failures++;
      continue;
    }

    let method;
    if (check.probe) {
      if (!probeCache.has(check.probe)) {
        const fn = registry[check.probe];
        let outcome;
        try {
          outcome = fn ? await fn(process.env, args.env) : { ok: false, detail: `no probe: ${check.probe}` };
        } catch (e) {
          outcome = { ok: false, detail: `probe threw (${e.code || e.name || "error"})` };
        }
        probeCache.set(check.probe, outcome);
      }
      const outcome = probeCache.get(check.probe);
      if (!outcome.ok) {
        console.log(`FAIL      ${check.id.padEnd(10)} live probe [${check.probe}]: ${outcome.detail}`);
        failures++;
        continue;
      }
      if (/WEAK/.test(outcome.method || "")) {
        console.log(`NO-FLIP   ${check.id.padEnd(10)} probe degraded to reachability only (${outcome.method}) — refusing to mark present`);
        failures++;
        continue;
      }
      method = outcome.method;
    } else {
      method = "presence + semantic shape (no live probe defined for this row)";
    }

    const row = matrix.credentials.find((c) => c.id === check.id);
    const evidence = {
      validatedAt: new Date().toISOString(),
      environment: args.env,
      method,
    };
    if (!Array.isArray(row.validations)) row.validations = [];
    row.validations.push(evidence);
    flipStatus(row, args.env);
    flipped++;
    console.log(`VALIDATED ${check.id.padEnd(10)} ${method}`);
  }

  if (flipped > 0 && !args.dryRun) {
    writeFileSync(matrixPath, JSON.stringify(matrix, null, 2) + "\n");
    console.log(`\nmatrix updated: ${flipped} row(s) marked present for ${args.env} (${matrixPath})`);
  } else if (args.dryRun) {
    console.log(`\nDRY RUN: ${flipped} row(s) would be marked present for ${args.env}; matrix untouched.`);
  }

  if (failures > 0) {
    console.log(`\nRESULT: ${failures} row(s) FAILED validation — their matrix status is unchanged.`);
    process.exit(1);
  }
  console.log("\nRESULT: all targeted rows validated.");
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((e) => {
    console.error(`validate-credential crashed: ${e.message}`);
    process.exit(1);
  });
}
