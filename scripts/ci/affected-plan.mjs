#!/usr/bin/env node
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { appendFile, writeFile } from "node:fs/promises";
import { delimiter, join, posix } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";

import { canonicalJson, sha256Hex } from "../../apps/mobile/scripts/e2e-test-plan.mjs";

export { canonicalJson, sha256Hex };
export const laneMap = JSON.parse(readFileSync(new URL("./affected-lanes.json", import.meta.url), "utf8"));

const execute = promisify(execFile);
const prEvents = new Set(["pull_request", "pull_request_review"]);
const fileLimit = 300;

async function command(executable, args, { cwd, env, timeout = 30_000 }) {
  const { stdout } = await execute(executable, args, { cwd, env, timeout, maxBuffer: 32 * 1024 * 1024 });
  return stdout;
}

function turboCommand(args, { cwd, env }) {
  const bin = join(cwd, "node_modules", ".bin");
  const turbo = process.platform === "win32" ? "turbo.exe" : "turbo";
  const local = join(bin, turbo);
  return command(existsSync(local) ? local : turbo, args, {
    cwd,
    env: {
      ...env,
      PATH: `${bin}${delimiter}${env.PATH ?? ""}`,
      TURBO_TELEMETRY_DISABLED: "1",
    },
    timeout: 120_000,
  });
}

export async function listWorkspaces({ cwd, env, filter }) {
  const args = ["ls", "--output=json"];
  if (filter) args.push(`--filter=${filter}`);
  const { packages } = JSON.parse(await turboCommand(args, { cwd, env }));
  if (!Array.isArray(packages?.items) || packages.items.length !== packages.count ||
      !packages.items.every(({ name, path }) => typeof name === "string" && typeof path === "string")) {
    throw new Error("Invalid Turbo workspace inventory");
  }
  return packages.items.filter(({ name }) => name !== "//");
}

export async function runTurbo({ cwd, env, mergeBase, head }) {
  return JSON.parse(await turboCommand(["run", "build", "--affected", "--dry=json"], {
    cwd,
    env: { ...env, TURBO_SCM_BASE: mergeBase, TURBO_SCM_HEAD: head },
  }));
}

