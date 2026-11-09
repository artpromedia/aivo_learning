#!/usr/bin/env node
/**
 * check-no-not-wired-exports.mjs  (gate key: no-not-wired-exports)
 *
 * PR3-P1-06 class of defect: a production api.* export whose ENTIRE body is an
 * unconditional `unavailable<...>("*_NOT_WIRED"|"*_NOT_IMPLEMENTED", ...)` is a
 * permanent dead-end — the capability is advertised but no backend path exists.
 * A legitimate `viaService(...)`/`viaServiceWrite(...)`/`call(...)`/`fetch(...)`
 * with an unavailable() FALLBACK is fine (there is a real network path first).
 *
 * P0 per unconditional NOT_WIRED/NOT_IMPLEMENTED export outside the shrinking
 * allowlist below. The allowlist may only shrink; adding to it requires a
 * tracking comment naming the backlog item.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const SCRIPT_NAME = "check-no-not-wired-exports";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// Exports still awaiting a backend. MUST only shrink.
const ALLOW = new Set([
  // (empty — connectAccount/disconnectAccount were implemented in PR3)
]);

const TARGETS = ["apps/web/src/lib/api/index.ts"];

const findings = [];
function push(severity, file, line, message, evidence) {
  findings.push({ severity, file, line, message, evidence: evidence || "" });
}
function lineOf(text, idx) {
  return text.slice(0, idx).split("\n").length;
}

for (const rel of TARGETS) {
  const file = path.join(ROOT, rel);
  if (!fs.existsSync(file)) continue;
  const src = fs.readFileSync(file, "utf8");
  // export const <name> = (...args) => <body up to the terminating ;>
  const re = /export const (\w+)\s*=\s*(?:async\s*)?\([^)]*\)(?::[^=]*)?\s*=>\s*/g;
  let m;
  while ((m = re.exec(src))) {
    const name = m[1];
    // Body: from arrow to the matching statement end (balanced parens scan).
    let i = re.lastIndex;
    let depth = 0;
    let end = i;
    for (; end < src.length; end++) {
      const ch = src[end];
      if (ch === "(" || ch === "{" || ch === "[") depth++;
      else if (ch === ")" || ch === "}" || ch === "]") depth--;
      else if (ch === ";" && depth <= 0) break;
    }
    const body = src.slice(i, end);
    const isNotWired = /\bunavailable\s*<[^>]*>\s*\(\s*["'][A-Z0-9_]*(?:NOT_WIRED|NOT_IMPLEMENTED)["']/.test(body);
    if (!isNotWired) continue;
    const hasRealPath = /\bviaService(?:Write)?\s*[<(]|\bcall\s*<|\bfetch\s*\(|\bdownloadArtifact\s*\(/.test(body);
    if (hasRealPath) continue; // network-first with honest fallback — fine
    if (ALLOW.has(name)) continue;
    push(
      "P0",
      rel,
      lineOf(src, m.index),
      `api.${name}: entire body is an unconditional *_NOT_WIRED/*_NOT_IMPLEMENTED unavailable() — a permanently dead production capability. Implement the backend or remove the export.`,
      body.slice(0, 120),
    );
  }
}

const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
const report = { script: SCRIPT_NAME, ran_at: null, findings, summary };
fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");
if (JSON_OUT) {
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} else {
  if (!QUIET) console.log("check-no-not-wired-exports — permanent NOT_WIRED production exports");
  for (const f of findings) console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
  console.log(`${summary.p0 + summary.p1 > 0 ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
}
process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
