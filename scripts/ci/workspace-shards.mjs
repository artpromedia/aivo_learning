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
 *   node scripts/ci/workspace-shards.mjs test-build-args <shard id>  # extra `turbo build` filters its tests load (may be empty)
 *   node scripts/ci/workspace-shards.mjs build-args <target>   # "packages" or a Next.js app name
 *   node scripts/ci/workspace-shards.mjs test-ids | build-targets
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedFile } from "./listed-files.mjs";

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

// ---------------------------------------------------------------------------
// Cross-workspace test imports.
//
// `turbo test` gives a package's test task the builds of its own workspace
// dependencies (`test.dependsOn: ["^build"]`) and nothing else. Some suites
// also import ANOTHER workspace's source by relative path
// (`../../problem-session-svc/src/server.js`); that source then resolves its
// own `@aivo/*` imports from its own node_modules, and any of them whose
// entry is compiled output (`dist/index.js`) must have been built. The
// single-runner leg built everything on one machine and hid this; a shard
// builds only what its own packages depend on. So the shard map declares,
// per package, the extra builds its tests load (`testBuilds`), the shard's
// "Build what this shard's tests load" step runs them, and validation
// re-derives the set from the import graph below and refuses any drift —
// a new cross-workspace import fails `check` in verify-static.
// ---------------------------------------------------------------------------

const SOURCE_EXT_RE = /\.(?:[cm]?[jt]sx?)$/;
const SCAN_SKIP_DIRS = new Set(["node_modules", "dist", "dist-test", "build", ".next", ".turbo", "coverage"]);
const TEST_DIR_NAMES = new Set(["tests", "test", "__tests__", "e2e", "evals", "__mocks__"]);
const TEST_FILE_RE = /\.(?:test|spec)\.[cm]?[jt]sx?$|^vitest\.config\.[cm]?[jt]s$|^vitest\.setup\.[cm]?[jt]sx?$/;
/** Node / tsx / vitest conditions a test process resolves `exports` with (never `types`, `require`, `browser`). */
const RUNTIME_CONDITIONS = new Set(["import", "module", "node", "development", "module-sync", "default"]);

function stripComments(text) {
  // Good enough for import scanning: drop block comments and `//` line
  // comments that start a line or follow whitespace (keeps `https://`).
  return text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[\s;{}])\/\/[^\n]*/g, "$1");
}

/**
 * Every module specifier a file loads at run time: static imports and
 * re-exports (not `import type` / `export type`), side-effect imports,
 * `import()`, `require()`, `vi.mock()/importActual()` paths, and the
 * `path.resolve(__dirname, "…")` aliases of a vitest config.
 */
