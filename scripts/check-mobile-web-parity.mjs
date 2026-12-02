import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stageParityFindings } from "./learner-stage-guardrails.mjs";
import { fileURLToPath } from "node:url";
import { readListedDir, statListed } from "./ci/listed-files.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const SCRIPT_NAME = "check-mobile-web-parity";
const FINDINGS_FILE = path.join(root, ".sweep", `findings-${SCRIPT_NAME}.json`);
const appDir = path.join(root, "apps", "web", "src", "app");
const parityPath = path.join(root, "apps", "mobile", "src", "routeParity.ts");
const appTsxPath = path.join(root, "apps", "mobile", "App.tsx");

const roles = ["learner", "parent", "caregiver", "teacher", "therapist"];

// The caller checks each role directory exists. A path below it came from a
// listing and may have been removed since (scripts/ci/listed-files.mjs).
function walk(dir, list = readdirSync) {
  const out = [];
  for (const entry of list(dir)) {
    const p = path.join(dir, entry);
    const st = statListed(p);
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) out.push(...walk(p, readListedDir));
    else if (entry === "page.tsx") out.push(p);
  }
  return out;
}

function webRouteKey(file, role) {
  const roleDir = path.join(appDir, role);
  const rel = path
    .relative(roleDir, path.dirname(file))
    .split(path.sep)
    // Next.js route groups — "(app)", "(auth)" — never appear in URLs, so
    // parity keys must not contain them either.
    .filter((seg) => !(seg.startsWith("(") && seg.endsWith(")")))
    .join("/");
  return rel === "" ? "" : rel;
}

function parseParity() {
  const text = readFileSync(parityPath, "utf8");
  const out = {};
  for (const role of roles) {
    const start = text.indexOf(`  ${role}: {`);
    if (start === -1) throw new Error(`Missing parity block for ${role}`);
    const nextStarts = roles
      .map((r) => text.indexOf(`  ${r}: {`, start + 1))
      .filter((n) => n !== -1);
    const end = nextStarts.length ? Math.min(...nextStarts) : text.indexOf("};", start);
    const block = text.slice(start, end);
    out[role] = new Set([...block.matchAll(/^\s{4}(?:"([^"]*)"|([A-Za-z0-9_-]+)):\s*\{/gm)].map((m) => m[1] ?? m[2]));
  }
  return out;
}

const parity = parseParity();
const appTsx = readFileSync(appTsxPath, "utf8");
const failures = stageParityFindings().map((finding) => `${finding.file}: ${finding.message}`);

for (const role of roles) {
  const roleDir = path.join(appDir, role);
  if (!existsSync(roleDir)) continue;
  const webRoutes = walk(roleDir).map((file) => webRouteKey(file, role)).sort();
  for (const route of webRoutes) {
    if (!parity[role].has(route)) failures.push(`${role}/${route || "(index)"} is missing from mobile route parity`);
  }
  for (const route of parity[role]) {
    if (!webRoutes.includes(route)) failures.push(`${role}/${route || "(index)"} is declared in mobile parity but no web route exists`);
  }
}

const parityText = readFileSync(parityPath, "utf8");
const components = new Set([...parityText.matchAll(/component:\s*"([^"]+)"/g)].map((m) => m[1]));
// Pre-auth surfaces (reset-password, the signed-out invite path) are hosted by
// the Login screen rather than the authenticated shell, so their components
// route through Login.tsx — accepted alongside App.tsx.
const loginTsx = readFileSync(path.join(root, "apps/mobile/src/screens/Login.tsx"), "utf8");
for (const component of components) {
  const routed = [appTsx, loginTsx].some(
    (src) => src.includes(`<${component}`) || src.includes(`import { ${component} }`) || src.includes(`${component},`),
  );
  if (!routed) {
    failures.push(`Mobile parity component ${component} is not routed/imported in apps/mobile/App.tsx`);
  }
}

const findings = failures.map((message) => ({ severity: "P1", message }));
const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) summary[f.severity.toLowerCase()]++;
mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ script: SCRIPT_NAME, ran_at: null, findings, summary }, null, 2) + "\n");

if (failures.length) {
  console.error("Mobile/web parity check failed:");
  for (const f of failures) console.error(`- ${f}`);
  process.exit(1);
}

console.log("Mobile/web parity check passed.");
console.log(`Checked ${roles.length} role groups against ${path.relative(root, appDir)}.`);
