#!/usr/bin/env node
/**
 * Guard: every `workspace:*` runtime dependency of a Node service must expose
 * a COMPILED entry point (dist/*.js), never TypeScript source.
 *
 * Why this exists (Deploy — Staging #840, 2026-09-16): @aivo/role-tasks
 * shipped with `main`/`exports` → `src/index.ts`. vitest and `tsx` resolve
 * that happily, so typecheck, tests and even `turbo build` were green; the
 * service image, however, runs plain `node dist/index.js`, and Node 22
 * refuses to strip types under node_modules —
 * ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING, family-svc CrashLoopBackOff,
 * Helm rollback. Nothing in CI executes a service the way the container
 * does, so only the manifest contract can catch this before staging.
 *
 * Scope: `dependencies` (not devDependencies) of services/<svc>/package.json
 * that resolve to a workspace package. The package's runtime entry is the
 * `exports["."]` target (import → default → require → node) or, failing
 * that, `main`. Anything ending in .ts/.tsx/.mts/.cts fails. Web-only
 * packages that export source for Next.js are unaffected unless a service
 * starts depending on them — at which point they must build to dist too.
 *
 * Usage:
 *   node scripts/ci/check-service-workspace-entrypoints.mjs             # exit 1 on any hit
 *   node scripts/ci/check-service-workspace-entrypoints.mjs --self-test # planted fixtures
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE_ENTRY_RE = /\.(ts|tsx|mts|cts)$/;
const CONDITION_ORDER = ["import", "default", "require", "node"];

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/** Resolve the runtime entry a Node consumer would load for this manifest. */
export function runtimeEntry(pkg) {
  const exp = pkg.exports;
  if (exp !== undefined && exp !== null) {
    if (typeof exp === "string") return exp;
    const dot = Object.prototype.hasOwnProperty.call(exp, ".") ? exp["."] : exp;
    if (typeof dot === "string") return dot;
    if (dot && typeof dot === "object") {
      for (const cond of CONDITION_ORDER) {
        if (typeof dot[cond] === "string") return dot[cond];
      }
    }
  }
  return typeof pkg.main === "string" ? pkg.main : null;
}

/** Map package name → { dir, pkg } for every packages/<name>/package.json. */
export function loadWorkspacePackages(repoRoot) {
  const out = new Map();
  const root = path.join(repoRoot, "packages");
  if (!fs.existsSync(root)) return out;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = path.join(root, entry.name, "package.json");
    if (!fs.existsSync(manifest)) continue;
    const pkg = readJson(manifest);
    if (typeof pkg.name === "string") out.set(pkg.name, { dir: path.relative(repoRoot, path.dirname(manifest)), pkg });
  }
  return out;
}

/**
 * @returns {{ checked: number, offenders: string[] }} — offenders are
 * human-readable "<service> → <dep> resolves to <entry>" lines.
 */
