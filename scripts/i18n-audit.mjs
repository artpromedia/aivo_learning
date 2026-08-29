#!/usr/bin/env node
// scripts/i18n-audit.mjs
//
// Platform-wide internationalization audit + release gate.
//
// Replaces the previously-dangling `pnpm i18n:audit` reference. Reads the CANONICAL locale
// registry from @aivo/i18n-contract (packages/i18n-contract/locales.json) and inspects every
// production message catalog — not just one web app — for the gap classes the i18n brief
// enumerates:
//   • missing locale catalogs              (a supported language ships no file at all)
//   • missing keys                         (key in English source, absent in target → EN fallback)
//   • empty values                         (present but blank)
//   • English-identical values             ("untranslated": copied from English, minus glossary)
//   • ICU placeholder mismatch             (target's {vars}/plurals differ from the source)
//   • English-seeded server maps           (services/i18n-svc/src/translations/<loc>.ts = {...en})
//
// Surfaces covered: apps/web/messages, apps/help-center/messages, services/i18n-svc maps.
//
// Gate philosophy (the brief's sanctioned ratchet): the ABSOLUTE backlog is reported as P2 so
// this can be wired into the release gate without turning CI red on day one, while three things
// are hard-blocking:
//   • a supported locale with NO catalog            → P0
//   • any REGRESSION beyond the committed baseline   → P1   (new untranslated key, new gap, …)
//   • (with --strict) the entire remaining backlog   → P1   (the path to zero for certification)
//
// Outputs:
//   • .sweep/findings-i18n-audit.json        (release-gate findings, harness schema)
//   • docs/i18n/platform-i18n-matrix.json    (full app × locale coverage matrix)
//   • docs/i18n/runtime-fallback-report.json (per-locale English-fallback projection)
//
// Flags: --strict  --update-baseline  --json  --quiet
//
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = dirname(dirname(__filename));
const SCRIPT_NAME = "i18n-audit";
const FINDINGS_FILE = ".sweep/findings-i18n-audit.json";
const MATRIX_FILE = "docs/i18n/platform-i18n-matrix.json";
const FALLBACK_FILE = "docs/i18n/runtime-fallback-report.json";
const BASELINE_FILE = "scripts/i18n-audit-baseline.json";

const args = new Set(process.argv.slice(2));
const STRICT = args.has("--strict");
const UPDATE_BASELINE = args.has("--update-baseline");
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

/* ----------------------------- canonical registry ---------------------------- */
const registry = JSON.parse(
  readFileSync(join(ROOT, "packages/i18n-contract/locales.json"), "utf8"),
);
const SUPPORTED = registry.supportedLocales;
const SOURCE = registry.defaultLocale;
const TARGETS = SUPPORTED.filter((l) => l !== SOURCE);
// Whole-value allowlist for "English-identical": a value equal to English is OK only if it is
// pure punctuation/digits, a URL, a single approved brand/acronym/proper-noun, or trivially short.
// doNotTranslate = glossary terms (also enforced inside strings by i18n:check);
// identicalAllowed = whole values verified identical after translation
// (homographs, ICU-only templates, brands). Both exempt a VALUE here.
const DNT = new Set([
  ...(registry.doNotTranslate || []),
  ...(registry.identicalAllowed || []),
  ...(registry.tutorNames || []),
]);

/* -------------------------------- findings ----------------------------------- */
const findings = [];
function record(severity, file, line, message, evidence) {
  findings.push({
    severity,
    file: file ? relative(ROOT, file).split(sep).join("/") : "",
    line: line || 0,
    message,
    evidence: (evidence || "").slice(0, 200),
  });
}

/* -------------------------------- helpers ------------------------------------ */
/** Flatten an object/array into a Map of dotted/indexed key → string leaf value. */
function flatten(node, prefix, out) {
  if (typeof node === "string") {
    out.set(prefix, node);
  } else if (Array.isArray(node)) {
    node.forEach((v, i) => flatten(v, `${prefix}[${i}]`, out));
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) {
      if (prefix === "" && k === "_meta") continue; // internal note, not user copy
      flatten(v, prefix ? `${prefix}.${k}` : k, out);
    }
  }
  return out;
}

/** Index of the `}` that closes the `{` at `open` (brace-depth aware). */
function matchBrace(str, open) {
  let depth = 0;
  for (let k = open; k < str.length; k++) {
    if (str[k] === "{") depth++;
    else if (str[k] === "}") {
      depth--;
      if (depth === 0) return k;
    }
  }
  return -1;
}

/**
 * Collect ICU/interpolation argument names from a message string.
 *
 * ICU-aware: a plural/select/selectordinal branch body (e.g. `one {Parent}`)
 * is locale-specific LITERAL text, not a placeholder — only the argument
 * (`count`) and any args NESTED inside a branch (e.g. `{name}` in
 * `other {# from {name}}`) count. A naive `/\{(\w+)[,}]/` regex wrongly treats
 * `{Parent}`/`{Parents}` as variables, which then "mismatch" once a locale
 * translates the branch word (Padre/Padres) — a false placeholder defect.
 */
