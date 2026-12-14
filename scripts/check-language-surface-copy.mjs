#!/usr/bin/env node
/**
 * Language-surface HARD-CODED COPY gate (web, help-center, platform-admin).
 *
 * The switcher and its adjacent shells are the one place an untranslated string is
 * indefensible: it appears at exactly the moment someone is trying to fix their language.
 * The mobile app already has an equivalent blocking audit (apps/mobile/scripts/
 * audit-hardcoded-copy.mjs); this is the scoped web-side counterpart.
 *
 * Scope: every language-picker/preferences component in the three Next apps plus the shared
 * @aivo/language-picker package, and the platform-admin chrome directories (shell/auth/i18n).
 * The baseline starts EMPTY — the covered surfaces carry no hard-coded copy today — and may
 * only grow through an explicit reviewed --update-baseline commit; platform-admin's deep
 * console bodies are outside this gate's scope and tracked as the migration backlog
 * documented in apps/platform-admin/src/copy.ts. Two detectors:
 *
 *   1. JSX TEXT of two or more consecutive Latin words (a rendered English sentence).
 *   2. A literal English value on a user-facing prop: aria-label / aria-description /
 *      placeholder / title / alt / accessibilityLabel.
 *
 * Allowed without an entry: pure punctuation/separators (·, —), single tokens (class
 * fragments), interpolations ({t(...)}), and the DO_NOT_TRANSLATE proper nouns from the
 * contract (AIVO, Aivo Learning …). Anything else needs a catalog key.
 *
 * D15 (one product, 2026-12-14) adds a second scope with a different rule: the adult and
 * public folders in ADULT_COPY_FOLDERS (scripts/i18n/adult-copy-ratchet.mjs) are counted by
 * the same two detectors and held to scripts/adult-surface-copy-ratchet.json — a count per
 * folder that may only fall, whose record must be lowered with it, and that is 0 for a
 * folder marked strict. The scope above and its empty baseline are unchanged by it.
 *
 * Flags:
 *   --update-baseline   rewrite the language-surface baseline (review it; it only shrinks)
 *   --update-ratchet    lower the adult ratchet to today's counts (it refuses to raise one)
 *   --list <folder>     print every hard-coded string found in one held folder
 *
 * Findings land in .sweep/findings-check-language-surface-copy.json (harness schema).
 */
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";
import {
  ADULT_COPY_FOLDERS,
  isRatchetSource,
  judgeRatchet,
  lowerRatchet,
  scanCopy,
} from "./i18n/adult-copy-ratchet.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FINDINGS_FILE = join(ROOT, ".sweep", "findings-check-language-surface-copy.json");

/**
 * Files and directories that ARE the language surface plus the adjacent chrome the mission
 * names (shell, auth, navigation, settings). Deep console bodies stay out of scope here —
 * they are covered by the ratcheted BASELINE below, allowed only to shrink.
 */
const SCOPE = [
  "apps/web/src/components/i18n",
  "apps/web/src/components/auth/AuthLanguageControl.tsx",
  "apps/web/src/components/learner/LearnerLanguageSection.tsx",
  "apps/web/src/hooks/useLocalePreferences.tsx",
  "apps/help-center/src/components/i18n",
  "packages/language-picker/src",
];
// Platform-admin chrome surfaces (shell/auth/i18n) as the app gains i18n.
for (const dir of [
  "apps/platform-admin/src/components/shell",
  "apps/platform-admin/src/components/auth",
  "apps/platform-admin/src/i18n",
]) {
  if (existsSync(join(ROOT, dir))) SCOPE.push(dir);
}

/**
 * Ratchet baseline: pre-existing findings recorded as "known, visible, non-blocking" (P2).
 * A NEW finding — or one that moved — is a P1 regression. Localize a surface, then run with
 * --update-baseline to shrink the list. The baseline may only ever shrink in review.
 */
const BASELINE_FILE_PATH = join(ROOT, "scripts", "language-surface-copy-baseline.json");
const UPDATE_BASELINE = process.argv.includes("--update-baseline");

function* files(entry) {
  const full = join(ROOT, entry);
  let st;
  try {
    st = statSync(full);
  } catch {
    return;
  }
  if (st.isFile()) {
    yield full;
    return;
  }
  for (const name of readListedDir(full)) {
    if (name === "node_modules" || name.endsWith(".test.tsx") || name.endsWith(".test.ts")) continue;
    const child = join(full, name);
    const cst = statListed(child);
    if (!cst) continue; // listed, then removed
    if (cst.isDirectory()) yield* files(relative(ROOT, child));
    else if (/\.(tsx|ts)$/.test(name)) yield child;
  }
}

const findings = [];
for (const entry of SCOPE) {
  for (const file of files(entry)) {
    const rel = relative(ROOT, file).replaceAll("\\", "/");
    const raw = readListedFile(file);
    if (raw === null) continue; // listed, then removed: nothing to scan
    for (const found of scanCopy(raw)) findings.push({ severity: "P1", file: rel, ...found });
  }
}

// Apply the ratchet: baselined findings demote to P2 (visible, non-blocking).
const keyOf = (f) => `${f.file} :: ${f.message}`;
let baseline = [];
try {
  baseline = JSON.parse(readFileSync(BASELINE_FILE_PATH, "utf8")).known ?? [];
} catch {
  baseline = [];
}
const baselineSet = new Set(baseline);
for (const f of findings) {
  if (baselineSet.has(keyOf(f))) f.severity = "P2";
}

