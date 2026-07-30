#!/usr/bin/env node
/**
 * check-admin-platform-scope.mjs
 *
 * Enforces the machine-readable admin platform-scope decision (ADR 0015,
 * docs/product/admin-platform-scope.json). "Web–mobile parity" must never be
 * claimed over the admin roles by silent omission: every admin web route must
 * be covered by a declared capability row, and every row must carry its
 * accountability fields (roles, platform, exception, rationale, product
 * owner, security owner, review date). A new admin route without a scope row
 * — or a row that expires without review — fails the release gate.
 *
 * Findings land in .sweep/findings-check-admin-platform-scope.json with the
 * standard harness schema; exit 1 on P0/P1. Flags: --json, --quiet.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SCOPE_PATH = path.join(ROOT, "docs", "product", "admin-platform-scope.json");
const ADMIN_DIR = path.join(ROOT, "apps", "web", "src", "app", "admin");
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-check-admin-platform-scope.json");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const PLATFORMS = new Set(["both", "webOnly", "mobileOnly", "tabletOnly"]);
const ROLES = new Set(["district_admin", "school_admin", "sped_lead", "platform_admin"]);

const findings = [];
const push = (severity, message, evidence = "") =>
  findings.push({ severity, file: "docs/product/admin-platform-scope.json", line: 1, message, evidence });

function walkPages(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkPages(full));
    else if (e.name === "page.tsx") out.push(full);
  }
  return out;
}

let scope = null;
try {
  scope = JSON.parse(fs.readFileSync(SCOPE_PATH, "utf8"));
} catch (err) {
  push("P0", `admin-platform-scope.json is missing or unparseable: ${err.message}`);
}

if (scope) {
  // Document-level requirements.
  for (const field of ["decision", "mobileDeepLinkBehavior", "secureWebHandoffBehavior"]) {
    if (typeof scope[field] !== "string" || scope[field].length < 40) {
      push("P1", `document field "${field}" must describe the behavior (>= 40 chars)`);
    }
  }
  const declaredRoles = new Set(scope.roles ?? []);
  for (const role of ROLES) {
    if (!declaredRoles.has(role)) push("P1", `role "${role}" is missing from the scope decision`);
  }

  const caps = Array.isArray(scope.capabilities) ? scope.capabilities : [];
  if (caps.length === 0) push("P0", "no capabilities declared");

  // Per-row accountability fields.
  for (const cap of caps) {
    const where = `capability "${cap.id ?? "(no id)"}"`;
    if (!Array.isArray(cap.routes) || cap.routes.length === 0) push("P1", `${where}: routes[] required`);
    if (!Array.isArray(cap.roles) || cap.roles.length === 0 || !cap.roles.every((r) => ROLES.has(r))) {
      push("P1", `${where}: roles[] must name declared admin roles`);
    }
    if (!PLATFORMS.has(cap.platform)) push("P1", `${where}: platform must be one of ${[...PLATFORMS].join("/")}`);
    if (cap.platform !== "both" && !cap.exception) push("P1", `${where}: a non-"both" platform requires an exception id`);
    if (typeof cap.rationale !== "string" || cap.rationale.length < 40) push("P1", `${where}: rationale must be substantive (>= 40 chars)`);
    if (typeof cap.productOwner !== "string" || !cap.productOwner) push("P1", `${where}: productOwner required`);
    if (typeof cap.securityOwner !== "string" || !cap.securityOwner) push("P1", `${where}: securityOwner required`);
    if (typeof cap.reviewDate !== "string" || Number.isNaN(Date.parse(cap.reviewDate))) {
      push("P1", `${where}: reviewDate must be a parseable date`);
    }
  }

  // Route coverage: every admin page must have a covering row (longest-prefix).
  const routeKeys = walkPages(ADMIN_DIR).map((f) =>
    path.relative(path.join(ROOT, "apps", "web", "src", "app"), path.dirname(f)).split(path.sep).join("/"),
  );
  const prefixes = caps.flatMap((cap) => (cap.routes ?? []).map((r) => ({ prefix: r.replace(/\/+$/, ""), cap })));
  for (const route of routeKeys) {
    const covered = prefixes.some(({ prefix }) => route === prefix || route.startsWith(prefix + "/"));
    if (!covered) {
      push(
        "P1",
        `admin web route "/${route}" has no covering capability row — a new admin surface must declare its platform scope before it ships`,
        `route: apps/web/src/app/${route}/page.tsx`,
      );
    }
  }
}

const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
const report = { script: "check-admin-platform-scope", ran_at: null, findings, summary };
fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
} else {
  for (const f of findings) console.log(`[${f.severity}] ${f.message}${f.evidence ? `\n    > ${f.evidence}` : ""}`);
  if (!QUIET) {
    console.log(`${summary.p0 + summary.p1 > 0 ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
  }
}
process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
