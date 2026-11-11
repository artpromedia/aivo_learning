#!/usr/bin/env node
/**
 * One rendering per language for product terms in the UI catalogs.
 *
 * The catalogs were translated in batches, each following its neighbouring
 * strings, so several languages ended up rendering "case manager" and
 * "learner" in two or more ways. scripts/i18n/ui-term-consistency.config.json
 * names one working rendering per language (the one the catalog already used
 * most) and the other renderings to avoid. This check finds every string
 * whose English uses the term and whose translation uses an avoided
 * rendering, and every label that IS the term and does not use the working
 * rendering at all.
 *
 * The working renderings are machine-chosen and not reviewed by a native
 * speaker. The check keeps the catalogs consistent with themselves; it does
 * not make a rendering correct.
 *
 * Usage:
 *   node scripts/i18n/ui-term-consistency.mjs            # check; fails on a finding that is not in the baseline
 *   node scripts/i18n/ui-term-consistency.mjs --report   # every finding as JSON on stdout (baseline ignored)
 *   node scripts/i18n/ui-term-consistency.mjs --summary  # counts per term and language (baseline ignored)
 *
 * Baseline: scripts/i18n/ui-term-consistency-baseline.json lists findings
 * that are accepted for a stated reason. A baseline entry that no longer
 * matches a finding fails the check, so the list only shrinks.
 */
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "..", "..");
export const CONFIG_PATH = join(HERE, "ui-term-consistency.config.json");
export const BASELINE_PATH = join(HERE, "ui-term-consistency-baseline.json");

export function flatten(node, prefix = "", out = {}) {
  for (const [key, value] of Object.entries(node)) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) flatten(value, `${prefix}${key}.`, out);
    else out[`${prefix}${key}`] = value;
  }
  return out;
}

const wholeWord = (pattern) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, "iu");

/** Findings for one term in one locale. `english` and `translated` are flat key → string maps. */
export function findingsFor({ termKey, term, locale, english, translated }) {
  const spec = term.locales[locale];
  if (!spec) return [];
  const usesTerm = wholeWord(term.english);
  const exact = new RegExp(`^(?:${term.english})$`, "iu");
  const canonical = new RegExp(spec.canonical, "iu");
  const avoid = spec.avoid.map((entry) => ({
    pattern: entry.pattern,
    regex: new RegExp(entry.pattern, "iu"),
    unless: entry.unlessEnglish ? wholeWord(entry.unlessEnglish) : null,
  }));
  const findings = [];
  for (const [key, source] of Object.entries(english)) {
    if (typeof source !== "string" || !usesTerm.test(source)) continue;
    const value = translated[key];
    if (typeof value !== "string") continue;
    let found = false;
    for (const entry of avoid) {
      if (entry.unless && entry.unless.test(source)) continue;
      const match = entry.regex.exec(value);
      if (match) {
        findings.push({ term: termKey, locale, key, kind: "avoid", english: source, translated: value, found: match[0], want: spec.text });
        found = true;
        break;
      }
    }
    // A string that IS the term must use the working rendering. It need not
    // equal the bare label: some of these are fragments placed inside another
    // sentence ("this learner profile") or labels that say a little more
    // ("learner count"), and shortening them would break the sentence or
    // lose meaning.
    const trimmed = source.trim();
    if (!found && exact.test(trimmed) && !canonical.test(value)) {
      const want = /s$/i.test(trimmed) ? spec.label.plural : spec.label.singular;
      findings.push({ term: termKey, locale, key, kind: "label", english: source, translated: value, want });
    }
  }
  return findings;
}

export function loadConfig(path = CONFIG_PATH) {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function allFindings({ config = loadConfig(), root = ROOT } = {}) {
  const dir = join(root, config.catalogDir);
  const english = flatten(JSON.parse(readFileSync(join(dir, "en.json"), "utf8")));
  const findings = [];
  const catalogs = new Map();
  for (const [termKey, term] of Object.entries(config.terms)) {
    for (const locale of Object.keys(term.locales)) {
      if (!catalogs.has(locale)) catalogs.set(locale, flatten(JSON.parse(readFileSync(join(dir, `${locale}.json`), "utf8"))));
      findings.push(...findingsFor({ termKey, term, locale, english, translated: catalogs.get(locale) }));
    }
  }
  return findings;
}

const idOf = (finding) => `${finding.term}|${finding.locale}|${finding.key}`;

/** Split findings against the baseline: { unexpected, stale }. */
export function againstBaseline(findings, baseline) {
  const accepted = new Map((baseline.accepted ?? []).map((entry) => [`${entry.term}|${entry.locale}|${entry.key}`, entry]));
  const seen = new Set();
  const unexpected = [];
  for (const finding of findings) {
    const id = idOf(finding);
    if (accepted.has(id)) seen.add(id);
    else unexpected.push(finding);
  }
  const stale = [...accepted.keys()].filter((id) => !seen.has(id));
  const unexplained = [...accepted.values()].filter((entry) => typeof entry.reason !== "string" || entry.reason.trim().length < 10);
  return { unexpected, stale, unexplained };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = new Set(process.argv.slice(2));
  const findings = allFindings();
  if (args.has("--report")) {
    process.stdout.write(`${JSON.stringify(findings, null, 1)}\n`);
  } else if (args.has("--summary")) {
    const counts = {};
    for (const finding of findings) {
      const id = `${finding.term} ${finding.locale}`;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    for (const [id, n] of Object.entries(counts).sort()) console.log(`${id}: ${n}`);
    console.log(`total: ${findings.length}`);
  } else {
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
    const { unexpected, stale, unexplained } = againstBaseline(findings, baseline);
    for (const finding of unexpected.slice(0, 40)) {
      const what = finding.kind === "label" ? `label is "${finding.translated}", expected "${finding.want}"` : `uses "${finding.found}" where the catalog's rendering is "${finding.want}"`;
      console.log(`[FAIL] ${finding.locale} ${finding.key}: ${what}`);
    }
    if (unexpected.length > 40) console.log(`… and ${unexpected.length - 40} more`);
    for (const id of stale) console.log(`[FAIL] baseline entry no longer matches a finding (remove it): ${id}`);
    for (const entry of unexplained) console.log(`[FAIL] baseline entry without a reason: ${entry.term}|${entry.locale}|${entry.key}`);
    const failed = unexpected.length + stale.length + unexplained.length;
    console.log(`ui term consistency: ${findings.length} finding(s), ${(baseline.accepted ?? []).length} accepted, ${unexpected.length} unexpected, ${stale.length} stale baseline entr${stale.length === 1 ? "y" : "ies"}`);
    process.exit(failed > 0 ? 1 : 0);
  }
}
