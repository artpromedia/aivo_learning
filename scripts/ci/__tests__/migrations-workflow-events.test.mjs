/**
 * Which jobs of .github/workflows/migrations.yml run for each way the
 * workflow can start.
 *
 * The workflow has two callers with opposite needs: CI calls it
 * (workflow_call) for the blocking migration-cycle check, and an operator
 * dispatches it to plan or apply a deploy-time migration. Inside a called
 * workflow `github.event_name` is the CALLER's event. A manual dispatch of CI
 * therefore reached this workflow as `workflow_dispatch`, and the job
 * conditions, which looked at the event name alone, treated it as an operator
 * run: the cycle was skipped and `plan` started with no target and failed on
 * "Bad environment". A manual CI run could not be green and exercised no
 * migration.
 *
 * The conditions are evaluated here, not pattern-matched, so the table below
 * is the behaviour.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";

function loadWorkflow(rel) {
  const res = spawnSync(PYTHON, ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, rel)], { encoding: "utf8" });
  assert.equal(res.status, 0, `${rel} is not valid YAML: ${res.stderr}`);
  const doc = JSON.parse(res.stdout);
  doc.on = doc.on ?? doc.true; // PyYAML reads the bare `on:` key as boolean true.
  return doc;
}

/**
 * A small evaluator for the GitHub expression subset these conditions use:
 * string literals, context lookups, == != && || !, parentheses,
 * contains(fromJSON('[…]'), x). A missing context value is null, and null
 * compares equal to '' as in GitHub's loose equality.
 */
