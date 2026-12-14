#!/usr/bin/env node
/**
 * check-design-ratchets.mjs
 *
 * Two counts per folder that may only fall (D15, one product; MT-9, MT-17,
 * FA-14, IA-20). They exist so that no new drift lands while the adult and
 * public screens are rebuilt. A count is a start and never an exemption: every
 * folder is expected to reach zero and move to the strict list.
 *
 *   focus       Tailwind focus utilities that replace the approved focus ring
 *               with a brand colour: focus:ring-primary, focus-visible:
 *               outline-action and the like (violet, purple, brand). D1 sets
 *               the focus ring to --focus-ring-color on every control. The
 *               utility to use is ring-focus / outline-focus
 *               (apps/web/tailwind.config.ts), or none, so the global rule
 *               applies.
 *   rawColours  Colour literals outside the token package: hex, and rgb() or
 *               hsl() with numeric arguments, in code (comments are not
 *               counted). The adopted-file check
 *               (packages/design-tokens/scripts/check-raw-colours.mjs) stays
 *               the strict check for single files; this one covers every
 *               folder it does not.
 *
 * What is counted for colours: every app's `src`, every package's `src`, and
 * the two services that draw documents (comms-svc for emails, reports-svc for
 * PDFs). What is not, and why: packages/design-tokens (the source of the
 * values); packages/content-pack, packages/lesson-shell and the other
 * services, whose colour literals are lesson content (scene and illustration
 * data in seeds and content packs), which the render matrix judges, not the
 * look of an interface.
 *
 * Rules, for each count and each folder:
 *   - more than the ledger records: fail (new drift);
 *   - fewer than the ledger records: fail until the ledger is lowered, so the
 *     old number can never be used again (`--lower` rewrites it, and only ever
 *     downwards);
 *   - a folder the ledger does not list is recorded as zero;
 *   - a folder on the ledger's strict list must be at zero.
 *
 * Test files are not counted (they pin colours on purpose).
 *
 *   node scripts/ci/check-design-ratchets.mjs            check
 *   node scripts/ci/check-design-ratchets.mjs --print    the counts, as a table
 *   node scripts/ci/check-design-ratchets.mjs --lower    lower the ledger to today's counts
 *
 * The ledger is scripts/ci/design-ratchets.json. `--lower` refuses to run
 * while any count is above its record. Only the lead adds to the strict lists.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { blankSourceComments } from "../release/source-comments.mjs";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const LEDGER = "scripts/ci/design-ratchets.json";

// The same literal the adopted-file check refuses.
export const HEX_RE = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])/gi;
// rgb()/rgba()/hsl()/hsla() with a numeric first argument. A function that
// wraps a token, such as rgb(var(--ink) / 0.5), is not a raw colour.
export const FUNCTIONAL_RE = /\b(?:rgb|hsl)a?\(\s*[\d.]/gi;
// A focus utility that names a brand colour. `ring-focus` does not match.
export const FOCUS_RE = /focus(?:-visible)?:(?:ring|outline)-(?:primary|action|violet|purple|brand)\b/g;

const SOURCE_EXT = /\.(?:[cm]?[jt]sx?|s?css)$/;
const SKIP_DIRS = new Set(["node_modules", ".next", "dist", "build", "coverage", ".turbo", ".expo", "__generated__"]);
const isTest = (p) => /(?:__tests__|__mocks__|\.test\.|\.spec\.|test-utils|\/e2e\/|\.stories\.)/.test(p);

// Where an interface's colours are written (see the header for what is left out).
const COLOUR_SCOPES = ["apps", "packages", "services/comms-svc", "services/reports-svc"];
const COLOUR_EXCLUDE = ["packages/design-tokens/", "packages/content-pack/", "packages/lesson-shell/"];
// Where Tailwind utilities are written.
const FOCUS_SCOPES = ["apps/web/src", "apps/platform-admin/src"];

/**
 * The folder a file is counted under. Inside an app's `src` the folder is two
 * levels deep (apps/web/src/components/parent), which is how the lanes and the
 * review name a surface; elsewhere it is the app, service or package.
 */
