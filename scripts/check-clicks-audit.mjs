#!/usr/bin/env node
/**
 * check-clicks-audit.mjs
 *
 * Audits every interactive click affordance in apps/web/src and apps/mobile/src
 * — <button>, <Pressable>, <TouchableOpacity>, onClick={}, onPress={},
 * role="button" — to surface dead clicks and inert affordances that look
 * tappable but do nothing real.
 *
 * Severity:
 *   P1 dead_click       — onClick / onPress is an empty arrow `() => {}` or
 *                         `() => undefined`, or the named handler resolves to
 *                         an empty arrow / no-op function in the same file.
 *   P1 placeholder_copy — alert("Coming soon") / alert("Not implemented") /
 *                         toast("Coming soon") used as the click handler body.
 *   P1 inert_button     — <button> with no onClick AND no type="submit" inside
 *                         a <form> AND no href / not wrapped by a Link. (i.e.
 *                         a button-shaped affordance with no interaction).
 *   P2 console_only     — click handler's only effect is a console.log/warn
 *                         (debug shim left in production).
 *   P2 stuck_disabled   — `disabled={true}` hardcoded AND no setDisabled /
 *                         no conditional enabling path elsewhere in the file.
 *
 * Output:
 *   - Human:  "[P0] path:line  message" with "    > evidence" indent line.
 *   - JSON:   .sweep/findings-check-clicks-audit.json (deterministic;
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
import { isApprovedMarketingBoundButton } from "./approved-marketing-click-bindings.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-clicks-audit";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);
const approvedMarketingDir = path.join(ROOT, "apps/web/src/components/marketing/approved-family");
const approvedBehavior = fs.readFileSync(path.join(approvedMarketingDir, "behaviors.js"), "utf8");
const approvedMount = fs.readFileSync(path.join(approvedMarketingDir, "MarketingView.jsx"), "utf8");

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why it's safe.
// Do NOT add anything from .sweep/suspect.json here; those are real defects.
// ---------------------------------------------------------------------------

// Files exempt from inert_button checks because they are design-system
// primitives that intentionally accept-and-forward props (button surface
// libraries) — interaction is supplied by callers, not these files.
const ALLOW_FILES = new Set([
  // Shadcn/ui button primitive — wraps native <button>, callers attach handlers.
  "apps/web/src/components/ui/button.tsx",
  // Common primitive Button wrappers — interaction supplied by callers.
  "apps/web/src/components/primitives/Button.tsx",
  "apps/mobile/src/components/Button.tsx",
  // The Cta component — wrapping Pressable, callers supply onPress.
  "apps/mobile/src/components/Cta.tsx",
  // Platform-admin Button/ButtonLink primitives — the discriminated prop union
  // already makes an inert call site a compile error; the wrapper itself
  // forwards handler/href from callers.
  "apps/platform-admin/src/components/primitives/index.tsx",
  // Customer-admin AdminButton/AdminButtonLink primitives (redesign Phase 10)
  // — same compile-time action union as the platform primitives; the wrapper
  // forwards handler/formAction/href from callers.
  "apps/web/src/components/admin/ui/AdminButton.tsx",
]);

// Inline `onPress={() => {}}` is sometimes used inside Modal sheets to
// SWALLOW a press so the outer scrim Pressable doesn't close the sheet. We
// recognize this pattern only when the empty onPress is on a Pressable that
// also has the `style={s.sheet}` or `style={s.content}` props (heuristic).
// Currently we just allowlist by file+line context: if the file uses the
// `s.sheet` style and the dead-click is the inner sheet's Pressable, we skip.
// Pattern is tested against the BARE attrs string (e.g., "style={s.sheet}").
const MODAL_SHEET_HINTS = [
  /\bs\.sheet\b/,         // style={s.sheet}
  /\bs\.content\b/,       // style={s.content}
  /\bs\.centerCard\b/,    // tablet modal centered card
  /\bs\.card\b/,
  /\bs\.dialog\b/,
  /\bs\.modal\b/,
  /\bsheetStyle\b/,
];

// `onGetHelp={() => undefined}` is a known stub pattern callers use; we DO
// flag it (it's in suspect.json), so no allowlist needed.

// ---------------------------------------------------------------------------
// Scope: production source trees only.
// ---------------------------------------------------------------------------
const SCAN_ROOTS = [
  "apps/web/src",
  "apps/mobile/src",
  // The internal control plane. Its Button/ButtonLink primitives carry a
  // compile-time action union; this audit is the textual backstop (a cast or
  // spread can defeat the type system, but not both layers).
  "apps/platform-admin/src",
  // Public help center (browse/search/contact/editorial).
  "apps/help-center/src",
  // Shared UI packages that production apps compose (learner surfaces, the
  // Stage, AAC bridge) — a dead control in a package is a dead control in
  // every app that mounts it.
  "packages/learner-ui/src",
  "packages/stage-ui/src",
  "packages/aac-bridge/src",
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
// Pattern primitives.
// ---------------------------------------------------------------------------

// Dead-arrow patterns (multiple shapes that all mean "do nothing").
//   () => {}                            — empty block
//   () => undefined                     — explicit undefined
//   () => null                          — explicit null
//   () => void 0                        — void operator
//   async () => {}                      — empty async block
//   (e) => {}                           — empty block with arg
const DEAD_ARROW_RE =
  /(?:async\s+)?\(\s*[^)]*\s*\)\s*=>\s*(?:\{\s*\}|undefined\b|null\b|void\s+0\b)/;
// Single-arg no-parens form: e => {}
const DEAD_ARROW_NOPAREN_RE =
  /(?:async\s+)?[a-zA-Z_$][\w$]*\s*=>\s*(?:\{\s*\}|undefined\b|null\b|void\s+0\b)/;

// Placeholder alert / toast bodies.
const PLACEHOLDER_CALL_RE =
  /(?:alert|toast|Alert\.alert|console\.log)\s*\(\s*["'`][^"'`]*(?:coming\s+soon|not\s+implemented|placeholder|todo|tbd|wip|work\s+in\s+progress)/i;

// Console-only handler body — entire handler block is console.log/.warn.
const CONSOLE_ONLY_RE = /^\s*console\.(?:log|warn|info|debug)\s*\([^)]*\)\s*;?\s*$/;

// A handler body has a "real effect" if it makes AT LEAST ONE function call
// that isn't a known no-op shim (console.* / alert / void 0). Calls that LOOK
// real but resolve to placeholders are caught separately by the placeholder
// pattern. This is intentionally permissive: a body like `downloadPdf(...)`,
// `toast(...)`, `stopMic()`, `goStep(n-1)`, `inputRef.current?.click()` all
// count as real. We only flag bodies that are EMPTY or ONLY contain
// throw-away ops (set-state-success flags + return).
//
// Identifies function-call expressions of any shape that aren't no-ops.
const NOOP_CALL_RE = /^\s*(?:console\.(?:log|warn|info|debug|error)|alert|Alert\.alert|void)\s*\(?/;

function countNonNoopCalls(body) {
  if (!body) return 0;
  // Strip string literals (rough) to avoid matching inside strings.
  const stripped = body
    .replace(/'[^'\\]*(?:\\.[^'\\]*)*'/g, "''")
    .replace(/"[^"\\]*(?:\\.[^"\\]*)*"/g, '""')
    .replace(/`[^`\\]*(?:\\.[^`\\]*)*`/g, "``");
  // Match any `identifier(...)` or `obj.method(...)` shape, including
  // `obj?.method(...)` AND optional-call `fn?.(...)` (delegating components
  // invoke callback props exactly that way — `onConsent?.(false)` is a real
  // effect happening in the parent). This is a heuristic count of call sites.
  const callRe = /\b([A-Za-z_$][\w$]*)\s*(?:\?\.)?\s*\(/g;
  let m;
  let count = 0;
  while ((m = callRe.exec(stripped)) !== null) {
    const name = m[1];
    // skip language-level keywords that look like calls
    if (/^(?:if|for|while|switch|return|typeof|new|throw|catch|function|do)$/.test(name)) continue;
    // skip console/alert no-ops (those are caught by console_only path)
    if (/^(?:console|alert|Alert)$/.test(name)) continue;
    count++;
  }
  return count;
}

function bodyHasRealEffect(body) {
  if (!body) return false;
  return countNonNoopCalls(body) > 0;
}

// ---------------------------------------------------------------------------
// JSX tag extraction. We pull individual JSX opening tags by walking the file
// once and matching opening-tag boundaries. This is a heuristic (full JSX
// parsing is out of scope), but it handles common shapes well.
// ---------------------------------------------------------------------------

/** Blank out block comments and full-line // comments, PRESERVING newlines so
 * line numbers stay accurate — JSX examples inside JSDoc must never be
 * scanned as real controls. Inline // is left alone (URLs in attrs). */