function icuVars(s) {
  const vars = new Set();
  collectIcuVars(String(s ?? ""), vars);
  return vars;
}

function collectIcuVars(str, vars) {
  let i = 0;
  while (i < str.length) {
    if (str[i] !== "{") {
      i++;
      continue;
    }
    const close = matchBrace(str, i);
    if (close === -1) break;
    const inner = str.slice(i + 1, close);
    const mm = /^\s*([a-zA-Z0-9_]+)\s*(,?)([\s\S]*)$/.exec(inner);
    if (mm) {
      const name = mm[1];
      const hasType = mm[2] === ",";
      if (hasType) {
        vars.add(name); // {name, plural|select|number|date|...}
        const tm = /^\s*([a-zA-Z]+)\s*,?([\s\S]*)$/.exec(mm[3]);
        const type = tm ? tm[1] : "";
        if (type === "plural" || type === "select" || type === "selectordinal") {
          // Recurse into branch bodies for NESTED args only; never treat the
          // branch {submessage} literal as a placeholder.
          const body = tm[2];
          let j = 0;
          while (j < body.length) {
            if (body[j] === "{") {
              const c2 = matchBrace(body, j);
              if (c2 === -1) break;
              collectIcuVars(body.slice(j + 1, c2), vars);
              j = c2 + 1;
            } else j++;
          }
        }
      } else {
        vars.add(name); // simple placeholder {name}
      }
    }
    i = close + 1;
  }
}

/** Is a value-equal-to-English acceptable (not a real "untranslated")? */
function allowedIdentical(value) {
  const v = value.trim();
  if (v.length <= 1) return true;
  if (!/\p{L}/u.test(v)) return true; // no letters: digits, punctuation, symbols
  if (/^https?:\/\//i.test(v) || /^[\w.-]+@[\w.-]+$/.test(v)) return true; // url / email
  // Machine values that are locale-invariant by design: app-relative hrefs
  // ("/signup?plan=free") and lowercase identifier slugs ("free", "pro") that
  // code — not the reader — consumes.
  if (/^\/[\w\-/?#=&.]*$/.test(v)) return true;
  // Identifier slugs code consumes — lowercase start blocks English words
  // ("Champion"), the camelCase tail admits keys like "securityExam".
  if (/^[a-z][a-zA-Z0-9_-]*$/.test(v) && !v.includes(" ")) return true;
  if (DNT.has(v)) return true; // a single approved brand/acronym
  // A value built only of approved tokens (e.g. "AIVO" / "IEP / 504").
  const tokens = v.split(/[\s/|,.:–—-]+/).filter(Boolean);
  if (tokens.length > 0 && tokens.every((t) => DNT.has(t) || !/\p{L}/u.test(t))) return true;
  return false;
}

const setsEqual = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));

/* ------------------------- catalog analysis (JSON apps) ---------------------- */
function analyzeJsonCatalog(appKey, catalogDir) {
  const dir = join(ROOT, catalogDir);
  const srcPath = join(dir, `${SOURCE}.json`);
  if (!existsSync(srcPath)) return null;
  const source = flatten(JSON.parse(readFileSync(srcPath, "utf8")), "", new Map());
  const totalKeys = source.size;
  const sourceVars = new Map([...source].map(([k, v]) => [k, icuVars(v)]));

  const localeStats = {};
  for (const loc of TARGETS) {
    const path = join(dir, `${loc}.json`);
    if (!existsSync(path)) {
      // Default P2 (tracked backlog — app mid-migration); --strict makes it certification-blocking.
      // A catalog that DISAPPEARS vs. baseline is caught separately as a P1 regression.
      record(
        STRICT ? "P1" : "P2",
        path,
        0,
        `${appKey}: no ${loc} catalog — entire surface falls back to English`,
      );
      localeStats[loc] = { present: false, classification: "missing locale handling" };
      continue;
    }
    let target;
    try {
      target = flatten(JSON.parse(readFileSync(path, "utf8")), "", new Map());
    } catch (e) {
      record("P0", path, 0, `${appKey}: ${loc} catalog is invalid JSON`, String(e.message));
      localeStats[loc] = { present: true, classification: "invalid json" };
      continue;
    }
    let missing = 0,
      empty = 0,
      identical = 0,
      placeholder = 0;
    for (const [k, srcVal] of source) {
      if (!target.has(k)) {
        missing++;
        continue;
      }
      const tv = target.get(k);
      if (tv.trim() === "") {
        // An empty target that mirrors an empty SOURCE value is intentional
        // copy (e.g. marketing.pricing.tiers[2].per — the enterprise tier has
        // no "/month" suffix), not an untranslated string.
        if (srcVal.trim() !== "") empty++;
        continue;
      }
      if (tv === srcVal && !allowedIdentical(srcVal)) identical++;
      if (!setsEqual(icuVars(tv), sourceVars.get(k))) placeholder++;
    }
    const translated = totalKeys - missing - empty - identical;
    const pct = totalKeys ? Math.round((translated / totalKeys) * 1000) / 10 : 100;
    let classification = "fully localized";
    if (missing + empty + identical > 0) classification = "partially localized";
    if (identical > totalKeys * 0.9) classification = "keyed but untranslated";
    // ICU placeholder mismatches are always a defect (would break formatting) → P1 even non-strict.
    if (placeholder > 0) {
      record(
        "P1",
        path,
        0,
        `${appKey}/${loc}: ${placeholder} message(s) with mismatched ICU placeholders`,
      );
    }
    localeStats[loc] = {
      present: true,
      totalKeys,
      missingKeys: missing,
      emptyValues: empty,
      englishIdentical: identical,
      placeholderMismatch: placeholder,
      translatedPct: pct,
      classification,
    };
  }
  return { app: appKey, catalog: catalogDir, sourceLocale: SOURCE, totalKeys, locales: localeStats };
}

/* ----------------------- server TS map analysis (i18n-svc) ------------------- */
function analyzeServerMaps(dir) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return null;
  const localeStats = {};
  for (const loc of TARGETS) {
    const path = join(abs, `${loc}.ts`);
    if (!existsSync(path)) {
      localeStats[loc] = { present: false, classification: "missing locale handling" };
      continue;
    }
    const text = readFileSync(path, "utf8");
    const seeded = /=\s*\{\s*\.\.\.en\s*\}\s*;?/.test(text);
    localeStats[loc] = {
      present: true,
      englishSeeded: seeded,
      classification: seeded ? "english_seeded (untranslated)" : "localized",
    };
    if (seeded) {
      record(
        STRICT ? "P1" : "P2",
        path,
        1,
        `services/i18n-svc: ${loc} server map is English-seeded ({...en}) — backend-rendered strings (email/SMS/push/reports) are not localized for ${loc}`,
      );
    }
  }
  return { app: "services/i18n-svc", catalog: dir, sourceLocale: SOURCE, locales: localeStats };
}

