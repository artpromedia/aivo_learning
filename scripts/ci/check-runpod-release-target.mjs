#!/usr/bin/env node
/**
 * check-runpod-release-target.mjs — CI gate over the executable-target
 * inventory and the compiled RunPod release targets (C01).
 *
 * A thin wrapper: the rules live in Python (infra/runpod/aivo_runpod/
 * inventory.py + release_target.py); this script runs the CLI, enforces the
 * exit codes and turns the JSON into the house findings shape.
 *
 * LANES
 *   (default)     `release_target.py inventory --check` must exit 0 (every
 *                 unresolved executable field has an owner; no secret VALUE;
 *                 no machine path), and `release_target.py check --all
 *                 --allow-unpinned` must exit 0 (the committed templates
 *                 compile; unpinned external inputs are REPORTED, not
 *                 refused — the F02 default lane).
 *   --deployable  the operator APPLY lane: `check --all --deployable` must
 *                 exit 0, i.e. every template is fully resolved. It is
 *                 expected to FAIL until the real registry readback, volume
 *                 ids and GPU observations exist — that failure is the gate.
 *   --self-test   plants a placeholder digest, a mutable tag, a fixture
 *                 host, a <set-me:…> marker, a wrong-environment URL, an
 *                 inline deployment id and a cross-workload digest copy in
 *                 temp copies of the tutor-a template and expects the
 *                 compiler to REFUSE each one (and to accept the unmodified
 *                 control in the default lane while refusing it under
 *                 --deployable). The default lane runs the self-test first
 *                 and fails closed if a detector is broken.
 *   --json        machine output.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
export const ROOT = path.resolve(path.dirname(__filename), "..", "..");
export const SCRIPT_NAME = "check-runpod-release-target";
export const CLI = path.join(ROOT, "infra", "runpod", "scripts", "release_target.py");
export const TUTOR_TEMPLATE = path.join(
  ROOT,
  "infra",
  "runpod",
  "deployments",
  "dual-model",
  "aivo-ali-inference-tutor-a.json",
);
export const SUPPLY_CHAIN = path.join(ROOT, "infra", "k8s", "model-serving", "supply-chain-record.json");
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const PLACEHOLDER_DIGEST = "sha256:" + "0".repeat(64);
const PYTHON = process.env.PYTHON ?? "python3";

/** Run the Python CLI; never inherits ambient AIVO_ / RUNPOD_ configuration
 * (the check is pure and must reach the same verdict on every host). */
export function runPython(args, { cwd = ROOT } = {}) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(AIVO_|RUNPOD_)/.test(k)),
  );
  const result = spawnSync(PYTHON, [CLI, ...args], { cwd, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  let json = null;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    json = null;
  }
  return { status: result.status ?? -1, stdout: result.stdout ?? "", stderr: result.stderr ?? "", json };
}

export function inventoryCheck() {
  const run = runPython(["inventory", "--check", "--summary-only"]);
  const findings = [];
  if (run.status !== 0 || !run.json) {
    const issues = run.json?.issues ?? [];
    findings.push({
      severity: "P0",
      file: "infra/runpod/aivo_runpod/inventory.py",
      rule: "INVENTORY-UNOWNED",
      message: issues.length
        ? `unresolved executable fields without an owner / secret values / machine paths: ${issues.join("; ")}`
        : `inventory --check failed (exit ${run.status}): ${run.stderr.slice(-400)}`,
    });
  }
  return { ok: findings.length === 0, findings, summary: run.json?.summary ?? null };
}

