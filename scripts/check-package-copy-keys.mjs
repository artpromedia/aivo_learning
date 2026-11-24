#!/usr/bin/env node
/**
 * Package copy ↔ catalog contract.
 *
 * `@aivo/adult-journeys` and `@aivo/prelearner` render no English of their own:
 * every screen title, panel, label, notice and outcome message resolves through
 * a host-injected `Translate` against the shared web catalog
 * (apps/web/messages/en.json) — `adultJourneys.*` for the journey package,
 * `assessmentEcosystem.{preparation,instrument}.*` for the prelearner package.
 * The i18n call-site auditor (scripts/check-i18n-call-sites.mjs) scans only the
 * app surfaces, so a key used inside these packages had NO check proving the
 * catalog actually carries it — and the mobile shim THROWS on a missing key in
 * development and tests, while next-intl renders the raw key. This gate closes
 * that blind spot:
 *
 *   • every static `t('…')` key in the two packages must resolve to a STRING;
 *   • every prefix build (`t('roles.' + role)`, `"instrument.q." + …`) must
 *     name a catalog subtree that exists and whose leaves are all strings, so
 *     no value the expression can take lands on an object or a hole;
 *   • in @aivo/prelearner, bare `preparation.*` / `instrument.*` literals
 *     (the labelKey/messageKey data the hosts translate later) are held to the
 *     same rule.
 *
 * `--self-test` proves detection: a key the catalog does not carry must fail.
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG = JSON.parse(readFileSync(join(ROOT, "apps/web/messages/en.json"), "utf8"));
const FINDINGS_FILE = join(ROOT, ".sweep/findings-check-package-copy-keys.json");

const PACKAGES = [
  { dir: "packages/adult-journeys/src", namespace: "adultJourneys", bareKeyPrefixes: [] },
  {
    dir: "packages/prelearner/src",
    namespace: "assessmentEcosystem",
    // labelKey / stem-key data the hosts resolve later — same contract.
    bareKeyPrefixes: ["preparation.", "instrument."],
  },
];

function lookup(node, path) {
  let current = node;
  for (const part of path.split(".")) {
    if (current === undefined || current === null || typeof current !== "object") return undefined;
    current = current[part];
  }
  return current;
}
function leavesAllStrings(node) {
  if (typeof node === "string") return true;
  if (!node || typeof node !== "object") return false;
  return Object.values(node).every(leavesAllStrings);
}
function* files(dir) {
  for (const name of readdirSync(join(ROOT, dir))) {
    if (name.endsWith(".ts") || name.endsWith(".tsx")) yield join(dir, name);
  }
}

export function checkSource(source, file, namespace, bareKeyPrefixes, catalog = CATALOG) {
  const findings = [];
  const base = lookup(catalog, namespace);
  const at = (index) => source.slice(0, index).split("\n").length;
  const record = (index, message, evidence) =>
    findings.push({ severity: "P1", file, line: at(index), message, evidence });

  const checkStatic = (index, key) => {
    const value = lookup(base, key);
    if (typeof value !== "string")
      record(
        index,
        `key "${namespace}.${key}" ${value === undefined ? "is not in the catalog" : "is not a string"}`,
        key,
      );
  };
  const checkPrefix = (index, prefix) => {
    // A trailing-dot prefix names a subtree; otherwise it is a partial leaf
    // name ("preparation.errors.link" + status) — match leaves by prefix.
    const clean = prefix.replace(/\.$/, "");
    const node = lookup(base, clean);
    if (node !== undefined) {
      if (!leavesAllStrings(node) || (typeof node === "object" && Object.keys(node).length === 0))
        record(index, `subtree "${namespace}.${clean}" has non-string or no leaves`, prefix);
      return;
    }
    const parentPath = clean.split(".").slice(0, -1).join(".");
    const last = clean.split(".").at(-1);
    const parent = lookup(base, parentPath);
    const matches =
      parent && typeof parent === "object"
        ? Object.keys(parent).filter((k) => k.startsWith(last))
        : [];
    if (!matches.length || !matches.every((k) => leavesAllStrings(parent[k])))
      record(index, `no string leaves under "${namespace}.${parentPath}" match "${last}*"`, prefix);
  };

  // `t('key')`, `t('prefix.' + expr)` — including `this.t(…)` and multi-line calls.
  for (const m of source.matchAll(/\bt\(\s*(['"])([^'"\n]+)\1\s*([,)+])/g)) {
    const [, , key, next] = m;
    if (next === "+") checkPrefix(m.index, key);
    else checkStatic(m.index, key);
  }
  // Key-building concatenations outside a direct call: `"instrument.q." + …`.
  for (const m of source.matchAll(/(['"])((?:[\w-]+\.)+)\1\s*\+/g)) {
    const key = m[2];
    if (bareKeyPrefixes.length && !bareKeyPrefixes.some((p) => key.startsWith(p))) continue;
    if (!bareKeyPrefixes.length) continue; // adult-journeys builds keys only inside t()
    checkPrefix(m.index, key);
  }
  // Bare key literals handed to hosts as data (labelKey / messageKey tables).
  for (const m of source.matchAll(/(['"])((?:[\w-]+\.)+[\w-]+)\1/g)) {
    const key = m[2];
    if (!bareKeyPrefixes.some((p) => key.startsWith(p))) continue;
    if (key.endsWith(".")) continue;
    // Skip the ones already seen as prefixes (followed by `+`).
    const after = source.slice(m.index + m[0].length).match(/^\s*\+/);
    if (after) continue;
    checkStatic(m.index, key);
  }
  return findings;
}

if (process.argv.includes("--self-test")) {
  const catalog = { adultJourneys: { common: { retry: "Retry" }, roles: { parent: "Parent" } } };
  const cases = [
    ["a present static key passes", "t('common.retry')", 0],
    ["a missing static key fails", "t('common.missing')", 1],
    ["a valid prefix family passes", "t('roles.' + role)", 0],
    ["a prefix with no subtree fails", "t('status.' + status)", 1],
    ["a key resolving to an object fails", "t('common')", 1],
  ];
  let failures = 0;
  for (const [name, src, expected] of cases) {
    const got = checkSource(src, "self-test.ts", "adultJourneys", [], catalog).length;
    const ok = got === expected;
    console.log(`${ok ? "  ok  " : " FAIL "} ${name} (expected ${expected}, got ${got})`);
    if (!ok) failures++;
  }
  console.log(
    failures === 0
      ? "\ncheck-package-copy-keys self-test: a key the catalog does not carry cannot pass."
      : `\ncheck-package-copy-keys self-test: ${failures} case(s) failed.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

const findings = [];
let scanned = 0;
for (const pkg of PACKAGES) {
  for (const file of files(pkg.dir)) {
    scanned++;
    findings.push(
      ...checkSource(readFileSync(join(ROOT, file), "utf8"), file, pkg.namespace, pkg.bareKeyPrefixes),
    );
  }
}
mkdirSync(dirname(FINDINGS_FILE), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ findings }, null, 2) + "\n");
console.log(`package copy keys: scanned ${scanned} file(s); ${findings.length} finding(s)`);
for (const f of findings) console.error(`P1 ${f.file}:${f.line} ${f.message}`);
process.exit(findings.length ? 1 : 0);
