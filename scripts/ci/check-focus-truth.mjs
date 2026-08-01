#!/usr/bin/env node
/**
 * check-focus-truth.mjs  (pnpm audit:focus-truth — release gate `audit:focus-truth`)
 *
 * AIVO Focus TRUTH GATE — the "status-string lint bound to enums" demanded by
 * the design digest (§14: "CI lint: tier/claim strings render only from the
 * tier enum") and PRODUCT-SPEC invariants 1/3 ("Device locked" renders only
 * for verified lock-task tiers; standard Android is never labeled
 * AivoOS/full lock; iOS personal devices never claim Single App Mode).
 *
 * Scans the three client source trees — apps/web/src, apps/mobile/src,
 * apps/platform-admin/src — after stripping comments (so design notes and
 * JSDoc may talk about the phrases; only code/strings/JSX can violate):
 *
 *   RULE A (P0, claim-string): a hardcoded protection-claim phrase
 *     ("Device locked", "device is locked", "full device lock",
 *     "AivoOS Verified", "Single App Mode") outside the i18n catalogs.
 *     User-visible claims must render from focus.capability.* i18n keys
 *     bound to the FocusCapability enum (packages/focus-contract
 *     capabilityLabelKey), so the truth condition — verification, not
 *     purchase — is enforced by the enum, not by whoever typed the string.
 *
 *   RULE B (P1, enum bypass): a raw capability wire literal
 *     ('aivoos_verified', 'managed_android_lock_task',
 *     'android_screen_pinning', 'ios_family_controls',
 *     'ios_family_controls_guided_access', 'ios_supervised_single_app',
 *     'in_app_focus_only') in a file that does NOT import the contract
 *     (@aivo/focus-contract, or the mobile mirror module `focus/contract` —
 *     apps/mobile is outside the pnpm workspace, so it consumes a
 *     drift-locked mirror instead of the package). Rationale: alongside the
 *     contract import a literal sits in a TYPED position (a === against a
 *     FocusCapability-typed value, a capabilityLabelKey argument, a zod
 *     enum, a wire fallback) that TypeScript drift-locks against the union —
 *     `tsc` breaks if the enum changes. WITHOUT the import nothing pins the
 *     string: it silently rots when the union changes, which is exactly the
 *     drift class this gate exists to stop. This is deliberately the
 *     heuristic tuned to zero false positives on the current tree (the
 *     parent/admin Focus components all import the contract and compare
 *     typed values).
 *     The 8th enum member 'unavailable' is deliberately NOT matched: it
 *     collides with unrelated status vocabularies across the tree
 *     (MfaChallenge, home freshness contract, checkout errors, …) and its
 *     display already flows only through capabilityLabelKey.
 *
 *   RULE C (P0, stale bundle id): the retired Aivo Pad application id
 *     'com.aivo.pad.app' anywhere in the scanned trees (regression guard —
 *     removed everywhere in Phase 18; the real package is com.aivo.mobile
 *     from packages/mobile-store-contract).
 *
 * Allowlist (tuned to ZERO findings on the current tree, each entry
 * justified — do NOT extend without the same scrutiny):
 *   - test files (__tests__/__mocks__, *.test.*, *.spec.*, .maestro): tests
 *     assert the exact user-facing words and PIN the absence of the stale
 *     bundle id — they are the drift-locks, not violations. (The message
 *     catalogs under apps/web/messages/*.json, docs/**, and
 *     packages/focus-contract itself sit OUTSIDE the scanned roots.)
 *   - apps/mobile/src/i18n.tsx + apps/platform-admin/src/copy.ts (rule A
 *     only): these ARE the mobile/platform-admin message catalogs — the one
 *     place where enum-keyed labels legitimately hold the words (mobile
 *     audit:copy already forbids copy outside the catalog).
 *   - apps/mobile/src/focus/contract.ts (rule B only): the drift-locked
 *     mobile MIRROR of packages/focus-contract (mobile cannot depend on the
 *     workspace package) — it DEFINES the vocabulary, mirroring the
 *     storeIdentity.ts pattern, and is pinned to the package by
 *     apps/mobile/src/__tests__/aivo-focus-contract.test.ts.
 *
 * SELF-TEST (mutation-proof, house auditor pattern): every invocation FIRST
 * replays the committed fixtures in scripts/ci/__fixtures__/focus-truth/
 * (planted claim-string / enum-bypass / stale-bundle violations plus two
 * clean CONTROL files) through the same scan engine and fails closed —
 * writing a P0 finding — if any planted violation goes undetected or any
 * control is flagged. `--self-test` runs only that phase, verbosely. The
 * gate therefore cannot silently rot into "passes because it stopped
 * looking".
 *
 * Test seam: AIVO_FOCUS_TRUTH_EXTRA_ROOTS=<path[:path…]> adds scan roots
 * (absolute or repo-relative) so a planted violation outside the tree can
 * prove end-to-end detection without touching the product source.
 *
 * Output: .sweep/findings-focus-truth.json in the house findings shape
 * ({ script, findings: [{ severity, file, line, rule, message, evidence }],
 * summary }); flags --json / --quiet as the other auditors.
 * Exit: 1 on any finding (every severity blocks in the release gate), else 0.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), "..", "..");

const SCRIPT_NAME = "check-focus-truth";
const FINDINGS_FILE = path.join(ROOT, ".sweep", "findings-focus-truth.json");
const FIXTURES_DIR = path.join(ROOT, "scripts", "ci", "__fixtures__", "focus-truth");

const SCAN_ROOTS = ["apps/web/src", "apps/mobile/src", "apps/platform-admin/src"];
const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".jsx"]);
const SKIP_DIRS = new Set(["node_modules", ".next", ".turbo", "dist", "build", "coverage", ".git"]);

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");
const SELF_TEST_ONLY = args.has("--self-test");

// ---------------------------------------------------------------------------
// Rules.
// ---------------------------------------------------------------------------

/** Protection-claim phrases (rule A). Word-gapped + case-insensitive so
 * "Device  locked", "device locked!", "DEVICE LOCKED" all match. */