function stripCommentsPreservingLines(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^[ \t]*\/\/[^\n]*/gm, (m) => " ".repeat(m.length));
}

function extractJsxOpeningTags(rawText) {
  const text = stripCommentsPreservingLines(rawText);
  // Walk the source linearly. When we see `<TagName`, walk forward, tracking
  // brace / paren / bracket / string depth so the `>` of an arrow function
  // (=>) inside an attribute value does NOT terminate the tag.
  // We capture: tagName, attrs string, line number, startIdx.
  const tags = [];
  const tagStartRe = /<([A-Za-z][\w.]*)\b/g;
  let tm;
  while ((tm = tagStartRe.exec(text)) !== null) {
    const tagName = tm[1];
    const startIdx = tm.index;
    let i = tm.index + tm[0].length;
    // Walk until we find a `>` outside of {/(/[/<string>/.
    let braceDepth = 0;
    let parenDepth = 0;
    let bracketDepth = 0;
    let inStr = null; // '"' | "'" | "`"
    let selfClosing = false;
    let endIdx = -1;
    while (i < text.length) {
      const ch = text[i];
      if (inStr) {
        if (ch === "\\") { i += 2; continue; }
        if (ch === inStr) inStr = null;
        i++;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === "`") { inStr = ch; i++; continue; }
      if (ch === "{") braceDepth++;
      else if (ch === "}") braceDepth--;
      else if (ch === "(") parenDepth++;
      else if (ch === ")") parenDepth--;
      else if (ch === "[") bracketDepth++;
      else if (ch === "]") bracketDepth--;
      else if (ch === ">" && braceDepth === 0 && parenDepth === 0 && bracketDepth === 0) {
        // Check for "/>" self-close
        if (text[i - 1] === "/") selfClosing = true;
        endIdx = i;
        break;
      }
      i++;
    }
    if (endIdx === -1) {
      // unterminated tag — skip
      continue;
    }
    let attrs = text.slice(tm.index + tm[0].length, endIdx);
    if (selfClosing) attrs = attrs.replace(/\/$/, "");
    const lineNo = text.slice(0, startIdx).split("\n").length;
    tags.push({ tagName, attrs, selfClosing, lineNo, startIdx, endIdx });
    // Advance scan past this tag
    tagStartRe.lastIndex = endIdx + 1;
  }
  return tags;
}

