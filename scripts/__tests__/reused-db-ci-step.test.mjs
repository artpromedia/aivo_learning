/**
 * The T3 reused-database proof runs in CI: one step of a required ci.yml job
 * with a PostgreSQL service container runs exactly
 * `node scripts/ci/reused-db-twice.mjs` after that job's own suites, against
 * the job's DATABASE_URL, and fails when the script is missing.
 *
 * Run: node --test scripts/__tests__/reused-db-ci-step.test.mjs
 * (also run by release:gate:meta)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PYTHON = process.platform === "win32" ? "python" : "python3";
const COMMAND = "node scripts/ci/reused-db-twice.mjs";

function loadCi() {
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(ROOT, ".github/workflows/ci.yml")],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout);
}

const ci = loadCi();
const holders = Object.entries(ci.jobs).filter(([, job]) =>
  (job.steps ?? []).some((s) => String(s.run ?? "").split("\n").some((l) => l.trim() === COMMAND)),
);

test("exactly one ci.yml job runs the reused-database proof, in one step", () => {
  assert.equal(holders.length, 1, holders.map(([n]) => n).join(", "));
  const [, job] = holders[0];
  const steps = job.steps.filter((s) => String(s.run ?? "").includes("reused-db-twice.mjs"));
  assert.equal(steps.length, 1);
  assert.ok(existsSync(join(ROOT, "scripts/ci/reused-db-twice.mjs")), "the script the step runs exists");
});

test("the job has PostgreSQL over TCP and a DATABASE_URL, and the proof follows its own suites", () => {
  const [name, job] = holders[0];
  const pg = Object.values(job.services ?? {}).find((svc) => /postgres/.test(String(svc.image ?? "")));
  assert.ok(pg, `${name} has a postgres service container`);
  assert.match(String(pg.options), /pg_isready -h 127\.0\.0\.1/);
  assert.match(String(job.env?.DATABASE_URL ?? ""), /^postgres(ql)?:\/\/[^@]+@127\.0\.0\.1:5432\/\w+$/);
  const at = job.steps.findIndex((s) => String(s.run ?? "").includes("reused-db-twice.mjs"));
  const ownSuites = job.steps.findIndex((s) => /db-certification\.mjs run --service/.test(String(s.run ?? "")) || /\btest\b/.test(String(s.run ?? "")));
  assert.ok(ownSuites >= 0 && ownSuites < at, "the job's own suites run first");
  const step = job.steps[at];
  assert.equal(step.if, "matrix.shard == 2", "the proof runs on the reused learning shard");
  assert.ok(job.strategy.matrix.shard.includes(2), "the designated shard is in the matrix");
  assert.equal(step["continue-on-error"], undefined, "the proof is blocking");
});

test("verify requires the fan-in that requires the shard matrix", () => {
  const [name] = holders[0];
  const fanIn = ci.jobs["db-certification-learning"];
  assert.ok(fanIn.needs.includes(name), `${name} is required by the learning fan-in`);
  assert.match(fanIn.steps.map((step) => step.run ?? "").join("\n"), /\[ "\$SHARDS_RESULT" != success \]/);
  assert.ok(ci.jobs.verify.needs.includes("db-certification-learning"), "verify requires the learning fan-in");
});

test("the step fails when the script is missing, and does not reach node", () => {
  const [, job] = holders[0];
  const run = job.steps.find((s) => String(s.run ?? "").includes("reused-db-twice.mjs")).run;
  const empty = mkdtempSync(join(tmpdir(), "reused-db-step-"));
  try {
    const res = spawnSync("bash", ["-eo", "pipefail", "-c", run], { cwd: empty, encoding: "utf8" });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stdout, /::error title=Reused-database proof::scripts\/ci\/reused-db-twice\.mjs is missing/);
  } finally {
    rmSync(empty, { recursive: true, force: true });
  }
});
