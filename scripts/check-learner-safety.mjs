#!/usr/bin/env node
/**
 * check-learner-safety.mjs  (gate key: learner:safety)
 *
 * Standing structural guard for the red-team defect classes the learner
 * experience redesign removed. Each check is a named function tied to the
 * finding it keeps out of the tree:
 *
 *   1. checkLevelOneFallback        (P0) level-1 functioningLevel fallback
 *      reintroduced: a failed or loading learner read silently rendered the
 *      least-supported presentation. Required mutation test 1 lives on this
 *      check (scripts/__tests__/auditor-mutation.test.mjs).
 *   2. checkSupportRemoval          (P0) support floor filtering
 *      reintroduced: the retired hiddenSupportItems identifier, or .filter()
 *      applied to supportRepresentation / SUPPORT_FLOOR. Supports are
 *      re-presented (full / compact / iconic), never removed.
 *   3. checkBannedLearnerVocabulary (P1) clinical or pressure vocabulary in
 *      learner.* EN copy: functioning, deficit, disorder, locked down,
 *      streak lost, falling behind, last chance, "level 1".."level 5".
 *   4. checkLearnerCopyEmDash       (P2) em-dash characters in learner.* EN
 *      values: learner copy uses comma, colon, period, or middot.
 *   5. checkClinicalCacheKeys       (P1) client cache writes serializing
 *      clinical identifiers (diagnosis, iep, assessmentResponse, brainState,
 *      careTeam): only the non-clinical LearnerPresentationEnvelope may be
 *      persisted client-side.
 *
 * Catalog override: AIVO_LEARNER_SAFETY_CATALOG points checks 3 and 4 at an
 * alternate catalog file (default apps/web/messages/en.json; a relative path
 * resolves against the audited root). The mutation tests use it to prove
 * detection power without editing the real catalog.
 *
 * Output:
 *   - Human:  "[P0] path:line  message" with "    > evidence" indent line.
 *   - JSON:   .sweep/findings-learner-safety.json (deterministic; ran_at is
 *             always null so diffs stay stable).
 *
 * Flags:
 *   --json        emit machine-readable JSON to stdout instead of human format
 *   --quiet       suppress the human scan banner
 *   --repo <dir>  audit the tree rooted at <dir> (default: this checkout).
 *                 Findings paths and the .sweep/ report are relative to it.
 *                 The mutation tests plant their probes in a scratch root and
 *                 point the auditor there, so no probe exists in the checkout.
 *
 * Exit: 1 on ANY finding (P0/P1/P2/P3 all block; the release-gate engine is
 * zero-tolerance and this script mirrors it), else 0; 2 if --repo is not a
 * directory.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, "..");

const SCRIPT_NAME = "check-learner-safety";

const argv = process.argv.slice(2);
const args = new Set(argv);
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

// --repo <dir>. A missing or non-directory value is a usage error, never a
// fallback: a scan of nothing would report PASS.
const repoIdx = argv.indexOf("--repo");
const ROOT = repoIdx >= 0 ? path.resolve(argv[repoIdx + 1] ?? "") : DEFAULT_ROOT;
if (repoIdx >= 0 && !(argv[repoIdx + 1] && fs.statSync(ROOT, { throwIfNoEntry: false })?.isDirectory())) {
  console.error(`${SCRIPT_NAME}: --repo needs an existing directory, got ${JSON.stringify(argv[repoIdx + 1] ?? null)}`);
  process.exit(2);
}

const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-learner-safety.json");

const DEFAULT_CATALOG = "apps/web/messages/en.json";

// ---------------------------------------------------------------------------
// Scope. Learner presentation code lives in the two client trees; the retired
// support-filtering vocabulary is also banned from the shared packages that
// feed them.
// ---------------------------------------------------------------------------
const LEVEL_FALLBACK_ROOTS = ["apps/web/src", "apps/mobile/src"];
const LEVEL_FALLBACK_EXTRA_FILES = ["apps/mobile/App.tsx"];

const SUPPORT_REMOVAL_ROOTS = [
  "apps/web",
  "apps/mobile",
  "apps/help-center",
  "apps/platform-admin",
  "packages/lesson-shell",
  "packages/learner-ui",
];

const CACHE_KEY_ROOTS = ["apps/web/src", "apps/mobile/src"];
const CACHE_KEY_EXTRA_FILES = ["apps/mobile/App.tsx"];

const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".jsx"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  "/.next/",
  "/.turbo/",
  "/.expo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/__tests__/",
  "/__mocks__/",
  "/__fixtures__/",
  "/.maestro/",
  "/.storybook/",
  "/.sweep/",
];

const EXCLUDE_FILE_SUFFIXES = [
  ".test.ts",
  ".test.tsx",
  ".test.js",
  ".test.jsx",
  ".spec.ts",
  ".spec.tsx",
  ".spec.js",
  ".spec.jsx",
  ".stories.ts",
  ".stories.tsx",
  ".d.ts",
];

// ---------------------------------------------------------------------------
// Findings plumbing (same doc shape as every sibling auditor).
// ---------------------------------------------------------------------------
const findings = [];
function push(severity, file, line, message, evidence) {
  findings.push({
    severity,
    file,
    line,
    message,
    evidence: (evidence || "").trim().slice(0, 200),
  });
}

function relativize(abs) {
  const rel = path.relative(ROOT, abs);
  return (rel.startsWith("..") ? abs : rel).split(path.sep).join("/");
}

function isExcluded(abs) {
  const slashed = abs.split(path.sep).join("/");
  for (const sub of EXCLUDE_SUBPATHS) if (slashed.includes(sub)) return true;
  for (const suf of EXCLUDE_FILE_SUFFIXES) if (slashed.endsWith(suf)) return true;
  return false;
}

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const slashed = (full + "/").split(path.sep).join("/");
      if (EXCLUDE_SUBPATHS.some((sub) => slashed.includes(sub))) continue;
      walk(full, out);
    } else if (entry.isFile() && SCAN_EXTS.has(path.extname(entry.name)) && !isExcluded(full)) {
      out.push(full);
    }
  }
  return out;
}

function gather(roots, extraFiles = []) {
  const out = [];
  for (const root of roots) {
    const abs = path.join(ROOT, root);
    if (fs.existsSync(abs)) walk(abs, out);
  }
  for (const rel of extraFiles) {
    const abs = path.join(ROOT, rel);
    if (fs.existsSync(abs) && !isExcluded(abs)) out.push(abs);
  }
  return [...new Set(out)];
}

const fileCache = new Map();
function readFile(abs) {
  if (fileCache.has(abs)) return fileCache.get(abs);
  let text = "";
  try {
    text = fs.readFileSync(abs, "utf8");
  } catch {
    text = "";
  }
  fileCache.set(abs, text);
  return text;
}

/**
 * Replace comment content with spaces (newlines preserved) so a comment that
 * MENTIONS a retired pattern (e.g. "the old hiddenSupportItems filter") never
 * trips a check, while offsets and line numbers stay byte-accurate. String
 * literal contents are deliberately kept: a banned pattern inside a string is
 * still a finding.
 */