export function templateCheck({ deployable = false } = {}) {
  const args = deployable ? ["check", "--all", "--deployable"] : ["check", "--all", "--allow-unpinned"];
  const run = runPython(args);
  const findings = [];
  if (!run.json) {
    findings.push({
      severity: "P0",
      file: "infra/runpod/deployments/",
      rule: "RELEASE-TARGET-CHECK",
      message: `release_target.py check produced no JSON (exit ${run.status}): ${run.stderr.slice(-400)}`,
    });
    return { ok: false, findings, report: null };
  }
  for (const row of run.json.rows ?? []) {
    if (row.status === "refused") {
      findings.push({
        severity: "P0",
        file: row.path,
        rule: "RELEASE-TARGET-REFUSED",
        message: `template refused: ${(row.issues ?? []).slice(0, 6).join("; ")}`,
      });
    } else if (deployable && row.status !== "resolved") {
      const pending = (row.unresolved ?? []).map((u) => u.field);
      findings.push({
        severity: "P0",
        file: row.path,
        rule: "RELEASE-TARGET-UNRESOLVED",
        message: `not deployable (${row.status}): unresolved ${pending.join(", ") || "-"}; issues ${(row.issues ?? []).slice(0, 4).join("; ") || "-"}`,
      });
    }
  }
  if (run.status !== 0 && findings.length === 0) {
    findings.push({
      severity: "P0",
      file: "infra/runpod/deployments/",
      rule: "RELEASE-TARGET-CHECK",
      message: `release_target.py check exited ${run.status} with outcome ${run.json.outcome}`,
    });
  }
  return { ok: findings.length === 0, findings, report: run.json };
}

// ---------------------------------------------------------------------------
// Self-test: planted refusals.
// ---------------------------------------------------------------------------

function readTemplate() {
  return JSON.parse(fs.readFileSync(TUTOR_TEMPLATE, "utf8"));
}

/** The planted cases: each must be REFUSED with an issue carrying the prefix. */
export function plantedCases(dir) {
  const supply = JSON.parse(fs.readFileSync(SUPPLY_CHAIN, "utf8"));
  const cases = [
    { name: "zero-digest", mutate: (t) => ({ ...t, imageDigest: PLACEHOLDER_DIGEST }), expect: "placeholder-digest:" },
    {
      name: "mutable-tag",
      mutate: (t) => ({ ...t, imageDigest: "ghcr.io/artpromedia/aivo-ali-inference:latest" }),
      expect: "mutable-image-tag:",
    },
    {
      name: "fixture-host",
      mutate: (t) => ({ ...t, env: { ...t.env, AIVO_MODEL_PROGRAM_URL: "http://localhost:3000/api/model-serving" } }),
      expect: "fixture-host:",
    },
    {
      name: "set-me-marker",
      mutate: (t) => ({ ...t, snapshotObjectKey: "snapshots/<set-me:candidate>/<set-me:rev>/model.safetensors.index.json" }),
      expect: "placeholder-marker:",
    },
    {
      name: "wrong-environment-url",
      mutate: (t) => ({ ...t, env: { ...t.env, AIVO_GATEWAY_URL: "http://model-serving-svc.aivo-staging.svc.cluster.local:3000" } }),
      expect: "wrong-environment-url:",
    },
    { name: "inline-deployment-id", mutate: (t) => ({ ...t, deploymentId: "dep-invented" }), expect: "deployment-id-inline-refused" },
    {
      name: "training-digest-on-inference-repo",
      mutate: (t) => ({ ...t, imageDigest: supply.trainingImage.imageDigest }),
      expect: "image-digest-cross-workload-copy",
    },
  ];
  return cases.map((c) => {
    const file = path.join(dir, `${c.name}.json`);
    fs.writeFileSync(file, JSON.stringify(c.mutate(readTemplate()), null, 2));
    return { ...c, file };
  });
}

