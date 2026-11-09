#!/usr/bin/env node
/**
 * Mobile i18n CONSUMPTION ratchet.
 *
 * The catalog-side audit (scripts/i18n-audit.mjs) proves every key exists in
 * every locale — but a routed mobile screen that never calls
 * `useTranslations()` ships hardcoded English no matter how complete the
 * catalogs are. This gate closes that blind spot the same way the catalog
 * audit closes its own: a committed baseline of screens that do NOT yet
 * consume the translation API, allowed only to SHRINK.
 *
 *   • A NEW screen that ships without useTranslations()   → P1 (regression)
 *   • A localized screen that loses its useTranslations() → P1 (regression)
 *   • The pre-existing backlog (baseline)                 → P2 (visible, ratcheted)
 *
 * Localize a screen, then run with --update-baseline to shrink the list.
 * Findings land in .sweep/findings-mobile-i18n-consumption.json for the
 * release-gate aggregator.
 *
 * ── Strengthened (audit UI-STR-07) ───────────────────────────────────────────
 * A screen used to qualify merely by CONTAINING the string "useTranslations".
 * An import, a comment, or a type annotation was enough — so a file could
 * satisfy this gate while every visible label in it stayed hardcoded English.
 *
 * A screen now qualifies only when it BINDS a translator AND CALLS it:
 * `const t = useTranslations(…)` plus at least one `t("…")` / `t(\`…\`)`.
 * That is still a floor, not a proof of full coverage — the companion gates
 * carry the rest: apps/mobile/scripts/audit-hardcoded-copy.mjs looks for
 * hardcoded labels, and scripts/check-i18n-call-sites.mjs proves the keys that
 * ARE used resolve to real, string-valued messages with correct arguments.
 *
 * `--self-test` proves the strengthening: a file containing only an import and
 * a comment must NOT qualify.
 */
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SCREENS_DIR = join(ROOT, "apps/mobile/src/screens");
const BASELINE_FILE = join(ROOT, "scripts/mobile-i18n-consumption-baseline.json");
const FINDINGS_FILE = join(ROOT, ".sweep/findings-mobile-i18n-consumption.json");
const UPDATE = process.argv.includes("--update-baseline");

/** Comments and imports are not consumption — strip them before judging. */
function stripNonCode(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1 ")
    .replace(/^\s*import\s[\s\S]*?from\s+["'][^"']+["'];?/gm, " ");
}

/**
 * True when the screen actually consumes the translation API: it binds a
 * translator and calls it with a key. Mentioning `useTranslations` in an
 * import or a comment does not count.
 */
export function consumesTranslations(src) {
  const code = stripNonCode(src);
  const binding =
    /(?:const|let|var)\s*(?:\{[^}]*\}|[A-Za-z_$][\w$]*)\s*=\s*use[A-Za-z]*(?:Translations|Msg|Copy)\s*\(/.exec(
      code,
    );
  if (!binding) return false;
  // At least one call THROUGH a bound translator, with a literal or template key.
  const names = [
    ...code.matchAll(
      /(?:const|let|var)\s*(?:\{([^}]*)\}|([A-Za-z_$][\w$]*))\s*=\s*use[A-Za-z]*(?:Translations|Msg|Copy)\s*\(/g,
    ),
  ].flatMap((m) =>
    m[2] ? [m[2]] : m[1].split(",").map((part) => part.split(":").pop().trim()),
  );
  return names.some(
    (name) =>
      name && new RegExp(`\\b${name}(?:\\.raw)?\\s*\\(\\s*["'\`]`).test(code),
  );
}

if (process.argv.includes("--self-test")) {
  const cases = [
    ["an import alone does not qualify", 'import { useTranslations } from "@mobile/i18n";\nexport function S() { return <Text>Hello</Text>; }', false],
    ["a comment alone does not qualify", '// useTranslations should be used here\nexport function S() { return <Text>Hello</Text>; }', false],
    ["a binding with no call does not qualify", 'const t = useTranslations("ns");\nexport function S() { return <Text>Hello</Text>; }', false],
    ["a binding plus a call qualifies", 'const t = useTranslations("ns");\nexport function S() { return <Text>{t("hello")}</Text>; }', true],
    ["a template key qualifies", 'const t = useTranslations("ns");\nexport function S() { return <Text>{t(`grades.${g}`)}</Text>; }', true],
    ["a wrapper-hook binding plus a call qualifies", 'const { t } = useHomeworkMsg("ns");\nexport function S() { return <Text>{t("hello")}</Text>; }', true],
  ];
  let failures = 0;
  for (const [name, src, expected] of cases) {
    const got = consumesTranslations(src);
    const ok = got === expected;
    console.log(`${ok ? "  ok  " : " FAIL "} ${name} (expected ${expected}, got ${got})`);
    if (!ok) failures++;
  }
  console.log(
    failures === 0
      ? "\ncheck-mobile-i18n-consumption self-test: consumption is proven by a CALL, not a mention."
      : `\ncheck-mobile-i18n-consumption self-test: ${failures} case(s) failed.`,
  );
  process.exit(failures === 0 ? 0 : 1);
}

const screens = readdirSync(SCREENS_DIR).filter((f) => f.endsWith(".tsx")).sort();
const unlocalized = screens.filter(
  (f) => !consumesTranslations(readFileSync(join(SCREENS_DIR, f), "utf8")),
);

let baseline = null;
if (existsSync(BASELINE_FILE)) {
  baseline = JSON.parse(readFileSync(BASELINE_FILE, "utf8")).unlocalized;
}

if (UPDATE || !baseline) {
  mkdirSync(dirname(BASELINE_FILE), { recursive: true });
  writeFileSync(
    BASELINE_FILE,
    JSON.stringify(
      {
        note:
          "Routed mobile screens not yet consuming useTranslations() — this list may ONLY shrink. " +
          "Localize a screen (useTranslations + catalog keys in all 10 locales), then run " +
          "`node scripts/check-mobile-i18n-consumption.mjs --update-baseline`.",
        unlocalized,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(`Baseline ${baseline ? "updated" : "created"}: ${unlocalized.length} unlocalized screen(s).`);
  if (!UPDATE) baseline = unlocalized;
  else process.exit(0);
}

const findings = [];
for (const f of unlocalized) {
  if (!baseline.includes(f)) {
    findings.push({
      severity: "P1",
      file: `apps/mobile/src/screens/${f}`,
      message: `REGRESSION: ${f} does not bind AND call a translator (new screen, localization removed, or only an import/comment) — mobile i18n consumption may only improve`,
    });
  }
}
for (const f of baseline) {
  if (!screens.includes(f)) continue; // screen deleted — fine, shrink on next --update-baseline
  if (unlocalized.includes(f)) {
    findings.push({
      severity: "P2",
      file: `apps/mobile/src/screens/${f}`,
      message: `backlog: ${f} does not bind and call a translator yet (hardcoded English)`,
    });
  }
}

mkdirSync(dirname(FINDINGS_FILE), { recursive: true });
writeFileSync(FINDINGS_FILE, JSON.stringify({ findings }, null, 2) + "\n");

const p1 = findings.filter((x) => x.severity === "P1");
console.log(
  `mobile i18n consumption: ${screens.length - unlocalized.length}/${screens.length} screens localized; ` +
    `${unlocalized.length} in backlog; ${p1.length} regression(s).`,
);
for (const f of p1) console.error(`P1 ${f.file}: ${f.message}`);
process.exit(p1.length > 0 ? 1 : 0);
