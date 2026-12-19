// Heuristic: match every template-literal key prefix's existing values against
// string-literal enums declared in packages/*/src and services/*/src.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
const root = process.argv[2];
const scan = JSON.parse(readFileSync(process.argv[3], "utf8"));
function walk(dir, out = []) {
  let names; try { names = readdirSync(dir); } catch { return out; }
  for (const n of names) {
    if (n === "node_modules" || n === "dist" || n.startsWith(".") || n === "generated") continue;
    const p = join(dir, n); const s = statSync(p);
    if (s.isDirectory()) walk(p, out); else if (/\.ts$/.test(n) && !/\.(test|spec)\./.test(n)) out.push(p);
  }
  return out;
}
const files = [];
for (const top of ["packages", "services"]) for (const d of readdirSync(join(root, top))) walk(join(root, top, d, "src"), files);
for (const d of ["apps/web/src/lib", "apps/web/src/server"]) walk(join(root, d), files);
const enums = [];
const arr = /export\s+const\s+(\w+)\s*(?::[^=]+)?=\s*\[([^\]]*)\]\s*as\s+const/g;
const union = /export\s+type\s+(\w+)\s*=([^;=]{0,2000});/g;
for (const f of files) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(arr)) { const vals = [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]); if (vals.length >= 2) enums.push({ name: m[1], file: relative(root, f), vals }); }
  for (const m of src.matchAll(union)) { if (!/^[\s|"\w\-.:]*$/.test(m[2])) continue; const vals = [...m[2].matchAll(/"([^"]+)"/g)].map((x) => x[1]); if (vals.length >= 2) enums.push({ name: m[1], file: relative(root, f), vals }); }
}
const out = [];
for (const c of scan.template) {
  if (c.guarded || c.exprs.length !== 1) continue;
  const V = new Set(c.values.map((v) => v));
  if (V.size < 2) continue;
  let best = null;
  for (const e of enums) {
    const inter = e.vals.filter((v) => V.has(v)).length;
    const missing = e.vals.filter((v) => !V.has(v));
    if (inter >= 2 && inter / V.size >= 0.6 && missing.length && missing.length <= e.vals.length) {
      const score = inter / e.vals.length;
      if (!best || score > best.score) best = { e, inter, missing, score };
    }
  }
  if (best) out.push(`${c.file}:${c.line} ${c.tpl} <- ${best.e.name} (${best.e.file}) missing: ${best.missing.join(",")}`);
}
console.log(out.join("\n"));
console.error(enums.length + " enums, " + out.length + " candidate gaps");