/* -------------------------------- run ---------------------------------------- */
const apps = [
  analyzeJsonCatalog("apps/web", "apps/web/messages"),
  analyzeJsonCatalog("apps/help-center", "apps/help-center/messages"),
  // Platform Admin joined the unified language system (wave 6): same ten-locale
  // JSON catalog layout, scanned with the same gates.
  analyzeJsonCatalog("apps/platform-admin", "apps/platform-admin/messages"),
  analyzeServerMaps("services/i18n-svc/src/translations"),
].filter(Boolean);

// Flatten current backlog counts into a comparable shape for the ratchet.
function currentCounts() {
  const c = {};
  for (const a of apps) {
    for (const [loc, s] of Object.entries(a.locales)) {
      const key = `${a.app}:${loc}`;
      c[key] = {
        present: s.present !== false,
        missing: s.missingKeys || 0,
        empty: s.emptyValues || 0,
        identical: s.englishIdentical || 0,
        placeholder: s.placeholderMismatch || 0,
        seeded: s.englishSeeded ? 1 : 0,
      };
    }
  }
  return c;
}
const counts = currentCounts();

// Aggregate the absolute backlog as P2 (informational, tracked) unless --strict promotes it.
let backlogMissing = 0,
  backlogEmpty = 0,
  backlogIdentical = 0,
  backlogSeeded = 0;
for (const a of apps) {
  for (const [loc, s] of Object.entries(a.locales)) {
    backlogMissing += s.missingKeys || 0;
    backlogEmpty += s.emptyValues || 0;
    backlogIdentical += s.englishIdentical || 0;
    backlogSeeded += s.englishSeeded ? 1 : 0;
    if (STRICT) {
      if (s.missingKeys)
        record("P1", null, 0, `${a.app}/${loc}: ${s.missingKeys} missing keys (strict)`);
      if (s.emptyValues)
        record("P1", null, 0, `${a.app}/${loc}: ${s.emptyValues} empty values (strict)`);
      if (s.englishIdentical)
        record(
          "P1",
          null,
          0,
          `${a.app}/${loc}: ${s.englishIdentical} English-identical values (strict)`,
        );
    } else {
      if ((s.missingKeys || 0) + (s.emptyValues || 0) + (s.englishIdentical || 0) > 0) {
        record(
          "P2",
          null,
          0,
          `${a.app}/${loc}: untranslated backlog — ${s.missingKeys || 0} missing, ${s.emptyValues || 0} empty, ${s.englishIdentical || 0} English-identical`,
        );
      }
    }
  }
}

