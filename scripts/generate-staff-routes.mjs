import fs from "node:fs";
const root = "artifacts/api-server/staff/app/api";
const files = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(file);
    else if (entry.name === "route.ts") files.push(file);
  }
}
walk(root);
const routes = files.map(file => {
  const relative = file.slice(root.length).replace(/\/route.ts$/, "");
  const catchalls = [...relative.matchAll(/\[\.\.\.(\w+)\]/g)].map(match => match[1]);
  const pattern = relative.replace(/\[\.\.\.(\w+)\]/g, "*$1").replace(/\[(\w+)\]/g, ":$1");
  return { file, pattern, catchalls };
}).sort((a, b) => Number(a.pattern.includes("*")) - Number(b.pattern.includes("*")));
fs.writeFileSync("artifacts/api-server/src/staff-routes.ts",
  "// Generated from preserved staff handlers; do not hand-edit.\nexport const staffRoutes = [\n" +
  routes.map(route => `  {pattern:${JSON.stringify(route.pattern)},catchalls:${JSON.stringify(route.catchalls)},load:()=>import(${JSON.stringify("../staff/app/api" + route.file.slice(root.length))})},`).join("\n") + "\n];\n");
