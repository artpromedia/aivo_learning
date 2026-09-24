#!/usr/bin/env node
// =============================================================================
// model-serving-identity.mjs — the committed model pools and the short-lived,
// single-audience workload identities of the jobs that talk to the gateway
// beyond the read-only audit (g2):
//
//   * the post-rollout serving gate (.github/workflows/reusable-model-serving-gate.yml,
//     called by model-production-readiness.yml): model-serving:read for the
//     gate read and a SEPARATE model-serving:invoke for the synthetic canary;
//   * the model-rollback drill (.github/workflows/ops-drill-model-rollback.yml):
//     model-serving:read + ONE single-use model-serving:rollback.
//
// Identity follows the P03 workload-identity flow: the job's own GitHub OIDC
// token per audience (the job holds `id-token: write`; nothing is minted here,
// no secret is involved). Each assertion is screened BEFORE it is written:
// exactly its one audience, lifetime <= 900 s, not expiring, GitHub's issuer,
// a subject bound to THIS workflow file (for a reusable workflow GitHub's
// job_workflow_ref names the CALLED file — so the gateway's trust document
// grants these scopes to this file's subject only, never to the read-only
// audit's) and the job's Environment. Only a closed allowlist of audiences can
// be requested: promote, kill-switch, binding.register, program.govern,
// campaign.run and internal-eval never can, so no job using this helper can
// open traffic, move a stage or run training. A missing OIDC grant is
// BLOCKED_REAL_ENV (exit 3), an unusable assertion HOLD (exit 2); neither
// writes anything. Tokens are written 0600 into a 0700 directory under
// RUNNER_TEMP and are never printed.
//
// Usage:
//   node scripts/ci/model-serving-identity.mjs scope
//       -> GITHUB_OUTPUT release_kind=<kind>, pools=<a,b> (the committed scope)
//   node scripts/ci/model-serving-identity.mjs identities --workflow-path <.github/workflows/x.yml>
//       --environment <staging|production> --dir <RUNNER_TEMP/...>
//       --audience model-serving:read=read.jwt [--audience model-serving:invoke=invoke.jwt]
// =============================================================================

import { appendFileSync, chmodSync, existsSync, lstatSync, mkdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { acquireGithubOidcAssertion, loadCommittedModelScope, screenWorkloadAssertion } from "./model-production-readiness.mjs";

/** The only audiences a gateway job outside the audit may request. */
export const IDENTITY_AUDIENCES = Object.freeze(["model-serving:read", "model-serving:invoke", "model-serving:rollback"]);
export const IDENTITY_ENVIRONMENTS = Object.freeze(["staging", "production"]);
const WORKFLOW_PATH_RE = /^\.github\/workflows\/[A-Za-z0-9._-]+\.ya?ml$/;
const FILE_NAME_RE = /^[a-z][a-z0-9.-]{0,40}$/;
export const EXIT = Object.freeze({ OK: 0, HOLD: 2, BLOCKED_REAL_ENV: 3 });

/** Parse `--audience <aud>=<file>` specs; returns {specs, problems}. */
export function parseAudienceSpecs(values) {
  const problems = [];
  const specs = [];
  for (const raw of values) {
    const at = String(raw).indexOf("=");
    const audience = at > 0 ? raw.slice(0, at) : "";
    const file = at > 0 ? raw.slice(at + 1) : "";
    if (!IDENTITY_AUDIENCES.includes(audience)) problems.push(`identity-audience-refused:${/^[\w.:-]{1,64}$/.test(audience) ? audience : "invalid"}`);
    else if (!FILE_NAME_RE.test(file) || basename(file) !== file) problems.push("identity-file-name-invalid");
    else if (specs.some((s) => s.audience === audience || s.file === file)) problems.push("identity-audience-duplicate");
    else specs.push({ audience, file });
  }
  if (values.length === 0) problems.push("identity-audience-missing");
  return { specs, problems };
}

/**
 * Acquire and screen one assertion per spec. Pure apart from `request`:
 * returns {exit, codes, tokens: [{file, token}]}. Nothing is returned for
 * writing unless EVERY assertion was acquired and passed screening.
 */
export async function acquireIdentities({ env, request = fetch, now = Date.now, specs, workflowPath, environment, repository }) {
  const codes = [];
  if (!WORKFLOW_PATH_RE.test(String(workflowPath ?? ""))) codes.push("identity-workflow-path-invalid");
  if (!IDENTITY_ENVIRONMENTS.includes(environment)) codes.push("identity-environment-invalid");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(String(repository ?? ""))) codes.push("identity-repository-invalid");
  if (codes.length) return { exit: EXIT.HOLD, codes, tokens: [] };
  const tokens = [];
  let unconfigured = false;
  for (const { audience, file } of specs) {
    const got = await acquireGithubOidcAssertion({ env, request, audience });
    if (got.status === "unconfigured") {
      unconfigured = true;
      codes.push(`workload-identity-unconfigured:${audience}`);
      continue;
    }
    if (got.status !== "acquired") {
      codes.push(`workload-identity-acquisition-failed:${audience}`);
      continue;
    }
    const screened = screenWorkloadAssertion(got.token, { source: "github-oidc", now: now(), environment, repository, audience, workflowPath, prefix: "workload-identity" });
    if (screened.issues.length) codes.push(...screened.issues.map((issue) => `${issue}:${audience}`));
    else tokens.push({ file, token: got.token });
  }
  if (codes.length) return { exit: unconfigured ? EXIT.BLOCKED_REAL_ENV : EXIT.HOLD, codes, tokens: [] };
  return { exit: EXIT.OK, codes, tokens };
}

