// One-time preservation import. Never overwrite already restored packages.
import fs from "node:fs";
import path from "node:path";

const original = ".migration-backup";
const inventory = new Map();
for (const dir of fs.readdirSync(`${original}/packages`)) {
  const file = `${original}/packages/${dir}/package.json`;
  if (fs.existsSync(file)) inventory.set(JSON.parse(fs.readFileSync(file)).name, dir);
}
const visited = new Set();
function preserve(name) {
  if (visited.has(name) || !inventory.has(name)) return;
  visited.add(name);
  const dir = inventory.get(name);
  const destination = `imported-packages/${dir}`;
  const pkg = JSON.parse(fs.readFileSync(`${original}/packages/${dir}/package.json`));
  for (const deps of [pkg.dependencies, pkg.devDependencies, pkg.peerDependencies]) {
    for (const [dependency, version] of Object.entries(deps ?? {})) {
      if (version.startsWith("workspace:")) preserve(dependency);
    }
  }
  if (fs.existsSync(destination)) return;
  fs.cpSync(`${original}/packages/${dir}`, destination, { recursive: true });
  const rewrite = value => {
    if (typeof value === "string" && value.includes("dist/")) {
      const candidate = value.replace("dist/", "src/").replace(/\.d\.ts$/, ".ts").replace(/\.js$/, ".ts");
      for (const variant of [candidate, candidate.replace(/\.ts$/, ".tsx")]) {
        if (fs.existsSync(path.join(destination, variant))) return variant;
      }
    }
    return value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, rewrite(item)]))
      : value;
  };
  pkg.exports = rewrite(pkg.exports);
  pkg.main = rewrite(pkg.main);
  pkg.types = rewrite(pkg.types);
  pkg.devDependencies = {};
  if (pkg.scripts) delete pkg.scripts.prepare;
  fs.writeFileSync(`${destination}/package.json`, JSON.stringify(pkg, null, 2) + "\n");
}
for (const service of ["identity-svc", "admin-svc", "billing-svc"]) {
  const source = `${original}/services/${service}`;
  const destination = `services/${service}`;
  if (fs.existsSync(destination)) throw new Error(`Refusing to overwrite ${destination}`);
  const pkg = JSON.parse(fs.readFileSync(`${source}/package.json`));
  for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
    if (version.startsWith("workspace:")) preserve(name);
  }
  fs.cpSync(source, destination, { recursive: true });
  // Retain test sources without installing Docker-based legacy test harnesses.
  pkg.devDependencies = { tsx: "catalog:", typescript: "~5.9.2", "@types/node": "catalog:" };
  pkg.scripts.dev = "tsx src/index.ts";
  fs.writeFileSync(`${destination}/package.json`, JSON.stringify(pkg, null, 2) + "\n");
}
for (const dependency of ["@aivo/language-picker"]) preserve(dependency);
fs.mkdirSync("artifacts/api-server/staff", { recursive: true });
for (const dir of ["app", "lib", "components", "i18n"]) {
  const source = `${original}/apps/platform-admin/src/${dir}`;
  if (fs.existsSync(source)) fs.cpSync(source, `artifacts/api-server/staff/${dir}`, { recursive: true });
}
fs.cpSync(`${original}/apps/platform-admin/messages`, "artifacts/api-server/staff/messages", { recursive: true });
console.log(`Restored three original services and resolved ${visited.size} shared packages without replacing existing packages.`);