function maskComments(src) {
  let out = "";
  let state = "code"; // code | line | block | squote | dquote | template
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    const n = src[i + 1];
    if (state === "code") {
      if (c === "/" && n === "/") {
        state = "line";
        out += "  ";
        i++;
        continue;
      }
      if (c === "/" && n === "*") {
        state = "block";
        out += "  ";
        i++;
        continue;
      }
      if (c === "'") state = "squote";
      else if (c === '"') state = "dquote";
      else if (c === "`") state = "template";
      out += c;
      continue;
    }
    if (state === "line") {
      if (c === "\n") {
        state = "code";
        out += "\n";
      } else out += " ";
      continue;
    }
    if (state === "block") {
      if (c === "*" && n === "/") {
        state = "code";
        out += "  ";
        i++;
        continue;
      }
      out += c === "\n" ? "\n" : " ";
      continue;
    }
    // Inside a string literal.
    if (c === "\\") {
      out += c + (n ?? "");
      i++;
      continue;
    }
    if (
      (state === "squote" && (c === "'" || c === "\n")) ||
      (state === "dquote" && (c === '"' || c === "\n")) ||
      (state === "template" && c === "`")
    ) {
      state = "code";
    }
    out += c;
  }
  return out;
}

function lineOf(text, idx) {
  return text.slice(0, idx).split("\n").length;
}

