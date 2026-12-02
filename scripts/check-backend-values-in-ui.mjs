#!/usr/bin/env node
/**
 * Backend values must not become product copy (audit UI-STR-03 / UI-STR-04).
 *
 * The audit found two distinct routes by which a service's own vocabulary
 * reached a parent, a teacher or a therapist:
 *
 *   BACKEND_MESSAGE  a `Result.error.message` rendered as UI text. That string
 *                    is written for an engineer reading a log — "identity
 *                    request failed", a raw response body, a provider string —
 *                    is always English, and was taking PRECEDENCE over the
 *                    localized copy the screen already had.
 *
 *   RAW_ENUM         a persisted status/type/reason rendered directly
 *                    (`{row.source.status}`), or a `known ? t(k) : code`
 *                    fallback that prints the code when the mapping misses.
 *
 *   HUMANIZED_CODE   a code passed through an underscore-to-space +
 *                    capitalise helper and presented as an explanation.
 *                    Swapping punctuation in a machine code is neither
 *                    translation nor copywriting.
 *
 * What this gate must NOT flag, and the self-test proves it does not:
 *   · identifiers used for keys, routing, comparisons, data attributes,
 *     test ids or analytics — a value's presence in the file is not the
 *     defect, RENDERING it is;
 *   · authorized operator diagnostics inside a labelled technical-details
 *     area of an internal console, which is information staff need;
 *   · proper names, authored content, mathematics, and URLs.
 *
 * Findings land in .sweep/findings-check-backend-values-in-ui.json.
 *
 * Usage:
 *   node scripts/check-backend-values-in-ui.mjs
 *   node scripts/check-backend-values-in-ui.mjs --self-test
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readListedFile, statListed } from "./ci/listed-files.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SELF_TEST = process.argv.includes("--self-test");
const QUIET = process.argv.includes("--quiet");
const UPDATE_BASELINE = process.argv.includes("--update-baseline");

/**
 * SHRINK-ONLY ratchet (the convention scripts/check-language-surface-copy.mjs
 * established). Each remaining site is recorded individually by file AND
 * message, so:
 *
 *   · a NEW site — or one that moved — is a P1 and fails the build;
 *   · a recorded site is a P2: known, counted, visible in every run, and
 *     non-blocking while the surfaces it names are worked through;
 *   · the list may only ever SHRINK. `--update-baseline` rewrites it from the
 *     current findings, so a growing count is visible in review as added
 *     lines rather than hidden behind an aggregate number.
 *
 * This is deliberately not a waiver: nothing here is exempted, the count is
 * printed on every run, and a release is not certified clean while it is
 * non-zero — it is certified with a named, itemized remainder.
 */
const BASELINE_FILE = join(ROOT, "scripts", "backend-values-in-ui-baseline.json");

const ROOTS = ["apps/web/src", "apps/mobile/src", "apps/platform-admin/src", "apps/help-center/src"];
const SKIP_DIR = new Set(["node_modules", "__tests__", "__mocks__", ".next", "dist", "build"]);

function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (SKIP_DIR.has(entry)) continue;
    const full = join(dir, entry);
    const st = statListed(full);
    if (!st) continue; // listed, then removed
    if (st.isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?)$/.test(entry) && !/\.(test|spec|stories)\./.test(entry)) out.push(full);
  }
  return out;
}

/** Strip comments so prose describing the defect is never read as the defect. */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, p) => p + m.slice(p.length).replace(/./g, " "));
}

/* --------------------------- rendered-position test ------------------------- */

/**
 * True when `index` sits where the value becomes VISIBLE text: inside a JSX
 * expression child, or in a prop that renders (label, title, placeholder,
 * accessibility name), or in a call that shows text (toast/alert/setError).
 *
 * The distinction is the whole point of this gate. `data-status={row.status}`
 * and `key={row.status}` carry the same value and are entirely correct.
 */
/**
 * A translator binding, by the naming convention this repo uses: bare `t`, a
 * short suffix (`tc`, `tp`), or camelCase (`tErrors`, `tCommon`).
 *
 * Deliberately NOT `t` followed by three or more lowercase letters — that
 * matches `track(`, `trace(` and `toast(`, and analytics calls carry exactly
 * the same enum values as a render without displaying any of them.
 */
