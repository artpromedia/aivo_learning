#!/usr/bin/env node
// =============================================================================
// check-service-port-contract — every Node service must honor process.env.PORT
// =============================================================================
// The aivo-service helm chart injects PORT=3000 and the k8s probe + Service
// target port :3000. A service that binds only its own per-service port var
// (e.g. ADMIN_SVC_PORT default 3013) ignores PORT, binds the wrong port, and
// fails the :3000 startup probe — an invisible, fleet-wide crash-loop that
// took the entire backend deploy down (2026-07-08). This guard fails CI if any
// service computes its listen port without reading process.env.PORT first.
//
// Usage: node scripts/check-service-port-contract.mjs   (exit 1 on any finding)
import { readdirSync, readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const SERVICES_DIR = join(ROOT, "services");
const SCRIPT_NAME = "check-service-port-contract";
const FINDINGS_FILE = join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// Python services (FastAPI/uvicorn) honor PORT via their Dockerfile CMD, not TS.
const PY_MARKERS = ["pyproject.toml", "src/*/main.py"];
function isPythonService(dir) {
  return existsSync(join(dir, "pyproject.toml")) && !existsSync(join(dir, "package.json"));
}

// The listen-port assignment we expect to find in a Node service entrypoint.
const PORT_ASSIGN = /const\s+PORT\s*=\s*(?:Number\.)?parseInt\(([^;]*?),\s*10\s*\)/;

const findings = [];
for (const name of readdirSync(SERVICES_DIR)) {
  const dir = join(SERVICES_DIR, name);
  if (isPythonService(dir)) continue;
  let entry = null;
  for (const cand of ["src/index.ts", "src/server.ts"]) {
    if (existsSync(join(dir, cand))) { entry = join(dir, cand); break; }
  }
  if (!entry) continue; // not an HTTP service (e.g. a worker); nothing to check
  const src = readFileSync(entry, "utf8");
  const m = src.match(PORT_ASSIGN);
  if (!m) {
    // No `const PORT = parseInt(...)`. Only flag if it also never reads PORT
    // for its listen call — otherwise it uses a different (valid) idiom.
    if (!/process\.env\.PORT\b/.test(src)) {
      findings.push({ svc: name, entry, why: "no PORT-derived listen port found (does it read process.env.PORT?)" });
    }
    continue;
  }
  const expr = m[1];
  if (!/process\.env\.PORT\b/.test(expr)) {
    findings.push({ svc: name, entry, why: `listen port ignores process.env.PORT: ${expr.trim()}` });
  }
}

const reportFindings = findings.map((f) => ({
  severity: "P1",
  file: f.entry.replace(ROOT, "").replace(/^[/\\]/, ""),
  line: 1,
  message: `${f.svc}: ${f.why}`,
}));
const summary = { total: reportFindings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of reportFindings) summary[f.severity.toLowerCase()]++;
mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings: reportFindings, summary }, null, 2) + "\n");

if (findings.length === 0) {
  console.log("check-service-port-contract: PASS — every Node service honors process.env.PORT");
  process.exit(0);
}
console.error(`check-service-port-contract: FAIL — ${findings.length} service(s) do not honor process.env.PORT`);
for (const f of findings) {
  console.error(`  [P1] ${f.svc}: ${f.why}`);
  console.error(`       ${f.entry.replace(ROOT, "").replace(/^[/\\]/, "")}`);
}
console.error(
  "\nFix: read process.env.PORT first, e.g.\n" +
    '  const PORT = parseInt(process.env.PORT || process.env.<SVC>_PORT || "<default>", 10);\n' +
    "The helm chart injects PORT=3000 and probes :3000; a service that binds a different port crash-loops.",
);
process.exit(1);