function evidenceAt(src, idx) {
  const lines = src.split("\n");
  return (lines[lineOf(src, idx) - 1] || "").trim();
}

/** Extract the balanced "( ... )" argument list starting at `open` (index of "("). */
function balanced(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "(") depth++;
    else if (c === ")") {
      depth--;
      if (depth === 0) return src.slice(open + 1, i);
    }
  }
  return src.slice(open + 1);
}

// ---------------------------------------------------------------------------
// CHECK 1 (P0). Red-team defect class: LEVEL-1 FALLBACK. The pre-redesign
// call sites read `learner.data ? learner.data.functioningLevel : 1`, so any
// profile read failure silently rendered the least-supported presentation.
// The redesign routes every failure through resolveLearnerPresentation to
// safe_unknown; a numeric fallback on functioningLevel must never return.
// Patterns are statement-bounded (they cannot cross ";", "{" or "}") and a
// trailing union bar is tolerated so the TYPE `functioningLevel: 1 | 2` never
// false-positives.
// ---------------------------------------------------------------------------
const LEVEL_FALLBACK_PATTERNS = [
  {
    re: /\bfunctioningLevel\b[^;{}]*?\?\?\s*1\b(?!\s*[.\d|])/g,
    label: "functioningLevel with a nullish `?? 1` fallback",
  },
  {
    re: /\bfunctioningLevel\b[^;{}]*?\|\|\s*1\b(?!\s*[.\d|])/g,
    label: "functioningLevel with a logical `|| 1` fallback",
  },
  {
    // The starter "?" must be a real ternary operator: not half of "??"
    // (lookbehind + lookahead), not optional chaining "?." and not a TS
    // optional-property "?:". Without this, an object property
    // `functioningLevel: 1` on the line after a "?? fallback" false-matches.
    re: /(?<![?.])\?(?![?.:])[^:;{}]*?\bfunctioningLevel\b[^:;{}]*:\s*1\b(?!\s*[.\d|])/g,
    label: "ternary with a literal `: 1` alternative on a functioningLevel read",
  },
  {
    re: /(?:\?\?|\|\||:)\s*SUPPORT_PROFILE_BY_LEVEL\s*\[\s*1\s*\]/g,
    label: "SUPPORT_PROFILE_BY_LEVEL[1] used as a fallback arm",
  },
];