const TRANSLATOR_CALL = /(?:^|[^\w$.])(?:t|t[a-z]{1,2}|t[A-Z][\w$]*)$/;

/** Calls whose argument BECOMES visible text. */
const DISPLAY_SINKS =
  /(?:^|[^\w$.])(toast|alert|setError|setErr|setBanner|setNote|setFeedback|setFormError|setActionError|setSaveError|setSaveErr|setFailure|setConflict|setErrorText|showMessage)$/;

function renderedPosition(src, index) {
  const before = src.slice(Math.max(0, index - 400), index);

  // Walk OUTWARD from the match, collecting the enclosing delimiters that are
  // still open, nearest first. An object-literal `{` is not a context — the
  // values object of `t("k", { … })` sits between the value and the call that
  // gives it meaning — so the scan steps over it and keeps going.
  const enclosing = [];
  let paren = 0;
  let brace = 0;
  let bracket = 0;
  for (let i = before.length - 1; i >= 0; i--) {
    const ch = before[i];
    if (ch === ")") paren++;
    else if (ch === "}") brace++;
    else if (ch === "]") bracket++;
    else if (ch === "(") {
      if (paren === 0) enclosing.push({ kind: "(", at: i });
      else paren--;
    } else if (ch === "{") {
      if (brace === 0) enclosing.push({ kind: "{", at: i });
      else brace--;
    } else if (ch === "[") {
      if (bracket === 0) enclosing.push({ kind: "[", at: i });
      else bracket--;
    }
  }

  for (const { kind, at } of enclosing) {
    const head = before.slice(0, at).trimEnd();

    // An index expression (`META[row.state]`) is a lookup, never a render.
    if (kind === "[") return null;

    if (kind === "(") {
      const callee = DISPLAY_SINKS.exec(head);
      if (callee) return `call ${callee[1]}`;
      // A TRANSLATOR call is normally a consumer — `t(statusKey(row.status))`
      // renders reviewed copy, not the code. But an ICU ARGUMENT is different:
      // `t("perm.body", { reason: err.message })` interpolates the service's
      // own English into an otherwise translated sentence — an English hole in
      // every locale. So the key position is fine; the values object is not.
      if (TRANSLATOR_CALL.test(head)) {
        const args = before.slice(at + 1);
        let d = 0;
        for (let i = 0; i < args.length; i++) {
          const c = args[i];
          if ("([{".includes(c)) d++;
          else if (")]}".includes(c)) d--;
          else if (c === "," && d === 0) return "ICU argument";
        }
        return null; // the key position
      }
      // Any other call consumes the value and renders something else.
      return null;
    }

    // kind === "{"
    const attr = /([A-Za-z-]+)\s*=\s*$/.exec(head);
    if (attr) {
      const RENDERS =
        /^(label|title|placeholder|alt|body|text|heading|caption|summary|description|message|accessibilityLabel|accessibilityHint|aria-label|retryLabel|helpLabel|confirmLabel|cancelLabel|emptyLabel|errorLabel)$/;
      // A prop that never renders: routing, identity, styling, instrumentation.
      return RENDERS.test(attr[1]) ? `prop ${attr[1]}` : null;
    }
    if (/>\s*$/.test(head) || /\}\s*$/.test(head)) {
      // A `{` that opens a BLOCK — an arrow body, a map callback — is not a JSX
      // expression child. `{visible.map((r) => { const meta = META[r.state]; …`
      // is a lookup, and reads identically to a render without this check.
      const inner = before.slice(at + 1);
      if (/(^|[;\n])\s*(const|let|var|return|if|for|switch)\b/.test(inner)) return null;
      return "jsx child";
    }
    // An object literal or a block we cannot classify: step outward.
  }
  return null;
}

/** True when the site sits inside an explicitly labelled diagnostics area. */
function inTechnicalDetails(src, index) {
  const window = src.slice(Math.max(0, index - 900), index);
  return /<details|technicalDetails|MonoCode|data-diagnostic/.test(window);
}

/* --------------------------------- patterns -------------------------------- */

