#!/usr/bin/env node
/**
 * check-no-coming-soon.mjs
 *
 * Scans production paths for vaporware copy that ships shells without backing
 * functionality: "coming soon", "under construction", "not available yet",
 * "future release", "stay tuned", and similar visible labels that admit a UI
 * is a placeholder. Includes locale-file traceback: any t()/t.raw() key whose
 * resolved string in apps/web/messages/*.json contains a banned phrase is
 * flagged at the call-site too.
 *
 * Severity:
 *   P1 — string appears inside a rendered JSX child, button label, page
 *        heading, or any locale-resolved key referenced from a production
 *        route file.
 *   P2 — string appears in an admin-internal config (admin tools, settings
 *        labels) or in a non-production utility used by the UI.
 *   (markdown docs are excluded by the exclusion list.)
 *
 * Output:
 *   - Human:  "[P1] path:line  message" with "    > evidence" indent line.
 *   - JSON:   .sweep/findings-check-no-coming-soon.json (deterministic;
 *             ran_at is always null so diffs stay stable).
 *
 * Flags:
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    suppress the human PASS/FAIL banner
 *   --repo P   scan the repository rooted at P (default: this checkout)
 *
 * Exit: 1 if any P0/P1 finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const argv = process.argv.slice(2);
const repoFlag = argv.indexOf("--repo");
const ROOT = repoFlag >= 0 && argv[repoFlag + 1] ? path.resolve(argv[repoFlag + 1]) : path.resolve(__dirname, "..");

const args = new Set(argv);
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-no-coming-soon";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add anything from .sweep/suspect.json here; those are real defects.
// ---------------------------------------------------------------------------
const ALLOW_PATH_SUBSTRINGS = [
  // Type/schema definitions that mention status enums (not user-visible).
  "/contracts/types.ts",
  // i18n adapter that lists banned keys to filter them out is allowed; we
  // currently have none, but reserve the pattern for future infra.
];

// Locale key names that are KNOWN dev-only shells; flagging is suppressed
// for these specific keys because their use is currently constrained to
// the temporary dev-only ShellPlaceholder (which is itself flagged P1).
// (We allowlist nothing today; ShellPlaceholder is real placeholder copy.)
const ALLOW_LOCALE_KEYS = new Set([]);

// One phrase exempted under one path. Narrower than ALLOW_PATH_SUBSTRINGS:
// every other banned phrase is still flagged in these files.
const ALLOW_PHRASE_UNDER_PATH = [
  // Seeded lesson packs teach art critique and project planning, where
  // "work in progress" is subject vocabulary for a learner's unfinished piece
  // (for example "work-in-progress artwork" in the Grade 9 creative-arts
  // loops). It is lesson content, not a label admitting an unbuilt product
  // surface. Placeholder lesson text is caught by k12-quality-check.mjs.
  {
    label: "vaporware label \"work in progress\"",
    pathSubstring: "packages/content-pack/src/seeds/",
  },
];

function phraseAllowedUnderPath(file, label) {
  const slashed = file.split(path.sep).join("/");
  return ALLOW_PHRASE_UNDER_PATH.some(
    (entry) => entry.label === label && slashed.includes(entry.pathSubstring),
  );
}

// Source patterns. The regex pool is intentionally narrow to avoid catching
// legitimate copy (e.g., "the soon-to-launch feature" is not flagged unless
// preceded by "coming "). Match is case-insensitive.
const BANNED_PHRASES = [
  { re: /\bcoming\s+soon\b/i, label: "vaporware label \"coming soon\"" },
  { re: /\bunder\s+construction\b/i, label: "vaporware label \"under construction\"" },
  { re: /\bnot\s+available\s+yet\b/i, label: "vaporware label \"not available yet\"" },
  // Contractions and the "live" variant say the same thing ("isn't
  // available yet", "not live yet"). Data-readiness copy ("not ready yet")
  // is a real state, not a promise, and stays out.
  { re: /n(?:['’]|&apos;|&#39;)t\s+(?:available|live)\s+yet\b/i, label: "vaporware label \"n't available/live yet\"" },
  { re: /\bnot\s+live\s+yet\b/i, label: "vaporware label \"not live yet\"" },
  { re: /\bfuture\s+release\b/i, label: "vaporware label \"future release\"" },
  { re: /\bstay\s+tuned\b/i, label: "vaporware label \"stay tuned\"" },
  { re: /\bin\s+the\s+works\b/i, label: "vaporware label \"in the works\"" },
  { re: /\blaunches\s+soon\b/i, label: "vaporware label \"launches soon\"" },
  { re: /\blanding\s+(?:in|with)\s+(?:an\s+)?upcoming\s+build/i, label: "vaporware label (\"lands in an upcoming build\")" },
  { re: /\bwork[\s-]in[\s-]progress\b/i, label: "vaporware label \"work in progress\"" },
  { re: /\bplaceholder\s+(?:page|screen|surface|shell)\b/i, label: "vaporware label \"placeholder page/shell\"" },
];

// Treat any source-string variant that mentions the same phrase in a
// localized form — these are the keys we expect to find in messages/*.json
// when a UI uses them via t() or t.raw().
const BANNED_KEY_NAME_PARTS = [
  /comingSoon/i,
  /stayTuned/i,
  /underConstruction/i,
  /notAvailableYet/i,
  /futureRelease/i,
  /placeholder(?:Title|Body|Heading)/i,
];

// ---------------------------------------------------------------------------
// Scope: production source trees only.
// ---------------------------------------------------------------------------
const SCAN_ROOTS = [
  "apps/web/src",
  "apps/platform-admin/src",
  "apps/help-center/src",
  "apps/mobile/src",
  "services",
  "packages",
];

const SCAN_GLOBS = new Set([".ts", ".tsx", ".js", ".jsx"]);

// Paths inside SCAN_ROOTS that are excluded regardless of file extension.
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

// Routes that count as "production-facing" for severity escalation. Anything
// under apps/web/src/app/(role) or apps/web/src/components/(role|shell)
// surfaces to a user; admin-internal surfaces are still P2.
const PROD_ROUTE_PREFIXES = [
  "apps/web/src/app/",
  "apps/web/src/components/",
  "apps/help-center/src/app/",
  "apps/help-center/src/components/",
  "apps/mobile/src/screens/",
  "apps/mobile/src/components/",
];

const ADMIN_INTERNAL_PREFIXES = [
  "apps/web/src/app/admin/",
  "apps/web/src/components/admin/",
  // The control plane lives in its own app (the old apps/web/src/app/platform
  // path no longer exists).
  "apps/platform-admin/src/",
];

// ---------------------------------------------------------------------------
// File walker — single shared, memoized.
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
      (f) => SCAN_GLOBS.has(path.extname(f)) && !isExcluded(f),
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

function classifySeverity(file) {
  const rel = relativize(file);
  if (ADMIN_INTERNAL_PREFIXES.some((p) => rel.startsWith(p))) return "P2";
  if (PROD_ROUTE_PREFIXES.some((p) => rel.startsWith(p))) return "P1";
  if (rel.startsWith("services/") || rel.startsWith("packages/")) return "P2";
  return "P2";
}

// ---------------------------------------------------------------------------
// i18n locale resolution: build a Map<keyPath, { localePath, value }>.
// Walks the en.json source of truth for web and the mobile overlay catalog;
// other locales mirror their keys.
// ---------------------------------------------------------------------------
const LOCALE_SOURCES = ["apps/web/messages/en.json", "apps/mobile/src/messages/en.json"];

/** Array<{ key, localePath, value }>: a key can exist in both catalogs. */
function loadLocaleKeys() {
  const result = [];
  for (const localePath of LOCALE_SOURCES) {
    const enPath = path.join(ROOT, localePath);
    if (!fs.existsSync(enPath)) continue;
    let json;
    try {
      json = JSON.parse(fs.readFileSync(enPath, "utf8"));
    } catch {
      continue;
    }
    const flatten = (obj, prefix) => {
      if (obj === null || obj === undefined) return;
      if (typeof obj === "string" || typeof obj === "number" || typeof obj === "boolean") {
        result.push({ key: prefix, localePath, value: String(obj) });
        return;
      }
      if (Array.isArray(obj)) {
        obj.forEach((v, i) => flatten(v, `${prefix}[${i}]`));
        return;
      }
      if (typeof obj === "object") {
        for (const [k, v] of Object.entries(obj)) {
          flatten(v, prefix ? `${prefix}.${k}` : k);
        }
      }
    };
    flatten(json, "");
  }
  return result;
}

