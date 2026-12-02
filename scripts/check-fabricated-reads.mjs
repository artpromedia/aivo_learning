#!/usr/bin/env node
/**
 * check-fabricated-reads.mjs  (gate key: no-fabricated-read-fallbacks)
 *
 * RS-P1-03 regression gate. A `viaService` / `viaServiceWrite` read whose
 * payload carries real identity / mastery / IEP / KPI / billing data must NOT
 * fall back to fabricated PLAUSIBLE content when the owning service is
 * unavailable. An unreachable service must surface an honest empty state
 * (`ok([])`, `ok(undefined)`, all-null/all-zero) or a typed unavailable error
 * (`unavailableRead(...)`) — never a real-looking-but-false record such as
 * `{ learnerName: "Student", masteryPct: 0, hasIep: false, generatedAt: new Date()... }`.
 *
 * Heuristic (scans apps/web/src/lib/api/**):
 *   For every `() => ok<...>( <payload> )` fallback argument, flag it if the
 *   payload contains:
 *     • a non-empty STRING LITERAL on a HUMAN-IDENTITY / label field
 *       (name / title / label / description / *Name), e.g. `learnerName: "Student"`, or
 *     • a fabricated timestamp (`new Date(`) — invented live-looking data.
 *   Honest zero-states pass: empty markers (`: ""`, `null`, `[]`, numbers) and
 *   genuine enum zero-values on non-identity fields (`plan: "free"`,
 *   `status: "active"`) are NOT identity/label fields and are not flagged.
 *
 * P1 fabricated_read_fallback — the fallback synthesises plausible data.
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

const SCRIPT_NAME = "check-fabricated-reads";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const SCAN_DIR = "apps/web/src/lib/api";

const findings = [];
function push(severity, file, line, message, evidence) {
  findings.push({ severity, file, line, message, evidence: evidence || "" });
}

function walk(dir, out = []) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) return out;
  for (const name of readListedDir(abs)) {
    const rel = `${dir}/${name}`;
    const st = statListed(path.join(ROOT, rel));
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) walk(rel, out);
    else if (/\.ts$/.test(name) && !/\.test\.ts$/.test(name)) out.push(rel);
  }
  return out;
}

/** Extract the balanced `( ... )` argument list starting at `open` (index of "("). */
function balanced(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "(") depth++;
    else if (c === ")") {
      depth--;
      if (depth === 0) return src.slice(open + 1, i);
    }
  }
  return src.slice(open + 1);
}

function lineOf(text, idx) {
  return text.slice(0, idx).split("\n").length;
}

function run() {
  const files = walk(SCAN_DIR);
  // Match a fallback arrow returning ok<...>( : `() => ok<Type>(`  (also
  // tolerates `() => Promise.resolve(ok<...>(`).
  const re = /\(\)\s*=>\s*(?:Promise\.resolve\(\s*)?ok<[^>]*>\(/g;

  for (const file of files) {
    const src = readListedFile(path.join(ROOT, file));
    if (src === null) continue; // listed, then removed: nothing to scan
    for (const m of src.matchAll(re)) {
      const open = m.index + m[0].length - 1; // index of the "(" after ok<...>
      const payload = balanced(src, open);
      // Non-empty string literal on a HUMAN-IDENTITY / label field only —
      // enum zero-values on non-identity fields (plan:"free") are honest.
      const nonEmptyStr = payload.match(
        /\b(?:name|title|label|description|[A-Za-z]*[Nn]ame)\s*:\s*"([^"]+)"/,
      );
      const fabricatedDate = /new Date\s*\(/.test(payload);
      if (nonEmptyStr || fabricatedDate) {
        const reason = nonEmptyStr
          ? `hardcoded identity/label value "${nonEmptyStr[1]}"`
          : "fabricated timestamp (new Date())";
        push(
          "P1",
          file,
          lineOf(src, m.index),
          `read fallback synthesises plausible data (${reason}) — an unavailable service must return an honest empty state or unavailableRead(...), never a real-looking record`,
          m[0].trim() + " … " + (nonEmptyStr ? nonEmptyStr[0] : "new Date()"),
        );
      }
    }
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
    findings: deduped.sort((a, b) => (a.file !== b.file ? a.file.localeCompare(b.file) : a.line - b.line)),
    summary,
  };
  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) console.log(`check-fabricated-reads — ${files.length} api files scanned`);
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