export function folderOf(file) {
  const parts = file.split("/");
  const dir = parts.slice(0, -1);
  if (dir[0] === "apps" && dir[2] === "src") return dir.slice(0, 5).join("/");
  return dir.slice(0, 2).join("/");
}

function* walk(root, rel) {
  const abs = join(root, rel);
  if (!existsSync(abs)) return;
  let entries;
  try {
    entries = readdirSync(abs, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const child = `${rel}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(root, child);
    } else if (entry.isFile() && SOURCE_EXT.test(entry.name)) {
      yield child;
    }
  }
}

/** The file's code with comments blanked, so "see #598" in a comment is not a colour. */
function withoutComments(file, text) {
  if (/\.s?css$/.test(file)) return text.replace(/\/\*[\s\S]*?\*\//g, " ");
  try {
    return blankSourceComments(text, { jsx: /\.[jt]sx$/.test(file) });
  } catch {
    return text;
  }
}

/** A file belongs to a `src` tree of an app, a service or a package. */
const inSource = (file) => /^(?:apps|services|packages)\/[^/]+\/src\//.test(file);

export function scan(root = DEFAULT_ROOT) {
  const focus = new Map();
  const rawColours = new Map();
  const bump = (map, key, n) => {
    if (n > 0) map.set(key, (map.get(key) ?? 0) + n);
  };
  for (const scope of COLOUR_SCOPES) {
    for (const file of walk(root, scope)) {
      if (!inSource(file) || isTest(file)) continue;
      if (COLOUR_EXCLUDE.some((prefix) => file.startsWith(prefix))) continue;
      let text;
      try {
        if (statSync(join(root, file)).size > 4_000_000) continue;
        text = readFileSync(join(root, file), "utf8");
      } catch {
        continue; // listed, then removed
      }
      const folder = folderOf(file);
      const code = withoutComments(file, text);
      bump(rawColours, folder, (code.match(HEX_RE) ?? []).length + (code.match(FUNCTIONAL_RE) ?? []).length);
      if (FOCUS_SCOPES.some((prefix) => file.startsWith(`${prefix}/`)) && /\.(?:[cm]?[jt]sx?)$/.test(file)) {
        bump(focus, folder, (text.match(FOCUS_RE) ?? []).length);
      }
    }
  }
  const sorted = (map) => Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b)));
  return { focus: sorted(focus), rawColours: sorted(rawColours) };
}

const KINDS = [
  ["focus", "brand-coloured focus utilities", "use ring-focus or outline-focus, or remove the utility so the global focus rule applies"],
  ["rawColours", "raw colour literals", "use a design token"],
];

export function validateLedger(ledger) {
  const problems = [];
  if (!ledger || typeof ledger !== "object") return ["the ledger is unreadable"];
  for (const [kind] of KINDS) {
    const counts = ledger[kind];
    if (!counts || typeof counts !== "object" || Array.isArray(counts)) {
      problems.push(`${kind}: expected an object of folder counts`);
      continue;
    }
    for (const [folder, n] of Object.entries(counts)) {
      if (!Number.isInteger(n) || n < 1) problems.push(`${kind}: ${folder} must be a whole number of at least 1 (a folder at zero is not listed)`);
    }
    const strict = ledger.strict?.[kind];
    if (!Array.isArray(strict) || strict.some((s) => typeof s !== "string" || s === "" || s.endsWith("/"))) {
      problems.push(`strict.${kind}: expected a list of folder paths without a trailing slash`);
      continue;
    }
    for (const folder of Object.keys(counts)) {
      if (strict.some((s) => folder === s || folder.startsWith(`${s}/`))) problems.push(`${kind}: ${folder} is on the strict list and still has a recorded count; remove one of the two`);
    }
  }
  return problems;
}

/** Compare today's counts with the ledger. Returns the failures as lines. */
export function judge(counts, ledger) {
  const failures = validateLedger(ledger);
  if (failures.length) return failures;
  for (const [kind, label, fix] of KINDS) {
    const recorded = ledger[kind];
    const strict = ledger.strict[kind];
    const actual = counts[kind] ?? {};
    for (const folder of new Set([...Object.keys(recorded), ...Object.keys(actual)])) {
      const now = actual[folder] ?? 0;
      const was = recorded[folder] ?? 0;
      const isStrict = strict.some((s) => folder === s || folder.startsWith(`${s}/`));
      if (isStrict && now > 0) failures.push(`${kind}: ${folder} is converted (strict) and has ${now} ${label}; ${fix}`);
      else if (now > was) failures.push(`${kind}: ${folder} has ${now} ${label}, the ledger records ${was}; the count may only fall: ${fix}`);
      else if (now < was) failures.push(`${kind}: ${folder} has ${now} ${label}, the ledger still records ${was}; run "node scripts/ci/check-design-ratchets.mjs --lower" and commit the ledger with the change`);
    }
  }
  return failures.sort();
}

/** The ledger lowered to today's counts. Throws if any count is above its record. */
export function lowered(counts, ledger) {
  const problems = validateLedger(ledger);
  if (problems.length) throw new Error(problems.join("\n"));
  const next = { ...ledger };
  for (const [kind, label] of KINDS) {
    const strict = ledger.strict[kind];
    const out = {};
    for (const folder of new Set([...Object.keys(ledger[kind]), ...Object.keys(counts[kind] ?? {})])) {
      const now = counts[kind]?.[folder] ?? 0;
      const was = ledger[kind][folder] ?? 0;
      if (now > was || (now > 0 && strict.some((s) => folder === s || folder.startsWith(`${s}/`)))) {
        throw new Error(`${kind}: ${folder} has ${now} ${label} against ${was} recorded; a ledger is only ever lowered`);
      }
      if (now > 0) out[folder] = now;
    }
    next[kind] = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
  }
  return next;
}

export const totals = (counts) => Object.fromEntries(KINDS.map(([kind]) => [kind, Object.values(counts[kind] ?? {}).reduce((a, b) => a + b, 0)]));

function printTable(counts) {
  for (const [kind, label] of KINDS) {
    console.log(`\n${label}: ${totals(counts)[kind]} in ${Object.keys(counts[kind]).length} folders`);
    for (const [folder, n] of Object.entries(counts[kind])) console.log(`${String(n).padStart(6)}  ${folder}`);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const argv = process.argv.slice(2);
  const rootIdx = argv.indexOf("--root");
  const root = rootIdx >= 0 && argv[rootIdx + 1] ? resolve(argv[rootIdx + 1]) : DEFAULT_ROOT;
  const ledgerPath = join(root, LEDGER);
  const counts = scan(root);
  if (argv.includes("--print")) {
    printTable(counts);
    process.exit(0);
  }
  let ledger = null;
  try {
    ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
  } catch {
    ledger = null;
  }
  if (argv.includes("--lower")) {
    try {
      const next = lowered(counts, ledger);
      writeFileSync(ledgerPath, `${JSON.stringify(next, null, 2)}\n`);
      const t = totals(next);
      console.log(`OK: ledger lowered to focus ${t.focus}, raw colours ${t.rawColours}`);
    } catch (error) {
      console.error(String(error.message ?? error));
      process.exit(1);
    }
    process.exit(0);
  }
  const failures = judge(counts, ledger);
  if (failures.length) {
    console.error(failures.join("\n"));
    console.error(`FAIL: ${failures.length} design ratchet failure(s) (${relative(root, ledgerPath).split(sep).join("/")})`);
    process.exit(1);
  }
  const t = totals(counts);
  console.log(`OK: focus utilities ${t.focus} in ${Object.keys(counts.focus).length} folders, raw colours ${t.rawColours} in ${Object.keys(counts.rawColours).length} folders; none above its record`);
}
