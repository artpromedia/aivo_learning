#!/usr/bin/env node
/**
 * check-prod-no-demo.mjs
 *
 * Hunts demo/sample/dummy/fake/temporary fixture residue in production paths:
 *   - email/name literals tied to demo personas
 *     (demo@…, alex@…, "Alex Rivera", "John Doe", placeholder defaultValue
 *     of you@example.com / parent@example.com)
 *   - id/slug prefixes that telegraph mocks
 *     ("demo-", "sample-", "dummy-", "fake-", "test-tenant", "test-school")
 *   - DEFAULT_USER / MOCK_USER / FAKE_USER / MOCK_USERS / ROLE_DEFAULT_USER
 *     constants outside of test directories
 *   - fixture-module imports (e.g. `from "@/lib/api/fixtures"`) used by
 *     production code paths (apps/web/src or apps/mobile/src outside tests)
 *   - VAR_PREFIX literals like "demo_" / "sample_" in non-test code (env
 *     vars, table-name conventions, etc.)
 *
 * Severity:
 *   P1 — defect would be visible in production UI (component render, page
 *        route, form prefill, hardcoded user in shipped session/auth code)
 *   P2 — util/server layer or shared package (still required to fix, but
 *        doesn't ship a fake identity directly to the end user)
 *
 * Output:
 *   - Human:  "[P1] path:line  message" with "    > evidence" indent line.
 *   - JSON:   .sweep/findings-check-prod-no-demo.json (ran_at always null).
 *
 * Flags:
 *   --json        emit machine-readable JSON to stdout instead of human format
 *   --quiet       suppress the human PASS/FAIL banner
 *   --repo <dir>  audit the tree rooted at <dir> (default: this checkout).
 *                 Findings paths and the .sweep/ report are relative to it.
 *                 The mutation tests plant their probes in a scratch root and
 *                 point the auditor there, so no probe exists in the checkout.
 *
 * Exit: 1 if any P0/P1 finding, else 0; 2 if --repo is not a directory.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, "..");

const SCRIPT_NAME = "check-prod-no-demo";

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

const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add suspect.json findings here; those are real defects.
// ---------------------------------------------------------------------------
const ALLOW_PATH_SUBSTRINGS = [
  // packages/db/src/seed-demo.ts is an explicit seed module; its very purpose
  // is to insert demo data into dev databases and it's not bundled into any
  // production runtime (it's invoked only by the seed CLI).
  "packages/db/src/seed-demo.ts",
  // The dev-only role chooser. Its existence is intentional; gating
  // semantics are enforced by check-admin-e2e-wiring.mjs separately.
  "apps/web/src/lib/auth/demo-login.ts",
  "apps/web/src/server/auth/demo-login.ts",
  // Learner-import template ships a *sample* CSV row for users to download —
  // the email there is deliberately example.com, not a fake identity.
  "packages/learner-import/src/template.ts",
];

// One pattern tag exempted in named files. Narrower than
// ALLOW_PATH_SUBSTRINGS: every other pattern is still flagged in these files.
const ALLOW_TAG_IN_FILES = [
  // Two Grade 10-12 lessons walk through a practice tax form for a fictional
  // filer who happens to share the admin demo persona's name. The name is
  // lesson content (the stimulus says "Fictional Single Filer"), not a demo
  // identity rendered by a product surface.
  {
    tag: "alex-rivera",
    files: [
      "packages/content-pack/src/seeds/life-skills-g10-lessons-fall-2026.ts",
      "packages/content-pack/src/seeds/social-studies-g12-lessons-fall-2026.ts",
    ],
  },
];

function tagAllowedInFile(file, tag) {
  const slashed = file.split(path.sep).join("/");
  return ALLOW_TAG_IN_FILES.some(
    (entry) => entry.tag === tag && entry.files.some((f) => slashed.endsWith(f)),
  );
}

// Specific evidence excerpts (substring match against the line) to ignore
// when emitted by a file inside scan scope. Use sparingly; comment why.
const ALLOW_LINE_SUBSTRINGS = [
  // i18n-svc enumerations of locale tags include strings like "fake-locale"
  // for resilience tests that ship in src/ guidance — none today, reserved.
];

// ---------------------------------------------------------------------------
// Pattern library.
//
// Each pattern declares: re, severity-hint, message. Severity hint is the
// FLOOR — final severity is max(hint, classifySeverity(file)).
// We use NEGATIVE classification: if the file is admin-internal we still
// keep P1 for visible identity strings (admin sees fake users too).
// ---------------------------------------------------------------------------
const PATTERNS = [
  // --- identity literals ---
  {
    re: /\bdemo@[\w.-]+/g,
    msg: "production code embeds a demo email address",
    floor: "P1",
    tag: "demo-email",
  },
  {
    re: /\balex@aivolearning\.com\b/gi,
    msg: "production code embeds the hardcoded admin demo email \"alex@aivolearning.com\"",
    floor: "P1",
    tag: "alex-email",
  },
  {
    re: /\bAlex\s+Rivera\b/g,
    msg: "production code embeds the hardcoded admin demo name \"Alex Rivera\"",
    floor: "P1",
    tag: "alex-rivera",
  },
  {
    re: /\bJohn\s+Doe\b/g,
    msg: "production code embeds placeholder identity \"John Doe\"",
    floor: "P1",
    tag: "john-doe",
  },
  // --- defaultValue in form components actually prefills with a fake
  // identity (P1 — the user has to delete the canned address before typing).
  {
    re: /defaultValue\s*=\s*["'`][^"'`]*@example\.com[^"'`]*["'`]/g,
    msg: "form field defaultValue prefills with an @example.com address",
    floor: "P1",
    tag: "example-default-value",
  },
  // --- placeholder is a hint, not a prefill — common UX pattern — but
  // mixing example.com into a login screen still suggests demo behavior.
  {
    re: /placeholder\s*=\s*["'`][^"'`]*@example\.com[^"'`]*["'`]/g,
    msg: "form field placeholder hint uses an @example.com address",
    floor: "P2",
    tag: "example-placeholder",
  },
  // --- id/slug prefixes that telegraph mocks ---
  {
    re: /["'`]demo-[A-Za-z0-9_-]+["'`]/g,
    msg: "production code uses a \"demo-\" prefixed id/slug literal",
    floor: "P2",
    tag: "demo-prefix",
  },
  {
    re: /["'`]sample-[A-Za-z0-9_-]+["'`]/g,
    msg: "production code uses a \"sample-\" prefixed id/slug literal",
    floor: "P2",
    tag: "sample-prefix",
  },
  {
    re: /["'`]dummy-[A-Za-z0-9_-]+["'`]/g,
    msg: "production code uses a \"dummy-\" prefixed id/slug literal",
    floor: "P2",
    tag: "dummy-prefix",
  },
  {
    re: /["'`]fake-[A-Za-z0-9_-]+["'`]/g,
    msg: "production code uses a \"fake-\" prefixed id/slug literal",
    floor: "P2",
    tag: "fake-prefix",
  },
  {
    re: /["'`]test-tenant[-_a-zA-Z0-9]*["'`]/g,
    msg: "production code references a \"test-tenant\" identifier",
    floor: "P1",
    tag: "test-tenant",
  },
  {
    re: /["'`]test-school[-_a-zA-Z0-9]*["'`]/g,
    msg: "production code references a \"test-school\" identifier",
    floor: "P1",
    tag: "test-school",
  },
  // --- VAR_PREFIX literals (env-var / table prefixes that telegraph a
  // demo identity). Tightened to require an identity-shaped suffix so we
  // don't trip on legitimate column names like `sample_n` (a statistical
  // sample count) or notification types like `demo_request` (a CRM event).
  {
    re: /["'`]demo_(?:user|users|tenant|tenants|school|district|account|admin|parent|learner|teacher|therapist|caregiver|profile|profiles|session|sessions|family|families|org|orgs|email|password)[A-Za-z0-9_]*["'`]/gi,
    msg: "production code uses a \"demo_\" prefix on an identity literal (user/tenant/role)",
    floor: "P2",
    tag: "demo-underscore",
  },
  {
    re: /["'`]sample_(?:user|users|tenant|tenants|school|district|account|admin|parent|learner|teacher|therapist|caregiver|profile|profiles|session|sessions|family|families|org|orgs|email|password)[A-Za-z0-9_]*["'`]/gi,
    msg: "production code uses a \"sample_\" prefix on an identity literal (user/tenant/role)",
    floor: "P2",
    tag: "sample-underscore",
  },
  // --- constants that broadcast hardcoded identities. Definition site is
  // P1. References are P2 unless the file is itself in a UI-render path
  // (escalated by severityFor()). We split the patterns so a definition
  // line is only counted once.
  {
    re: /\b(?:export\s+)?(?:const|let|var)\s+(?:DEFAULT_USER|MOCK_USER|MOCK_USERS|FAKE_USER|FAKE_USERS|ROLE_DEFAULT_USER|DUMMY_USER|SAMPLE_USER)\b/g,
    msg: "production code defines a hardcoded user constant",
    floor: "P1",
    tag: "user-constant",
  },
  {
    re: /\b(?:DEFAULT_USER|MOCK_USERS?|FAKE_USERS?|ROLE_DEFAULT_USER|DUMMY_USER|SAMPLE_USER)\b/g,
    msg: "production code references a hardcoded user constant",
    floor: "P2",
    tag: "user-constant-ref",
  },
  // --- import from a fixtures module in a production app path ---
  {
    re: /\bfrom\s+["'`]([^"'`]*\/fixtures(?:\/[^"'`]*)?|[^"'`]*\.\.?\/fixtures)["'`]/g,
    msg: "production code imports from a fixtures module",
    floor: "P1",
    tag: "fixtures-import",
  },
  {
    re: /\bimport\s+\*\s+as\s+\w+\s+from\s+["'`]\.\/fixtures["'`]/g,
    msg: "production code wildcard-imports a fixtures module",
    floor: "P1",
    tag: "fixtures-wildcard",
  },
];

// ---------------------------------------------------------------------------
// Scope — production source trees only.
// ---------------------------------------------------------------------------
const SCAN_ROOTS = [
  "apps/web/src",
  "apps/mobile/src",
  "services",
  "packages",
];

const SCAN_EXTS = new Set([".ts", ".tsx", ".js", ".jsx"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
  // Python virtualenvs (gitignored; vendored site-packages ship their own UIs).
  "/.venv/",
  "/venv/",
  "/site-packages/",
  "/.next/",
  "/.turbo/",
  "/dist/",
  "/build/",
  "/.git/",
  "/coverage/",
  "/__tests__/",
  "/__mocks__/",
  "/tests/",
  "/test/",
  "/e2e/",
  "/docs/",
  "/design_handoff_aivo_lms/",
  "/infra/k8s/",
  "/ops/",
  "/.github/",
  "/scripts/check-",
  "/scripts/",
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
  ".stories.tsx",
  ".stories.ts",
  ".d.ts",
];

// Files where a finding is escalated to P1 because the file is in a
// production UI path (rendered into a page).
const PROD_VISIBLE_PREFIXES = [
  "apps/web/src/app/",
  "apps/web/src/components/",
  "apps/mobile/src/screens/",
  "apps/mobile/src/components/",
];

// Files where a P1-floor pattern stays P1 (identity literals in auth/session
// code ship to the user as soon as a login completes).
const PROD_AUTH_PREFIXES = [
  "apps/web/src/lib/auth/",
  "apps/web/src/lib/services/auth",
  "apps/web/src/server/auth/",
  "apps/web/src/server/identity/",
];

// ---------------------------------------------------------------------------
// File walker.
// ---------------------------------------------------------------------------
const fileCache = new Map();

function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  for (const sub of EXCLUDE_SUBPATHS) {
    if (slashed.includes(sub)) return true;
  }
  for (const suffix of EXCLUDE_FILE_SUFFIXES) {
    if (slashed.endsWith(suffix)) return true;
  }
  for (const allow of ALLOW_PATH_SUBSTRINGS) {
    if (slashed.endsWith(allow)) return true;
  }
  return false;
}

function walk(dir, accept, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const slashed = (full + "/").split(path.sep).join("/");
      let skipDir = false;
      for (const sub of EXCLUDE_SUBPATHS) {
        if (slashed.includes(sub)) {
          skipDir = true;
          break;
        }
      }
      if (skipDir) continue;
      walk(full, accept, out);
    } else if (entry.isFile()) {
      if (accept(full)) out.push(full);
    }
  }
}

function gatherSourceFiles() {
  const out = [];
  for (const sub of SCAN_ROOTS) {
    const full = path.join(ROOT, sub);
    if (!fs.existsSync(full)) continue;
    walk(
      full,
      (f) => SCAN_EXTS.has(path.extname(f)) && !isExcluded(f),
      out,
    );
  }
  return out;
}

function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    text = "";
  }
  fileCache.set(file, text);
  return text;
}

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function severityFor(file, floor, tag) {
  const rel = relativize(file);
  const visible =
    PROD_VISIBLE_PREFIXES.some((p) => rel.startsWith(p)) ||
    PROD_AUTH_PREFIXES.some((p) => rel.startsWith(p));
  // Floor is honored; visibility never demotes.
  if (floor === "P1") return "P1";
  // P2 floor: escalate to P1 only for IDENTITY-class tags in visible
  // surfaces. UX-hint patterns (e.g. example-placeholder) stay P2 even on
  // a rendered component because the user can clearly tell it's a hint.
  const identityClassTags = new Set([
    "user-constant-ref",
    "test-tenant",
    "test-school",
  ]);
  return visible && identityClassTags.has(tag) ? "P1" : "P2";
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
const findings = [];

function pushFinding(severity, file, line, message, evidence) {
  for (const allow of ALLOW_LINE_SUBSTRINGS) {
    if (evidence && evidence.includes(allow)) return;
  }
  findings.push({
    severity,
    file: relativize(file),
    line,
    message,
    evidence: (evidence || "").trim().slice(0, 200),
  });
}

function scanFile(file, text) {
  const lines = text.split("\n");
  // Fast early-exit: skip files with no hint of any pattern.
  if (
    !/demo@|alex@|@example\.com|Alex Rivera|John Doe|demo-|sample-|dummy-|fake-|test-tenant|test-school|demo_|sample_|MOCK_USER|FAKE_USER|DEFAULT_USER|DUMMY_USER|SAMPLE_USER|fixtures/.test(
      text,
    )
  ) {
    return;
  }
  // Per-file, per-line: keep track of which lines were already flagged with
  // a specific tag so a definition line is not re-flagged as a reference.
  const lineTags = new Map(); // lineNo -> Set<tag>
  for (const { re, msg, floor, tag } of PATTERNS) {
    re.lastIndex = 0;
    if (tagAllowedInFile(file, tag)) continue;
    let m;
    while ((m = re.exec(text)) !== null) {
      const at = m.index;
      const before = text.slice(0, at);
      const lineNo = (before.match(/\n/g) || []).length + 1;
      const lineText = lines[lineNo - 1] || "";
      // Skip if the match sits inside a line-level comment.
      const trimmed = lineText.trimStart();
      if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) {
        continue;
      }
      // Definition lines (user-constant) supersede reference lines on the
      // same line — avoid double-reporting the same line for both.
      if (tag === "user-constant-ref") {
        const existing = lineTags.get(lineNo);
        if (existing && existing.has("user-constant")) continue;
      }
      // The "fixtures-import" / "fixtures-wildcard" patterns can both match
      // the same line (wildcard is a stricter subset of import). Dedupe by
      // suppressing the wildcard if the import was already recorded here.
      if (tag === "fixtures-wildcard") {
        const existing = lineTags.get(lineNo);
        if (existing && existing.has("fixtures-import")) continue;
      }
      // Refinement: for "demo-", "sample-", "dummy-", "fake-" prefixes we
      // want to keep this low-noise. Skip when the same file contains a
      // hardcoded `NODE_ENV !== "production"` guard nearby (the literal is
      // gated behind that guard).
      if (
        ["demo-prefix", "sample-prefix", "dummy-prefix", "fake-prefix"].includes(tag)
      ) {
        if (/NODE_ENV\s*!==\s*["']production["']/.test(text.slice(Math.max(0, at - 200), at + 200))) {
          continue;
        }
      }
      // Don't flag the fixtures-import pattern on files inside packages/
      // that are dev-fixture packages by name.
      if (tag === "fixtures-import" || tag === "fixtures-wildcard") {
        const rel = relativize(file);
        if (rel.includes("/fixtures/") || rel.endsWith("/fixtures.ts") || rel.endsWith("/fixtures.tsx")) {
          continue;
        }
      }
      const severity = severityFor(file, floor, tag);
      pushFinding(severity, file, lineNo, msg, lineText);
      if (!lineTags.has(lineNo)) lineTags.set(lineNo, new Set());
      lineTags.get(lineNo).add(tag);
    }
  }
}

function run() {
  const files = gatherSourceFiles();
  for (const file of files) {
    const text = readFile(file);
    if (!text) continue;
    scanFile(file, text);
  }

  // Dedupe within file/line/message/severity.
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
    if (!QUIET) {
      console.log(`check-prod-no-demo — scanning ${files.length} source files`);
    }
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(
      `${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`,
    );
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
