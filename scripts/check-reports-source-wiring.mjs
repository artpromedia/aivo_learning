#!/usr/bin/env node
/**
 * check-reports-source-wiring.mjs  (gate key: reports:production-source-wiring)
 *
 * RS-P1-02 production readiness gate. A registered production report must not
 * depend on a `ServiceDataSource` method that is unimplemented — i.e. one whose
 * production body only ever throws `ReportSourceUnavailableError`. Such a report
 * ALWAYS fails at run time in production ("source not provisioned"), which is a
 * production-reachable semantic stub even though it fails loudly.
 *
 * Static analysis (no live services needed):
 *   1. Parse services/reports-svc/src/registry/data-source.ts, extract the
 *      ServiceDataSource class, and flag each method that ALWAYS throws
 *      ReportSourceUnavailableError (throws, with no data `return`).
 *   2. Parse the report registry (registry/*.reports.ts) for the data-source
 *      methods every registered report consumes (`ctx.dataSource.<m>()`).
 *   3. P0 for each consumed method that is always-throwing:
 *        production_report_source_unimplemented.
 *
 * The gate passes once each consumed source method returns real data. It does
 * NOT pass by deleting reports — see the report count in the summary line.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-reports-source-wiring";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const DS_PATH = "services/reports-svc/src/registry/data-source.ts";
const REGISTRY_DIR = "services/reports-svc/src/registry";

const findings = [];
function push(severity, file, line, message, evidence) {
  findings.push({ severity, file, line, message, evidence: evidence || "" });
}
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}
function lineOf(text, idx) {
  return text.slice(0, idx).split("\n").length;
}

/** Extract the balanced `{ ... }` block starting at the first `{` at/after `from`. */
function block(src, from) {
  const open = src.indexOf("{", from);
  if (open < 0) return "";
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(open + 1, i);
    }
  }
  return src.slice(open + 1);
}

function run() {
  const ds = read(DS_PATH);

  // 1. ServiceDataSource class body.
  const clsIdx = ds.search(/class\s+ServiceDataSource\b/);
  if (clsIdx < 0) {
    push("P0", DS_PATH, 1, "ServiceDataSource class not found — the production report data source is missing");
    return finish();
  }
  const clsBody = block(ds, clsIdx);
  const clsBase = ds.indexOf(clsBody);

  // Each `async name(...) { ... }` method in the class.
  const alwaysThrows = new Map(); // methodName -> line
  const methodRe = /async\s+([A-Za-z0-9_]+)\s*\([^)]*\)\s*:\s*[^\{]*\{/g;
  let m;
  while ((m = methodRe.exec(clsBody))) {
    const name = m[1];
    const body = block(clsBody, m.index + m[0].length - 1);
    const throws = /throw\s+new\s+ReportSourceUnavailableError/.test(body);
    // A real implementation returns data (a `return` that is not `return;`).
    const returnsData = /\breturn\s+[^;]/.test(body);
    if (throws && !returnsData) {
      alwaysThrows.set(name, lineOf(ds, clsBase + m.index));
    }
  }

  // 2. Methods consumed by registered reports.
  const consumed = new Map(); // method -> [{file,line}]
  for (const name of fs.readdirSync(path.join(ROOT, REGISTRY_DIR))) {
    if (!/\.reports\.ts$/.test(name)) continue;
    const rel = `${REGISTRY_DIR}/${name}`;
    const src = read(rel);
    for (const cm of src.matchAll(/(?:ctx|input)?\.?dataSource\.([A-Za-z0-9_]+)\s*\(/g)) {
      const method = cm[1];
      if (!consumed.has(method)) consumed.set(method, []);
      consumed.get(method).push({ file: rel, line: lineOf(src, cm.index) });
    }
  }

  // 3. Flag consumed methods that always throw in production.
  for (const [method, sites] of consumed) {
    if (!alwaysThrows.has(method)) continue;
    const where = sites.map((s) => `${s.file}:${s.line}`).join(", ");
    push(
      "P0",
      DS_PATH,
      alwaysThrows.get(method),
      `registered production report(s) depend on ServiceDataSource.${method}(), which is unimplemented (always throws ReportSourceUnavailableError) — the report always fails in production. Wire ${method}() to its owning service. Consumers: ${where}`,
      `ServiceDataSource.${method}()`,
    );
  }

  return finish();
}

function finish() {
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

  const report = { script: SCRIPT_NAME, ran_at: null, findings: deduped, summary };
  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) console.log("check-reports-source-wiring — production report data-source readiness");
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    console.log(`${fail ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
  }
  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