function checkLevelOneFallback() {
  for (const abs of gather(LEVEL_FALLBACK_ROOTS, LEVEL_FALLBACK_EXTRA_FILES)) {
    const src = readFile(abs);
    if (!src || !/functioningLevel|SUPPORT_PROFILE_BY_LEVEL/.test(src)) continue;
    const masked = maskComments(src);
    for (const { re, label } of LEVEL_FALLBACK_PATTERNS) {
      for (const m of masked.matchAll(re)) {
        push(
          "P0",
          relativize(abs),
          lineOf(masked, m.index),
          `level-1 fallback reintroduced (${label}): a failed or unknown learner read must resolve to safe_unknown via resolveLearnerPresentation, never default to the least-supported level`,
          evidenceAt(src, m.index),
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// CHECK 2 (P0). Red-team defect class: SUPPORT REMOVAL. Support-tray items
// were filtered away per level via `hiddenSupportItems`. The identifier is
// retired; the contract re-presents every support (full / compact / iconic)
// and nothing is ever absent from the record. Any reappearance of the
// identifier, or a .filter() applied to supportRepresentation / SUPPORT_FLOOR,
// means filtering came back.
// ---------------------------------------------------------------------------
const SUPPORT_REMOVAL_PATTERNS = [
  {
    re: /\bhiddenSupportItems\b/g,
    label: "retired identifier hiddenSupportItems reappeared",
  },
  {
    re: /\b(?:supportRepresentation|SUPPORT_FLOOR)\s*\.\s*filter\s*\(/g,
    label: "support floor filtered (.filter on supportRepresentation/SUPPORT_FLOOR)",
  },
  {
    re: /\[\s*\.\.\.\s*(?:supportRepresentation|SUPPORT_FLOOR)\s*\]\s*\.\s*filter\s*\(/g,
    label: "support floor filtered (spread copy of SUPPORT_FLOOR/supportRepresentation)",
  },
];

function checkSupportRemoval() {
  for (const abs of gather(SUPPORT_REMOVAL_ROOTS)) {
    const src = readFile(abs);
    if (!src || !/hiddenSupportItems|supportRepresentation|SUPPORT_FLOOR/.test(src)) continue;
    const masked = maskComments(src);
    for (const { re, label } of SUPPORT_REMOVAL_PATTERNS) {
      for (const m of masked.matchAll(re)) {
        push(
          "P0",
          relativize(abs),
          lineOf(masked, m.index),
          `support removal reintroduced (${label}): supports are re-presented per mode, never filtered out of the tray`,
          evidenceAt(src, m.index),
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// CHECKS 3 + 4. Red-team defect classes: CLINICAL / PRESSURE VOCABULARY and
// EM-DASHES in learner-facing copy. Only the learner.* namespace of the EN
// catalog is learner-visible copy; adult and admin namespaces legitimately
// use clinical terms (e.g. functioning levels on district dashboards).
// ---------------------------------------------------------------------------
const BANNED_LEARNER_VOCABULARY = [
  { re: /\bfunctioning\b/i, label: '"functioning"' },
  { re: /\bdeficit\b/i, label: '"deficit"' },
  { re: /\bdisorder\b/i, label: '"disorder"' },
  { re: /\blocked\s+down\b/i, label: '"locked down"' },
  { re: /\bstreak\s+lost\b/i, label: '"streak lost"' },
  { re: /\bfalling\s+behind\b/i, label: '"falling behind"' },
  { re: /\blast\s+chance\b/i, label: '"last chance"' },
  { re: /\blevel\s*[1-5]\b/i, label: 'a numeric support level ("level 1".."level 5")' },
];

function catalogPath() {
  const rel = process.env.AIVO_LEARNER_SAFETY_CATALOG || DEFAULT_CATALOG;
  return path.isAbsolute(rel) ? rel : path.join(ROOT, rel);
}

/** Flatten the learner.* namespace to [flatKey, value] string pairs. */
function learnerCatalogEntries() {
  const abs = catalogPath();
  const relFile = relativize(abs);
  let raw = "";
  let json;
  try {
    raw = fs.readFileSync(abs, "utf8");
    json = JSON.parse(raw);
  } catch (e) {
    push(
      "P1",
      relFile,
      0,
      `learner copy catalog unreadable (${String(e?.message || e).slice(0, 120)}): the learner vocabulary checks cannot run without it`,
      "",
    );
    return { relFile, raw: "", entries: [] };
  }
  const entries = [];
  const flatten = (node, prefix) => {
    if (typeof node === "string") {
      entries.push([prefix, node]);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((v, i) => flatten(v, `${prefix}[${i}]`));
      return;
    }
    if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) flatten(v, `${prefix}.${k}`);
    }
  };
  if (json && typeof json === "object" && json.learner) flatten(json.learner, "learner");
  return { relFile, raw, entries };
}

/** Best-effort line lookup for a pretty-printed `"key": "value"` pair. */
function catalogLine(raw, flatKey, value) {
  const lastKey = flatKey.split(".").pop() || flatKey;
  const needle = `${JSON.stringify(lastKey)}: ${JSON.stringify(value)}`;
  const idx = raw.indexOf(needle);
  return idx === -1 ? 0 : lineOf(raw, idx);
}

function checkBannedLearnerVocabulary(catalog) {
  for (const [flatKey, value] of catalog.entries) {
    for (const { re, label } of BANNED_LEARNER_VOCABULARY) {
      if (re.test(value)) {
        push(
          "P1",
          catalog.relFile,
          catalogLine(catalog.raw, flatKey, value),
          `banned learner vocabulary ${label} in "${flatKey}": clinical and pressure language never renders on learner surfaces`,
          value,
        );
      }
    }
  }
}

function checkLearnerCopyEmDash(catalog) {
  for (const [flatKey, value] of catalog.entries) {
    if (/—/.test(value)) {
      push(
        "P2",
        catalog.relFile,
        catalogLine(catalog.raw, flatKey, value),
        `em-dash in learner copy "${flatKey}": learner-facing copy uses comma, colon, period, or middot instead`,
        value,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// CHECK 5 (P1). Red-team defect class: CLINICAL DATA CACHED CLIENT-SIDE. The
// only thing the client may persist about a learner's profile is the
// non-clinical LearnerPresentationEnvelope. A localStorage / SecureStore
// write whose argument expression mentions a clinical identifier means
// diagnoses, IEP text, assessment responses, brain state, or care-team notes
// are being serialized to device storage. Crude by design, and honest: zero
// legitimate writes mention these identifiers.
// ---------------------------------------------------------------------------
const STORAGE_WRITE_RE =
  /(?:localStorage|sessionStorage)\s*\.\s*setItem\s*\(|\bSecureStore\s*\.\s*setItemAsync\s*\(/g;
const CLINICAL_IDENTIFIER_RE = /\b(?:diagnosis|iep|assessmentResponse|brainState|careTeam)\b/;

function checkClinicalCacheKeys() {
  for (const abs of gather(CACHE_KEY_ROOTS, CACHE_KEY_EXTRA_FILES)) {
    const src = readFile(abs);
    if (!src || !/setItem/.test(src)) continue;
    const masked = maskComments(src);
    for (const m of masked.matchAll(STORAGE_WRITE_RE)) {
      const open = m.index + m[0].length - 1;
      const arg = balanced(masked, open);
      const hit = arg.match(CLINICAL_IDENTIFIER_RE);
      if (hit) {
        push(
          "P1",
          relativize(abs),
          lineOf(masked, m.index),
          `client storage write serializes clinical identifier "${hit[0]}": only the non-clinical presentation envelope may be cached on device`,
          evidenceAt(src, m.index),
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function run() {
  checkLevelOneFallback();
  checkSupportRemoval();
  const catalog = learnerCatalogEntries();
  checkBannedLearnerVocabulary(catalog);
  checkLearnerCopyEmDash(catalog);
  checkClinicalCacheKeys();

  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const key = `${f.file}:${f.line}:${f.severity}:${f.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(f);
  }

  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
      if (a.file !== b.file) return a.file.localeCompare(b.file);
      return a.line - b.line;
    }),
    summary,
  };

  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) console.log(`${SCRIPT_NAME} — learner safety structural guard`);
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.total > 0;
    console.log(
      `${fail ? "FAIL" : "PASS"}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`,
    );
  }

  // Zero tolerance: any finding at any severity blocks, matching the engine.
  process.exit(summary.total > 0 ? 1 : 0);
}

run();
