import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { runAudit } from "../affected-plan-audit.mjs";

const API = "/repos/artpromedia/aivo_learning/actions";
const ARGS = ["--workflow", "ci", "--since", "2025-01-02", "--until", "2025-01-03"];

function planArchive(t) {
  const directory = mkdtempSync(join(tmpdir(), "affected-plan-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  mkdirSync(join(directory, "planner"));
  writeFileSync(join(directory, "planner", "plan.json"), JSON.stringify({
    schema: 1,
    workflow: "ci",
    lanes: {
      "python-validate": { selected: false, reason: "no matching changes" },
      "verify-static": { selected: true, reason: "static" },
    },
  }));
  const archive = join(directory, "artifact.zip");
  execFileSync("zip", ["-q", archive, "planner/plan.json"], { cwd: directory });
  return readFileSync(archive);
}

async function auditFixture(t, jobs, { missingArtifact = false } = {}) {
  const archive = missingArtifact ? undefined : planArchive(t);
  const stdout = [];
  const stderr = [];
  const exitCode = await runAudit(ARGS, {
    env: {},
    stdout: (line) => stdout.push(line),
    stderr: (line) => stderr.push(line),
    request: async (path) => {
      const url = new URL(path, "https://api.github.com");
      switch (url.pathname) {
        case `${API}/workflows/ci.yml/runs`:
          assert.equal(url.searchParams.get("created"), "2025-01-02T00:00:00Z..2025-01-03T23:59:59Z");
          assert.equal(url.searchParams.get("status"), "completed");
          return Response.json({
            workflow_runs: [{ id: 17, run_attempt: 2, run_started_at: "2025-01-03T20:00:00Z" }],
            total_count: 1,
          });
        case `${API}/runs/17/artifacts`:
          return Response.json({
            artifacts: [
              { id: 12, name: "affected-plan", expired: false, created_at: "2025-01-03T19:00:00Z" },
              ...(!missingArtifact ? [{ id: 23, name: "affected-plan-2", expired: false }] : []),
            ],
          });
        case `${API}/runs/17/attempts/2/jobs`:
          if (url.searchParams.get("page") === "1") {
            return Response.json({
              jobs: [{ name: "verify-static", conclusion: "failure" }],
            }, { headers: { link: `<https://api.github.com${url.pathname}?page=2>; rel="next"` } });
          }
          assert.equal(url.searchParams.get("page"), "2");
          return Response.json({ jobs });
        case `${API}/artifacts/23/zip`:
          assert.ok(archive);
          return new Response(archive);
        default:
          throw new Error(`Unexpected REST GET ${path}`);
      }
    },
  });
  return { exitCode, stdout, stderr };
}

test("the audit reports a failed unselected matrix job in a reusable workflow", async (t) => {
  const result = await auditFixture(t, [
    { name: "python-validate (ai-svc) / validate", conclusion: "failure" },
  ]);
  assert.equal(result.exitCode, 1);
  assert.deepEqual(result.stdout, [
    'MISS run 17 attempt 2 job "python-validate (ai-svc) / validate" [python-validate] failure',
    "1/1 runs audited, 1 misses",
  ]);
  assert.deepEqual(result.stderr, []);
});

test("the audit passes when failures only occur in selected lanes", async (t) => {
  const result = await auditFixture(t, [
    { name: "python-validate (ai-svc) / validate", conclusion: "skipped" },
    { name: "python-validate (brain-svc) / validate", conclusion: "success" },
  ]);
  assert.deepEqual(result, { exitCode: 0, stdout: ["1/1 runs audited, 0 misses"], stderr: [] });
});

test("the audit reports an incomplete run when only an earlier attempt has a plan", async (t) => {
  const result = await auditFixture(t, [], { missingArtifact: true });
  assert.equal(result.exitCode, 2);
  assert.deepEqual(result.stdout, ["0/1 runs audited, 0 misses"]);
  assert.match(result.stderr[0], /No downloadable affected-plan artifact for attempt 2/);
});