function getAttrExpr(text, tagStartIdx, tagEndIdx, attrName) {
  // Find `attrName={` inside the slice [tagStartIdx, tagEndIdx], then
  // extract the matching-brace expression.
  const slice = text.slice(tagStartIdx, tagEndIdx + 1);
  const re = new RegExp(`\\b${attrName}\\s*=\\s*\\{`);
  const m = slice.match(re);
  if (!m) return null;
  const localStart = m.index + m[0].length - 1; // points at `{`
  const absStart = tagStartIdx + localStart;
  return extractAttrExpr(text, absStart);
}

function extractAttrExpr(text, openBraceIdx) {
  let depth = 0;
  for (let i = openBraceIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return { expr: text.slice(openBraceIdx + 1, i), endIdx: i };
    }
  }
  return { expr: text.slice(openBraceIdx + 1), endIdx: text.length };
}

function getAttrString(attrs, attrName) {
  // Match attrName="value" or attrName={"value"} for STRING attrs.
  const reStr = new RegExp(`\\b${attrName}\\s*=\\s*["']([^"']*)["']`);
  const m1 = attrs.match(reStr);
  if (m1) return m1[1];
  return null;
}

function hasAttrName(attrs, attrName) {
  return new RegExp(`\\b${attrName}\\s*=`).test(attrs);
}

// ---------------------------------------------------------------------------
// Named handler body lookup (same-file resolution; cross-file out of scope).
// ---------------------------------------------------------------------------

function findInlineBodyAt(text, openBraceIdx) {
  let depth = 0;
  for (let i = openBraceIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(openBraceIdx + 1, i);
    }
  }
  return "";
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findNamedHandlerBody(text, name) {
  if (!/^[a-zA-Z_$][\w$]*$/.test(name)) return null;
  // Look for `const NAME = (args?) => { ... }` or `const NAME = (args?) => EXPR`.
  const constDeclRe = new RegExp(`\\bconst\\s+${escapeRe(name)}\\s*=\\s*(?:async\\s+)?`, "m");
  const cdm = constDeclRe.exec(text);
  if (cdm) {
    let i = cdm.index + cdm[0].length;
    // optional args
    if (text[i] === "(") {
      let depth = 1;
      i++;
      while (i < text.length && depth > 0) {
        if (text[i] === "(") depth++;
        else if (text[i] === ")") depth--;
        i++;
      }
    } else if (/[A-Za-z_$]/.test(text[i])) {
      while (i < text.length && /[\w$]/.test(text[i])) i++;
    }
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] === "=" && text[i + 1] === ">") {
      i += 2;
      while (i < text.length && /\s/.test(text[i])) i++;
      if (text[i] === "{") return findInlineBodyAt(text, i);
      // expression body
      const endIdx = text.indexOf("\n", i);
      return text.slice(i, endIdx === -1 ? text.length : endIdx);
    }
  }
  const fnRe = new RegExp(`\\b(?:async\\s+)?function\\s+${escapeRe(name)}\\s*\\([^)]*\\)\\s*\\{`, "m");
  const fm = fnRe.exec(text);
  if (fm) {
    const bodyStart = fm.index + fm[0].length - 1;
    return findInlineBodyAt(text, bodyStart);
  }
  return null;
}

// ---------------------------------------------------------------------------
// Platform-admin route registry — every internal /platform href must resolve
// to a real App Router page. Built lazily from the page.tsx tree.
// ---------------------------------------------------------------------------
let platformAdminRoutes = null;

