// Read-only scanner: resolves useTranslations/getTranslations namespaces per file and
// checks static + template-literal message keys against the web (and mobile overlay) catalogs.
// Usage: node scan-keys.mjs <repoRoot> [--only-prefix=dir,dir]
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.argv[2];
const webMsgDir = join(root, "apps/web/messages");
const mobMsgDir = join(root, "apps/mobile/src/messages");
const locales = ["en", "es", "fr", "de", "pt", "zh", "ja", "ko", "ar", "hi"];
const load = (p) => JSON.parse(readFileSync(p, "utf8"));
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = k in base ? merge(base[k], v) : v;
  return out;
}
function webCatalog(loc) {
  const base = load(join(webMsgDir, `${loc}.json`));
  const access = load(join(webMsgDir, "access", `${loc}.json`));
  return { ...base, auth: { ...(base.auth || {}), access } };
}
const web = Object.fromEntries(locales.map((l) => [l, webCatalog(l)]));
const mob = Object.fromEntries(locales.map((l) => [l, merge(web[l], load(join(mobMsgDir, `${l}.json`)))]));

function flatten(obj, prefix = "", out = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (isObj(v)) { out.set(p, "obj"); flatten(v, p, out); }
    else out.set(p, v);
  }
  return out;
}
const flat = {
  web: Object.fromEntries(locales.map((l) => [l, flatten(web[l])])),
  mob: Object.fromEntries(locales.map((l) => [l, flatten(mob[l])])),
};
// Locale-only (not English-fallback) flats to detect missing translations.
const rawLocale = Object.fromEntries(locales.map((l) => [l, flatten(load(join(webMsgDir, `${l}.json`)))]));

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    const s = statSync(p);
    if (s.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(name) && !/\.(test|spec|stories)\./.test(name) && !p.includes("__tests__")) out.push(p);
  }
  return out;
}
const files = [...walk(join(root, "apps/web/src")), ...walk(join(root, "apps/mobile/src"))];

const results = { missingStatic: [], noMatchTemplate: [], template: [], unknownNs: 0 };
const nsDecl = /(?:const|let)\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:"([^"]*)"|'([^']*)'|\{[^}]*namespace:\s*["']([^"']+)["'][^}]*\}|)\s*\)/g;
for (const file of files) {
  const src = readFileSync(file, "utf8");
  const rel = relative(root, file);
  const isMobile = rel.startsWith("apps/mobile");
  const F = isMobile ? flat.mob.en : flat.web.en;
  const decls = [];
  for (const m of src.matchAll(nsDecl)) decls.push({ v: m[1], ns: m[2] ?? m[3] ?? m[4] ?? "", at: m.index });
  if (!decls.length) continue;
  const vars = new Map(decls.map((d) => [d.v, d.ns]));
  const nsAt = (v, idx) => { let best = null; for (const d of decls) if (d.v === v && d.at < idx) best = d; return best ? best.ns : null; };
  const lines = src.split("\n");
  for (const [v] of vars) {
    const call = new RegExp(`(?<![\\w.])${v}(?:\\.(rich|raw|markup|has))?\\(\\s*(\"([^\"]*)\"|'([^']*)'|\`([^\`]*)\`)`, "g");
    for (const m of src.matchAll(call)) {
      const line = src.slice(0, m.index).split("\n").length;
      const ns = nsAt(v, m.index);
      if (ns === null) { results.unknownNs++; continue; }
      const method = m[1] || "";
      const key = m[3] ?? m[4];
      const tpl = m[5];
      const full = (k) => (ns ? `${ns}.${k}` : k);
      if (key !== undefined) {
        if (method === "has") continue;
        const val = F.get(full(key));
        if (val === undefined || (val === "obj" && method !== "raw")) {
          results.missingStatic.push({ file: rel, line, key: full(key), method, reason: val === "obj" ? "resolves to object" : "missing" });
        }
      } else if (tpl !== undefined && tpl.includes("${")) {
        const parts = tpl.split(/\$\{[^}]*\}/);
        const exprs = [...tpl.matchAll(/\$\{([^}]*)\}/g)].map((x) => x[1]);
        const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp("^" + esc(ns ? ns + "." : "") + parts.map(esc).join("([^.]+(?:\\.[^.]+)*?)") + "$");
        const matches = [];
        for (const [k, val] of F) if (val !== "obj" || method === "raw") { const mm = re.exec(k); if (mm) matches.push(mm.slice(1).join("|")); }
        const guarded = /\.has\(/.test(lines.slice(Math.max(0, line - 3), line + 1).join("\n"));
        const entry = { file: rel, line, tpl: full(tpl), exprs, matched: matches.length, values: matches.slice(0, 40), guarded };
        results.template.push(entry);
        if (!matches.length) results.noMatchTemplate.push(entry);
      }
    }
  }
}
// Locale gaps for keys under learner-facing namespaces.
const gapNs = ["learningExperience", "learnerStage", "learner", "learnerStageRuntime", "todayTasks", "studioAccess", "choiceShell", "generatedLessonWorkspace", "subjectNames"];
const gaps = {};
for (const l of locales.filter((x) => x !== "en")) {
  const missing = [];
  for (const [k, v] of flat.web.en) if (v !== "obj" && gapNs.some((n) => k.startsWith(n + ".")) && !rawLocale[l].has(k)) missing.push(k);
  gaps[l] = missing.length;
}
results.localeGaps = gaps;
writeFileSync(process.argv[3] || "/dev/stdout", JSON.stringify(results, null, 1));
console.error(`static missing: ${results.missingStatic.length}; template calls: ${results.template.length}; no-match templates: ${results.noMatchTemplate.length}`);
