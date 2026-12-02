#!/usr/bin/env node
/**
 * check-no-placeholder-exports.mjs  (gate key: no-placeholder-exports)
 *
 * RS-P1-01 regression gate. Every export must produce a REAL downloadable
 * artifact (streamed bytes with a Content-Disposition, or a scoped signed URL).
 * This gate fails the release when production code re-introduces:
 *
 *   P0 placeholder_export_url  — an `export://…` placeholder return value
 *       (matched as the scheme followed by a path char, so prose/comments that
 *        merely name `export://` are not flagged).
 *   P1 fire_and_forget_export  — a UI handler that fires an export/download
 *       without awaiting it (`void api.export…`, `void api.download…`), which
 *       cannot gate a success toast on a confirmed artifact.
 *
 * Scans apps/**, services/**, packages/** production source (excludes tests).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-no-placeholder-exports";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const SCAN_ROOTS = ["apps", "services", "packages"];
const SKIP_DIRS = new Set(["node_modules", ".next", "dist", "build", "__tests__", ".turbo", "coverage"]);

const findings = [];
function push(severity, file, line, message, evidence) {
  findings.push({ severity, file, line, message, evidence: evidence || "" });
}

function walk(dir, out = []) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return out;
  for (const name of readListedDir(abs)) {
    if (SKIP_DIRS.has(name)) continue;
    const rel = `${dir}/${name}`;
    const st = statListed(path.join(ROOT, rel));
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) walk(rel, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !/\.spec\.(ts|tsx)$/.test(name)) out.push(rel);
  }
  return out;
}

function run() {
  const files = SCAN_ROOTS.flatMap((d) => walk(d));
  // A real placeholder return: the scheme immediately followed by a path char.
  // Prose like "never an `export://` placeholder" has a backtick/space after //.
  const placeholderRe = /export:\/\/[A-Za-z0-9{]/;
  const fireForgetRe = /\bvoid\s+(?:api|apiClient)\.(export|download)[A-Za-z0-9]*\s*\(/;

  for (const file of files) {
    const src = readListedFile(path.join(ROOT, file));
    if (src === null) continue; // listed, then removed: nothing to scan
    const lines = src.split("\n");
    lines.forEach((ln, i) => {
      const ph = ln.match(placeholderRe);
      if (ph) {
        push("P0", file, i + 1, "placeholder export URL (export://…) — an export must stream real bytes (Content-Disposition) or return a scoped signed URL, never a non-downloadable placeholder", ln.trim().slice(0, 160));
      }
      const ff = ln.match(fireForgetRe);
      if (ff) {
        push("P1", file, i + 1, "fire-and-forget export/download — the call must be awaited and its result checked so success feedback is gated on a confirmed artifact", ln.trim().slice(0, 160));
      }
    });
  }

  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const k = `${f.file}:${f.line}:${f.message}`;
    if (seen.has(k)) continue;
    seen.add(k);
    deduped.push(f);
  }
  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped.sort((a, b) =>
      a.severity !== b.severity ? a.severity.localeCompare(b.severity) : a.file !== b.file ? a.file.localeCompare(b.file) : a.line - b.line,
    ),
    summary,
  };
  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) console.log(`check-no-placeholder-exports — ${files.length} production source files scanned`);
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    console.log(`${fail ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
  }
  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