const BACKEND_MESSAGE = /\b[A-Za-z_$][\w$.]*\.error\??\.message\b/g;
/**
 * Fields that carry a persisted STATE enum.
 *
 * `code` is deliberately absent: a country code, a subject code, a promo code
 * and an article's code BLOCK are all legitimately displayed, and flagging
 * them would train people to ignore this gate.
 *
 * The lookahead excludes a match followed by `=`/`:`/`(`/`.`/`[` — an
 * assignment, an object key, a call, a deeper property access
 * (`chip.state.phase === …`) or an index. None of those render the value.
 */
const RAW_FIELD =
  /\b([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\.(status|state|type|reason|kind|changeType|degradationReason|verificationStatus)\b(?!\s*[=:(.[])/g;
const HUMANIZED = /\b(humanize|humanise|prettify|titleCase|toTitle)[A-Za-z]*\s*\(/g;
/** `known ? t(`ns.${x}`) : x` — the mapping misses and prints the code. */
const KNOWN_ELSE_CODE = /\?\s*t[A-Za-z]*\(\s*`[^`]*`\s*(?:,[^)]*)?\)\s*:\s*([A-Za-z_$][\w$.]*)\s*[}\n]/g;

export function checkSource({ src: raw, file }) {
  const findings = [];
  const src = stripComments(raw);
  const lineOf = (i) => src.slice(0, i).split("\n").length;

  for (const m of src.matchAll(BACKEND_MESSAGE)) {
    const where = renderedPosition(src, m.index);
    if (!where) continue;
    findings.push({
      severity: "P1",
      code: "BACKEND_MESSAGE",
      file,
      line: lineOf(m.index),
      message: `${m[0]} rendered as UI text (${where}) — map error.code to reviewed copy instead`,
    });
  }

  for (const m of src.matchAll(RAW_FIELD)) {
    const where = renderedPosition(src, m.index);
    if (!where) continue;
    if (inTechnicalDetails(src, m.index)) continue;
    findings.push({
      severity: "P1",
      code: "RAW_ENUM",
      file,
      line: lineOf(m.index),
      message: `${m[0]} rendered as UI text (${where}) — map the code to a message key instead`,
    });
  }

  for (const m of src.matchAll(HUMANIZED)) {
    const where = renderedPosition(src, m.index);
    if (!where) continue;
    findings.push({
      severity: "P1",
      code: "HUMANIZED_CODE",
      file,
      line: lineOf(m.index),
      message: `${m[1]}(…) presented as an explanation (${where}) — de-underscoring a code is not translation`,
    });
  }

  for (const m of src.matchAll(KNOWN_ELSE_CODE)) {
    // The `? t(...) : code` shape: the else-branch prints the raw value.
    if (/^["'`]/.test(m[1])) continue; // a literal fallback is fine
    findings.push({
      severity: "P1",
      code: "RAW_ENUM",
      file,
      line: lineOf(m.index),
      message: `unmapped value falls through to "${m[1]}" — an unknown code must render an unknown STATE, not itself`,
    });
  }

  return findings;
}

/* -------------------------------- self-test -------------------------------- */

function selfTest() {
  const detects = [
    ["a backend message in a JSX child", `<Text>{res.error?.message}</Text>`, "BACKEND_MESSAGE"],
    ["a backend message in a rendering prop", `<ErrorState body={r.error?.message} />`, "BACKEND_MESSAGE"],
    ["a backend message passed to a toast", `toast(res.error?.message);`, "BACKEND_MESSAGE"],
    ["a backend message passed to setError", `setError(res.error?.message);`, "BACKEND_MESSAGE"],
    ["a raw status in a JSX child", `<span>{row.source.status}</span>`, "RAW_ENUM"],
    ["a raw changeType in a JSX child", `<span>{h.changeType}</span>`, "RAW_ENUM"],
    ["a humanized code presented as copy", `<p>{humanizeReason(row.degradationReason)}</p>`, "HUMANIZED_CODE"],
    ["an unmapped value falling through to itself", "<span>{known ? t(`sources.${row.type}`) : row.type}</span>", "RAW_ENUM"],
    [
      "a backend message interpolated INTO a translated sentence",
      `<p>{t("perm.body", { reason: r.error?.message, ref: r.error?.ref })}</p>`,
      "BACKEND_MESSAGE",
    ],
  ];
  const clean = [
    ["a status used as a data attribute", `<span data-status={row.status} />`],
    ["a status used as a React key", `<li key={row.status} />`],
    ["a status used in a comparison", `const ok = row.status === "PUBLISHED";`],
    ["a status used as a test id", `<div testID={row.status} />`],
    ["a status used to choose a class", `<span className={TONE[row.status]} />`],
    ["a mapped status rendering reviewed copy", `<span>{t(statusDisplay(row.status).messageKey)}</span>`],
    ["a status used to BUILD a translation key", "<span>{t(`sources.${row.status}`)}</span>"],
    ["a support ref interpolated into a translated sentence", `<p>{t("perm.body", { ref: r.error?.ref })}</p>`],
    ["an enum sent to ANALYTICS, not to the screen", `trackLearnerEvent("resolved", { state: resolution.state });`],
    ["an enum sent to an auth analytics event", `trackAuthEvent("failed", { reason: failure.reason });`],
    ["an operator code inside labelled diagnostics", `<details><summary>{t("technicalDetails")}</summary><MonoCode>{reasonCode}</MonoCode><p>{readState}</p></details>`],
    ["authored prose that merely mentions the field", `<p>{t("explainer")}</p>`],
    ["a comment describing the old defect", `// we used to render {row.source.status} here\nconst x = 1;`],
    ["an error message read for a comparison, not display", `if (error.message === PREREQ) return true;`],
  ];

  let failures = 0;
  for (const [name, src, expected] of detects) {
    const hit = checkSource({ src, file: "fixture.tsx" }).some((f) => f.code === expected);
    console.log(`${hit ? "  ok  " : " FAIL "} detects: ${name}`);
    if (!hit) failures++;
  }
  for (const [name, src] of clean) {
    const found = checkSource({ src, file: "fixture.tsx" });
    const ok = found.length === 0;
    console.log(`${ok ? "  ok  " : " FAIL "} allows: ${name}${ok ? "" : ` → ${JSON.stringify(found)}`}`);
    if (!ok) failures++;
  }
  console.log(
    failures === 0
      ? "\ncheck-backend-values-in-ui self-test: all mutations detected, no false positives."
      : `\ncheck-backend-values-in-ui self-test: ${failures} case(s) failed.`,
  );
  return failures;
}

if (SELF_TEST) process.exit(selfTest() === 0 ? 0 : 1);

const findings = [];
let files = 0;
for (const root of ROOTS) {
  for (const file of walk(join(ROOT, root))) {
    const src = readListedFile(file);
    if (src === null) continue; // listed, then removed: nothing to scan
    files++;
    findings.push(...checkSource({ src, file: relative(ROOT, file) }));
  }
}

// Apply the ratchet: recorded findings demote to P2 (visible, non-blocking).
// The KEY excludes the line number on purpose — an unrelated edit above a
// known site must not read as a new defect.
const keyOf = (f) => `${f.file} :: ${f.code} :: ${f.message.replace(/ \(.*$/, "")}`;
let known = [];
try {
  if (existsSync(BASELINE_FILE)) known = JSON.parse(readFileSync(BASELINE_FILE, "utf8")).known ?? [];
} catch {
  known = [];
}
const knownSet = new Set(known);
for (const f of findings) {
  if (knownSet.has(keyOf(f))) f.severity = "P2";
}

if (UPDATE_BASELINE) {
  writeFileSync(BASELINE_FILE, JSON.stringify({ known: findings.map(keyOf).sort() }, null, 2) + "\n");
  console.log(`baseline updated: ${findings.length} known site(s).`);
}

if (!QUIET) {
  for (const f of findings) {
    console.log(`${f.severity} ${f.file}:${f.line}  ${f.code}  ${f.message}`);
  }
}

mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(
  join(ROOT, ".sweep", "findings-check-backend-values-in-ui.json"),
  JSON.stringify(
    { findings: findings.map(({ code, ...f }) => ({ ...f, message: `${code}: ${f.message}` })), coverage: { filesScanned: files } },
    null,
    2,
  ) + "\n",
);

const blocking = findings.filter((f) => f.severity === "P0" || f.severity === "P1");
console.log(
  `\nbackend values in UI: scanned ${files} file(s); ${findings.length} finding(s), ` +
    `${blocking.length} NEW (blocking), ${findings.length - blocking.length} known (shrink-only).`,
);
process.exit(blocking.length === 0 ? 0 : 1);
