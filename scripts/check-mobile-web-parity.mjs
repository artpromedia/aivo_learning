import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const appDir = path.join(root, "apps", "web", "src", "app");
const parityPath = path.join(root, "apps", "mobile", "src", "routeParity.ts");
const appTsxPath = path.join(root, "apps", "mobile", "App.tsx");

const roles = ["learner", "parent", "caregiver", "teacher", "therapist"];

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const p = path.join(dir, entry);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (entry === "page.tsx") out.push(p);
  }
  return out;
}

function webRouteKey(file, role) {
  const roleDir = path.join(appDir, role);
  const rel = path.relative(roleDir, path.dirname(file)).split(path.sep).join("/");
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
const failures = [];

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
for (const component of components) {
  if (component === "StandardPage") continue;
  if (!appTsx.includes(`<${component}`) && !appTsx.includes(`import { ${component} }`)) {
    failures.push(`Mobile parity component ${component} is not routed/imported in apps/mobile/App.tsx`);
  }
}

if (failures.length) {
  console.error("Mobile/web parity check failed:");
  for (const f of failures) console.error(`- ${f}`);
  process.exit(1);
}

console.log("Mobile/web parity check passed.");
console.log(`Checked ${roles.length} role groups against ${path.relative(root, appDir)}.`);