export function runtimeSpecifiers(text) {
  const src = stripComments(text);
  const out = new Set();
  const fromRe = /\b(import|export)\s+(type\s+)?([^;"'`]*?)\bfrom\s*(["'])([^"'\n]+)\4/g;
  for (const m of src.matchAll(fromRe)) if (!m[2]) out.add(m[5]);
  for (const m of src.matchAll(/\bimport\s*(["'])([^"'\n]+)\1/g)) out.add(m[2]);
  for (const m of src.matchAll(/\b(?:import|require|vi\.(?:mock|doMock|importActual|importMock)|jest\.mock)\s*\(\s*(["'`])([^"'`$\n]+)\1/g)) out.add(m[2]);
  for (const m of src.matchAll(/\bpath\.resolve\(\s*__dirname\s*,\s*(["'])([^"'\n]+)\1\s*\)/g)) out.add(m[2].startsWith(".") ? m[2] : `./${m[2]}`);
  // A module loaded through a computed URL, e.g.
  //   await import(new URL("../../../apps/web/src/lib/x.ts", import.meta.url).href)
  //   await import(pathToFileURL(path.resolve(here, "../../../packages/p/scripts/lib.mjs")).href)
  // Only literals naming a code module count (a .json / .sql / directory read
  // loads no build), and only file-relative bases (import.meta.url, or the
  // file's own directory as __dirname / here / HERE). A source file read as
  // text this way is followed too: an over-approximation that can only ask
  // for a build, never hide one.
  const CODE_SPEC = "\\.\\.?\\/[^\"'`$\\n]+\\.(?:[cm]?[jt]sx?)";
  for (const m of src.matchAll(new RegExp(`\\bnew\\s+URL\\(\\s*(["'\`])(${CODE_SPEC})\\1\\s*,\\s*import\\.meta\\.url\\s*\\)`, "g"))) out.add(m[2]);
  for (const m of src.matchAll(new RegExp(`\\bpath\\.(?:resolve|join)\\(\\s*(?:__dirname|here|HERE)\\s*,\\s*(["'])(${CODE_SPEC})\\1\\s*\\)`, "g"))) out.add(m[2]);
  return [...out];
}

function isFile(p) {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

/** Resolve a relative specifier the way tsx / vitest do for TypeScript sources (`.js` → `.ts`, extensionless, `/index`). */
export function resolveRelativeModule(fromFile, spec) {
  const base = path.resolve(path.dirname(fromFile), spec);
  const candidates = [base];
  const jsExt = /\.(m|c)?jsx?$/.exec(base);
  if (jsExt) {
    const stem = base.slice(0, -jsExt[0].length);
    const flavor = jsExt[1] ?? "";
    candidates.push(`${stem}.${flavor}ts`, `${stem}.${flavor}tsx`, `${stem}.tsx`);
  }
  for (const ext of [".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs", ".cts", ".cjs"]) candidates.push(`${base}${ext}`);
  for (const ext of [".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs"]) candidates.push(path.join(base, `index${ext}`));
  return candidates.find(isFile) ?? null;
}

function pickExport(target) {
  if (typeof target === "string") return target;
  if (Array.isArray(target)) {
    for (const t of target) {
      const hit = pickExport(t);
      if (hit) return hit;
    }
    return null;
  }
  if (target && typeof target === "object") {
    for (const [cond, value] of Object.entries(target)) {
      if (!RUNTIME_CONDITIONS.has(cond)) continue;
      const hit = pickExport(value);
      if (hit) return hit;
    }
  }
  return null;
}

/** The file a bare `@scope/name[/sub]` import of a workspace package loads (package.json `exports`, else `main`, else index). */
export function resolvePackageEntry(repoRoot, entry, subpath) {
  const pkgDir = path.join(repoRoot, entry.dir);
  const key = subpath ? `./${subpath}` : ".";
  const { exports: exp } = entry.pkg;
  let rel = null;
  if (exp !== undefined) {
    const map = typeof exp === "string" || Array.isArray(exp) || !Object.keys(exp).some((k) => k.startsWith(".")) ? { ".": exp } : exp;
    if (key in map) rel = pickExport(map[key]);
    else {
      for (const [pattern, value] of Object.entries(map)) {
        const star = pattern.indexOf("*");
        if (star < 0) continue;
        const [pre, post] = [pattern.slice(0, star), pattern.slice(star + 1)];
        if (key.startsWith(pre) && key.endsWith(post) && key.length >= pre.length + post.length) {
          const hit = pickExport(value);
          if (hit) rel = hit.replace("*", key.slice(pre.length, key.length - post.length));
          break;
        }
      }
    }
    if (rel === null) return null;
  } else if (subpath) {
    rel = `./${subpath}`;
  } else {
    rel = entry.pkg.module ?? entry.pkg.main ?? "./index.js";
  }
  const abs = path.resolve(pkgDir, rel);
  return isFile(abs) ? abs : resolveRelativeModule(path.join(pkgDir, "package.json"), `./${path.relative(pkgDir, abs)}`) ?? abs;
}

/** Workspace package → its directory, longest first (for "which workspace owns this file"). */
function workspaceDirs(workspace) {
  return [...workspace].map(([name, { dir }]) => ({ name, dir: dir.split(path.sep).join("/") })).sort((a, b) => b.dir.length - a.dir.length);
}

function ownerOf(dirs, relFile) {
  const rel = relFile.split(path.sep).join("/");
  return dirs.find(({ dir }) => rel === dir || rel.startsWith(`${dir}/`))?.name ?? null;
}

/** Does this path (relative to its package dir) sit in compiled output? */
function isBuildOutput(relInPackage) {
  const first = relInPackage.split(/[\\/]/)[0];
  return first === "dist" || first === "build" || first === ".next";
}

/** Test entry files of one package: *.test.* / *.spec.*, everything under a tests/test/__tests__/e2e/evals dir, the vitest config. */
export function testRoots(repoRoot, dir) {
  const out = [];
  const walk = (abs, inTestDir) => {
    let entries;
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (SCAN_SKIP_DIRS.has(e.name)) continue;
      const p = path.join(abs, e.name);
      if (e.isDirectory()) {
        if (isFile(path.join(p, "package.json"))) continue; // a nested workspace package is its own owner
        walk(p, inTestDir || TEST_DIR_NAMES.has(e.name));
      } else if (SOURCE_EXT_RE.test(e.name) && !e.name.endsWith(".d.ts") && (inTestDir || TEST_FILE_RE.test(e.name))) {
        out.push(p);
      }
    }
  };
  walk(path.join(repoRoot, dir), false);
  return out;
}

/**
 * Follow the runtime import graph of one package's tests. Returns
 *   crossImports: every edge from a file of this package into ANOTHER
 *                 workspace's files by relative path { file, spec, target, workspace }
 *   builds:       workspace packages whose compiled output the graph loads
 *                 (a bare import whose entry is dist/, or a relative import into dist/)
 */
export function testImportGraph(repoRoot, workspace, name, cache = new Map()) {
  const dirs = workspaceDirs(workspace);
  const entry = workspace.get(name);
  const crossImports = [];
  const builds = new Map(); // package → first edge that needs its build
  const seen = new Set();
  const queue = testRoots(repoRoot, entry.dir);
  const relOf = (abs) => path.relative(repoRoot, abs).split(path.sep).join("/");
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const fileRel = relOf(file);
    const fileOwner = ownerOf(dirs, fileRel);
    let specs = cache.get(file);
    if (!specs) {
      // A file removed since it was listed imports nothing.
      specs = SOURCE_EXT_RE.test(file) ? runtimeSpecifiers(readListedFile(file) ?? "") : [];
      cache.set(file, specs);
    }
    for (const spec of specs) {
      let target = null;
      let targetOwner = null;
      if (spec.startsWith("./") || spec.startsWith("../")) {
        // A compiled file need not exist yet (that is the point): judge an
        // unresolved specifier by where it points.
        target = resolveRelativeModule(file, spec) ?? path.resolve(path.dirname(file), spec);
        targetOwner = ownerOf(dirs, relOf(target));
        if (fileOwner === name && targetOwner && targetOwner !== name) {
          crossImports.push({ file: fileRel, spec, target: relOf(target), workspace: targetOwner });
        }
      } else {
        const m = /^(@[^/]+\/[^/]+|[^@/][^/]*)(?:\/(.+))?$/.exec(spec);
        if (!m || !workspace.has(m[1])) continue; // a registry dependency
        targetOwner = m[1];
        target = resolvePackageEntry(repoRoot, workspace.get(targetOwner), m[2]);
        if (!target) continue;
      }
      if (!targetOwner) continue; // repo-root scripts / fixtures: no workspace build
      const inPkg = path.relative(path.join(repoRoot, workspace.get(targetOwner).dir), target);
      if (isBuildOutput(inPkg)) {
        if (!builds.has(targetOwner)) builds.set(targetOwner, { file: fileRel, spec });
        continue; // compiled output: its own imports are that build's dependencies (turbo ^build)
      }
      if (SOURCE_EXT_RE.test(target) && isFile(target)) queue.push(target);
    }
  }
  return { crossImports, builds };
}

/** Transitive workspace dependencies (dependencies, devDependencies, optionalDependencies) of one package, itself excluded. */
export function workspaceDependencyClosure(workspace, name) {
  const out = new Set();
  const stack = [name];
  while (stack.length > 0) {
    const pkg = workspace.get(stack.pop())?.pkg;
    if (!pkg) continue;
    for (const field of ["dependencies", "devDependencies", "optionalDependencies"]) {
      for (const dep of Object.keys(pkg[field] ?? {})) {
        if (workspace.has(dep) && dep !== name && !out.has(dep)) {
          out.add(dep);
          stack.push(dep);
        }
      }
    }
  }
  return out;
}

/**
 * `pnpm install` runs every workspace package's `prepare` script; where that
 * is the very `build` command (`tsc` in most packages/*), the compiled output
 * exists before any turbo task runs, on every runner, exactly as in the
 * single-runner leg. Services have no `prepare`, so their dist exists only
 * after their turbo build.
 */
export function builtByInstall(pkg) {
  return hasScript(pkg, "prepare") && hasScript(pkg, "build") && pkg.scripts.prepare.trim() === pkg.scripts.build.trim();
}

/**
 * Per sharded package: the builds its tests load that its own `turbo test`
 * task does NOT already get through `^build` (what `testBuilds` must say).
 * → Map(package → { builds: [name], why: { [build]: edge }, crossImports })
 */
export function deriveTestBuilds(repoRoot, workspace, map) {
  const excluded = Object.keys(map.excluded ?? {});
  const cache = new Map();
  const out = new Map();
  const packages = [...new Set((map.shards ?? []).flatMap((s) => (Array.isArray(s?.packages) ? s.packages : [])))].filter((n) => workspace.has(n) && !excluded.includes(n)).sort();
  for (const name of packages) {
    const { crossImports, builds } = testImportGraph(repoRoot, workspace, name, cache);
    const closure = workspaceDependencyClosure(workspace, name);
    const loaded = [...builds.keys()].filter((b) => !closure.has(b) && hasScript(workspace.get(b).pkg, "build")).sort();
    const atInstall = loaded.filter((b) => builtByInstall(workspace.get(b).pkg));
    const missing = loaded.filter((b) => !atInstall.includes(b));
    out.set(name, { builds: missing, builtByInstall: atInstall, why: Object.fromEntries(loaded.map((b) => [b, builds.get(b)])), crossImports });
  }
  return out;
}

/** Every disagreement between `testBuilds` in the map and what the import graph needs. Empty array = valid. */
export function validateTestBuilds(map, workspace, repoRoot, derived = deriveTestBuilds(repoRoot, workspace, map)) {
  const errors = [];
  const declared = map.testBuilds ?? {};
  if (typeof declared !== "object" || Array.isArray(declared)) return ["testBuilds must be an object { package: [build, ...] }"];
  for (const [name, list] of Object.entries(declared)) {
    if (name.startsWith("$")) continue;
    if (!derived.has(name)) errors.push(`testBuilds names ${name}, which is not a sharded workspace package`);
    else if (!Array.isArray(list) || list.length === 0 || list.some((b) => typeof b !== "string")) errors.push(`testBuilds[${name}] must be a non-empty list of package names`);
  }
  for (const [name, { builds, why }] of derived) {
    const have = Array.isArray(declared[name]) ? [...declared[name]].sort() : [];
    for (const b of builds) {
      if (!have.includes(b)) {
        const edge = why[b];
        errors.push(
          `${name}: its tests load ${b}'s compiled output (${edge.file} imports ${JSON.stringify(edge.spec)}) but ${b} is not one of its workspace dependencies, so its shard would not build it; add "${b}" to testBuilds["${name}"] in ${SHARD_MAP_PATH}`,
        );
      }
    }
    for (const b of have) {
      if (!builds.includes(b)) errors.push(`${name}: testBuilds lists ${b}, which its tests do not load (or which ${name} already depends on); remove it from ${SHARD_MAP_PATH}`);
    }
  }
  return errors;
}

/** The extra turbo build arguments of one test shard (empty when its packages' own dependencies cover their tests). */
export function testBuildArgs(map, id) {
  const shard = map.shards.find((s) => s.id === id);
  if (!shard) throw new Error(`unknown test shard ${JSON.stringify(id)} (known: ${map.shards.map((s) => s.id).join(", ")})`);
  const builds = new Set(shard.packages.flatMap((name) => map.testBuilds?.[name] ?? []));
  return [...builds].sort().map((name) => `--filter=${name}`);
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

function assertValid(map, workspace, repoRoot) {
  const errors = validateShardMap(map, workspace);
  if (errors.length > 0) {
    throw new Error(`${SHARD_MAP_PATH} does not cover the workspace test suites exactly once:\n  ${errors.join("\n  ")}`);
  }
  const buildErrors = validateTestBuilds(map, workspace, repoRoot);
  if (buildErrors.length > 0) {
    throw new Error(`${SHARD_MAP_PATH} testBuilds does not match what the suites import:\n  ${buildErrors.join("\n  ")}`);
  }
}

export function main(argv, repoRoot = REPO_ROOT) {
  const [cmd, arg] = argv;
  const workspace = loadWorkspace(repoRoot);
  const map = loadShardMap(repoRoot);
  switch (cmd) {
    case "check": {
      assertValid(map, workspace, repoRoot);
      for (const shard of map.shards) {
        const split = shard.vitestShard ? ` (vitest ${shard.vitestShard})` : "";
        const unmeasured = shard.packages.filter((name) => map.measuredMinutes?.[name] === undefined).length;
        const rest = unmeasured > 0 ? ` + ${unmeasured} under 3 min` : "";
        const extra = testBuildArgs(map, shard.id).map((a) => a.replace(/^--filter=/, ""));
        const builds = extra.length > 0 ? `  [+ build ${extra.join(" ")}]` : "";
        console.log(`${shard.id.padEnd(16)} ${shardMinutes(map, shard).toFixed(1).padStart(5)} min${rest}  ${shard.packages.join(" ")}${split}${builds}`);
      }
      const excluded = Object.keys(map.excluded ?? {});
      const sharded = testablePackages(workspace).filter((name) => !excluded.includes(name));
      console.log(`workspace-shards: ${sharded.length} test suites in ${map.shards.length} shards (excluded: ${excluded.join(", ")}); build targets ${buildTargets(workspace).join(", ")}`);
      return 0;
    }
    case "test-args":
      assertValid(map, workspace, repoRoot);
      process.stdout.write(`${testArgs(map, arg).join("\n")}\n`);
      return 0;
    case "test-build-args": {
      // Empty output = this shard's packages need no build beyond their own
      // workspace dependencies (which `turbo test` already runs).
      assertValid(map, workspace, repoRoot);
      const args = testBuildArgs(map, arg);
      if (args.length > 0) process.stdout.write(`${args.join("\n")}\n`);
      return 0;
    }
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
      console.error("usage: workspace-shards.mjs check | test-args <shard id> | test-build-args <shard id> | build-args <target> | test-ids | build-targets");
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