const CLAIM_PHRASES = [
  { id: "device-locked", re: /device\s+locked/gi, label: '"Device locked"' },
  { id: "device-is-locked", re: /device\s+is\s+locked/gi, label: '"device is locked"' },
  { id: "full-device-lock", re: /full\s+device\s+lock/gi, label: '"full device lock"' },
  { id: "aivoos-verified", re: /aivoos\s+verified/gi, label: '"AivoOS Verified"' },
  { id: "single-app-mode", re: /single\s+app\s+mode/gi, label: '"Single App Mode"' },
];

/** Capability wire literals (rule B) — quoted exactly ('…' / "…" / `…`).
 * 'unavailable' is deliberately absent (see header). */
const CAPABILITY_LITERALS = [
  "aivoos_verified",
  "managed_android_lock_task",
  "android_screen_pinning",
  "ios_family_controls",
  "ios_family_controls_guided_access",
  "ios_supervised_single_app",
  "in_app_focus_only",
];
const CAPABILITY_LITERAL_RE = new RegExp(
  `(['"\`])(${CAPABILITY_LITERALS.join("|")})\\1`,
  "g",
);

/** Retired Aivo Pad application id (rule C). */
const STALE_BUNDLE_ID = "com.aivo.pad.app";

/** Contract import shapes: the workspace package, or the mobile mirror
 * (`./contract`, `../focus/contract`, `@/focus/contract`, with optional
 * .ts/.js extension — mobile imports use explicit extensions). */