/** The private token directory: under RUNNER_TEMP, a real (non-symlink) 0700 directory. */
export function privateDirectory(dir, runnerTemp) {
  if (!runnerTemp || !dir) throw new Error("identity-directory-unset");
  const base = realpathSync(runnerTemp);
  // Lexically inside RUNNER_TEMP before anything is created ...
  if (String(dir).split("/").some((segment) => segment === "..")) throw new Error("identity-directory-outside-runner-temp");
  const target = resolve(dir);
  if (!(target.startsWith(`${resolve(runnerTemp)}/`) || target.startsWith(`${base}/`))) throw new Error("identity-directory-outside-runner-temp");
  if (!existsSync(target)) mkdirSync(target, { recursive: true, mode: 0o700 });
  if (lstatSync(target).isSymbolicLink() || !lstatSync(target).isDirectory()) throw new Error("identity-directory-invalid");
  // ... and really inside it (no symlinked parent) after.
  const real = realpathSync(target);
  if (!real.startsWith(`${base}/`)) throw new Error("identity-directory-outside-runner-temp");
  chmodSync(real, 0o700);
  return real;
}

export function writeIdentities(dir, tokens) {
  const written = [];
  try {
    for (const { file, token } of tokens) {
      const path = join(dir, file);
      writeFileSync(path, token, { mode: 0o600, flag: "wx" });
      written.push(path);
    }
  } catch (error) {
    for (const path of written) rmSync(path, { force: true });
    throw error;
  }
  return written;
}

function argValues(argv, name) {
  const out = [];
  for (let i = 0; i < argv.length; i++) if (argv[i] === name && i + 1 < argv.length) out.push(argv[++i]);
  return out;
}

function output(env, key, value) {
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${key}=${value}\n`);
}

export async function main(argv = process.argv.slice(2), { env = process.env, request = fetch, now = Date.now, log = console.log, error = console.error } = {}) {
  const [command, ...rest] = argv;
  if (command === "scope") {
    const committed = loadCommittedModelScope();
    if (!committed) {
      error("::error title=Committed model scope::scripts/ci/production-release-scope.json has no valid model block {releaseKind, requiredPools}; nothing can be gated as the release's scope.");
      return EXIT.HOLD;
    }
    output(env, "release_kind", committed.releaseKind);
    output(env, "pools", committed.requiredPools.join(","));
    log(JSON.stringify({ releaseKind: committed.releaseKind, requiredPools: committed.requiredPools }));
    return EXIT.OK;
  }
  if (command === "identities") {
    const { specs, problems } = parseAudienceSpecs(argValues(rest, "--audience"));
    if (problems.length) {
      error(`::error title=Workload identity::${problems.join(", ")}`);
      return EXIT.HOLD;
    }
    const result = await acquireIdentities({
      env, request, now, specs,
      workflowPath: argValues(rest, "--workflow-path")[0],
      environment: argValues(rest, "--environment")[0],
      repository: env.GITHUB_REPOSITORY,
    });
    if (result.exit !== EXIT.OK) {
      // Codes only — never a token, a claim value or the request credential.
      error(`::error title=Workload identity::${result.codes.join(", ")}`);
      return result.exit;
    }
    let dir;
    try {
      dir = privateDirectory(argValues(rest, "--dir")[0], env.RUNNER_TEMP);
      writeIdentities(dir, result.tokens);
    } catch (e) {
      error(`::error title=Workload identity::${/^identity-[a-z-]+$/.test(String(e?.message)) ? e.message : "identity-write-failed"}`);
      return EXIT.HOLD;
    }
    log(`workload identities ready: ${specs.map((s) => s.audience).join(", ")} (screened; values withheld)`);
    return EXIT.OK;
  }
  error("usage: model-serving-identity.mjs <scope|identities> (see header)");
  return EXIT.HOLD;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