export function evaluateRepo(repoRoot) {
  const workspace = loadWorkspacePackages(repoRoot);
  const servicesRoot = path.join(repoRoot, "services");
  const offenders = [];
  let checked = 0;
  if (!fs.existsSync(servicesRoot)) return { checked, offenders };
  for (const entry of fs.readdirSync(servicesRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifest = path.join(servicesRoot, entry.name, "package.json");
    if (!fs.existsSync(manifest)) continue;
    const svc = readJson(manifest);
    for (const [dep, range] of Object.entries(svc.dependencies ?? {})) {
      if (typeof range !== "string" || !range.startsWith("workspace:")) continue;
      const target = workspace.get(dep);
      if (!target) continue; // not under packages/ (e.g. another service) — out of scope
      checked += 1;
      const resolved = runtimeEntry(target.pkg);
      if (resolved === null) {
        offenders.push(`services/${entry.name} → ${dep} (${target.dir}) declares no main/exports entry`);
      } else if (SOURCE_ENTRY_RE.test(resolved)) {
        offenders.push(`services/${entry.name} → ${dep} (${target.dir}/package.json) resolves to ${resolved}`);
      }
    }
  }
  return { checked, offenders };
}

function writeManifest(root, rel, pkg) {
  const file = path.join(root, rel, "package.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2));
}

/** Planted fixtures: every source-entry shape must be caught, healthy shapes must pass. */
export function runSelfTest() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "svc-entrypoints-"));
  try {
    writeManifest(root, "packages/good-dist", {
      name: "@t/good-dist",
      main: "dist/index.js",
      exports: { ".": { types: "./dist/index.d.ts", import: "./dist/index.js", default: "./dist/index.js" } },
    });
    writeManifest(root, "packages/good-main-only", { name: "@t/good-main-only", main: "dist/index.js" });
    writeManifest(root, "packages/bad-exports-src", {
      name: "@t/bad-exports-src",
      main: "dist/index.js", // exports win over main at runtime
      exports: { ".": { types: "./src/index.ts", import: "./src/index.ts", default: "./src/index.ts" } },
    });
    writeManifest(root, "packages/bad-main-src", { name: "@t/bad-main-src", main: "src/index.ts" });
    writeManifest(root, "packages/bad-string-exports", { name: "@t/bad-string-exports", exports: "./src/index.mts" });
    writeManifest(root, "packages/bad-no-entry", { name: "@t/bad-no-entry" });
    writeManifest(root, "packages/web-only-src", { name: "@t/web-only-src", main: "src/index.ts" });
    writeManifest(root, "services/alpha-svc", {
      name: "@t/alpha-svc",
      dependencies: {
        "@t/good-dist": "workspace:*",
        "@t/good-main-only": "workspace:*",
        "@t/bad-exports-src": "workspace:*",
        "@t/bad-main-src": "workspace:*",
        "@t/bad-string-exports": "workspace:*",
        "@t/bad-no-entry": "workspace:*",
        fastify: "^5.0.0",
      },
      devDependencies: { "@t/web-only-src": "workspace:*" }, // dev-only: never loaded by node in the image
    });
    writeManifest(root, "services/beta-svc", { name: "@t/beta-svc", dependencies: { "@t/good-dist": "workspace:*" } });

    const { checked, offenders } = evaluateRepo(root);
    const expected = ["@t/bad-exports-src", "@t/bad-main-src", "@t/bad-string-exports", "@t/bad-no-entry"];
    const failures = [];
    if (checked !== 7) failures.push(`expected 7 workspace runtime deps checked, got ${checked}`);
    for (const name of expected) {
      if (!offenders.some((o) => o.includes(`→ ${name} `))) failures.push(`planted offender not detected: ${name}`);
    }
    for (const o of offenders) {
      if (!expected.some((name) => o.includes(`→ ${name} `))) failures.push(`false positive: ${o}`);
    }
    if (failures.length > 0) {
      console.error("check-service-workspace-entrypoints --self-test FAILED:");
      for (const f of failures) console.error(`  ${f}`);
      return false;
    }
    console.log(`check-service-workspace-entrypoints --self-test: ${expected.length} planted offenders caught, healthy shapes quiet.`);
    return true;
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function main(argv) {
  if (argv.includes("--self-test")) return runSelfTest() ? 0 : 1;
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const { checked, offenders } = evaluateRepo(repoRoot);
  if (offenders.length > 0) {
    console.error(
      "Service runtime dependency resolves to TypeScript source — the service image runs\n" +
        "`node dist/index.js` and Node refuses to strip types under node_modules\n" +
        "(ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING; Deploy — Staging #840, family-svc).\n" +
        "Point main/types/exports at dist/ and keep `build: tsc` (see @aivo/events).\n",
    );
    for (const o of offenders) console.error(`  ${o}`);
    return 1;
  }
  console.log(`check-service-workspace-entrypoints: ${checked} service→workspace runtime deps resolve to compiled entries.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv.slice(2)));
}
