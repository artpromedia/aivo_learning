/**
 * Every install of the standalone e2e/ package is `npm ci --no-audit --no-fund`
 * from the committed e2e/package-lock.json.
 *
 * Until 2026-12-02 the lockfile was ignored and every install was
 * `npm install`, so each run resolved the caret ranges in e2e/package.json
 * against the registry. A release published minutes before a run decided what
 * the E2E lanes installed: that day @clerk/testing 2.3.11 was resolved five
 * minutes after publication, the @clerk/shared 4.51.0 tarball it needs still
 * returned 404, and the discovery-ui job failed before any test ran.
 *
 * This file fails when an install of e2e/ is anything else (a new lane copied
 * from an old one, `--no-package-lock`, pnpm), in a workflow step or in a
 * shell launcher, and when the lockfile stops being the one npm resolves from.
 *
 * Run: node --test scripts/__tests__/e2e-install-lockfile.test.mjs
 * (also run by release:gate:meta)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadWorkflows } from "../ci/check-script-tests-run.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const EXPECTED = "npm ci --no-audit --no-fund";

const INSTALL_VERBS = new Set(["install", "i", "ci", "add"]);
const DIR_FLAGS = new Set(["--prefix", "-C", "--dir", "--cwd"]);
const isE2eDir = (dir) => /(^|\/)e2e$/.test(String(dir ?? "").replace(/["']/g, "").replace(/\/+$/, "")) || /E2E_DIR/.test(String(dir ?? ""));

/**
 * The package-manager installs in `text` that land in e2e/: `[{ command }]`.
 * `inE2e` says the text already runs there (a step's working-directory).
 * Otherwise an install counts when the same line enters the directory first
 * (`cd "$E2E_DIR" && npm …`) or names it (`npm --prefix e2e …`). Quoted text
 * with a space in it is a message (`bail "e2e npm ci failed"`), not a command.
 */
