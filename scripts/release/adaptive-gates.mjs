#!/usr/bin/env node
/**
 * K12-7 adaptive release gate runner.
 *
 * Runs the EXISTING repository commands that bear on an adaptive learning
 * candidate (scripts/release/adaptive-gates.json) and records what actually
 * happened: exit code, duration, the log's sha256 and its last lines, and the
 * pass / fail / skip counts a node:test or vitest run printed. It adds no gate
 * of its own and decides nothing — the production certificate stays the only
 * GO authority (docs/release/production-certificate-runbook.md).
 *
 * A gate that needs a database is recorded `not_run` (never passed) when
 * DATABASE_URL is unset. Results name where they ran: a developer or agent
 * machine is `local`, an Actions run is `ci`. Neither is evidence about a
 * deployed environment, a simulator or a device lab — those are separate
 * evidence sources and are never inferred from this file.
 *
 *   node scripts/release/adaptive-gates.mjs --out <dir> [--lane curriculum,release] [--only id,id] [--list]
 *
 * Exit 0 when every gate that ran passed (not_run gates are reported, not
 * failed); exit 1 when any gate failed.
 */
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const RESULTS_SCHEMA = "aivo.adaptive-gate-results/v1";

const git = (args) => {
  try { return execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim(); } catch { return null; }
};

/** Database host/name only: a connection string never enters a result file. */
export function describeDatabase(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return { host: u.hostname, port: u.port || null, database: u.pathname.replace(/^\//, "") || null };
  } catch {
    return { host: "unparseable", port: null, database: null };
  }
}

/** Pass / fail / skip counts printed by node:test (TAP summary) or vitest. */
export function parseCounts(text) {
  const tap = (label) => { const m = [...text.matchAll(new RegExp(`^# ${label} (\\d+)`, "gm"))]; return m.length ? m.reduce((n, x) => n + Number(x[1]), 0) : null; };
  const pass = tap("pass");
  if (pass != null) return { runner: "node:test", passed: pass, failed: tap("fail") ?? 0, skipped: (tap("skipped") ?? 0) + (tap("todo") ?? 0) };
  const vitest = /Tests\s+(?:(\d+) failed[^\d]*)?(?:(\d+) skipped[^\d]*)?(\d+) passed/.exec(text.replace(/\u001b\[[0-9;]*m/g, ""));
  if (vitest) return { runner: "vitest", passed: Number(vitest[3]), failed: Number(vitest[1] ?? 0), skipped: Number(vitest[2] ?? 0) };
  return null;
}

export function loadGates() {
  const doc = JSON.parse(readFileSync(join(ROOT, "scripts/release/adaptive-gates.json"), "utf8"));
  const ids = new Set();
  for (const gate of doc.gates) {
    if (!gate.id || ids.has(gate.id)) throw new Error(`adaptive-gates.json: missing or duplicate gate id ${gate.id}`);
    ids.add(gate.id);
    if (!Array.isArray(gate.command) || gate.command.length === 0) throw new Error(`adaptive-gates.json: ${gate.id} has no command`);
    if (!doc.lanes.includes(gate.lane)) throw new Error(`adaptive-gates.json: ${gate.id} names unknown lane ${gate.lane}`);
  }
  return doc;
}

function main() {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const doc = loadGates();
  if (args.includes("--list")) {
    for (const gate of doc.gates) console.log(`${gate.lane.padEnd(11)} ${gate.id.padEnd(44)} ${gate.needsDatabase ? "db " : "   "} ${gate.command.join(" ")}`);
    return;
  }
  const out = flag("--out");
  if (!out) { console.error("usage: adaptive-gates.mjs --out <dir> [--lane a,b] [--only id,id] [--list]"); process.exit(2); }
  const lanes = flag("--lane")?.split(",").map((s) => s.trim()).filter(Boolean) ?? null;
  const only = flag("--only")?.split(",").map((s) => s.trim()).filter(Boolean) ?? null;
  const outDir = resolve(out);
  mkdirSync(join(outDir, "logs"), { recursive: true });

  const selected = doc.gates.filter((g) => (!lanes || lanes.includes(g.lane)) && (!only || only.includes(g.id)));
  const results = [];
  const startedAt = new Date().toISOString();
  for (const gate of selected) {
    if (gate.needsDatabase && !process.env.DATABASE_URL) {
      results.push({ id: gate.id, lane: gate.lane, command: gate.command.join(" "), status: "not_run", reason: "DATABASE_URL is not set; this gate needs a migrated PostgreSQL" });
      console.log(`- ${gate.id}: not run (no database)`);
      continue;
    }
    const started = Date.now();
    const run = spawnSync(gate.command[0], gate.command.slice(1), {
      cwd: join(ROOT, gate.cwd ?? "."),
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      env: { ...process.env, ...(gate.env ?? {}), FORCE_COLOR: "0", NO_COLOR: "1" },
      timeout: (gate.timeoutMinutes ?? 30) * 60_000,
    });
    const log = `${run.stdout ?? ""}${run.stderr ? `\n--- stderr ---\n${run.stderr}` : ""}`;
    const logFile = join("logs", `${gate.id}.log`);
    writeFileSync(join(outDir, logFile), log);
    const timedOut = run.error?.code === "ETIMEDOUT";
    const status = run.status === 0 ? "passed" : "failed";
    results.push({
      id: gate.id, lane: gate.lane, command: gate.command.join(" "), cwd: gate.cwd ?? ".",
      status, exitCode: run.status, timedOut, seconds: Math.round((Date.now() - started) / 1000),
      counts: parseCounts(log),
      log: { file: logFile, sha256: createHash("sha256").update(log).digest("hex"), bytes: Buffer.byteLength(log), tail: log.trim().split("\n").slice(-6) },
      proves: gate.proves ?? null,
    });
    console.log(`${status === "passed" ? "✓" : "✗"} ${gate.id} (${results.at(-1).seconds}s)`);
  }

  const summary = {
    selected: selected.length,
    passed: results.filter((r) => r.status === "passed").length,
    failed: results.filter((r) => r.status === "failed").length,
    notRun: results.filter((r) => r.status === "not_run").length,
    notSelected: doc.gates.length - selected.length,
  };
  const record = {
    schema: RESULTS_SCHEMA,
    authority: "Informational record of commands executed on one machine. It is not a production GO, not a CI verdict for the candidate unless environment.kind is \"ci\", and not evidence about any deployed environment, simulator or device.",
    candidate: { sha: git(["rev-parse", "HEAD"]), dirtyWorkingTree: git(["status", "--porcelain"]) !== "" },
    environment: {
      kind: process.env.GITHUB_ACTIONS === "true" ? "ci" : "local",
      runId: process.env.GITHUB_RUN_ID ?? null,
      node: process.version,
      database: describeDatabase(process.env.DATABASE_URL),
    },
    startedAt,
    finishedAt: new Date().toISOString(),
    summary,
    notSelected: doc.gates.filter((g) => !selected.includes(g)).map((g) => g.id),
    results,
  };
  writeFileSync(join(outDir, "gate-results.json"), `${JSON.stringify(record, null, 1)}\n`);
  console.log(`\n${summary.passed} passed, ${summary.failed} failed, ${summary.notRun} not run, ${summary.notSelected} not selected → ${join(out, "gate-results.json")}`);
  process.exit(summary.failed > 0 ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