const CONTRACT_IMPORT_RE =
  /from\s+["'](?:@aivo\/focus-contract(?:\/[^"']*)?|[^"']*focus\/contract(?:\.[tj]s)?|\.\/contract(?:\.[tj]s)?)["']/;

const CATALOG_FILES = new Set([
  "apps/mobile/src/i18n.tsx", // the mobile message catalog (audit:copy-enforced)
  "apps/platform-admin/src/copy.ts", // the platform-admin copy catalog
]);
const CONTRACT_MIRROR_FILES = new Set([
  "apps/mobile/src/focus/contract.ts", // drift-locked mirror of packages/focus-contract
]);

function isTestFile(rel) {
  return (
    /(^|\/)__(tests|mocks)__\//.test(rel) ||
    /\.(test|spec)\.[tj]sx?$/.test(rel) ||
    /(^|\/)\.maestro\//.test(rel)
  );
}

// ---------------------------------------------------------------------------
// Comment stripping — removes // and /* */ comments while preserving string
// literals (including template literals) and every newline, so line numbers
// in findings match the real file. A design note may SAY "Device locked";
// only code can render it.
// ---------------------------------------------------------------------------
export function stripComments(text) {
  let out = "";
  let i = 0;
  const n = text.length;
  let mode = "code"; // code | line | block | single | double | template
  while (i < n) {
    const c = text[i];
    const next = i + 1 < n ? text[i + 1] : "";
    if (mode === "code") {
      if (c === "/" && next === "/") {
        mode = "line";
        out += "  ";
        i += 2;
        continue;
      }
      if (c === "/" && next === "*") {
        mode = "block";
        out += "  ";
        i += 2;
        continue;
      }
      if (c === "'") mode = "single";
      else if (c === '"') mode = "double";
      else if (c === "`") mode = "template";
      out += c;
      i += 1;
      continue;
    }
    if (mode === "line") {
      if (c === "\n") {
        mode = "code";
        out += "\n";
      } else {
        out += " ";
      }
      i += 1;
      continue;
    }
    if (mode === "block") {
      if (c === "*" && next === "/") {
        mode = "code";
        out += "  ";
        i += 2;
        continue;
      }
      out += c === "\n" ? "\n" : " ";
      i += 1;
      continue;
    }
    // Inside a string literal: honor escapes; template literals may span lines.
    if (c === "\\") {
      out += c + next;
      i += 2;
      continue;
    }
    if (
      (mode === "single" && c === "'") ||
      (mode === "double" && c === '"') ||
      (mode === "template" && c === "`")
    ) {
      mode = "code";
    } else if ((mode === "single" || mode === "double") && c === "\n") {
      mode = "code"; // unterminated string safety valve
    }
    out += c;
    i += 1;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Scan engine (shared by the real run and the self-test).
// ---------------------------------------------------------------------------
export function scanSource(rel, text) {
  const findings = [];
  const test = isTestFile(rel);
  const stripped = stripComments(text);
  const lines = stripped.split("\n");
  const isComponent = /\.(tsx|jsx)$/.test(rel);
  const hasContractImport = CONTRACT_IMPORT_RE.test(stripped);

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (!line) continue;

    // RULE A — hardcoded protection-claim phrases.
    if (!test && !CATALOG_FILES.has(rel)) {
      for (const phrase of CLAIM_PHRASES) {
        phrase.re.lastIndex = 0;
        if (phrase.re.test(line)) {
          findings.push({
            severity: "P0",
            file: rel,
            line: li + 1,
            rule: "claim-string",
            message:
              `hardcoded protection claim ${phrase.label} outside the i18n catalogs — ` +
              "user-visible claims must render from focus.capability.* keys bound to the " +
              "FocusCapability enum (packages/focus-contract capabilityLabelKey); the words " +
              '"device locked" are reserved for VERIFIED lock-task tiers by PRODUCT-SPEC invariant 1',
            evidence: line.trim().slice(0, 200),
          });
        }
      }
    }

    // RULE B — raw capability literal without the drift-locking contract import.
    if (!test && !CATALOG_FILES.has(rel) && !CONTRACT_MIRROR_FILES.has(rel) && !hasContractImport) {
      CAPABILITY_LITERAL_RE.lastIndex = 0;
      let m;
      while ((m = CAPABILITY_LITERAL_RE.exec(line)) !== null) {
        const literal = m[2];
        findings.push({
          severity: "P1",
          file: rel,
          line: li + 1,
          rule: "enum-bypass",
          message:
            `raw capability string '${literal}' in a ${isComponent ? "component" : "module"} that ` +
            "does not import the focus contract (@aivo/focus-contract or the mobile " +
            "focus/contract mirror) — nothing drift-locks the literal against the " +
            "FocusCapability union; import the contract and compare/render through its " +
            "helpers (capabilityMayClaimDeviceLock / capabilityTruthTier / capabilityLabelKey)",
          evidence: line.trim().slice(0, 200),
        });
      }
    }

    // RULE C — retired Aivo Pad bundle id.
    if (!test && line.includes(STALE_BUNDLE_ID)) {
      findings.push({
        severity: "P0",
        file: rel,
        line: li + 1,
        rule: "stale-bundle-id",
        message:
          `retired Aivo Pad application id '${STALE_BUNDLE_ID}' reintroduced — the real ` +
          "package is com.aivo.mobile (packages/mobile-store-contract); this id was removed " +
          "everywhere in Phase 18 and must never come back",
        evidence: line.trim().slice(0, 200),
      });
    }
  }
  return findings;
}

function walk(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name)) walk(full, out);
    } else if (e.isFile() && SCAN_EXTS.has(path.extname(e.name))) {
      out.push(full);
    }
  }
  return out;
}

function relativize(abs) {
  return path.relative(ROOT, abs).split(path.sep).join("/");
}

// ---------------------------------------------------------------------------
// Self-test: replay the committed fixtures through the scan engine. Each
// entry states what MUST be detected (or must stay clean). Any mismatch is a
// broken detector → the gate fails closed.
// ---------------------------------------------------------------------------
const FIXTURE_EXPECTATIONS = [
  { file: "bad-claim.tsx", expect: { rule: "claim-string", severity: "P0", min: 2 } },
  { file: "bad-enum.tsx", expect: { rule: "enum-bypass", severity: "P1", min: 2 } },
  { file: "bad-enum-no-import.ts", expect: { rule: "enum-bypass", severity: "P1", min: 1 } },
  { file: "bad-bundle.ts", expect: { rule: "stale-bundle-id", severity: "P0", min: 1 } },
  { file: "clean-control.tsx", expect: null },
  { file: "clean-typed-compare.tsx", expect: null },
  { file: "clean-wire.ts", expect: null },
];