// Pre-compute: { fullKeyPath -> Array<bannedPhraseLabel> } for fast lookup.
function bannedKeysFromLocale(localeKeys) {
  const out = new Map();
  for (const info of localeKeys) {
    const k = info.key;
    const labels = [];
    for (const { re, label } of BANNED_PHRASES) {
      if (re.test(info.value)) labels.push(label);
    }
    // Also flag based on the key name itself (these are KNOWN placeholder
    // identifiers even if the rendered string was changed to bland copy).
    for (const re of BANNED_KEY_NAME_PARTS) {
      if (re.test(k.split(".").pop() || "")) {
        labels.push(`vaporware key name "${k.split(".").pop()}"`);
        break;
      }
    }
    if (labels.length) {
      const entries = out.get(k)?.entries ?? [];
      entries.push({ localePath: info.localePath, value: info.value });
      out.set(k, { labels: [...new Set([...(out.get(k)?.labels ?? []), ...labels])], value: info.value, entries });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Per-file scan: collect findings.
// ---------------------------------------------------------------------------
const findings = [];

function pushFinding(severity, file, line, message, evidence) {
  if (ALLOW_LOCALE_KEYS.has(message)) return;
  findings.push({
    severity,
    file: relativize(file),
    line,
    message,
    evidence: (evidence || "").trim().slice(0, 200),
  });
}

function scanRawText(file, text, severity) {
  // Strip block comments and full-line comments to avoid catching commentary
  // such as "// TODO: coming soon page". We DO still scan trailing `//`
  // remnants on a code line — those usually reflect inline disclosure.
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trimStart();
    if (trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("/*")) continue;
    for (const { re, label } of BANNED_PHRASES) {
      const m = re.exec(line);
      if (!m) continue;
      // Only flag in JSX text children, string literals, or template
      // literals — not in identifier names or imports.
      const stringContext = new RegExp(`["'\`][^"\`]*(?:${re.source})|>\\s*[^<]*(?:${re.source})`, "i").test(line);
      if (!stringContext) continue;
      if (phraseAllowedUnderPath(file, label)) continue;
      pushFinding(severity, file, i + 1, label, line);
      break; // one finding per line
    }
  }
}

function scanForLocaleUsage(file, text, bannedKeys, severity) {
  // Match calls like t("foo.bar"), t.raw("foo.bar"), tWith.raw('foo.bar')
  const callRe = /\b([a-zA-Z_$][\w$]*)(?:\.raw)?\(\s*["'`]([^"'`]+)["'`]/g;
  // Many call sites are scoped via `useTranslations("namespace")`. We do a
  // best-effort namespace lookup by scanning the file for the most recent
  // namespace before the call site. Keep it simple: collect both ways.
  const nsRe = /useTranslations\(\s*["'`]([^"'`]+)["'`]\s*\)|getTranslations\(\s*["'`]([^"'`]+)["'`]\s*\)/g;
  const namespaces = [];
  let nm;
  while ((nm = nsRe.exec(text)) !== null) {
    namespaces.push({ at: nm.index, ns: (nm[1] || nm[2] || "").trim() });
  }
  let m;
  const lines = text.split("\n");
  while ((m = callRe.exec(text)) !== null) {
    const calleeName = m[1];
    // skip obvious non-translation callers
    if (!/^(t|tt|tx|trans|format|i18n|tWith|tAdmin|tShell)/.test(calleeName)) continue;
    const rawKey = m[2];
    // Find namespace declared above this index, if any.
    let ns = "";
    for (let k = namespaces.length - 1; k >= 0; k--) {
      if (namespaces[k].at < m.index) {
        ns = namespaces[k].ns;
        break;
      }
    }
    const candidates = [rawKey, ns ? `${ns}.${rawKey}` : null].filter(Boolean);
    for (const candidate of candidates) {
      if (bannedKeys.has(candidate)) {
        // resolve line number
        const lineNo = text.slice(0, m.index).split("\n").length;
        const evidence = (lines[lineNo - 1] || "").trim();
        const info = bannedKeys.get(candidate);
        pushFinding(
          severity,
          file,
          lineNo,
          `i18n key "${candidate}" resolves to vaporware copy (${info.labels.join("; ")})`,
          evidence,
        );
        break;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function run() {
  const localeKeys = loadLocaleKeys();
  const bannedKeys = bannedKeysFromLocale(localeKeys);

  // Also surface the locale-file keys themselves as findings — the i18n file
  // is the source-of-truth for visible copy, so any banned key entered there
  // is a defect regardless of whether the call site is found.
  for (const [k, info] of bannedKeys.entries()) for (const entry of info.entries) {
    // skip keys never referenced anywhere; flag as P2 — they are unused.
    // To avoid noise, we still emit at P2 because the existence of the key
    // in en.json signals intent to ship vaporware copy.
    pushFinding(
      "P2",
      path.join(ROOT, entry.localePath),
      0,
      `locale key "${k}" contains vaporware copy (${info.labels.join("; ")})`,
      entry.value.slice(0, 200),
    );
  }

  const files = gatherSourceFiles();
  for (const file of files) {
    const text = readFile(file);
    if (!text) continue;
    // Fast-path early-exit: skip if the file has none of the strong phrases
    // or i18n-shaped call patterns.
    const looksRelevant =
      /coming\s+soon|under\s+construction|not\s+available\s+yet|n(?:['’]|&apos;|&#39;)t\s+(?:available|live)\s+yet|not\s+live\s+yet|future\s+release|stay\s+tuned|in\s+the\s+works|launches\s+soon|placeholder\s+(?:page|screen|surface|shell)|landing\s+in\s+(?:an\s+)?upcoming\s+build|work[\s-]in[\s-]progress|t\.raw\(|t\(/i.test(
        text,
      );
    if (!looksRelevant) continue;
    const severity = classifySeverity(file);
    scanRawText(file, text, severity);
    if (bannedKeys.size > 0) {
      scanForLocaleUsage(file, text, bannedKeys, severity);
    }
  }

  // Dedupe within a file/line/message so a regex that fires twice doesn't
  // double-report.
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

  // Always write findings file.
  try {
    fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true });
  } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      console.log(`check-no-coming-soon — scanning ${files.length} source files`);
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