export function evaluate(expression, context) {
  const source = String(expression).trim().replace(/^\$\{\{([\s\S]*)\}\}$/, "$1");
  const tokens = [...source.matchAll(/\s*('(?:[^']|'')*'|[A-Za-z_][\w.-]*|==|!=|&&|\|\||[()!,])/gy)].map((m) => m[1]);
  assert.equal(tokens.join("").length, source.replace(/\s+/g, "").length, `unsupported syntax in: ${source}`);
  let at = 0;
  const peek = () => tokens[at];
  const take = (expected) => {
    const token = tokens[at++];
    if (expected !== undefined) assert.equal(token, expected, `expected ${expected} in: ${source}`);
    return token;
  };
  const lookup = (path) => path.split(".").reduce((value, key) => (value == null ? null : value[key] ?? null), context);
  const loose = (value) => (value == null ? "" : value);
  const truthy = (value) => !(value === null || value === undefined || value === false || value === "" || value === 0);
  const primary = () => {
    const token = take();
    if (token === "(") {
      const value = or();
      take(")");
      return value;
    }
    if (token === "!") return !truthy(primary());
    if (token.startsWith("'")) return token.slice(1, -1).replace(/''/g, "'");
    if (peek() === "(") {
      take("(");
      const args = [];
      while (peek() !== ")") {
        args.push(or());
        if (peek() === ",") take(",");
      }
      take(")");
      if (token === "fromJSON") return JSON.parse(args[0]);
      if (token === "contains") return Array.isArray(args[0]) ? args[0].includes(args[1]) : String(loose(args[0])).includes(String(loose(args[1])));
      throw new Error(`unsupported function ${token}`);
    }
    if (token === "true") return true;
    if (token === "false") return false;
    return lookup(token);
  };
  const comparison = () => {
    let left = primary();
    while (peek() === "==" || peek() === "!=") {
      const op = take();
      const right = primary();
      const equal = loose(left) === loose(right);
      left = op === "==" ? equal : !equal;
    }
    return left;
  };
  const and = () => {
    let left = comparison();
    while (peek() === "&&") {
      take();
      const right = comparison();
      left = truthy(left) ? right : left;
    }
    return left;
  };
  function or() {
    let left = and();
    while (peek() === "||") {
      take();
      const right = and();
      left = truthy(left) ? left : right;
    }
    return left;
  }
  const value = or();
  assert.equal(at, tokens.length, `trailing tokens in: ${source}`);
  return truthy(value);
}

test("the evaluator follows GitHub's rules for the forms the conditions use", () => {
  const ctx = { github: { event_name: "push" }, inputs: { environment: "staging" }, needs: { a: { outputs: { ok: "true" } } } };
  assert.equal(evaluate("github.event_name != 'workflow_dispatch'", ctx), true);
  assert.equal(evaluate("${{ github.event_name == 'push' && inputs.environment == 'staging' }}", ctx), true);
  assert.equal(evaluate("inputs.action == ''", ctx), true, "a missing value equals the empty string");
  assert.equal(evaluate("inputs.action != ''", ctx), false);
  assert.equal(evaluate("contains(fromJSON('[\"migrate\",\"status\"]'), inputs.environment)", ctx), false);
  assert.equal(evaluate("contains(fromJSON('[\"staging\"]'), inputs.environment) || false", ctx), true);
  assert.equal(evaluate("!(github.event_name == 'push') || needs.a.outputs.ok == 'true'", ctx), true);
  assert.throws(() => evaluate("github.event_name < 3", ctx), /unsupported syntax/);
});

// How the workflow can start. Under workflow_call the github context is the
// caller's and `inputs` holds only workflow_call inputs (this workflow
// declares none), so the operator inputs are absent.
const STARTS = {
  "CI on a pull request (workflow_call)": { github: { event_name: "pull_request" }, inputs: {} },
  "CI on a push to main (workflow_call)": { github: { event_name: "push" }, inputs: {} },
  "CI dispatched by hand (workflow_call)": { github: { event_name: "workflow_dispatch" }, inputs: {} },
  "nightly schedule": { github: { event_name: "schedule" }, inputs: {} },
  "operator: staging status": { github: { event_name: "workflow_dispatch" }, inputs: { environment: "staging", action: "status" } },
  "operator: staging migrate": { github: { event_name: "workflow_dispatch" }, inputs: { environment: "staging", action: "migrate" } },
  "operator: production dry-run": { github: { event_name: "workflow_dispatch" }, inputs: { environment: "production", action: "dry-run" } },
  "operator: production migrate": { github: { event_name: "workflow_dispatch" }, inputs: { environment: "production", action: "migrate" } },
};

test("the migration cycle runs for every CI call and the schedule, and for no operator dispatch", () => {
  const jobs = loadWorkflow(".github/workflows/migrations.yml").jobs;
  const runs = Object.fromEntries(Object.entries(STARTS).map(([name, ctx]) => [name, evaluate(jobs["migration-cycle"].if, ctx)]));
  assert.deepEqual(runs, {
    "CI on a pull request (workflow_call)": true,
    "CI on a push to main (workflow_call)": true,
    "CI dispatched by hand (workflow_call)": true,
    "nightly schedule": true,
    "operator: staging status": false,
    "operator: staging migrate": false,
    "operator: production dry-run": false,
    "operator: production migrate": false,
  });
});

test("the deploy-time jobs run only for an operator dispatch that names a target", () => {
  const jobs = loadWorkflow(".github/workflows/migrations.yml").jobs;
  const operatorJobs = Object.keys(jobs).filter((id) => id !== "migration-cycle");
  assert.deepEqual(operatorJobs.sort(), ["inspect-production", "migrate-production", "migrate-staging", "plan", "verify-migration-evidence"]);
  // The evidence verdict is granted here so the last gate is the dispatch itself.
  const needs = { "verify-migration-evidence": { outputs: { decision: "allow", verdict: "allow", allowed: "true" }, result: "success" }, plan: { result: "success" } };
  const table = {};
  for (const [name, ctx] of Object.entries(STARTS)) {
    table[name] = operatorJobs.filter((id) => evaluate(jobs[id].if, { ...ctx, needs })).sort();
  }
  for (const name of Object.keys(STARTS).filter((n) => !n.startsWith("operator"))) {
    assert.deepEqual(table[name], [], `${name} must start no deploy-time job`);
  }
  assert.deepEqual(table["operator: staging status"], ["migrate-staging", "plan"]);
  assert.deepEqual(table["operator: staging migrate"], ["migrate-staging", "plan"]);
  assert.deepEqual(table["operator: production dry-run"], ["inspect-production", "plan"]);
  assert.ok(table["operator: production migrate"].includes("plan") && table["operator: production migrate"].includes("verify-migration-evidence"));
  assert.ok(!table["operator: production migrate"].includes("inspect-production") && !table["operator: production migrate"].includes("migrate-staging"));
  // Every job is decided by a condition: none runs by default.
  for (const id of Object.keys(jobs)) assert.ok(jobs[id].if, `${id} has an explicit condition`);
});

test("the premises hold: CI can be dispatched by hand and calls this workflow, and an operator dispatch always names an environment", () => {
  const ci = loadWorkflow(".github/workflows/ci.yml");
  assert.ok("workflow_dispatch" in ci.on, "CI has a manual trigger");
  assert.equal(ci.jobs["migration-cycle"].uses, "./.github/workflows/migrations.yml");
  assert.equal(ci.jobs["migration-cycle"].if, undefined, "CI always calls it: a skipped caller reports the wrong check name");
  const migrations = loadWorkflow(".github/workflows/migrations.yml");
  assert.ok("workflow_call" in migrations.on);
  assert.ok(!migrations.on.workflow_call?.inputs, "workflow_call declares no inputs, so the operator inputs are absent under a CI call");
  const environment = migrations.on.workflow_dispatch.inputs.environment;
  assert.equal(environment.required, true);
  assert.equal(environment.type, "choice");
  assert.ok(environment.options.length > 0 && !environment.options.includes(""), "an operator dispatch cannot leave the environment empty");
});