export function runSelfTest() {
  const problems = [];
  const detail = [];
  for (const { file, expect } of FIXTURE_EXPECTATIONS) {
    const abs = path.join(FIXTURES_DIR, file);
    let text;
    try {
      text = fs.readFileSync(abs, "utf8");
    } catch {
      problems.push(`fixture missing: scripts/ci/__fixtures__/focus-truth/${file}`);
      continue;
    }
    // Fixtures are scanned under a pseudo product path so no allowlist
    // (tests/catalogs/mirror) accidentally applies to them.
    const pseudoRel = `apps/web/src/__focus_truth_fixture__/${file}`;
    const found = scanSource(pseudoRel, text);
    if (expect === null) {
      if (found.length !== 0) {
        problems.push(
          `control fixture ${file} was flagged (${found.length} finding(s): ` +
            `${found.map((f) => f.rule + "@" + f.line).join(", ")}) — false positive`,
        );
      } else {
        detail.push(`ok  ${file}: clean control stayed clean`);
      }
      continue;
    }
    const hits = found.filter((f) => f.rule === expect.rule && f.severity === expect.severity);
    if (hits.length < expect.min) {
      problems.push(
        `planted violation NOT detected: ${file} expected ≥${expect.min} ${expect.severity} ` +
          `${expect.rule} finding(s), got ${hits.length}`,
      );
    } else {
      detail.push(`ok  ${file}: ${hits.length} ${expect.severity} ${expect.rule} finding(s)`);
    }
  }
  return { ok: problems.length === 0, problems, detail };
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function writeFindings(findings) {
  const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of findings) summary[f.severity.toLowerCase()] += 1;
  const doc = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: findings.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
      if (a.file !== b.file) return a.file.localeCompare(b.file);
      return (a.line ?? 0) - (b.line ?? 0);
    }),
    summary,
  };
  fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(doc, null, 2) + "\n", "utf8");
  return doc;
}

function main() {
  const self = runSelfTest();

  if (SELF_TEST_ONLY) {
    for (const line of self.detail) console.log(`[self-test] ${line}`);
    for (const p of self.problems) console.error(`[self-test] FAIL ${p}`);
    console.log(
      self.ok
        ? "self-test PASS: every planted violation detected, both controls clean"
        : `self-test FAIL: ${self.problems.length} problem(s)`,
    );
    process.exit(self.ok ? 0 : 1);
  }

  const findings = [];
  if (!self.ok) {
    // Fail CLOSED: a gate that cannot prove its own detection power must not
    // certify the tree.
    for (const p of self.problems) {
      findings.push({
        severity: "P0",
        file: "scripts/ci/check-focus-truth.mjs",
        line: 0,
        rule: "self-test",
        message: `focus-truth self-test failed — detector broken, gate fails closed: ${p}`,
        evidence: "run `node scripts/ci/check-focus-truth.mjs --self-test` for detail",
      });
    }
  }

  const roots = [...SCAN_ROOTS];
  const extra = process.env.AIVO_FOCUS_TRUTH_EXTRA_ROOTS;
  if (extra) {
    for (const r of extra.split(":").filter(Boolean)) roots.push(r);
  }

  const files = [];
  for (const rootRel of roots) {
    const abs = path.isAbsolute(rootRel) ? rootRel : path.join(ROOT, rootRel);
    if (fs.existsSync(abs)) walk(abs, files);
  }

  for (const abs of files) {
    const rel = relativize(abs);
    let text;
    try {
      text = fs.readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    // Fast path: skip files that cannot match any rule.
    if (
      !/device|aivoos|single\s*app|lock|aivoos_verified|managed_android|screen_pinning|family_controls|single_app|focus_only|com\.aivo\.pad\.app/i.test(
        text,
      )
    ) {
      continue;
    }
    findings.push(...scanSource(rel, text));
  }

  const doc = writeFindings(findings);

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(doc, null, 2) + "\n");
  } else {
    if (!QUIET) {
      console.log(
        `check-focus-truth — self-test ${self.ok ? "passed" : "FAILED"}; scanned ${files.length} files under ${roots.join(", ")}`,
      );
    }
    for (const f of doc.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  (${f.rule}) ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const verdict = doc.findings.length === 0 ? "PASS" : "FAIL";
    console.log(
      `${verdict}: total=${doc.summary.total} P0=${doc.summary.p0} P1=${doc.summary.p1} P2=${doc.summary.p2} P3=${doc.summary.p3}`,
    );
  }
  process.exit(doc.findings.length > 0 ? 1 : 0);
}

main();