export function githubRest(path, env = process.env) {
  if (!path.startsWith("/repos/")) throw new Error("Expected a GitHub repository REST path");
  const api = (env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, "");
  const token = env.GH_TOKEN || env.GITHUB_TOKEN;
  return fetch(`${api}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "aivo-affected-plan",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(30_000),
  });
}

async function readPullRequestLabels(pr, env) {
  const repo = env.GITHUB_REPOSITORY || "artpromedia/aivo_learning";
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("Invalid GitHub repository");
  const labels = [];
  for (let page = 1; ; page += 1) {
    const response = await githubRest(`/repos/${repo}/issues/${pr}/labels?per_page=100&page=${page}`, env);
    if (!response.ok) throw new Error(`GitHub labels request returned HTTP ${response.status}`);
    const entries = await response.json();
    if (!Array.isArray(entries) || !entries.every(({ name }) => typeof name === "string")) {
      throw new Error("Invalid GitHub labels response");
    }
    labels.push(...entries.map(({ name }) => name));
    if (entries.length < 100) return labels;
  }
}

function matchesPattern(path, pattern) {
  const firstMagic = pattern.search(/[?!*+@([{\\]/);
  if (firstMagic === -1) return path === pattern;
  return path.startsWith(pattern.slice(0, firstMagic)) && posix.matchesGlob(path, pattern);
}

const matchesPath = (path, patterns = []) => patterns.some((pattern) => matchesPattern(path, pattern));
const matchesWorkspace = (name, names = []) => name !== null && (names.includes(name) || names.includes("*"));

function lanesForWorkspace(lanes, workspace) {
  return Object.entries(lanes)
    .filter(([, rule]) => typeof rule === "object" && matchesWorkspace(workspace, rule.workspaces))
    .map(([id]) => id);
}

function fullPathReason(path, workflow, map) {
  const rules = [...map.full.paths, ...(map.workflows[workflow].fullPaths ?? [])];
  const match = rules.find(({ pattern, prefix }) => prefix ? path.startsWith(prefix) : matchesPattern(path, pattern));
  return match ? `${match.reason} (${path})` : null;
}

export function classifyPath(path, workflow, workspaces, map = laneMap) {
  const fullReason = fullPathReason(path, workflow, map);
  if (fullReason) return { fullReason, workspace: null, lanes: [] };

  const policy = map.workflows[workflow];
  const workspace = workspaces
    .filter((entry) => path === entry.path || path.startsWith(`${entry.path}/`))
    .sort((a, b) => b.path.length - a.path.length)[0]?.name ?? null;
  const pathLanes = Object.entries(policy.lanes)
    .filter(([, rule]) => typeof rule === "object" && matchesPath(path, rule.paths))
    .map(([id]) => id);
  const lanes = [...new Set([...pathLanes, ...lanesForWorkspace(policy.lanes, workspace)])].sort();
  const classified = lanes.length > 0 || matchesWorkspace(workspace, policy.baselineWorkspaces) ||
    matchesPath(path, policy.baselinePaths);
  return { fullReason: classified ? null : `Unclassified path: ${path}`, workspace, lanes };
}

export async function createPlan(options, {
  cwd = process.cwd(),
  env = process.env,
  listWorkspaces: inventory = listWorkspaces,
  runTurbo: affected = runTurbo,
  readPullRequestLabels: labelsFor = readPullRequestLabels,
} = {}) {
  const { workflow, event, base, head, pr, draft } = options;
  const policy = laneMap.workflows[workflow];
  if (!Object.hasOwn(laneMap.workflows, workflow)) throw new Error(`Unknown workflow: ${workflow}`);

  const record = { schema: laneMap.schema, workflow, event, base, head, mergeBase: null,
    mode: "full", reasons: [], changedFileCount: 0, affectedWorkspaces: [], lanes: {} };
  const evidence = new Map();
  function finish(mode, reasons) {
    const lanes = Object.fromEntries(Object.entries(policy.lanes).map(([id, rule]) => {
      if (mode === "full") return [id, { selected: true, reason: "Full plan" }];
      if (rule === "static") return [id, { selected: true, reason: "Static lane" }];
      if (mode === "draft") return [id, { selected: false, reason: "Draft pull request" }];
      if (rule === "always") return [id, { selected: true, reason: "Always selected for ready plans" }];
      const reason = evidence.get(id);
      return [id, { selected: Boolean(reason), reason: reason ?? "No matching change" }];
    }));
    const plan = { ...record, mode, reasons, lanes };
    return { ...plan, digest: `sha256:${sha256Hex(canonicalJson(plan))}` };
  }

  const fullReasons = [];
  if (!prEvents.has(event)) fullReasons.push(`Event ${event} requires a full plan`);
  if (prEvents.has(event) && pr !== undefined) {
    try {
      const labels = await labelsFor(pr, env);
      if (labels.includes("ci:full")) fullReasons.push("Pull request has the ci:full label");
    } catch {
      fullReasons.push("Could not read pull request labels via REST");
    }
  }

  const git = (args) => command("git", args, { cwd, env });
  try {
    record.mergeBase = (await git(["merge-base", "--", base, head])).trim() || null;
  } catch {
    return finish("full", [...fullReasons, "Git merge base unavailable for base and head"]);
  }
  if (!record.mergeBase) return finish("full", [...fullReasons, "Git merge base unavailable for base and head"]);

  let files;
  try {
    const diff = (flags) => git(["diff", "--name-only", "-z", ...flags, record.mergeBase, head, "--"]);
    const changed = (await diff([])).split("\0").filter(Boolean);
    record.changedFileCount = changed.length;
    if (changed.length > fileLimit) {
      return finish("full", [...fullReasons, `More than ${fileLimit} files changed (${changed.length})`]);
    }
    // The name-only count treats a rename as one change. Classify its source as well.
    const removed = (await diff(["--no-renames", "--diff-filter=D"])).split("\0").filter(Boolean);
    files = [...new Set([...changed, ...removed])].sort();
  } catch {
    return finish("full", [...fullReasons, "Git changed-file diff failed"]);
  }
  fullReasons.push(...files.map((path) => fullPathReason(path, workflow, laneMap)).filter(Boolean));
  if (fullReasons.length > 0) return finish("full", fullReasons);

  let workspaces;
  try {
    workspaces = await inventory({ cwd, env });
  } catch {
    return finish("full", ["Turbo workspace inventory failed"]);
  }

  const changedWorkspaces = new Set();
  for (const path of files) {
    const result = classifyPath(path, workflow, workspaces);
    if (result.fullReason) fullReasons.push(result.fullReason);
    if (result.workspace) changedWorkspaces.add(result.workspace);
    for (const id of result.lanes) {
      if (!evidence.has(id)) evidence.set(id, `Changed path: ${path}`);
    }
  }
  if (fullReasons.length > 0) return finish("full", fullReasons);

  const { sharedDependentThreshold } = laneMap.full;
  const sharedWorkspaces = workspaces.filter(({ name, path }) => path.startsWith("packages/") && changedWorkspaces.has(name))
    .map(({ name }) => name).sort();
  for (const name of sharedWorkspaces) {
    let dependents;
    try {
      const closure = await inventory({ cwd, env, filter: `...${name}` });
      if (!closure.some((entry) => entry.name === name)) throw new Error("Missing changed workspace in Turbo graph");
      dependents = new Set(closure.map((entry) => entry.name).filter((entry) => entry !== name)).size;
    } catch {
      return finish("full", [`Turbo dependent lookup failed for ${name}`]);
    }
    if (dependents > sharedDependentThreshold) {
      return finish("full", [`Shared workspace ${name} has ${dependents} dependents (limit ${sharedDependentThreshold})`]);
    }
  }

  try {
    const { packages } = await affected({ cwd, env, mergeBase: record.mergeBase, head });
    if (!Array.isArray(packages) || !packages.every((name) => typeof name === "string")) {
      throw new Error("Invalid Turbo affected workspace list");
    }
    record.affectedWorkspaces = [...new Set(packages.filter((name) => name !== "//"))].sort();
  } catch {
    return finish("full", ["Turbo affected build failed"]);
  }

  const affectedNames = new Set(record.affectedWorkspaces);
  const missing = [...changedWorkspaces].filter((name) => !affectedNames.has(name));
  if (missing.length > 0) return finish("full", [`Turbo did not report changed workspaces: ${missing.sort().join(", ")}`]);

  for (const workspace of record.affectedWorkspaces) {
    const lanes = lanesForWorkspace(policy.lanes, workspace);
    if (lanes.length === 0 && !matchesWorkspace(workspace, policy.baselineWorkspaces)) {
      fullReasons.push(`Unclassified affected workspace: ${workspace}`);
    }
    for (const id of lanes) {
      if (!evidence.has(id)) evidence.set(id, `Affected workspace: ${workspace}`);
    }
  }
  if (fullReasons.length > 0) return finish("full", fullReasons);

  const plan = event === "pull_request" && draft === true
    ? finish("draft", ["Draft pull request"])
    : finish("affected", ["Classified changed paths and Turbo affected workspaces"]);
  return Object.values(plan.lanes).some(({ selected }) => selected)
    ? plan : finish("full", ["No lanes matched the plan"]);
}

async function main(args) {
  const { values } = parseArgs({ args, options: {
    workflow: { type: "string" }, event: { type: "string" }, base: { type: "string" },
    head: { type: "string" }, pr: { type: "string" }, draft: { type: "string" }, out: { type: "string" },
  } });
  const { workflow, event, base, head, pr, draft, out } = values;
  if (!Object.hasOwn(laneMap.workflows, workflow) || !event || !base || !head || !out ||
      (pr !== undefined && (!/^[1-9]\d*$/.test(pr) || !Number.isSafeInteger(Number(pr)))) ||
      (draft !== undefined && draft !== "true" && draft !== "false")) {
    throw new Error("Usage: node scripts/ci/affected-plan.mjs --workflow ci|e2e --event <name> --base <sha> --head <sha> [--pr <n>] [--draft true|false] --out plan.json");
  }
  const plan = await createPlan({ workflow, event, base, head, pr: pr === undefined ? undefined : Number(pr), draft: draft === "true" });
  await writeFile(out, `${canonicalJson(plan)}\n`);
  if (process.env.GITHUB_OUTPUT) {
    const outputs = Object.keys(plan.lanes).sort().map((id) => `${id}=${plan.lanes[id].selected}`);
    await appendFile(process.env.GITHUB_OUTPUT, `${outputs.join("\n")}\nmode=${plan.mode}\ndigest=${plan.digest}\n`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = Object.keys(plan.lanes).sort().map((id) => {
      const { selected, reason } = plan.lanes[id];
      return `| \`${id}\` | ${selected ? `selected: ${reason}` : `not selected: ${reason}`} |`;
    });
    const summary = [
      `## Affected plan (${plan.workflow})`,
      "",
      `- mode: \`${plan.mode}\``,
      `- digest: \`${plan.digest}\``,
      `- changed files: ${plan.changedFileCount}; affected workspaces: ${plan.affectedWorkspaces.length}`,
      `- reasons: ${plan.reasons.join("; ")}`,
      "",
      "| lane | decision |",
      "| --- | --- |",
      ...rows,
      "",
    ].join("\n");
    await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
