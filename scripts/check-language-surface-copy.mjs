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
 * Findings land in .sweep/findings-check-language-surface-copy.json (harness schema).
 */
import { readFileSync, writeFileSync, mkdirSync, statSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { readListedDir, readListedFile, statListed } from "./ci/listed-files.mjs";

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

const PROPER_NOUNS = ["AIVO", "Aivo", "Aivo Learning", "BCP-47"];

const PROP_RE = /(aria-label|aria-description|placeholder|title|alt|accessibilityLabel)\s*=\s*"([^"]+)"/g;
// Two or more consecutive words of 2+ Latin letters between JSX tags, not inside an
// expression container. Conservative on purpose: single words are usually class fragments.
const TEXT_RE = />(\s*[A-Z][A-Za-z''-]+(?:\s+[A-Za-z''-]{2,}){1,}[^<{]*)</g;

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

/** Blank out comments so documentation citing an old bad string cannot re-report it.
 *  Line structure is preserved (newlines kept) so reported line numbers stay true. */
function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'])\/\/[^\n]*/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, (m) => m.replace(/[^\n]/g, " "));
}

const findings = [];
for (const entry of SCOPE) {
  for (const file of files(entry)) {
    const rel = relative(ROOT, file).replaceAll("\\", "/");
    const raw = readListedFile(file);
    if (raw === null) continue; // listed, then removed: nothing to scan
    const text = stripComments(raw);
    const lineOf = (idx) => text.slice(0, idx).split("\n").length;

    for (const match of text.matchAll(PROP_RE)) {
      const value = match[2].trim();
      if (PROPER_NOUNS.includes(value)) continue;
      findings.push({
        severity: "P1",
        file: rel,
        line: lineOf(match.index ?? 0),
        message: `hard-coded ${match[1]}="${value}" on a language surface — use a catalog key`,
      });
    }

    for (const match of text.matchAll(TEXT_RE)) {
      const value = match[1].trim();
      if (PROPER_NOUNS.includes(value)) continue;
      // Skip fragments that are actually expressions or entity noise.
      if (value.includes("{") || value.includes("&")) continue;
      findings.push({
        severity: "P1",
        file: rel,
        line: lineOf(match.index ?? 0),
        message: `hard-coded JSX copy "${value.slice(0, 60)}" on a language surface — use a catalog key`,
      });
    }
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

mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ findings }, null, 2) + "\n");

const blocking = findings.filter((f) => f.severity === "P0" || f.severity === "P1");
console.log(
  `language-surface copy: ${findings.length} finding(s), ${blocking.length} blocking, ` +
    `${findings.length - blocking.length} baselined.`,
);
for (const f of blocking) console.error(`${f.severity} ${f.file}:${f.line} — ${f.message}`);
process.exit(blocking.length > 0 ? 1 : 0);