function e2eInstalls(text, inE2e = false) {
  const found = [];
  const lines = String(text ?? "").replace(/\\\n/g, " ").split("\n");
  for (const raw of lines) {
    if (/^\s*#/.test(raw)) continue;
    const line = raw.replace(/"[^"\n]*"|'[^'\n]*'/g, (quoted) => (/\s/.test(quoted) ? " ".repeat(quoted.length) : quoted));
    for (const m of line.matchAll(/(?<![\w./-])(npm|pnpm|yarn)(?=\s)([^;&|()<>\n]*)/g)) {
      const words = m[2].trim().split(/\s+/).filter(Boolean);
      let verb;
      let target;
      for (let i = 0; i < words.length; i += 1) {
        if (DIR_FLAGS.has(words[i])) { target = words[i + 1]; i += 1; continue; }
        const eq = words[i].match(/^(--prefix|--dir|--cwd)=(.+)$/);
        if (eq) { target = eq[2]; continue; }
        if (words[i].startsWith("-")) continue;
        verb = words[i];
        break;
      }
      if (!INSTALL_VERBS.has(verb)) continue;
      const cd = [...line.slice(0, m.index).matchAll(/\bcd\s+(\S+)/g)].pop();
      const here = target !== undefined ? isE2eDir(target) : cd ? isE2eDir(cd[1]) : inE2e;
      if (here) found.push({ command: `${m[1]} ${words.join(" ")}` });
    }
  }
  return found;
}

/** Every e2e/ install in the workflows: `[{ where, command }]`. */
function workflowInstalls() {
  const out = [];
  for (const [file, workflow] of Object.entries(loadWorkflows(join(ROOT, ".github/workflows")))) {
    const fileDir = workflow?.defaults?.run?.["working-directory"];
    for (const [jobName, job] of Object.entries(workflow?.jobs ?? {})) {
      const jobDir = job?.defaults?.run?.["working-directory"] ?? fileDir;
      for (const step of job?.steps ?? []) {
        const dir = step["working-directory"] ?? jobDir;
        for (const hit of e2eInstalls(step.run, isE2eDir(dir))) {
          out.push({ where: `${file} job ${jobName} step "${step.name ?? "(unnamed)"}"`, file, ...hit });
        }
      }
    }
  }
  return out;
}

/** Every e2e/ install in the shell scripts under e2e/ and scripts/: `[{ where, command }]`. */
function shellInstalls() {
  const out = [];
  const walk = (rel) => {
    for (const entry of readdirSync(join(ROOT, rel), { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(child);
      else if (entry.name.endsWith(".sh")) {
        for (const hit of e2eInstalls(readFileSync(join(ROOT, child), "utf8"))) out.push({ where: child, file: child, ...hit });
      }
    }
  };
  walk("e2e");
  walk("scripts");
  return out;
}

test("the detector sees each way of installing e2e/ and nothing else", () => {
  const commands = (text, inE2e) => e2eInstalls(text, inE2e).map((hit) => hit.command);
  assert.deepEqual(commands("npm ci --no-audit --no-fund", true), [EXPECTED]);
  assert.deepEqual(commands("npm install --no-audit --no-fund", true), ["npm install --no-audit --no-fund"]);
  assert.deepEqual(commands("npm install --no-package-lock --no-audit --no-fund", true), ["npm install --no-package-lock --no-audit --no-fund"]);
  assert.deepEqual(commands("set -euo pipefail\nnpm i\nnpx playwright install --with-deps chromium\nnpm run typecheck", true), ["npm i"]);
  assert.deepEqual(commands("pnpm install --frozen-lockfile", true), ["pnpm install --frozen-lockfile"]);
  assert.deepEqual(commands('(cd "$E2E_DIR" && npm install --no-audit --no-fund) >"$SCRATCH/npm.log" 2>&1 \\\n  || bail "failed"'), ["npm install --no-audit --no-fund"]);
  assert.deepEqual(commands("cd e2e && npm install"), ["npm install"]);
  assert.deepEqual(commands("npm --prefix e2e install"), ["npm --prefix e2e install"]);
  assert.deepEqual(commands("npm --prefix=./e2e ci"), ["npm --prefix=./e2e ci"]);
  // Not e2e/, or not an install.
  assert.deepEqual(commands("pnpm install --frozen-lockfile"), []);
  assert.deepEqual(commands("cd apps/mobile && npm ci"), []);
  assert.deepEqual(commands("cd apps/mobile && npm ci", true), []);
  assert.deepEqual(commands("# npm install --no-audit --no-fund", true), []);
  assert.deepEqual(commands('(cd "$E2E_DIR" && npm ci --no-audit --no-fund) >"$LOG" 2>&1 \\\n  || { tail -20 "$LOG"; bail "e2e npm ci failed"; }'), [EXPECTED]);
  assert.deepEqual(commands("npx playwright install chromium\nnpm run test:ix03 -- --list", true), []);
});

test("every workflow step that installs e2e/ runs `npm ci --no-audit --no-fund`", () => {
  const installs = workflowInstalls();
  const wrong = installs.filter((hit) => hit.command !== EXPECTED);
  assert.deepEqual(wrong.map((hit) => `${hit.where}: ${hit.command}`), [], `every e2e/ install is \`${EXPECTED}\``);
  // The scan must still be finding them: the four workflows of the 2026-12-02
  // incident report each install the package at least once.
  const files = new Set(installs.map((hit) => hit.file));
  for (const expected of ["ci.yml", "deploy-staging.yml", "e2e-realinfra.yml", "e2e.yml"]) {
    assert.ok(files.has(expected), `${expected} installs the e2e package`);
  }
});

test("every shell launcher that installs e2e/ runs `npm ci --no-audit --no-fund`", () => {
  const installs = shellInstalls();
  const wrong = installs.filter((hit) => hit.command !== EXPECTED);
  assert.deepEqual(wrong.map((hit) => `${hit.where}: ${hit.command}`), [], `every e2e/ install is \`${EXPECTED}\``);
  // Four e2e.yml jobs (learning-loop, baseline-readiness, lms-passback,
  // ix03-journeys) install only through their launcher.
  const files = new Set(installs.map((hit) => hit.file));
  for (const lane of ["learning-loop", "baseline-readiness", "lms-passback", "ix03"]) {
    assert.ok(files.has(`e2e/${lane}/scripts/run.sh`), `e2e/${lane}/scripts/run.sh installs the e2e package`);
  }
});

test("e2e/package-lock.json is committed, is the only lockfile, and matches package.json", () => {
  const ignored = readFileSync(join(ROOT, "e2e/.gitignore"), "utf8").split("\n").map((line) => line.trim());
  assert.ok(!ignored.includes("package-lock.json"), "e2e/.gitignore does not ignore package-lock.json");
  assert.ok(ignored.includes("pnpm-lock.yaml"), "e2e/.gitignore keeps a second (pnpm) lockfile out");

  const manifest = JSON.parse(readFileSync(join(ROOT, "e2e/package.json"), "utf8"));
  const lock = JSON.parse(readFileSync(join(ROOT, "e2e/package-lock.json"), "utf8"));
  assert.equal(lock.lockfileVersion, 3);
  const root = lock.packages[""];
  for (const field of ["dependencies", "devDependencies", "optionalDependencies"]) {
    assert.deepEqual(root[field] ?? {}, manifest[field] ?? {}, `package-lock.json was generated from the current ${field}`);
  }

  // Each locked package comes from the public registry and carries a hash, so
  // `npm ci` verifies every tarball it downloads.
  const entries = Object.entries(lock.packages).filter(([key]) => key !== "");
  assert.ok(entries.length > 0, "the lockfile lists the installed packages");
  for (const [key, entry] of entries) {
    assert.match(String(entry.resolved), /^https:\/\/registry\.npmjs\.org\//, `${key} resolves from registry.npmjs.org`);
    assert.match(String(entry.integrity), /^sha512-/, `${key} has a sha512 integrity hash`);
  }
  for (const [name, range] of Object.entries(manifest.devDependencies ?? {})) {
    assert.ok(lock.packages[`node_modules/${name}`], `${name}@${range} is locked`);
  }
});