export function runSelfTest() {
  const problems = [];
  const detail = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "runpod-release-target-selftest-"));
  try {
    for (const c of plantedCases(dir)) {
      const run = runPython(["check", "--template", c.file, "--allow-unpinned", "--environment", "production"]);
      const row = run.json?.rows?.[0];
      const issues = row?.issues ?? [];
      const hit = issues.some((i) => i.startsWith(c.expect));
      if (run.status === 0 || row?.status !== "refused" || !hit) {
        problems.push(`${c.name}: expected refusal with ${c.expect} (exit ${run.status}, status ${row?.status}, issues ${issues.slice(0, 4).join("; ")})`);
      } else {
        detail.push(`refused ${c.name} (${c.expect})`);
      }
    }
    // control: the unmodified template passes the default lane (unpinned
    // inputs reported) and is refused under --deployable (unresolved)
    const control = path.join(dir, "control.json");
    fs.writeFileSync(control, JSON.stringify(readTemplate(), null, 2));
    const lenient = runPython(["check", "--template", control, "--allow-unpinned"]);
    const lenientRow = lenient.json?.rows?.[0];
    if (lenient.status !== 0 || !["unpinned", "unresolved", "resolved"].includes(lenientRow?.status)) {
      problems.push(`control: default lane expected exit 0 (got ${lenient.status}, status ${lenientRow?.status}, issues ${(lenientRow?.issues ?? []).slice(0, 4).join("; ")})`);
    } else {
      detail.push(`control accepted in the default lane (${lenientRow.status})`);
    }
    const strict = runPython(["check", "--template", control, "--deployable"]);
    const strictRow = strict.json?.rows?.[0];
    if (strict.status === 0 || !(strictRow?.unresolved?.length > 0)) {
      problems.push(`control: --deployable expected refusal with unresolved fields (exit ${strict.status})`);
    } else {
      detail.push(`control refused under --deployable (${strictRow.unresolved.length} unresolved)`);
    }
    // the template on disk is never edited by any lane
    const before = fs.readFileSync(TUTOR_TEMPLATE, "utf8");
    if (JSON.parse(before).storageBindings?.[0]?.resourceId !== null && JSON.parse(before).storageBindings) {
      detail.push("note: tutor-a storage binding is pinned in this checkout");
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Output / main.
// ---------------------------------------------------------------------------

export function writeFindings(findings) {
  const doc = {
    script: SCRIPT_NAME,
    generatedAt: new Date().toISOString(),
    summary: { total: findings.length },
    findings,
  };
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
    fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n");
  } catch {
    // the findings file is a convenience; the exit code is the gate
  }
  return doc;
}

export function main(argv = process.argv.slice(2)) {
  const args = new Set(argv);
  const deployable = args.has("--deployable");
  const jsonOut = args.has("--json");
  const self = runSelfTest();
  if (args.has("--self-test")) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(self.ok ? "self-test PASS" : `self-test FAIL: ${self.problems.length}`);
    return self.ok ? 0 : 1;
  }
  const findings = [];
  if (!self.ok) {
    for (const p of self.problems) {
      findings.push({ severity: "P0", file: "scripts/ci/check-runpod-release-target.mjs", rule: "SELF-TEST", message: `detector broken, gate fails closed: ${p}` });
    }
  }
  const inventory = inventoryCheck();
  findings.push(...inventory.findings);
  const templates = templateCheck({ deployable });
  findings.push(...templates.findings);
  const doc = writeFindings(findings);
  if (jsonOut) {
    process.stdout.write(
      JSON.stringify({ ...doc, deployable, inventorySummary: inventory.summary, check: templates.report }, null, 2) + "\n",
    );
  } else {
    console.log(`${SCRIPT_NAME} — self-test ${self.ok ? "passed" : "FAILED"}; lane ${deployable ? "--deployable" : "default (--allow-unpinned)"}`);
    if (inventory.summary) {
      console.log(`inventory: ${inventory.summary.entries} entries, ${inventory.summary.unresolvedExecutable} unresolved executable fields (each with an owner)`);
    }
    for (const row of templates.report?.rows ?? []) {
      console.log(`  ${row.status.padEnd(10)} ${row.path}${row.unresolved?.length ? `  unresolved: ${row.unresolved.map((u) => u.field).join(", ")}` : ""}`);
    }
    for (const f of doc.findings) console.log(`[${f.severity}] ${f.file} (${f.rule}) ${f.message}`);
    console.log(`${doc.findings.length === 0 ? "PASS" : "FAIL"}: total=${doc.summary.total}`);
  }
  return doc.findings.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(main());
}
