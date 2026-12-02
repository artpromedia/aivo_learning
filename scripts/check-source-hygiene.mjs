#!/usr/bin/env node
/**
 * check-source-hygiene.mjs
 *
 * Guards production source roots against residue that should never ship:
 *   - scratch/truncated source fragments (code stored in .txt files, e.g. the
 *     removed apps/platform-admin/src/lib/platform-api/check1.txt)
 *   - editor backups and swap files (*.orig, *.rej, *.bak, *.swp, *.swo, *~)
 *   - OS junk (.DS_Store, Thumbs.db)
 *   - unresolved merge-conflict markers inside source files
 *   - stray patch fragments (diff --git / @@ hunks) saved as source
 *   - scratch-named files (scratch.*, temp1.*, check1.*, untitled.*)
 *
 * Scope: every production source root across the four apps, all services,
 * and shared packages. Test fixtures that legitimately need .txt files can be
 * placed under __fixtures__/ or __tests__/ (excluded below).
 *
 * Output:
 *   - Human: "[P1] path  message"
 *   - JSON:  .sweep/findings-check-source-hygiene.json (ran_at always null)
 *
 * Flags:
 *   --json        emit machine-readable JSON to stdout
 *   --repo <dir>  audit the tree rooted at <dir> (default: this checkout).
 *                 Findings paths and the .sweep/ report are relative to it.
 *                 The mutation tests plant their probes in a scratch root and
 *                 point the auditor there, so no probe exists in the checkout.
 *
 * Exit: 1 if any finding, else 0; 2 if --repo is not a directory. There is no
 * allowlist: residue is removed, not waived.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const DEFAULT_ROOT = path.resolve(path.dirname(__filename), "..");

const SCRIPT_NAME = "check-source-hygiene";

const argv = process.argv.slice(2);
const args = new Set(argv);
const JSON_OUT = args.has("--json");

// --repo <dir>. A missing or non-directory value is a usage error, never a
// fallback: a scan of nothing would report PASS.
const repoIdx = argv.indexOf("--repo");
const ROOT = repoIdx >= 0 ? path.resolve(argv[repoIdx + 1] ?? "") : DEFAULT_ROOT;
if (repoIdx >= 0 && !(argv[repoIdx + 1] && fs.statSync(ROOT, { throwIfNoEntry: false })?.isDirectory())) {
  console.error(`${SCRIPT_NAME}: --repo needs an existing directory, got ${JSON.stringify(argv[repoIdx + 1] ?? null)}`);
  process.exit(2);
}

const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// Every production source root. Apps scan their whole tree (config residue is
// just as dangerous as src/ residue); services and packages scan src/.
const SCAN_ROOTS = [
  "apps/web",
  "apps/platform-admin",
  "apps/help-center",
  "apps/mobile",
  "services",
  "packages",
];

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.next/",
  "/.turbo/",
  "/.expo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/.venv/",
  "/venv/",
  "/site-packages/",
  "/__fixtures__/",
  "/__snapshots__/",
  "/.sweep/",
  "/public/", // static assets (robots.txt and friends are legitimate)
  "/messages/", // locale JSON trees
  "/test-results/",
  "/playwright-report/",
];

// File names/extensions that are residue wherever they appear.
const RESIDUE_EXT = [".orig", ".rej", ".bak", ".swp", ".swo", ".tmp.ts", ".tmp.tsx", ".tmp.js"];
const RESIDUE_NAMES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);
const SCRATCH_NAME_RE = /^(?:scratch|temp\d*|tmp\d*|check\d+|untitled\d*|new\s?file\d*|foo|bar|baz|asdf|test\d+)\.(?:txt|ts|tsx|js|jsx|mjs)$/i;

// Code fingerprints that make a .txt file "truncated source", not prose.
const CODE_IN_TXT_RE = /^\s*(?:import\s.+from\s|export\s+(?:const|function|class|type|interface|default)\b|function\s+\w+\s*\(|const\s+\w+\s*[:=]|class\s+\w+\b|interface\s+\w+\b)/m;

// Unresolved merge-conflict markers. All three parts must be present to flag,
// so legitimate '=======' underlines in comments never fire.
const CONFLICT_OPEN = /^<{7}(?: |$)/m;
const CONFLICT_MID = /^={7}$/m;
const CONFLICT_CLOSE = /^>{7}(?: |$)/m;

// Patch fragments saved as source files.
const PATCH_FRAGMENT_RE = /^diff --git a\/.+ b\/|^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@|^\+{3} b\//m;

const SOURCE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".sql", ".css", ".yaml", ".yml"]);

function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  return EXCLUDE_SUBPATHS.some((sub) => slashed.includes(sub));
}

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (isExcluded(full + "/")) continue;
      walk(full, out);
    } else if (entry.isFile() && !isExcluded(full)) {
      out.push(full);
    }
  }
}

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

const findings = [];
function push(file, message, evidence = "") {
  findings.push({ severity: "P1", file: relativize(file), line: 0, message, evidence: evidence.trim().slice(0, 200) });
}

function run() {
  const files = [];
  for (const sub of SCAN_ROOTS) {
    const full = path.join(ROOT, sub);
    if (fs.existsSync(full)) walk(full, files);
  }

  for (const file of files) {
    const base = path.basename(file);
    const ext = path.extname(file);
    const rel = relativize(file);

    if (RESIDUE_NAMES.has(base)) {
      push(file, `OS junk file "${base}" under a production source root`);
      continue;
    }
    if (base.endsWith("~") || RESIDUE_EXT.some((e) => base.endsWith(e))) {
      push(file, `editor backup/merge residue "${base}" under a production source root`);
      continue;
    }
    if (SCRATCH_NAME_RE.test(base) && /\/src\//.test("/" + rel)) {
      push(file, `scratch-named file "${base}" under a production src/ tree`);
      continue;
    }

    // Truncated source stored as .txt inside a src/ tree.
    if (ext === ".txt" && /\/src\//.test("/" + rel)) {
      let text = "";
      try {
        text = fs.readFileSync(file, "utf8");
      } catch {
        /* unreadable → skip */
      }
      if (CODE_IN_TXT_RE.test(text)) {
        push(file, "TypeScript/JavaScript source stored in a .txt file (truncated source artifact)", text.split("\n")[0] ?? "");
        continue;
      }
    }

    // Conflict markers + patch fragments inside real source files.
    if (SOURCE_EXT.has(ext)) {
      let text = "";
      try {
        text = fs.readFileSync(file, "utf8");
      } catch {
        continue;
      }
      if (CONFLICT_OPEN.test(text) && CONFLICT_MID.test(text) && CONFLICT_CLOSE.test(text)) {
        push(file, "unresolved merge-conflict markers (<<<<<<< / ======= / >>>>>>>)");
      }
      if (ext !== ".sql" && PATCH_FRAGMENT_RE.test(text) && !/^#!/.test(text) && !rel.startsWith("scripts/")) {
        // Only flag when the file LOOKS like a saved patch (starts with diff/---/+++
        // or an @@ hunk within the first 5 lines) — not merely embeds a diff string.
        const head = text.split("\n").slice(0, 5).join("\n");
        if (PATCH_FRAGMENT_RE.test(head)) {
          push(file, "patch/diff fragment saved as a source file");
        }
      }
    }
  }

  const summary = { total: findings.length, p0: 0, p1: findings.length, p2: 0, p3: 0 };
  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings.sort((a, b) => a.file.localeCompare(b.file)),
    summary,
  };

  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    console.log(`${findings.length ? "FAIL" : "PASS"}: ${findings.length} hygiene finding(s) across ${files.length} files`);
  }

  process.exit(findings.length ? 1 : 0);
}

run();
