import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { evaluate } from "./github-expression.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const workflowFile = join(root, ".github", "workflows", "reusable-db-migrate.yml");
const python = process.platform === "win32" ? "python" : "python3";
const parsed = spawnSync(python, [
  "-c",
  "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))",
  workflowFile,
], { encoding: "utf8" });
assert.equal(parsed.status, 0, parsed.stderr);
const workflow = JSON.parse(parsed.stdout);
const callerParsed = spawnSync(python, [
  "-c",
  "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))",
  join(root, ".github", "workflows", "migrations.yml"),
], { encoding: "utf8" });
assert.equal(callerParsed.status, 0, callerParsed.stderr);
const caller = JSON.parse(callerParsed.stdout);
const steps = workflow.jobs.migrate.steps;
const preflight = steps.find((step) => step.name === "Preflight — fail closed on missing config");
const tunnel = steps.find((step) => step.name === "Tunnel to the database through the cluster (relay pod)");
const guard = steps.find((step) => step.name === "Verify the staging migration owner (fail closed)");
assert.ok(preflight && tunnel && guard);

const runtimeUrl = "postgresql://runtime-canary@example.invalid/aivo_staging";
const migratorUrl = "postgresql://migrator-canary@example.invalid/aivo_staging";

function runPreflight(overrides = {}, xtrace = false) {
  const dir = mkdtempSync(join(tmpdir(), "migration-identity-"));
  const file = join(dir, "github-env");
  try {
    const result = spawnSync("bash", [...(xtrace ? ["-x"] : []), "-c", preflight.run], {
      encoding: "utf8",
      env: {
        ...process.env,
        KUBE_CONFIG: "test-kubeconfig",
        DATABASE_URL: runtimeUrl,
        STAGING_MIGRATOR_DATABASE_URL: migratorUrl,
        ENVIRONMENT: "staging",
        ACTION: "migrate",
        VERIFY_ONLY: "false",
        VERIFY_PENDING: "false",
        GITHUB_ENV: file,
        ...overrides,
      },
    });
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
    assert.ok(!output.includes("runtime-canary") && !output.includes("migrator-canary"), output);
    return { status: result.status, output, selected: existsSync(file) ? readFileSync(file, "utf8") : "" };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("staging journal writes require the dedicated secret without runtime fallback", () => {
  assert.equal(
    caller.jobs["migrate-staging"].secrets.STAGING_MIGRATOR_DATABASE_URL,
    "${{ secrets.STAGING_MIGRATOR_DATABASE_URL }}",
  );
  for (const action of ["migrate", "backfill-journal", "backfill-journal-heal"]) {
    const result = runPreflight({ ACTION: action }, true);
    assert.equal(result.status, 0, result.output);
    assert.equal(result.selected, `DATABASE_URL=${migratorUrl}\n`);
    const missing = runPreflight({ ACTION: action, STAGING_MIGRATOR_DATABASE_URL: "" });
    assert.notEqual(missing.status, 0);
    assert.match(missing.output, /STAGING_MIGRATOR_DATABASE_URL/);
    assert.equal(missing.selected, "");
  }
});

test("read-only gates and production keep the application database URL", () => {
  for (const overrides of [
    { ACTION: "status" },
    { ACTION: "dry-run" },
    { ACTION: "validate" },
    { VERIFY_ONLY: "true" },
    { VERIFY_PENDING: "true" },
    { ENVIRONMENT: "production" },
  ]) {
    const result = runPreflight({ STAGING_MIGRATOR_DATABASE_URL: "", ...overrides });
    assert.equal(result.status, 0, result.output);
    assert.equal(result.selected, `DATABASE_URL=${runtimeUrl}\n`);
  }
  assert.equal(tunnel.env.DATABASE_URL, undefined, "the tunnel must use the preflight-selected URL");
});

test("a missing or multiline selected secret cannot reach the runner environment", () => {
  for (const value of ["", `${migratorUrl}\nINJECTED=true`, `${migratorUrl}\rINJECTED=true`]) {
    const result = runPreflight({ STAGING_MIGRATOR_DATABASE_URL: value });
    assert.notEqual(result.status, 0);
    assert.equal(result.selected, "");
  }
});

test("the identity guard runs only for staging journal writes and fails closed", () => {
  assert.ok(steps.indexOf(guard) > steps.indexOf(tunnel));
  assert.ok(steps.indexOf(guard) < steps.findIndex((step) => step.name === "Run migration preflight (fail closed)"));
  for (const [inputs, expected] of [
    [{ environment: "staging", action: "migrate" }, true],
    [{ environment: "staging", action: "backfill-journal" }, true],
    [{ environment: "staging", action: "backfill-journal-heal" }, true],
    [{ environment: "staging", action: "dry-run" }, false],
    [{ environment: "staging", action: "migrate", verify_only: true }, false],
    [{ environment: "staging", action: "migrate", verify_pending: true }, false],
    [{ environment: "production", action: "migrate" }, false],
  ]) {
    assert.equal(evaluate(guard.if, { inputs }), expected);
  }
  for (const [verdict, expected] of [["t", 0], ["f", 1]]) {
    const result = spawnSync("bash", ["-c", `psql() { cat >/dev/null; printf '%s\\n' "$VERDICT"; }\n${guard.run}`], {
      encoding: "utf8",
      env: { ...process.env, DATABASE_URL: runtimeUrl, VERDICT: verdict },
    });
    assert.equal(result.status, expected, result.stderr);
  }
});
