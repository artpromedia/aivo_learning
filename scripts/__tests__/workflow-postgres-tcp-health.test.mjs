/**
 * Every PostgreSQL readiness probe in .github/workflows must go over TCP.
 *
 * The postgres image runs a temporary init server during first start that
 * listens on the Unix socket only (listen_addresses=''). A socket-only
 * `pg_isready` therefore reports healthy while that server is still running
 * the init scripts, and the first job step that connects over TCP is refused
 * or sees a server about to restart. Compose was fixed for this in T9
 * (scripts/__tests__/check-shell-script-modes.test.mjs pins it there); this
 * suite pins the same rule for workflow service containers and for any
 * `pg_isready` a workflow step runs (docker exec loops included).
 *
 * Run: node --test scripts/__tests__/workflow-postgres-tcp-health.test.mjs
 * (also run by release:gate:meta)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const WF_DIR = join(ROOT, ".github", "workflows");
const PYTHON = process.platform === "win32" ? "python" : "python3";

function workflowFiles() {
  return readdirSync(WF_DIR).filter((f) => /\.ya?ml$/.test(f)).sort();
}

/**
 * Returns the problems with every pg_isready call in a workflow's text:
 * a call must name a TCP host with -h/--host, and the host must not be a
 * socket directory (a value starting with "/").
 */
export function socketOnlyProbes(text, rel = "<workflow>") {
  const problems = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*#/.test(line)) return;
    const calls = line.split(/\bpg_isready\b/).slice(1);
    for (const rest of calls) {
      // The call's own arguments end at a quote, a shell separator or EOL.
      const args = rest.split(/["';|&]|\)|>/)[0];
      const host = args.match(/(?:^|\s)(?:-h|--host)(?:\s+|=)(\S+)/);
      if (!host) {
        problems.push(`${rel}:${i + 1}: pg_isready without -h probes the Unix socket: ${line.trim()}`);
      } else if (host[1].startsWith("/")) {
        problems.push(`${rel}:${i + 1}: pg_isready -h ${host[1]} is a socket directory, not a TCP host: ${line.trim()}`);
      }
    }
  });
  return problems;
}

function loadWorkflow(file) {
  const res = spawnSync(
    PYTHON,
    ["-c", "import json,sys,yaml;print(json.dumps(yaml.safe_load(open(sys.argv[1],encoding='utf-8'))))", join(WF_DIR, file)],
    { encoding: "utf8" },
  );
  assert.equal(res.status, 0, `${file}: ${res.stderr}`);
  return JSON.parse(res.stdout);
}

test("the probe check flags socket-only and socket-directory probes and accepts TCP probes", () => {
  assert.equal(socketOnlyProbes('--health-cmd "pg_isready -U postgres -d x"').length, 1);
  assert.equal(socketOnlyProbes("docker exec pg pg_isready -U certify -d certify >/dev/null 2>&1 && break").length, 1);
  assert.equal(socketOnlyProbes('--health-cmd "pg_isready -h /var/run/postgresql -U postgres"').length, 1);
  assert.equal(socketOnlyProbes('--health-cmd "pg_isready -h 127.0.0.1 -U postgres -d x"').length, 0);
  assert.equal(socketOnlyProbes("pg_isready --host=localhost -U postgres").length, 0);
  assert.equal(socketOnlyProbes("# pg_isready -U postgres (a comment)").length, 0);
  // Two calls on one line: each is judged on its own arguments.
  assert.equal(socketOnlyProbes("pg_isready -h 127.0.0.1 && pg_isready -U postgres").length, 1);
});

test("workflows: every pg_isready probes TCP (-h <host>, not the socket)", () => {
  const problems = [];
  for (const f of workflowFiles()) {
    problems.push(...socketOnlyProbes(readFileSync(join(WF_DIR, f), "utf8"), `.github/workflows/${f}`));
  }
  assert.deepEqual(problems, []);
});

test("workflows: every postgres service container has a TCP pg_isready health command", () => {
  const problems = [];
  let services = 0;
  for (const f of workflowFiles()) {
    const wf = loadWorkflow(f);
    for (const [jobName, job] of Object.entries(wf?.jobs ?? {})) {
      for (const [svcName, svc] of Object.entries(job?.services ?? {})) {
        const image = typeof svc === "string" ? svc : String(svc?.image ?? "");
        if (!/(^|\/)postgres(:|$)|pgvector/.test(image)) continue;
        services += 1;
        const options = typeof svc === "object" ? String(svc.options ?? "") : "";
        const cmd = options.match(/--health-cmd\s+"([^"]*)"/);
        const where = `${f} jobs.${jobName}.services.${svcName}`;
        if (!cmd) {
          problems.push(`${where}: no --health-cmd, so the job can start before the server is up`);
          continue;
        }
        if (!/\bpg_isready\b/.test(cmd[1])) {
          problems.push(`${where}: health command does not run pg_isready: ${cmd[1]}`);
          continue;
        }
        problems.push(...socketOnlyProbes(cmd[1], where));
      }
    }
  }
  assert.ok(services > 0, "found at least one postgres service container");
  assert.deepEqual(problems, []);
});
