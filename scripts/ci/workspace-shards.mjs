#!/usr/bin/env node
/**
 * Shard map for the two parallel CI legs in .github/workflows/ci.yml:
 *
 *   verify-test-shard   one runner per entry of scripts/ci/test-shards.json,
 *                       `pnpm turbo test --continue=dependencies-successful`
 *                       over that entry's packages (fan-in: verify-test)
 *   verify-build-target one runner for every package and service, plus one
 *                       per Next.js app (fan-in: verify-build)
 *
 * The workflow never spells a package filter itself: it asks this script for
 * the turbo arguments of its matrix entry, and every invocation first
 * re-validates the whole map against the workspace, so a stale map fails the
 * shard instead of silently running fewer suites.
 *
 * Workspace discovery follows pnpm itself: the `packages:` globs of
 * pnpm-workspace.yaml (an exact directory or `<dir>/*`), each directory's
 * package.json. apps/mobile, for example, is not a workspace member.
 *
 * Usage:
 *   node scripts/ci/workspace-shards.mjs check                 # validate + print the shard table
 *   node scripts/ci/workspace-shards.mjs test-args <shard id>  # one turbo argument per line
 *   node scripts/ci/workspace-shards.mjs build-args <target>   # "packages" or a Next.js app name
 *   node scripts/ci/workspace-shards.mjs test-ids | build-targets
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SHARD_MAP_PATH = path.join("scripts", "ci", "test-shards.json");
/** The build target that compiles every workspace package that is not a Next.js app. */
export const PACKAGES_TARGET = "packages";

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const VITEST_SHARD_RE = /^([1-9][0-9]*)\/([1-9][0-9]*)$/;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/** The `packages:` globs of pnpm-workspace.yaml (block list of scalars). */
export function workspaceGlobs(repoRoot) {
  const text = fs.readFileSync(path.join(repoRoot, "pnpm-workspace.yaml"), "utf8");
  const globs = [];
  let inPackages = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+#.*$/, "");
    if (/^packages:\s*$/.test(line)) {
      inPackages = true;
      continue;
    }
    if (!inPackages) continue;
    if (line.trim() === "") continue;
    const item = /^\s+-\s*(["']?)([^"']+)\1\s*$/.exec(line);
    if (item) {
      globs.push(item[2].trim());
      continue;
    }
    if (/^\S/.test(line)) break; // next top-level key
    throw new Error(`pnpm-workspace.yaml: cannot read packages entry ${JSON.stringify(raw)}`);
  }
  if (globs.length === 0) throw new Error("pnpm-workspace.yaml declares no packages");
  return globs;
}

/** Map package name → { dir, pkg } for every workspace member. Fails closed on a glob shape it cannot expand. */
export function loadWorkspace(repoRoot) {
  const out = new Map();
  const add = (dir) => {
    const manifest = path.join(repoRoot, dir, "package.json");
    if (!fs.existsSync(manifest)) return;
    const pkg = readJson(manifest);
    if (typeof pkg.name !== "string") return;
    if (out.has(pkg.name)) throw new Error(`workspace package ${pkg.name} is declared twice (${out.get(pkg.name).dir}, ${dir})`);
    out.set(pkg.name, { dir, pkg });
  };
  for (const glob of workspaceGlobs(repoRoot)) {
    if (glob.startsWith("!")) throw new Error(`pnpm-workspace.yaml: negated glob ${glob} is not supported here`);
    if (/[*?[\]{}]/.test(glob.replace(/\/\*$/, ""))) throw new Error(`pnpm-workspace.yaml: glob ${glob} is not supported here (exact dir or <dir>/*)`);
    if (glob.endsWith("/*")) {
      const base = glob.slice(0, -2);
      const abs = path.join(repoRoot, base);
      if (!fs.existsSync(abs)) continue;
      for (const entry of fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (entry.isDirectory()) add(path.posix.join(base, entry.name));
      }
    } else {
      add(glob);
    }
  }
  return out;
}

const hasScript = (pkg, name) => typeof pkg.scripts?.[name] === "string" && pkg.scripts[name].trim() !== "";

/** Workspace packages that define a `test` script (what `turbo test` actually executes). */
export function testablePackages(workspace) {
  return [...workspace].filter(([, { pkg }]) => hasScript(pkg, "test")).map(([name]) => name).sort();
}

/** Workspace packages that build with Next.js (depend on `next` and define `build`). */
export function nextApps(workspace) {
  return [...workspace]
    .filter(([, { pkg }]) => hasScript(pkg, "build") && Boolean(pkg.dependencies?.next ?? pkg.devDependencies?.next))
    .map(([name]) => name)
    .sort();
}

export function loadShardMap(repoRoot) {
  return readJson(path.join(repoRoot, SHARD_MAP_PATH));
}

/**
 * Every reason the shard map does not cover the workspace's test suites
 * exactly once. Empty array = valid.
 */
export function validateShardMap(map, workspace) {
  const errors = [];
  if (!map || typeof map !== "object" || !Array.isArray(map.shards) || map.shards.length === 0) {
    return ["shard map has no shards"];
  }
  const testable = new Set(testablePackages(workspace));
  const excluded = map.excluded && typeof map.excluded === "object" ? Object.keys(map.excluded) : [];
  for (const name of excluded) {
    if (!workspace.has(name)) errors.push(`excluded package ${name} is not a workspace package`);
  }

  const ids = new Set();
  /** package → [{ id, vitestShard, alone }] */
  const seen = new Map();
  for (const [i, shard] of map.shards.entries()) {
    const label = shard?.id ?? `#${i}`;
    if (typeof shard?.id !== "string" || !ID_RE.test(shard.id)) errors.push(`shard ${label}: id must match ${ID_RE}`);
    else if (ids.has(shard.id)) errors.push(`shard id ${shard.id} is used twice`);
    else ids.add(shard.id);
    if (!Array.isArray(shard?.packages) || shard.packages.length === 0) {
      errors.push(`shard ${label}: lists no packages`);
      continue;
    }
    if (new Set(shard.packages).size !== shard.packages.length) errors.push(`shard ${label}: lists a package twice`);
    if (shard.vitestShard !== undefined) {
      if (typeof shard.vitestShard !== "string" || !VITEST_SHARD_RE.test(shard.vitestShard)) {
        errors.push(`shard ${label}: vitestShard must look like "N/M"`);
      } else if (shard.packages.length !== 1) {
        errors.push(`shard ${label}: a vitestShard split must be the only package in its shard`);
      }
    }
    for (const name of shard.packages) {
      if (!workspace.has(name)) {
        errors.push(`shard ${label}: ${name} is not a workspace package`);
        continue;
      }
      if (excluded.includes(name)) errors.push(`shard ${label}: ${name} is excluded (runs in ${map.excluded[name]})`);
      else if (!testable.has(name)) errors.push(`shard ${label}: ${name} has no test script`);
      if (shard.vitestShard !== undefined && !/^vitest run(\s|$)/.test(workspace.get(name).pkg.scripts?.test ?? "")) {
        errors.push(`shard ${label}: ${name} cannot take --shard (its test script is not \`vitest run\`)`);
      }
      if (!seen.has(name)) seen.set(name, []);
      seen.get(name).push({ id: label, vitestShard: shard.vitestShard });
    }
  }

  for (const name of testable) {
    if (excluded.includes(name)) continue;
    if (!seen.has(name)) errors.push(`${name} has a test script but is in no shard (its suite would never run)`);
  }
  for (const [name, places] of seen) {
    if (places.length === 1) {
      if (places[0].vitestShard !== undefined && places[0].vitestShard !== "1/1") {
        errors.push(`${name} runs only vitest shard ${places[0].vitestShard} (the other parts would never run)`);
      }
      continue;
    }
    const parts = places.map((p) => VITEST_SHARD_RE.exec(p.vitestShard ?? ""));
    if (parts.some((m) => !m)) {
      errors.push(`${name} appears in ${places.length} shards (${places.map((p) => p.id).join(", ")}); a package may repeat only as a complete vitestShard split`);
      continue;
    }
    const totals = new Set(parts.map((m) => Number(m[2])));
    const indexes = parts.map((m) => Number(m[1])).sort((a, b) => a - b);
    const total = Number(parts[0][2]);
    const complete = totals.size === 1 && indexes.length === total && indexes.every((n, k) => n === k + 1);
    if (!complete) errors.push(`${name}: vitest shards ${places.map((p) => p.vitestShard).join(", ")} are not exactly 1/M..M/M`);
  }

  // Balance: a shard that holds more than one suite must stay inside the budget
  // (measured minutes; a split counts 1/M of its package). A single unsplittable
  // suite is exempt — it can only get its own runner.
  const budget = Number(map.budgetMinutes);
  if (Number.isFinite(budget) && budget > 0) {
    for (const shard of map.shards) {
      if (!Array.isArray(shard?.packages) || shard.packages.length < 2) continue;
      const minutes = shardMinutes(map, shard);
      if (minutes > budget) errors.push(`shard ${shard.id}: ${minutes.toFixed(1)} measured minutes exceeds budgetMinutes ${budget}`);
    }
  }
  return errors;
}

/** Measured minutes of one shard (packages without a measurement count 0). */
export function shardMinutes(map, shard) {
  const m = VITEST_SHARD_RE.exec(shard.vitestShard ?? "");
  const divisor = m ? Number(m[2]) : 1;
  return shard.packages.reduce((sum, name) => sum + Number(map.measuredMinutes?.[name] ?? 0), 0) / divisor;
}

/** turbo arguments for one test shard, one per element (filters, then `--` passthrough). */
export function testArgs(map, id) {
  const shard = map.shards.find((s) => s.id === id);
  if (!shard) throw new Error(`unknown test shard ${JSON.stringify(id)} (known: ${map.shards.map((s) => s.id).join(", ")})`);
  const args = shard.packages.map((name) => `--filter=${name}`);
  if (shard.vitestShard !== undefined) args.push("--", `--shard=${shard.vitestShard}`);
  return args;
}

/** Build targets: every non-Next package together, then one per Next.js app. */
export function buildTargets(workspace) {
  return [PACKAGES_TARGET, ...nextApps(workspace)];
}

/** turbo arguments for one build target. */
export function buildArgs(workspace, target) {
  const apps = nextApps(workspace);
  if (target === PACKAGES_TARGET) return apps.map((name) => `--filter=!${name}`);
  if (apps.includes(target)) return [`--filter=${target}...`];
  throw new Error(`unknown build target ${JSON.stringify(target)} (known: ${buildTargets(workspace).join(", ")})`);
}

function assertValid(map, workspace) {
  const errors = validateShardMap(map, workspace);
  if (errors.length > 0) {
    throw new Error(`${SHARD_MAP_PATH} does not cover the workspace test suites exactly once:\n  ${errors.join("\n  ")}`);
  }
}

export function main(argv, repoRoot = REPO_ROOT) {
  const [cmd, arg] = argv;
  const workspace = loadWorkspace(repoRoot);
  const map = loadShardMap(repoRoot);
  switch (cmd) {
    case "check": {
      assertValid(map, workspace);
      for (const shard of map.shards) {
        const split = shard.vitestShard ? ` (vitest ${shard.vitestShard})` : "";
        const unmeasured = shard.packages.filter((name) => map.measuredMinutes?.[name] === undefined).length;
        const rest = unmeasured > 0 ? ` + ${unmeasured} under 3 min` : "";
        console.log(`${shard.id.padEnd(16)} ${shardMinutes(map, shard).toFixed(1).padStart(5)} min${rest}  ${shard.packages.join(" ")}${split}`);
      }
      const excluded = Object.keys(map.excluded ?? {});
      const sharded = testablePackages(workspace).filter((name) => !excluded.includes(name));
      console.log(`workspace-shards: ${sharded.length} test suites in ${map.shards.length} shards (excluded: ${excluded.join(", ")}); build targets ${buildTargets(workspace).join(", ")}`);
      return 0;
    }
    case "test-args":
      assertValid(map, workspace);
      process.stdout.write(`${testArgs(map, arg).join("\n")}\n`);
      return 0;
    case "build-args":
      process.stdout.write(`${buildArgs(workspace, arg).join("\n")}\n`);
      return 0;
    case "test-ids":
      process.stdout.write(`${map.shards.map((s) => s.id).join("\n")}\n`);
      return 0;
    case "build-targets":
      process.stdout.write(`${buildTargets(workspace).join("\n")}\n`);
      return 0;
    default:
      console.error("usage: workspace-shards.mjs check | test-args <shard id> | build-args <target> | test-ids | build-targets");
      return 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(main(process.argv.slice(2)));
  } catch (err) {
    console.error(`workspace-shards: ${err.message}`);
    process.exit(1);
  }
}