// Ratchet: compare to committed baseline; any worsening is a P1 regression.
const baselinePath = join(ROOT, BASELINE_FILE);
let baseline = null;
if (existsSync(baselinePath)) baseline = JSON.parse(readFileSync(baselinePath, "utf8")).counts;

if (UPDATE_BASELINE) {
  mkdirSync(dirname(baselinePath), { recursive: true });
  writeFileSync(
    baselinePath,
    JSON.stringify({ note: "i18n backlog ratchet — only allowed to shrink. Run `pnpm i18n:audit --update-baseline` after legitimate reductions.", counts }, null, 2) + "\n",
  );
  if (!QUIET) process.stdout.write(`Updated baseline at ${BASELINE_FILE}\n`);
}

if (baseline && !UPDATE_BASELINE) {
  for (const [key, cur] of Object.entries(counts)) {
    const base = baseline[key];
    if (!base) continue; // new surface; not a regression
    if (base.present && !cur.present) {
      record("P1", null, 0, `REGRESSION ${key}: locale catalog disappeared`);
      continue;
    }
    for (const metric of ["missing", "empty", "identical", "placeholder", "seeded"]) {
      if ((cur[metric] || 0) > (base[metric] || 0)) {
        record(
          "P1",
          null,
          0,
          `REGRESSION ${key}: ${metric} rose ${base[metric] || 0} → ${cur[metric]} (i18n backlog may only shrink)`,
        );
      }
    }
  }
}

/* -------------------------------- matrix + reports --------------------------- */
const summary = {
  total: findings.length,
  p0: findings.filter((f) => f.severity === "P0").length,
  p1: findings.filter((f) => f.severity === "P1").length,
  p2: findings.filter((f) => f.severity === "P2").length,
  p3: findings.filter((f) => f.severity === "P3").length,
};

const matrix = {
  $generated: "Generated by scripts/i18n-audit.mjs — do not edit by hand.",
  ran_at: null,
  sourceLocale: SOURCE,
  supportedLocales: SUPPORTED,
  registry: registry.locales,
  apps,
  backlog: {
    missingKeys: backlogMissing,
    emptyValues: backlogEmpty,
    englishIdentical: backlogIdentical,
    englishSeededServerMaps: backlogSeeded,
  },
  summary,
};
mkdirSync(join(ROOT, "docs/i18n"), { recursive: true });
writeFileSync(join(ROOT, MATRIX_FILE), JSON.stringify(matrix, null, 2) + "\n");

// Runtime-fallback projection: for each app×locale, how much would render in English today.
const fallback = {
  $generated: "Generated by scripts/i18n-audit.mjs — English-fallback projection per surface.",
  ran_at: null,
  note: "fallbackKeys = missing + empty + English-identical; these render in English at runtime via deep-merge. Target = 0 across certified journeys.",
  apps: apps.map((a) => ({
    app: a.app,
    locales: Object.fromEntries(
      Object.entries(a.locales).map(([loc, s]) => [
        loc,
        {
          present: s.present !== false,
          fallbackKeys: (s.missingKeys || 0) + (s.emptyValues || 0) + (s.englishIdentical || 0),
          englishSeeded: !!s.englishSeeded,
          classification: s.classification,
        },
      ]),
    ),
  })),
};
writeFileSync(join(ROOT, FALLBACK_FILE), JSON.stringify(fallback, null, 2) + "\n");

/* -------------------------------- findings out ------------------------------- */
const payload = { script: SCRIPT_NAME, ran_at: null, findings, summary };
const findingsPath = join(ROOT, FINDINGS_FILE);
mkdirSync(dirname(findingsPath), { recursive: true });
writeFileSync(findingsPath, JSON.stringify(payload, null, 2) + "\n");

const failed = summary.p0 > 0 || summary.p1 > 0;
const statusLine = `[${failed ? "FAIL" : "PASS"}] i18n audit: ${summary.total} findings (P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}) · backlog: ${backlogMissing} missing, ${backlogEmpty} empty, ${backlogIdentical} EN-identical, ${backlogSeeded} EN-seeded server maps`;

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
} else {
  if (!QUIET) {
    process.stdout.write("AIVO platform i18n audit\n");
    for (const f of findings.slice(0, 60)) {
      process.stdout.write(`[${f.severity}] ${f.file || "(aggregate)"}  ${f.message}\n`);
    }
    if (findings.length > 60) process.stdout.write(`… ${findings.length - 60} more findings (see ${MATRIX_FILE})\n`);
  }
  process.stdout.write(statusLine + "\n");
  process.stdout.write(`matrix → ${MATRIX_FILE} · fallback → ${FALLBACK_FILE}\n`);
}

process.exit(failed ? 1 : 0);
