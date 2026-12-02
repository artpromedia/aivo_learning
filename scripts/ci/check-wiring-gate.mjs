#!/usr/bin/env node
/**
 * CI Wiring Gate (Red-Team Handoff Section 4 Rule 7 / INFRA-0 item 7).
 *
 * Prevents "code merged under a workstream name that nothing calls" (Defect #11):
 * every NEW exported symbol under `packages/ * /src` or `services/ * /src` added
 * relative to `--base <ref>` must have at least one non-test importer in the
 * repository, OR an explicit entry with a non-empty `reason` in
 * `scripts/ci/wiring-gate-allowlist.json`.
 *
 * Usage:
 *   node scripts/ci/check-wiring-gate.mjs --base origin/release/completeness
 *   node scripts/ci/check-wiring-gate.mjs --self-test
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile } from "./listed-files.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(__dirname, "..", "..");
const ALLOWLIST_REL = "scripts/ci/wiring-gate-allowlist.json";

const TARGET_FILE_RE = /^(packages|services)\/[^/]+\/src\/.+\.(ts|tsx|js|mjs|py)$/;
const TEST_PATH_RE = /(?:^|\/)(?:__tests__|tests?|spec|e2e|fixtures|mocks)\/|\.(?:test|spec)\.[a-z]+$|_test\.py$|test_[^/]+\.py$/;
const BARREL_FILE_RE = /(?:^|\/)(?:index\.(?:ts|tsx|js|mjs)|__init__\.py)$/;

const TS_EXPORT_RE =
  /^\+\s*export\s+(?:async\s+)?(?:function|const|let|class|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\b/;
const PY_DEF_RE = /^\+\s*(?:async\s+)?(?:def|class)\s+([A-Za-z][A-Za-z0-9_]*)\b/;

export function isScopedSourceFile(relPath) {
  return TARGET_FILE_RE.test(relPath) && !TEST_PATH_RE.test(relPath) && !BARREL_FILE_RE.test(relPath);
}

const TS_REMOVED_EXPORT_RE =
  /^-\s*export\s+(?:async\s+)?(?:function|const|let|class|enum)\s+([A-Za-z_][A-Za-z0-9_]*)\b/;
const PY_REMOVED_DEF_RE = /^-\s*(?:async\s+)?(?:def|class)\s+([A-Za-z][A-Za-z0-9_]*)\b/;

export function extractAddedExportsFromDiff(diffText) {
  const added = [];
  const removed = new Set();
  let currentFile = null;
  for (const line of diffText.split("\n")) {
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice("+++ b/".length).trim();
      continue;
    }
    if (!currentFile || !isScopedSourceFile(currentFile)) continue;
    if (line.startsWith("+++") || line.startsWith("---")) continue;
    const isPy = currentFile.endsWith(".py");
    const rm = isPy ? PY_REMOVED_DEF_RE.exec(line) : TS_REMOVED_EXPORT_RE.exec(line);
    if (rm) {
      removed.add(`${currentFile}::${rm[1]}`);
      continue;
    }
    const m = isPy ? PY_DEF_RE.exec(line) : TS_EXPORT_RE.exec(line);
    if (m) {
      const symbol = m[1];
      // Skip private Python helpers (_helper)
      if (isPy && symbol.startsWith("_")) continue;
      added.push({ file: currentFile, symbol });
    }
  }
  const dedup = new Map();
  for (const item of added) {
    const key = `${item.file}::${item.symbol}`;
    if (removed.has(key)) continue; // modified existing export, not newly introduced
    dedup.set(key, item);
  }
  return [...dedup.values()];
}

export function loadAllowlist(root) {
  const abs = path.join(root, ALLOWLIST_REL);
  if (!fs.existsSync(abs)) return new Map();
  const parsed = JSON.parse(fs.readFileSync(abs, "utf8"));
  const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
  const map = new Map();
  for (const entry of entries) {
    if (!entry?.file || !entry?.symbol) continue;
    const reason = typeof entry.reason === "string" ? entry.reason.trim() : "";
    if (!reason) continue;
    map.set(`${entry.file}::${entry.symbol}`, reason);
  }
  return map;
}

function walkNonTestFiles(root) {
  const scanDirs = ["apps", "packages", "services", "scripts"];
  const exts = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py"]);
  const out = [];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of readListedDir(dir, { withFileTypes: true })) {
      if (
        entry.name === "node_modules" ||
        entry.name === "dist" ||
        entry.name === ".next" ||
        entry.name === "__pycache__" ||
        entry.name === ".venv"
      ) {
        continue;
      }
      const abs = path.join(dir, entry.name);
      const rel = path.relative(root, abs).replaceAll("\\", "/");
      if (entry.isDirectory()) {
        if (TEST_PATH_RE.test(`${rel}/`)) continue;
        walk(abs);
      } else if (exts.has(path.extname(entry.name)) && !TEST_PATH_RE.test(rel)) {
        out.push({ abs, rel });
      }
    }
  };
  for (const d of scanDirs) walk(path.join(root, d));
  return out;
}

export function evaluateWiringGate({ root = DEFAULT_ROOT, addedExports, allowlist }) {
  const list = allowlist ?? loadAllowlist(root);
  if (addedExports.length === 0) {
    return { ok: true, checked: 0, allowlisted: 0, unwired: [] };
  }
  const nonTestFiles = walkNonTestFiles(root);
  const contentCache = new Map();
  const readCached = (abs) => {
    // A file removed since it was listed references nothing.
    if (!contentCache.has(abs)) contentCache.set(abs, readListedFile(abs) ?? "");
    return contentCache.get(abs);
  };

  let allowlisted = 0;
  const unwired = [];
  for (const item of addedExports) {
    const key = `${item.file}::${item.symbol}`;
    if (list.has(key)) {
      allowlisted += 1;
      continue;
    }
    const wordRe = new RegExp(`\\b${item.symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    let foundImporter = false;
    for (const candidate of nonTestFiles) {
      if (candidate.rel === item.file) continue;
      if (wordRe.test(readCached(candidate.abs))) {
        foundImporter = true;
        break;
      }
    }
    if (!foundImporter) {
      unwired.push(item);
    }
  }
  return { ok: unwired.length === 0, checked: addedExports.length, allowlisted, unwired };
}

export function runSelfTest() {
  const tmp = fs.mkdtempSync(path.join("/tmp", "wiring-gate-selftest-"));
  try {
    const srcFile = "packages/demo/src/feature.ts";
    fs.mkdirSync(path.join(tmp, "packages/demo/src"), { recursive: true });
    fs.writeFileSync(path.join(tmp, srcFile), "export function orphanFeature() { return 1; }\n");
    const added = extractAddedExportsFromDiff(
      `+++ b/${srcFile}\n+export function orphanFeature() { return 1; }\n`,
    );
    const failRes = evaluateWiringGate({ root: tmp, addedExports: added, allowlist: new Map() });
    if (failRes.ok || failRes.unwired.length !== 1) {
      throw new Error("Self-test failed: unwired export was not caught");
    }

    // Adding a test-only file must STILL fail the gate
    fs.mkdirSync(path.join(tmp, "packages/demo/src/__tests__"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, "packages/demo/src/__tests__/feature.test.ts"),
      "import { orphanFeature } from '../feature.js'; orphanFeature();\n",
    );
    const stillFail = evaluateWiringGate({ root: tmp, addedExports: added, allowlist: new Map() });
    if (stillFail.ok) {
      throw new Error("Self-test failed: test-only importer must not satisfy wiring gate");
    }

    // Adding a reason-backed allowlist entry passes
    const allowPass = evaluateWiringGate({
      root: tmp,
      addedExports: added,
      allowlist: new Map([[`${srcFile}::orphanFeature`, "Planned follow-up PR"]]),
    });
    if (!allowPass.ok) {
      throw new Error("Self-test failed: allowlisted export did not pass");
    }

    // Adding a real non-test importer passes without allowlist
    fs.mkdirSync(path.join(tmp, "apps/web/src"), { recursive: true });
    fs.writeFileSync(
      path.join(tmp, "apps/web/src/page.tsx"),
      "import { orphanFeature } from '@aivo/demo'; export default () => orphanFeature();\n",
    );
    const wiredPass = evaluateWiringGate({ root: tmp, addedExports: added, allowlist: new Map() });
    if (!wiredPass.ok) {
      throw new Error("Self-test failed: wired export did not pass");
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes("--self-test")) {
    runSelfTest();
    console.log("check-wiring-gate: --self-test PASSED");
    return;
  }
  const baseIdx = argv.indexOf("--base");
  const baseRef = baseIdx >= 0 && argv[baseIdx + 1] ? argv[baseIdx + 1] : "HEAD~1";

  let diffText = "";
  try {
    diffText = execFileSync("git", ["diff", "--unified=0", `${baseRef}...HEAD`], {
      cwd: DEFAULT_ROOT,
      encoding: "utf8",
      maxBuffer: 25 * 1024 * 1024,
    });
  } catch (err) {
    console.error(`check-wiring-gate: git diff against ${baseRef} failed: ${err.message}`);
    process.exit(2);
  }

  const addedExports = extractAddedExportsFromDiff(diffText);
  const result = evaluateWiringGate({ root: DEFAULT_ROOT, addedExports });
  if (!result.ok) {
    console.error("FAIL: unwired new exports detected (Rule 7 — reachable or it does not exist):");
    for (const item of result.unwired) {
      console.error(`  - ${item.file} :: ${item.symbol}`);
    }
    console.error(
      `Wire each export into a non-test caller or add a reason-backed entry to ${ALLOWLIST_REL}.`,
    );
    process.exit(1);
  }
  console.log(
    `PASS: check-wiring-gate verified ${result.checked} new export(s) (${result.allowlisted} allowlisted, 0 unwired).`,
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
