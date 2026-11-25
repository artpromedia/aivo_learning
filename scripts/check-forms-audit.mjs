#!/usr/bin/env node
/**
 * check-forms-audit.mjs
 *
 * Audits every <form>, react-hook-form useForm, form action={fn}, and onSubmit
 * handler in apps/web/src and apps/mobile/src to surface forms whose submit
 * pathway has no real backend effect.
 *
 * Severity:
 *   P0 fake_success    — onSubmit handler's only effect is a setState call
 *                        (setSent/setDone/setSuccess/setSubmitted/setError...)
 *                        with NO fetch(), api.*(), mutate(), or server action
 *                        invocation. The form silently discards user input.
 *   P1 inert_submit    — visible <form> with at least one <input|textarea|
 *                        select> field but NO onSubmit handler binding AND no
 *                        form action={fn} binding. The submit button just
 *                        navigates / does nothing.
 *   P1 noop_action     — form action={fn} where fn is defined in the same
 *                        file and the body only redirects/noops without
 *                        calling a service / api / mutation.
 *   P2 unhandled_error — onSubmit calls api.* / fetch( but has no try/catch
 *                        AND no error state update (setError / catch block).
 *
 * Output:
 *   - Human:  "[P0] path:line  message" with "    > evidence" indent line.
 *   - JSON:   .sweep/findings-check-forms-audit.json (deterministic;
 *             ran_at is always null so diffs stay stable).
 *
 * Flags:
 *   --json     emit machine-readable JSON to stdout instead of human format
 *   --quiet    suppress the human PASS/FAIL banner
 *
 * Exit: 1 if any P0/P1 finding, else 0.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-forms-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add anything from .sweep/suspect.json here; those are real defects.
// ---------------------------------------------------------------------------

// Files that are intentionally exempt (frameworks, design-system primitives
// that wrap real backend wiring done by callers).
const ALLOW_FILES = new Set([
  // Generic Form primitive that delegates onSubmit upward to consumers.
  "apps/web/src/components/ui/form.tsx",
  // Shared design-system Input/Select wrappers — not forms themselves.
  "apps/web/src/components/ui/input.tsx",
  "apps/web/src/components/ui/select.tsx",
  "apps/web/src/components/ui/textarea.tsx",
]);

// ---------------------------------------------------------------------------
// Scope: production source trees only.
// ---------------------------------------------------------------------------
const SCAN_ROOTS = [
  "apps/web/src",
  "apps/platform-admin/src",
  "apps/help-center/src",
  "apps/mobile/src",
];

const SCAN_GLOBS = new Set([".tsx", ".jsx"]);

const EXCLUDE_SUBPATHS = [
  "/node_modules/",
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

// ---------------------------------------------------------------------------
// File walker — single shared, memoized.
// ---------------------------------------------------------------------------
const fileCache = new Map();

function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

function isExcluded(filePath) {
  const slashed = filePath.split(path.sep).join("/");
  for (const sub of EXCLUDE_SUBPATHS) {
    if (slashed.includes(sub)) return true;
  }
  for (const suffix of EXCLUDE_FILE_SUFFIXES) {
    if (slashed.endsWith(suffix)) return true;
  }
  const rel = relativize(filePath);
  if (ALLOW_FILES.has(rel)) return true;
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

// ---------------------------------------------------------------------------
// Detection helpers.
// ---------------------------------------------------------------------------

// Patterns that signal a real backend effect — if any of these appear in a
// handler body, it is NOT a fake_success.
const REAL_EFFECT_PATTERNS = [
  /\bfetch\s*\(/,
  /\bapi\s*\.\s*[a-zA-Z_$][\w$]*\s*\(/,        // api.getFoo(), api.postFoo()
  /\bclient\s*\.\s*[a-zA-Z_$][\w$]*\s*\(/,     // client.something()
  /\bmutate\s*\(/,
  /\btrigger\s*\(/,                             // SWR / react-hook-form trigger that calls server
  /\buseMutation\s*\(/,
  /\.mutateAsync\s*\(/,
  /\baxios\s*\.\s*\w+\s*\(/,
  /\bawait\s+\w+\s*\(/,                         // any awaited call (server action / async)
  /\bawait\s+\w+(?:\.\w+)+\s*\(/,                // any awaited member call (gateway.fulfill(), stepUp.run())
  /\bsignIn\w*\s*\(/,                           // signInWith*/signInLearner
  /\bsignOut\w*\s*\(/,
  /\binvalidate\s*\(/,                          // queryClient.invalidate
  /\brefetch\s*\(/,
  /\bemit\s*\(/,                                // event emitters
  /\bdispatch\s*\(/,                            // redux / context dispatch
  /\bsave\s*\(/,                                // save() / saveX()
  /\bcreate\w+\s*\(/,                           // createUser, createPost
  /\bupdate\w+\s*\(/,
  /\bdelete\w+\s*\(/,
  /\bsend\w*\s*\(/,                             // sendMessage, sendEmail
  /\bsubmit\w*Async\s*\(/,                      // submitAsync
  /\bsubscribe\w*\s*\(/,
  /\bpost\w+\s*\(/,
  /\bput\w+\s*\(/,
  /\bpatch\w+\s*\(/,
  /\bget\w+\s*\(/,                              // getX() likely a fetcher
  /\brouter\s*\.\s*(?:push|replace)\s*\(/,      // navigation IS a real effect
  /\bredirect\s*\(/,                            // server-side redirect
  /\.then\s*\(/,                                // .then handler → promise → real effect
];

// Patterns indicating ONLY a UI state flip — used to identify fake_success.
const FAKE_SETSTATE_RE = /\bset(?:Sent|Done|Success|Submitted|Saved|Complete|Completed|Sent|Posted|Subscribed|Confirmed|Ok|Finished|Show\w+|Open\w+|Dirty)\b\s*\(/;
// Error-only setStates are NOT proof of real effect (forms can show "invalid" without backend).
const ERROR_SETSTATE_RE = /\bset(?:Error|Errors|Invalid|Loading)\b\s*\(/;
const ANY_SETSTATE_RE = /\bset[A-Z][A-Za-z0-9_]*\s*\(/;

// Try/catch and error-state update tells us the failure path is explicit.
const HAS_TRYCATCH_RE = /\btry\s*\{[\s\S]*?\bcatch\b/;
const HAS_ERROR_STATE_RE = /\b(?:setError|setErrors|setSubmitError|toast\.error|catch\s*\()/;

// A handler may hand its call to a same-file write hook (`const task = useWrite()`,
// then `void task.run(() => api.save(...), ...)`). That hook, not the handler,
// owns the failure path: the handler counts as handled only when the hook's own
// body has a try/catch that updates state (an error or message the form shows).
const WRAPPER_RUN_RE = /\b([A-Za-z_$][\w$]*)\s*\.\s*run\s*\(/g;

// Curated SHARED handling hooks — the same delegation pattern, but the hook is
// defined in a module the screens import rather than in each screen file. Keep
// tight: each entry names the one file the hook may live in, and the hook's
// body is STILL verified below (catch block that updates state) — if the hook
// loses its catch/setState, the entry goes inert and the findings come back.
const CROSS_FILE_HANDLING_HOOKS = new Map([
  // Workforce console (apps/platform-admin): every submit runs through
  // shared.tsx's useAction().run(), whose try/catch stores textError(e) in
  // state that every screen renders via <Feedback> (role="alert").
  ["useAction", "apps/platform-admin/src/components/workforce/shared.tsx"],
]);

function hookBodyHandlesErrors(source, hookName) {
  const start = source.search(new RegExp(`\\bfunction\\s+${escapeRe(hookName)}\\s*\\(`));
  if (start < 0) return false;
  const body = source.slice(start, start + 4000);
  const caught = /\bcatch\s*(?:\([^)]*\))?\s*\{([\s\S]*?)\}/.exec(body);
  return Boolean(caught && /\bset[A-Z]\w*\s*\(/.test(caught[1]));
}

function delegatesToHandlingHook(text, handlerBody) {
  for (const [, name] of handlerBody.matchAll(WRAPPER_RUN_RE)) {
    const decl = new RegExp(`\\b${name}\\s*=\\s*(use[A-Z]\\w*)\\s*\\(`).exec(text);
    if (!decl) continue;
    if (hookBodyHandlesErrors(text, decl[1])) return true;
    const sharedRel = CROSS_FILE_HANDLING_HOOKS.get(decl[1]);
    if (sharedRel) {
      const sharedSource = readFile(path.join(ROOT, sharedRel));
      if (sharedSource && hookBodyHandlesErrors(sharedSource, decl[1])) return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Form discovery — find every <form ...> tag and capture:
//   - line number of the opening tag
//   - the attributes string
//   - whether it has onSubmit={...} or action={...}
//   - the surrounding handler body (best-effort) for fake_success detection
// ---------------------------------------------------------------------------

function findFormTags(text) {
  // Match opening <form ...> tags (greedy across newlines until the closing >
  // of the opening tag — but NOT past the next opening tag).
  const out = [];
  const re = /<form\b([^>]*?)>/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const attrs = m[1] || "";
    const startIdx = m.index;
    const lineNo = text.slice(0, startIdx).split("\n").length;
    // Compute body slice: from end-of-opening-tag to the matching </form>
    // (best-effort — count nested <form> just in case).
    const bodyStart = re.lastIndex;
    const closeIdx = findClosingFormTag(text, bodyStart);
    const body = closeIdx === -1 ? text.slice(bodyStart) : text.slice(bodyStart, closeIdx);
    out.push({ attrs, lineNo, startIdx, bodyStart, body });
  }
  return out;
}

function findClosingFormTag(text, fromIdx) {
  let depth = 1;
  let idx = fromIdx;
  while (idx < text.length) {
    const openMatch = /<form\b/g;
    openMatch.lastIndex = idx;
    const om = openMatch.exec(text);
    const closeMatch = /<\/form\s*>/g;
    closeMatch.lastIndex = idx;
    const cm = closeMatch.exec(text);
    if (!cm) return -1;
    if (om && om.index < cm.index) {
      depth++;
      idx = om.index + 5;
      continue;
    }
    depth--;
    if (depth === 0) return cm.index;
    idx = cm.index + cm[0].length;
  }
  return -1;
}

// ---------------------------------------------------------------------------
// Handler extraction — given a handler reference like "onSubmit={submit}" or
// "onSubmit={(e) => { ... }}" we try to extract the body. If it's an inline
// arrow, we slice the braces. If it's a named ref, we look for `const NAME =`
// or `function NAME` in the same file and return that body.
// ---------------------------------------------------------------------------

function extractInlineBody(text, openParenIdx) {
  // openParenIdx points at the `{` that begins the body block of an arrow
  // function. Return the matched-brace body slice.
  let depth = 0;
  for (let i = openParenIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(openParenIdx + 1, i);
    }
  }
  return "";
}

// Slice the expression inside an attribute value `{ ... }`. Returns the
// expression string with outer braces stripped, and the absolute end index.
function extractAttrExpression(text, openBraceIdx) {
  let depth = 0;
  for (let i = openBraceIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return { expr: text.slice(openBraceIdx + 1, i), endIdx: i };
    }
  }
  return { expr: "", endIdx: openBraceIdx };
}

function findHandlerBody(text, expr, allowCrossFile = true) {
  // expr is the JSX attribute value content, e.g.:
  //   - "(e) => { e.preventDefault(); setSent(true); }"
  //   - "() => setDone(true)"
  //   - "submit"
  //   - "async (e) => { ... }"
  const trimmed = expr.trim();
  // Inline arrow with block body
  const arrowBlock = /^(?:async\s+)?\(?[^)]*\)?\s*=>\s*\{/m;
  const arrowBlockMatch = trimmed.match(arrowBlock);
  if (arrowBlockMatch) {
    const offset = trimmed.indexOf("{", arrowBlockMatch.index);
    if (offset !== -1) {
      // Walk to matching brace
      let depth = 0;
      for (let i = offset; i < trimmed.length; i++) {
        const ch = trimmed[i];
        if (ch === "{") depth++;
        else if (ch === "}") {
          depth--;
          if (depth === 0) return trimmed.slice(offset + 1, i);
        }
      }
      return trimmed.slice(offset + 1);
    }
  }
  // Inline arrow with expression body: (...) => EXPR
  const arrowExpr = /^(?:async\s+)?\(?[^)]*\)?\s*=>\s*([\s\S]+)$/m;
  const aem = trimmed.match(arrowExpr);
  if (aem) return aem[1];
  // Named reference — find `const NAME = ...` or `function NAME(...)` in file
  const name = trimmed.match(/^[a-zA-Z_$][\w$]*$/) ? trimmed : null;
  if (name) {
    // Look for `const name = (args) => { ... }` or `const name = async (args) => { ... }`
    // Walk to the opening brace of the body manually so we capture the full body.
    const constDeclRe = new RegExp(`\\bconst\\s+${escapeRe(name)}\\s*=\\s*(?:async\\s+)?`, "m");
    const cdm = constDeclRe.exec(text);
    if (cdm) {
      let i = cdm.index + cdm[0].length;
      // Skip optional generic / arg list `(...)`
      if (text[i] === "(") {
        let depth = 1;
        i++;
        while (i < text.length && depth > 0) {
          if (text[i] === "(") depth++;
          else if (text[i] === ")") depth--;
          i++;
        }
      } else if (/[A-Za-z_$]/.test(text[i])) {
        // single-arg identifier (no parens)
        while (i < text.length && /[\w$]/.test(text[i])) i++;
      }
      // Skip whitespace and the `=>`
      while (i < text.length && /\s/.test(text[i])) i++;
      if (text[i] === "=" && text[i + 1] === ">") {
        i += 2;
        while (i < text.length && /\s/.test(text[i])) i++;
        if (text[i] === "{") return extractInlineBody(text, i);
        // Expression body — read to end of statement
        const endIdx = text.indexOf("\n", i);
        return text.slice(i, endIdx === -1 ? text.length : endIdx);
      }
    }
    const fnRe = new RegExp(`\\bfunction\\s+${escapeRe(name)}\\s*\\([^)]*\\)\\s*\\{`, "m");
    const fm = fnRe.exec(text);
    if (fm) {
      const bodyStart = fm.index + fm[0].length - 1;
      return extractInlineBody(text, bodyStart);
    }
    // async function form
    const asyncFnRe = new RegExp(`\\basync\\s+function\\s+${escapeRe(name)}\\s*\\([^)]*\\)\\s*\\{`, "m");
    const am = asyncFnRe.exec(text);
    if (am) {
      const bodyStart = am.index + am[0].length - 1;
      return extractInlineBody(text, bodyStart);
    }
    // Cross-file: look up the server-action catalog (form action={namedFn})
    if (allowCrossFile && serverActionCatalog.has(name)) {
      return serverActionCatalog.get(name).body;
    }
  }
  return "";
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------------------
// Field discovery — does the form contain user input controls? If the form has
// only hidden inputs / submit-button-only content, it's a one-click trigger
// (typically a server-action button) and we don't insist on onSubmit.
// ---------------------------------------------------------------------------

function hasVisibleFields(body) {
  // Look for any input/textarea/select that is NOT hidden.
  // Quick reject: no input/textarea/select at all → no fields.
  if (!/<(?:input|Input|textarea|Textarea|TextArea|select|Select|PasswordInput)\b/.test(body)) return false;
  // Filter out hidden-only matches.
  const tagRe = /<(input|Input|textarea|Textarea|TextArea|select|Select|PasswordInput)\b([^>]*)\/?>/g;
  let m;
  while ((m = tagRe.exec(body)) !== null) {
    const tagAttrs = m[2] || "";
    if (/\btype\s*=\s*["']hidden["']/i.test(tagAttrs)) continue;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Server-action catalog. Pre-scan files that begin with "use server" or live
// under a /server-actions/ path, and index every exported function by name so
// we can resolve `<form action={namedFn}>` references across files.
// ---------------------------------------------------------------------------
const serverActionCatalog = new Map(); // name -> { file, body, line }

function buildServerActionCatalog(files) {
  for (const file of files) {
    const ext = path.extname(file);
    if (ext !== ".ts" && ext !== ".tsx" && ext !== ".mjs") continue;
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    // Must declare "use server" or be inside a server-actions directory.
    const isServerActionFile =
      /^\s*["']use server["']\s*;?/m.test(text) ||
      file.includes(`${path.sep}server-actions${path.sep}`) ||
      file.includes(`${path.sep}actions${path.sep}`) ||
      /\/actions\.ts$/.test(file.split(path.sep).join("/"));
    if (!isServerActionFile) continue;
    // Index exported async function bodies.
    const re = /export\s+async\s+function\s+(\w+)\s*\(/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const name = m[1];
      // Find end of parameter list (matching close paren), skipping nested.
      let i = m.index + m[0].length;
      let depth = 1;
      while (i < text.length && depth > 0) {
        const ch = text[i];
        if (ch === "(") depth++;
        else if (ch === ")") depth--;
        i++;
      }
      if (depth !== 0) continue;
      // Skip optional return-type annotation `: Promise<...>` (which may
      // contain `{ ... }` inline). Walk forward token-by-token until we find
      // the FUNCTION BODY opening brace — distinguished from a type-level `{`
      // by being immediately preceded by whitespace and not inside `<...>`.
      while (i < text.length) {
        if (text[i] === "{") {
          // Verify we're not inside a generic / type annotation by checking
          // for an unclosed `<` to the left at the same depth (best-effort).
          break;
        }
        if (text[i] === ";") { i = -1; break; } // overload signature
        i++;
      }
      if (i < 0 || text[i] !== "{") continue;
      // Special case: skip type-annotation `{ ... }` by detecting that the
      // immediately preceding non-whitespace char is `:` or `|` or `&` or `,`
      // — those signal a type expression. Walk past that brace.
      while (i < text.length && text[i] === "{") {
        let prev = i - 1;
        while (prev >= 0 && /\s/.test(text[prev])) prev--;
        const prevCh = text[prev] || "";
        if (prevCh === ")" || prevCh === ">" || prevCh === ";") break;
        if (prevCh === ":" || prevCh === "|" || prevCh === "&" || prevCh === ",") {
          // Skip this type block by brace-matching.
          let d = 1;
          i++;
          while (i < text.length && d > 0) {
            if (text[i] === "{") d++;
            else if (text[i] === "}") d--;
            i++;
          }
          // Continue scanning for the next opening brace = body.
          while (i < text.length && text[i] !== "{") i++;
          continue;
        }
        break;
      }
      if (text[i] !== "{") continue;
      const body = extractInlineBody(text, i);
      const lineNo = text.slice(0, m.index).split("\n").length;
      serverActionCatalog.set(name, { file, body, line: lineNo });
    }
  }
}

function gatherServerActionCandidates() {
  // Walk both .ts and .tsx — server actions live mostly in .ts files.
  const out = [];
  for (const sub of SCAN_ROOTS) {
    const full = path.join(ROOT, sub);
    if (!fs.existsSync(full)) continue;
    walk(
      full,
      (f) => {
        const ext = path.extname(f);
        return (ext === ".ts" || ext === ".tsx") && !isExcluded(f);
      },
      out,
    );
  }
  return out;
}

// ---------------------------------------------------------------------------
// Per-file scan: collect findings.
// ---------------------------------------------------------------------------
const findings = [];

function pushFinding(severity, file, line, message, evidence) {
  findings.push({
    severity,
    file: relativize(file),
    line,
    message,
    evidence: (evidence || "").replace(/\s+/g, " ").trim().slice(0, 200),
  });
}

function hasRealEffect(body) {
  if (!body) return false;
  for (const re of REAL_EFFECT_PATTERNS) {
    if (re.test(body)) return true;
  }
  return false;
}

function isFakeSuccessBody(body) {
  if (!body) return false;
  if (hasRealEffect(body)) return false;
  // Must have at least one setState call.
  if (!ANY_SETSTATE_RE.test(body)) return false;
  // If the only setStates are error/loading-shaped (no success-shaped), this
  // is not a fake_success — it's just a validator. We want a "happy path"
  // setState that flips the UI to a success view.
  if (!FAKE_SETSTATE_RE.test(body)) return false;
  return true;
}

// Walk form tags in a single file and emit findings.
function scanFile(file, text) {
  const tags = findFormTags(text);
  for (const tag of tags) {
    const { attrs, lineNo, body } = tag;

    // Find onSubmit={...} or action={...} in attrs.
    const onSubmitMatch = attrs.match(/\bonSubmit\s*=\s*\{/);
    const actionMatch = attrs.match(/\baction\s*=\s*\{/);

    // Extract handler expression from full text (so we can find the matching
    // brace even when JSX wrapping breaks the regex).
    let onSubmitExpr = null;
    let actionExpr = null;
    if (onSubmitMatch) {
      // Find the absolute brace position
      const before = text.slice(0, tag.startIdx);
      const tagOpen = text.indexOf(attrs, tag.startIdx);
      // search inside the attrs for onSubmit
      const subStart = text.indexOf("onSubmit", tag.startIdx);
      if (subStart !== -1 && subStart < tag.bodyStart) {
        const eqIdx = text.indexOf("{", subStart);
        if (eqIdx !== -1 && eqIdx < tag.bodyStart) {
          const { expr } = extractAttrExpression(text, eqIdx);
          onSubmitExpr = expr;
        }
      }
    }
    if (actionMatch) {
      const subStart = text.indexOf("action", tag.startIdx);
      if (subStart !== -1 && subStart < tag.bodyStart) {
        // Be careful: matches "action" inside other attrs (e.g. "transaction").
        // Restrict to word-boundary at "action=".
        const actionEqRe = /\baction\s*=\s*\{/g;
        actionEqRe.lastIndex = tag.startIdx;
        const am = actionEqRe.exec(text);
        if (am && am.index < tag.bodyStart) {
          const eqIdx = am.index + am[0].length - 1;
          const { expr } = extractAttrExpression(text, eqIdx);
          actionExpr = expr;
        }
      }
    }

    const hasFields = hasVisibleFields(body);

    // Native navigation forms are COMPLETE without JS: a string action (URL)
    // — e.g. `<form method="get" action="/admin/articles">` filter forms that
    // round-trip through searchParams, or `<form method="post"
    // action="/api/auth/logout">`. These submit through the browser itself,
    // so a missing onSubmit is the design, not an inert control.
    const nativeAction = /\baction\s*=\s*["'][^"']+["']/.test(attrs);

    // ----- P1 inert_submit: visible fields but no handler binding -----
    if (!onSubmitExpr && !actionExpr && !nativeAction) {
      if (hasFields) {
        pushFinding(
          "P1",
          file,
          lineNo,
          "form has visible input fields but no onSubmit/action handler (inert submit)",
          `<form ${attrs.trim()}>`,
        );
      }
      continue;
    }
    if (!onSubmitExpr && !actionExpr && nativeAction) continue;

    // ----- onSubmit handler analysis -----
    if (onSubmitExpr) {
      const handlerBody = findHandlerBody(text, onSubmitExpr);
      if (isFakeSuccessBody(handlerBody)) {
        pushFinding(
          "P0",
          file,
          lineNo,
          "form onSubmit only flips local state (setSent/setDone/setSuccess) without any backend call — fake_success",
          handlerBody.slice(0, 200),
        );
      } else if (hasRealEffect(handlerBody)) {
        // Real effect — but is the error path handled?
        const calls = /\b(?:fetch|api\.\w+|client\.\w+|axios\.\w+|mutate|mutateAsync|await\s+\w+)\s*\(/.test(handlerBody);
        if (calls && !HAS_TRYCATCH_RE.test(handlerBody) && !HAS_ERROR_STATE_RE.test(handlerBody) && !delegatesToHandlingHook(text, handlerBody)) {
          pushFinding(
            "P2",
            file,
            lineNo,
            "form onSubmit calls api.* / fetch but has no try/catch and no error state update — failures are silently swallowed",
            handlerBody.slice(0, 200),
          );
        }
      }
    }

    // ----- form action={fn} analysis -----
    if (actionExpr) {
      const actionTrim = actionExpr.trim();
      // Inline arrow form `action={async (fd) => { await fn(fd); }}` — extract
      const body = findHandlerBody(text, actionTrim);
      if (body) {
        // Body should call something real or invoke a server action.
        const onlyRedirectsOrNoop = !hasRealEffect(body) && /^\s*(?:redirect\s*\([^)]*\)\s*;?\s*|return\s*;?\s*|\/\/[^\n]*\n?\s*)*$/m.test(body.trim());
        if (onlyRedirectsOrNoop) {
          pushFinding(
            "P1",
            file,
            lineNo,
            "form action body only redirects/noops without invoking a service — fake server action",
            body.slice(0, 200),
          );
        }
      }
      // Named ref: look up the function definition. If it's in this file and
      // its body is "fake_success" by the same rules, flag it. (Cross-file
      // resolution is intentionally out of scope.)
    }
  }
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function run() {
  // Pre-scan for server actions across the whole tree.
  buildServerActionCatalog(gatherServerActionCandidates());
  const files = gatherSourceFiles();
  let scanned = 0;
  for (const file of files) {
    const text = readFile(file);
    if (!text) continue;
    // Fast-path early-exit: skip if there's no <form anywhere in the file.
    if (!/<form\b/.test(text)) continue;
    scanned++;
    scanFile(file, text);
  }

  // Dedupe within a file/line/message.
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
      console.log(`check-forms-audit — scanned ${scanned} form-bearing files (of ${files.length} total)`);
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