function loadPlatformAdminRoutes() {
  if (platformAdminRoutes) return platformAdminRoutes;
  platformAdminRoutes = new Set();
  const appDir = path.join(ROOT, "apps/platform-admin/src/app");
  const pages = [];
  walk(appDir, (f) => path.basename(f) === "page.tsx", pages);
  for (const page of pages) {
    const rel = path.relative(appDir, path.dirname(page)).split(path.sep).join("/");
    // Route groups `(group)` collapse; dynamic `[param]` segments become a
    // wildcard marker the matcher below understands.
    const route =
      "/" +
      rel
        .split("/")
        .filter((seg) => seg && !(seg.startsWith("(") && seg.endsWith(")")))
        .map((seg) => (seg.startsWith("[") ? "*" : seg))
        .join("/");
    platformAdminRoutes.add(route === "/" ? "/" : route);
  }
  return platformAdminRoutes;
}

function platformAdminRouteExists(href) {
  const routes = loadPlatformAdminRoutes();
  const normalized = href.replace(/\/$/, "") || "/";
  if (routes.has(normalized)) return true;
  // Wildcard match for dynamic segments.
  const parts = normalized.split("/");
  outer: for (const route of routes) {
    const rparts = route.split("/");
    if (rparts.length !== parts.length) continue;
    for (let i = 0; i < rparts.length; i++) {
      if (rparts[i] !== "*" && rparts[i] !== parts[i]) continue outer;
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Customer-admin route registry — every internal /admin href a customer-admin
// surface emits must resolve to a real apps/web App Router page (redesign
// Phase 10: no dead destinations on the enterprise consoles).
// ---------------------------------------------------------------------------
let customerAdminRoutes = null;

function loadCustomerAdminRoutes() {
  if (customerAdminRoutes) return customerAdminRoutes;
  customerAdminRoutes = new Set();
  const appDir = path.join(ROOT, "apps/web/src/app");
  const pages = [];
  walk(appDir, (f) => path.basename(f) === "page.tsx", pages);
  for (const page of pages) {
    const rel = path.relative(appDir, path.dirname(page)).split(path.sep).join("/");
    const route =
      "/" +
      rel
        .split("/")
        .filter((seg) => seg && !(seg.startsWith("(") && seg.endsWith(")")))
        .map((seg) => (seg.startsWith("[") ? "*" : seg))
        .join("/");
    customerAdminRoutes.add(route === "/" ? "/" : route);
  }
  return customerAdminRoutes;
}

function customerAdminRouteExists(href) {
  const routes = loadCustomerAdminRoutes();
  const normalized = href.replace(/\/$/, "") || "/";
  if (routes.has(normalized)) return true;
  const parts = normalized.split("/");
  outer: for (const route of routes) {
    const rparts = route.split("/");
    if (rparts.length !== parts.length) continue;
    for (let i = 0; i < rparts.length; i++) {
      if (rparts[i] !== "*" && rparts[i] !== parts[i]) continue outer;
    }
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Platform-admin ?new= intent contract — every `?new=<intent>` a link emits
// must be consumed by a destination via useCreateIntent("<intent>"). A palette
// action that navigates and then silently does nothing is a dead action.
// ---------------------------------------------------------------------------
function checkPlatformAdminIntents(files) {
  const emitted = new Map(); // intent -> [{file, line}]
  const consumed = new Set();
  for (const file of files) {
    if (!relativize(file).startsWith("apps/platform-admin/")) continue;
    const text = readFile(file);
    if (!text) continue;
    const emitRe = /\?new=([a-zA-Z0-9_-]+)/g;
    let m;
    while ((m = emitRe.exec(text)) !== null) {
      const line = text.slice(0, m.index).split("\n").length;
      const list = emitted.get(m[1]) ?? [];
      list.push({ file, line });
      emitted.set(m[1], list);
    }
    const consumeRe = /useCreateIntent\(\s*["']([a-zA-Z0-9_-]+)["']/g;
    while ((m = consumeRe.exec(text)) !== null) consumed.add(m[1]);
  }
  for (const [intent, sites] of emitted) {
    if (consumed.has(intent)) continue;
    const site = sites[0];
    pushFinding(
      "P1",
      site.file,
      site.line,
      `?new=${intent} intent is emitted but no destination consumes it (no useCreateIntent("${intent}") anywhere) — the action navigates and then silently does nothing`,
      `?new=${intent}`,
    );
  }
}

// ---------------------------------------------------------------------------
// Per-file state.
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

// Tracks whether a tag is enclosed in a parent <form> or <Link>. We compute
// this by scanning the source linearly and maintaining a stack of open tags.
// For our scope (just buttons), we only need to know "is there an open <form>
// or <Link> ancestor right now?".
function buildAncestryMap(text, tags) {
  // Walk all open AND close tags in source order, using the same
  // brace-aware logic as extractJsxOpeningTags so an arrow `=>` inside a
  // handler body doesn't terminate a tag prematurely. We also accept
  // close-tag forms `</TagName>` (which don't have attributes).
  const stack = [];
  const map = new Map();
  // Merge: opens come from `tags` already. We need to interleave with
  // close tags. Find all close-tag positions.
  const closeRe = /<\/([A-Za-z][\w.]*)\s*>/g;
  const closes = [];
  let cm;
  while ((cm = closeRe.exec(text)) !== null) {
    closes.push({ kind: "close", tagName: cm[1], idx: cm.index });
  }
  // Merge open and close events by source index.
  const events = [];
  for (const tag of tags) events.push({ kind: "open", tag, idx: tag.startIdx });
  for (const c of closes) events.push(c);
  events.sort((a, b) => a.idx - b.idx);
  for (const ev of events) {
    if (ev.kind === "close") {
      for (let k = stack.length - 1; k >= 0; k--) {
        if (stack[k].tagName === ev.tagName) {
          stack.splice(k, 1);
          break;
        }
      }
    } else {
      const tag = ev.tag;
      const inForm = stack.some((s) => s.tagName === "form");
      const inLink = stack.some((s) => s.tagName === "Link" || s.tagName === "a");
      const insideModalSheet = stack.some((s) => s.tagName === "Modal");
      map.set(tag.startIdx, { inForm, inLink, insideModalSheet });
      if (!tag.selfClosing) stack.push({ tagName: tag.tagName, startIdx: tag.startIdx });
    }
  }
  return map;
}

// ---------------------------------------------------------------------------
// Stuck-disabled detection.
//   Find `disabled={true}` (literal true) or `disabled` (boolean attr) tags
//   AND verify there's no setDisabled/setIsDisabled/setLoading or any
//   conditional path elsewhere in the file that would enable the control.
// ---------------------------------------------------------------------------

function findStuckDisabledTags(text, tags) {
  // Detect attrs of the form: disabled={true} or disabled  (bare bool)
  // We do NOT flag disabled={loading} / disabled={!valid} / etc — those are
  // condition-based; we only flag literal true.
  const out = [];
  for (const tag of tags) {
    if (!/^(button|Button|Pressable|TouchableOpacity|TouchableHighlight)$/.test(tag.tagName)) continue;
    const attrs = tag.attrs;
    // Literal true: disabled={true}
    if (/\bdisabled\s*=\s*\{\s*true\s*\}/.test(attrs)) {
      out.push(tag);
    }
  }
  return out;
}

function fileHasEnablePath(text) {
  // Look for any setDisabled, setIsDisabled, setLoading, or any boolean
  // state setter that flips a value back to false.
  return /\bset(?:Disabled|IsDisabled|Loading|Busy|Pending|Submitting)\s*\(/.test(text);
}

// ---------------------------------------------------------------------------
// Inert-button detection.
//   <button> tag with: no onClick, no type="submit" inside a <form>, no href,
//   not wrapped by Link.
// ---------------------------------------------------------------------------

function isInertButton(tag, ancestry) {
  if (tag.tagName !== "button") return false;
  const attrs = tag.attrs;
  // Attribute spread ({...props} / {...rest} / {...(rest as …)}): a
  // design-system wrapper whose CALLERS supply the handler (and whose call
  // sites this audit scans). The compile-time ButtonHTMLAttributes layer
  // covers the wrapper itself.
  if (/\{\s*\.\.\.\(?\s*\w+/.test(attrs)) return false;
  // Has onClick?
  if (/\bonClick\s*=/.test(attrs)) return false;
  // Has any onMouseDown / onPointerDown / onKeyDown ?
  if (/\bon(?:MouseDown|PointerDown|KeyDown|Pointer\w+|Mouse\w+|Touch\w+)\s*=/.test(attrs)) return false;
  // Has formAction / form attr (linking submit to another form) ?
  if (/\bform(?:Action|Method|Target)?\s*=/.test(attrs)) return false;
  // type="submit" — counts as wired EVEN OUTSIDE a form, because the button
  // may be declared in a presentational component and rendered inside a form
  // by callers (we can't trace JSX composition statically).
  const typeAttr = getAttrString(attrs, "type");
  if (typeAttr === "submit") return false;
  if (typeAttr === "reset") return false;
  // popovertarget / popoverTarget / popovershow ?
  if (/\bpopover(?:target|Show|Hide)?\s*=/i.test(attrs)) return false;
  // command / commandfor (modern button activation) ?
  if (/\bcommand(?:for)?\s*=/i.test(attrs)) return false;
  // Inside a Link or <a>?
  if (ancestry.inLink) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Per-file scan.
// ---------------------------------------------------------------------------
function scanFile(file, text) {
  const rel0 = relativize(file);
  const isPlatformAdmin = rel0.startsWith("apps/platform-admin/");
  // Customer-admin surfaces (redesign Phase 10): the enterprise consoles in
  // apps/web get the same action-truth backstops as the control plane.
  const isCustomerAdmin =
    rel0.startsWith("apps/web/src/app/admin/") || rel0.startsWith("apps/web/src/components/admin/");
  // Cheap fast-path: file must contain at least one of the JSX shapes we care
  // about. We also include ANY `on[A-Z]…={…}` prop (custom handler) since
  // those can be passed a no-op arrow from a call site even when the parent
  // file doesn't use <button>/<Pressable>. Platform-admin files additionally
  // scan for the Button/ButtonLink primitives and internal hrefs.
  if (
    !/<button\b/.test(text) &&
    !/<Pressable\b/.test(text) &&
    !/<TouchableOpacity\b/.test(text) &&
    !/onClick\s*=/.test(text) &&
    !/onPress\s*=/.test(text) &&
    !/role\s*=\s*["']button["']/.test(text) &&
    !/\bon[A-Z]\w*\s*=\s*\{/.test(text) &&
    !(isPlatformAdmin && (/<Button\b/.test(text) || /<ButtonLink\b/.test(text) || /href=/.test(text))) &&
    !(isCustomerAdmin && (/<AdminButton\b/.test(text) || /<AdminButtonLink\b/.test(text) || /href=/.test(text)))
  ) {
    return;
  }

  const tags = extractJsxOpeningTags(text);
  const ancestryMap = buildAncestryMap(text, tags);
  const hasEnablePath = fileHasEnablePath(text);

  for (const tag of tags) {
    const attrs = tag.attrs;
    const ancestry = ancestryMap.get(tag.startIdx) || { inForm: false, inLink: false };

    // ------- Generic on* props that take a no-op arrow value -------
    // Many wrapper components forward props like onGetHelp / onRetry / etc.
    // Passing `() => undefined` or `() => {}` to them means the slot is
    // intentionally inert in production. We flag any `on[A-Z]*` prop whose
    // value is a no-op arrow at this call site.
    {
      const propRe = /\b(on[A-Z][A-Za-z0-9_]*)\s*=\s*\{/g;
      let pm;
      while ((pm = propRe.exec(attrs)) !== null) {
        const propName = pm[1];
        if (propName === "onClick" || propName === "onPress") continue; // handled below
        // Skip known DOM/RN event names (onKeyDown, onPointer*, etc.) since
        // those firing on a button are usually fine.
        if (/^on(?:Key|Mouse|Pointer|Touch|Focus|Blur|Change|Input|Submit|Scroll|Resize|Wheel|Drag|Drop|Animation|Transition|Load|Error|Abort|Composition|Paste|Copy|Cut|Select|Context|Auxclick|GotPointer|LostPointer|Move|Cancel|Layout)/.test(propName)) continue;
        // pm.index is the offset of the prop name WITHIN the attrs string.
        // The attrs string starts immediately after `<TagName`; the full tag
        // text from `<` to `>` is `text.slice(tag.startIdx, tag.endIdx+1)`.
        const attrsStart = tag.startIdx + 1 + tag.tagName.length; // just after `<TagName`
        const absBrace = attrsStart + pm.index + pm[0].length - 1;
        const { expr } = extractAttrExpr(text, absBrace);
        const exprTrim = expr.trim();
        // Skip ternaries like `busy ? () => undefined : onClose` — here the
        // no-op is intentional during a transient state; the real handler is
        // restored when the state flips.
        if (/\?[\s\S]+:[\s\S]+/.test(exprTrim)) continue;
        // Skip references like `someHandler ?? (() => {})` — fallback pattern.
        if (/\?\?\s*\(?\s*\(\s*\)\s*=>/.test(exprTrim)) continue;
        // Skip if the value isn't a STANDALONE no-op arrow (the arrow has to
        // BE the whole expression, not embedded in a larger one).
        if (!/^(?:async\s+)?\(?[^)]*\)?\s*=>\s*(?:\{\s*\}|undefined\b|null\b|void\s+0\b)\s*$/.test(exprTrim)) continue;
        pushFinding(
          "P1",
          file,
          tag.lineNo,
          `${propName}={() => undefined / () => {}} passed as a no-op — the parent component's affordance is dead at this call site`,
          `<${tag.tagName} ${propName}={${exprTrim.slice(0, 60)}}>`,
        );
      }
    }

    // ------- Handlers: onClick, onPress -------
    for (const handlerName of ["onClick", "onPress"]) {
      if (!hasAttrName(attrs, handlerName)) continue;
      const handler = getAttrExpr(text, tag.startIdx, tag.endIdx, handlerName);
      if (!handler) continue;
      const expr = handler.expr.trim();

      // Allowed: empty onPress inside a Modal sheet (event-swallow pattern).
      // The inner Pressable is intentionally inert so taps don't fall through
      // to the outer scrim Pressable that closes the modal.
      if (handlerName === "onPress" && ancestry.insideModalSheet && /^\s*\(\s*\)\s*=>\s*\{\s*\}\s*$/.test(expr)) {
        if (MODAL_SHEET_HINTS.some((re) => re.test(attrs))) continue;
      }

      // Inline dead arrow — strip block + line comments so a body that's
      // literally `(...) => { /* todo */ }` registers as empty. The tests are
      // ANCHORED to the whole expression: a real handler whose body merely
      // CONTAINS a no-op callback (e.g. `onSuccess: () => {}` passed to a
      // helper) is not a dead click.
      const exprNoComments = expr
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/[^\n]*/g, "")
        .trim();
      if (
        /^(?:async\s+)?\(\s*[^)]*\s*\)\s*=>\s*(?:\{\s*\}|undefined\b|null\b|void\s+0\b)\s*$/.test(exprNoComments) ||
        /^(?:async\s+)?[a-zA-Z_$][\w$]*\s*=>\s*(?:\{\s*\}|undefined\b|null\b|void\s+0\b)\s*$/.test(exprNoComments)
      ) {
        pushFinding(
          "P1",
          file,
          tag.lineNo,
          `${handlerName} is an empty/no-op arrow (() => {} / () => undefined) — dead click`,
          `<${tag.tagName} ${handlerName}={${expr.slice(0, 80)}}>`,
        );
        continue;
      }

      // Named-reference: resolve handler body in this file.
      const nameMatch = expr.match(/^[a-zA-Z_$][\w$]*$/);
      if (nameMatch) {
        const body = findNamedHandlerBody(text, expr);
        if (body !== null) {
          const trimmedBody = body.trim();
          // Empty body
          if (trimmedBody === "" || /^(?:undefined|null|void\s+0)\s*;?\s*$/.test(trimmedBody)) {
            pushFinding(
              "P1",
              file,
              tag.lineNo,
              `${handlerName}={${expr}} resolves to an empty/no-op function — dead click`,
              `const ${expr} = ${body.slice(0, 80)}`,
            );
            continue;
          }
          // Placeholder alert/toast/console body
          if (PLACEHOLDER_CALL_RE.test(trimmedBody)) {
            pushFinding(
              "P1",
              file,
              tag.lineNo,
              `${handlerName}={${expr}} body is a "coming soon" / "not implemented" placeholder — dead click`,
              trimmedBody.slice(0, 200),
            );
            continue;
          }
          // Console-only body
          if (CONSOLE_ONLY_RE.test(trimmedBody)) {
            pushFinding(
              "P2",
              file,
              tag.lineNo,
              `${handlerName}={${expr}} body's only effect is console.log — debug shim`,
              trimmedBody.slice(0, 200),
            );
            continue;
          }
          // Body has NO real effect at all — flag as dead.
          if (!bodyHasRealEffect(trimmedBody)) {
            pushFinding(
              "P1",
              file,
              tag.lineNo,
              `${handlerName}={${expr}} body has no fetch/api/state-change effect — likely dead click`,
              trimmedBody.slice(0, 200),
            );
            continue;
          }
        }
      }

      // Inline arrow → check body content
      if (/^(?:async\s+)?\(?[^)]*\)?\s*=>/.test(expr)) {
        // Placeholder alert/toast text inline
        if (PLACEHOLDER_CALL_RE.test(expr)) {
          pushFinding(
            "P1",
            file,
            tag.lineNo,
            `${handlerName} body contains "coming soon"/"not implemented" — placeholder click`,
            expr.slice(0, 200),
          );
          continue;
        }
        // Console-only body (inline)
        // strip the arrow head and braces
        let inner = expr.replace(/^(?:async\s+)?\(?[^)]*\)?\s*=>\s*/, "").trim();
        if (inner.startsWith("{") && inner.endsWith("}")) {
          inner = inner.slice(1, -1).trim();
        }
        if (CONSOLE_ONLY_RE.test(inner)) {
          pushFinding(
            "P2",
            file,
            tag.lineNo,
            `${handlerName} body's only effect is console.log — debug shim`,
            expr.slice(0, 200),
          );
          continue;
        }
      }
    }

    // ------- Inert button: no onClick, no submit-in-form, no link wrapper -------
    if (tag.tagName === "button" && isInertButton(tag, ancestry) &&
        !isApprovedMarketingBoundButton(rel0, attrs, approvedBehavior, approvedMount)) {
      pushFinding(
        "P1",
        file,
        tag.lineNo,
        "button has no onClick, no type=\"submit\" inside a form, no href, and is not wrapped by Link — inert affordance",
        `<button ${attrs.trim().slice(0, 140)}>`,
      );
    }

    // ------- Clickable non-semantic element (the F2 class) -------
    // A lowercase div/span/li/tr/td with onClick is invisible to keyboard and
    // screen-reader users unless it carries real semantics. Exempt, by
    // pattern, the legitimate pointer-redundancy cases:
    //   · modal/drawer backdrop scrims (inset-0 overlays; Esc + a real close
    //     button are the accessible paths — focusable scrims are an
    //     anti-pattern, not a fix)
    //   · aria-hidden decorations
    //   · stopPropagation-only shields
    //   · elements that DO carry semantics (role= plus tabIndex/onKeyDown)
    if (/^(?:div|span|li|tr|td)$/.test(tag.tagName) && /\bonClick\s*=/.test(attrs)) {
      const isScrim = /\binset-0\b/.test(attrs);
      const isHidden = /\baria-hidden\b/.test(attrs);
      const shieldOnly = /stopPropagation/.test(attrs);
      const hasSemantics = /\brole\s*=/.test(attrs) && (/\btabIndex\s*=/.test(attrs) || /\bonKeyDown\s*=/.test(attrs));
      if (!isScrim && !isHidden && !shieldOnly && !hasSemantics) {
        pushFinding(
          "P1",
          file,
          tag.lineNo,
          `clickable <${tag.tagName}> without button/link semantics — keyboard and screen-reader users can't reach it (use a <button>/<a>, or add role + tabIndex + onKeyDown)`,
          `<${tag.tagName} ${attrs.trim().slice(0, 140)}>`,
        );
      }
    }

    // ------- Platform-admin Button primitive: must carry a real outcome -------
    // The prop union makes this a compile error, but a `{...spread}` or `as any`
    // can defeat tsc — this is the textual backstop. A <Button> needs one of:
    // onClick, type="submit", or formAction. (ButtonLink handles navigation.)
    if (isPlatformAdmin && tag.tagName === "Button") {
      const hasOutcome =
        /\bonClick\s*=/.test(attrs) ||
        getAttrString(attrs, "type") === "submit" ||
        /\bformAction\s*=/.test(attrs) ||
        /\{\s*\.\.\./.test(attrs); // prop spread — outcome supplied by caller
      if (!hasOutcome) {
        pushFinding(
          "P1",
          file,
          tag.lineNo,
          "<Button> has no onClick, no type=\"submit\", and no formAction — inert control-plane affordance",
          `<Button ${attrs.trim().slice(0, 140)}>`,
        );
      }
    }

    // ------- Platform-admin ButtonLink: navigation must have a destination ----
    if (isPlatformAdmin && tag.tagName === "ButtonLink") {
      const href = getAttrString(attrs, "href");
      const hasHrefExpr = /\bhref\s*=\s*\{/.test(attrs);
      if (!href && !hasHrefExpr) {
        pushFinding(
          "P1",
          file,
          tag.lineNo,
          "<ButtonLink> has no href — a navigation button that goes nowhere",
          `<ButtonLink ${attrs.trim().slice(0, 140)}>`,
        );
      }
    }

    // ------- Customer-admin AdminButtonLink: navigation must have a destination
    if (isCustomerAdmin && tag.tagName === "AdminButtonLink") {
      const href = getAttrString(attrs, "href");
      const hasHrefExpr = /\bhref\s*=\s*\{/.test(attrs);
      if (!href && !hasHrefExpr) {
        pushFinding(
          "P1",
          file,
          tag.lineNo,
          "<AdminButtonLink> has no href — a navigation button that goes nowhere",
          `<AdminButtonLink ${attrs.trim().slice(0, 140)}>`,
        );
      }
    }

    // ------- Customer-admin: internal /admin hrefs must resolve to a page ----
    if (
      isCustomerAdmin &&
      (tag.tagName === "Link" || tag.tagName === "AdminButtonLink" || tag.tagName === "AdminInteractiveCard" || tag.tagName === "a")
    ) {
      const href = getAttrString(attrs, "href");
      if (href && href.startsWith("/admin")) {
        const pathOnly = href.split(/[?#]/)[0];
        if (!customerAdminRouteExists(pathOnly)) {
          pushFinding(
            "P1",
            file,
            tag.lineNo,
            `href "${pathOnly}" does not resolve to any apps/web page — dead destination`,
            `<${tag.tagName} href="${href}">`,
          );
        }
      }
    }

    // ------- Platform-admin: internal hrefs must resolve to a real page -------
    if (isPlatformAdmin && (tag.tagName === "Link" || tag.tagName === "ButtonLink" || tag.tagName === "a")) {
      const href = getAttrString(attrs, "href");
      if (href && href.startsWith("/platform")) {
        const pathOnly = href.split(/[?#]/)[0];
        if (!platformAdminRouteExists(pathOnly)) {
          pushFinding(
            "P1",
            file,
            tag.lineNo,
            `href "${pathOnly}" does not resolve to any apps/platform-admin page — dead destination`,
            `<${tag.tagName} href="${href}">`,
          );
        }
      }
    }
  }

  // ------- Stuck-disabled: literal disabled={true} with no enable path -------
  if (!hasEnablePath) {
    const stuck = findStuckDisabledTags(text, tags);
    for (const tag of stuck) {
      pushFinding(
        "P2",
        file,
        tag.lineNo,
        "control has disabled={true} hardcoded with no setDisabled/setLoading/setBusy enable path in the file — stuck-disabled",
        `<${tag.tagName} ${tag.attrs.trim().slice(0, 140)}>`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// Drive.
// ---------------------------------------------------------------------------
function run() {
  const files = gatherSourceFiles();
  let scanned = 0;
  for (const file of files) {
    const text = readFile(file);
    if (!text) continue;
    scanned++;
    scanFile(file, text);
  }
  checkPlatformAdminIntents(files);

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
      console.log(`check-clicks-audit — scanned ${scanned} files`);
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