if (UPDATE_BASELINE) {
  writeFileSync(
    BASELINE_FILE_PATH,
    JSON.stringify({ known: findings.map(keyOf).sort() }, null, 2) + "\n",
  );
  console.log(`baseline updated: ${findings.length} known finding(s).`);
}

/* ---------------- Adult and public folders (D15): the per-folder ratchet ---------------- */

const RATCHET_FILE_PATH = join(ROOT, "scripts", "adult-surface-copy-ratchet.json");
const UPDATE_RATCHET = process.argv.includes("--update-ratchet");
const listIdx = process.argv.indexOf("--list");
const LIST_FOLDER = listIdx >= 0 ? (process.argv[listIdx + 1] ?? "").replace(/\/+$/, "") : null;

/** Every source file the ratchet reads under one folder. */
function* ratchetFiles(entry) {
  const full = join(ROOT, entry);
  let st;
  try {
    st = statSync(full);
  } catch {
    return;
  }
  if (st.isFile()) {
    if (isRatchetSource(entry.replaceAll("\\", "/"))) yield full;
    return;
  }
  for (const name of readListedDir(full)) {
    if (name === "node_modules" || name === "__tests__") continue;
    const child = join(full, name);
    const cst = statListed(child);
    if (!cst) continue; // listed, then removed
    const rel = relative(ROOT, child).replaceAll("\\", "/");
    if (cst.isDirectory()) yield* ratchetFiles(rel);
    else if (isRatchetSource(rel)) yield child;
  }
}

const adultCounts = {};
const adultByFile = {};
for (const folder of ADULT_COPY_FOLDERS) {
  adultCounts[folder] = 0;
  adultByFile[folder] = [];
  for (const file of ratchetFiles(folder)) {
    const raw = readListedFile(file);
    if (raw === null) continue; // listed, then removed
    const found = scanCopy(raw, "an adult or public surface");
    if (found.length === 0) continue;
    adultCounts[folder] += found.length;
    adultByFile[folder].push({ file: relative(ROOT, file).replaceAll("\\", "/"), found });
  }
}

let ratchet = null;
try {
  ratchet = JSON.parse(readFileSync(RATCHET_FILE_PATH, "utf8"));
} catch {
  ratchet = null;
}

if (UPDATE_RATCHET) {
  const lowered = lowerRatchet(adultCounts, ratchet ?? {
    note:
      "Hard-coded copy on the adult and public surfaces of D15, counted per folder by " +
      "scripts/check-language-surface-copy.mjs. A count may only fall, and the record is lowered with it " +
      "(--update-ratchet refuses to raise one). \"strict\": true holds a folder at 0; the lead sets it when " +
      "the folder is converted, and it is never set back.",
  });
  ratchet = lowered.ratchet;
  writeFileSync(RATCHET_FILE_PATH, JSON.stringify(ratchet, null, 2) + "\n");
  console.log(`adult ratchet updated: ${Object.keys(ratchet.folders).length} folder(s).`);
  for (const line of lowered.refused) console.error(`  not raised: ${line}`);
}

const judged = judgeRatchet(adultCounts, ratchet ?? {});
for (const failure of judged.failures) {
  findings.push({ severity: "P1", file: "scripts/adult-surface-copy-ratchet.json", line: 1, message: failure });
}
// A folder at its recorded count is not a finding: the release gate (scripts/run-all-audits.mjs)
// fails on any finding of any severity, and a count that has not moved is not a failure. The
// counts are printed below and live in the ratchet file; a rise, a stale record or a strict
// folder above 0 is a P1 above.

mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ findings }, null, 2) + "\n");

const blocking = findings.filter((f) => f.severity === "P0" || f.severity === "P1");
const surfaceFindings = findings.filter((f) => !f.message.includes("adult or public surface") && f.file !== "scripts/adult-surface-copy-ratchet.json");
console.log(
  `language-surface copy: ${surfaceFindings.length} finding(s), ` +
    `${surfaceFindings.filter((f) => f.severity === "P0" || f.severity === "P1").length} blocking, ` +
    `${surfaceFindings.filter((f) => f.severity === "P2").length} baselined.`,
);
const total = judged.rows.reduce((sum, row) => sum + row.count, 0);
const strictFolders = judged.rows.filter((row) => row.strict).length;
console.log(
  `adult and public copy ratchet: ${total} hard-coded string(s) in ${judged.rows.length} folder(s), ` +
    `${strictFolders} strict, ${judged.failures.length} failure(s).`,
);
if (!process.argv.includes("--quiet")) {
  console.log("  count  recorded  folder");
  for (const row of judged.rows) {
    console.log(`  ${String(row.count).padStart(5)}  ${String(row.recorded ?? "-").padStart(8)}  ${row.folder}${row.strict ? "  (strict)" : ""}`);
  }
}
// A folder whose count is over its record: say where the strings are.
for (const row of judged.rows) {
  const over = row.recorded !== null && row.count > (row.strict ? 0 : row.recorded);
  if (!over && LIST_FOLDER !== row.folder) continue;
  const files = adultByFile[row.folder].slice().sort((a, b) => b.found.length - a.found.length);
  if (LIST_FOLDER === row.folder) {
    for (const { file, found } of files) for (const f of found) console.log(`${file}:${f.line} — ${f.message}`);
  } else {
    console.error(`  ${row.folder} by file (run with --list ${row.folder} for every string):`);
    for (const { file, found } of files.slice(0, 15)) console.error(`    ${String(found.length).padStart(4)}  ${file}`);
  }
}
for (const f of blocking) console.error(`${f.severity} ${f.file}:${f.line} — ${f.message}`);
process.exit(blocking.length > 0 ? 1 : 0);
