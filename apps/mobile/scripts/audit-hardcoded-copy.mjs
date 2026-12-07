#!/usr/bin/env node
/**
 * Fails the build on hardcoded user-visible copy in apps/mobile.
 *
 * Every screen in this app imports `useTranslations`, which made the
 * localization status look finished. It wasn't: Billing, Care team, Caregiver
 * home and the caregiver scope gate still rendered English literals, so a
 * Spanish-speaking parent read their plan, their child's care team and their
 * permission-denied explanations in English. "The file imports the translator"
 * is not the same claim as "the screen is localized", and only a check that
 * looks at the rendered strings can tell them apart.
 *
 * What it flags:
 *   • literal text inside a <Text> element;
 *   • English literals passed to the props that reach a screen reader or the
 *     screen (accessibilityLabel/Hint, placeholder, label, title, body).
 *
 * What it deliberately does not flag: identifiers, punctuation/symbols, single
 * words that are the same in every locale we ship (OK, AIVO), and files under
 * __tests__ (fixtures are meant to be literal).
 *
 * Ratcheted rules (RT-63, RT-64 in
 * docs/agent-handoff/mobile-launch-redteam-2026-12-05/README.md). The rules
 * above passed while learners read English from places they never looked:
 *   • object-literal copy fields in .ts and .tsx (`title: "…"`, `message:
 *     "…"`, `accessibilityLabel: "…"`), which is how auth.ts PIN errors and
 *     TutorStage's safe-error card shipped English in every locale;
 *   • copy props set from an expression (`accessibilityLabel={on ? "Pause" :
 *     "Play"}`), which the literal-only prop rule skipped;
 *   • catalog values under `mobile.*` that name a demo persona ("Great work,
 *     Jordan!", "Sarah invited you to support Liam"). A live one shows a
 *     stranger's name to a real family; a dead one is one refactor away from
 *     doing so.
 * Findings that existed when the rules landed are listed in
 * audit-hardcoded-copy.baseline.json. A finding not in the baseline fails, and
 * so does a baseline entry that no longer matches anything, so the list can
 * only shrink. After fixing entries, run with --update-baseline.
 *
 * Usage:  node scripts/audit-hardcoded-copy.mjs [--json] [--update-baseline]
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");

/** Text that is not copy: symbols, digits, punctuation, and brand/loanwords
 *  that are identical across every locale in the registry. */
const ALLOWED = new Set([
  "AIVO", "AIVO Learning", "IEP", "PIN", "OK", "SOAP", "XP", "AAC", "Pro", "Free", "Premium",
]);

/**
 * Strip `${…}` holes, handling nesting.
 *
 * A regex cannot do this: `${cond ? t("a") : `${x} left`}` contains both a
 * nested brace and a nested backtick, and a non-greedy pattern truncates at
 * the first one — which silently turned real findings into unreadable
 * fragments. Scanning with a depth counter keeps the literal text exact, and
 * exactness is the whole point: the literal parts are what ship untranslated.
 */
function stripHoles(raw) {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === "$" && raw[i + 1] === "{") {
      let depth = 1;
      i += 2;
      while (i < raw.length && depth > 0) {
        if (raw[i] === "{") depth++;
        else if (raw[i] === "}") depth--;
        i++;
      }
      i--;
      out += " ";
    } else {
      out += raw[i];
    }
  }
  return out;
}

/**
 * Judge only the LITERAL parts of a string. A template literal such as
 * `${count} lessons left` is still hardcoded copy — "lessons left" ships
 * untranslated — while `${pct}%` and `v${version}` are composed values with no
 * copy in them at all. Stripping the holes first is what tells the two apart;
 * treating every template literal as exempt would have hidden the Main Brain
 * visual's English screen-reader description.
 */
const isCopy = (raw) => {
  const text = stripHoles(raw).trim();
  if (!text) return false;
  if (ALLOWED.has(text)) return false;
  // Needs two consecutive letters and a lowercase letter somewhere — rules out
  // "✓", "·", "99+", "{count}", bare units and ALL-CAPS tokens.
  if (!/[A-Za-z]{2}/.test(text)) return false;
  // Multi-word text is copy whatever its case — requiring a lowercase letter
  // let the all-caps eyebrows ("TODAY'S NEXT STEP", "SUPPORT LEVEL") through.
  // A single short token with no space is far more often an identifier, an
  // icon name or a message key than a sentence fragment.
  if (!/\s/.test(text) && text.length < 4) return false;
  return true;
};

/**
 * Text inside a <Text> element, INCLUDING mixed content.
 *
 * An earlier version only matched children that were entirely literal, which
 * let `<Text>Step {n} of {total}</Text>` and `<Text>Switch scan {on ? "ON" :
 * "OFF"}</Text>` through — copy that is just as untranslated as a bare
 * literal, and more likely to be grammatically wrong once it IS translated,
 * because word order differs by language. The scan takes the element's whole
 * child range, drops the `{…}` expressions, and judges what is left.
 */
const TEXT_TAG = /<Text\b/g;

/**
 * End of the `<Text …>` open tag that starts at `at`, tracking brace depth and
 * quotes. A plain `[^>]*?>` stops at the first `>` in the tag — which, for
 * `<Text onPress={() => …}>`, is the arrow inside the handler, so the "child
 * text" it then read was a slice of JSX markup. Returns null for a
 * self-closing tag (no children to judge).
 */
function endOfOpenTag(source, at) {
  let i = at + 5;
  let depth = 0;
  let quote = null;
  while (i < source.length) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
    } else if (ch === "{") depth++;
    else if (ch === "}") depth--;
    else if (ch === ">" && depth === 0) {
      return source[i - 1] === "/" ? null : i + 1;
    }
    i++;
  }
  return null;
}

/** Child text of the <Text> whose open tag ends at `from`, or null if the tag
 *  is self-closing / unbalanced. Nested <Text> is consumed as part of the
 *  parent's range; its own match reports it separately. */
function readTextChildren(source, from) {
  let depth = 1;
  let i = from;
  let out = "";
  const holes = [];
  while (i < source.length) {
    if (source.startsWith("</Text>", i)) {
      depth--;
      if (depth === 0) return { text: out, holes };
      i += 7; continue;
    }
    if (/^<Text\b/.test(source.slice(i, i + 6))) { depth++; }
    if (source[i] === "{") {
      let braces = 1;
      const start = ++i;
      while (i < source.length && braces > 0) {
        if (source[i] === "{") braces++;
        else if (source[i] === "}") braces--;
        i++;
      }
      // Keep the expression: `{cond ? "Continue Quest" : "Browse tutors"}`
      // renders copy just as surely as a bare literal does, and stripping the
      // hole was hiding most of the learner app's voice.
      holes.push(source.slice(start, i - 1));
      out += " ";
      continue;
    }
    if (source[i] === "<") { // a nested element's tag is markup, not copy
      while (i < source.length && source[i] !== ">") i++;
      i++;
      out += " ";
      continue;
    }
    out += source[i];
    i++;
  }
  return null;
}

/**
 * String literals inside a JSX expression that are RENDERED, not consumed.
 *
 * `{done ? "Continue Quest" : "Browse tutors"}` renders copy; `{status ===
 * "trialing" ? … }` compares a server value, and `{t("emptyToday")}` passes a
 * message key. Only the first is a finding, so call arguments and comparison
 * operands are removed before the remaining literals are judged — otherwise
 * the check drowns in status strings and keys and stops being read.
 */
function literalsIn(expression) {
  // A JSX comment renders NOTHING, so quoted text inside one is never copy.
  // `{/* … */}` reaches here as a hole like any other expression, so the
  // remediation comments that name the string a screen USED to render
  // ("Emerging · 0 skills") were reported as that very string still being
  // shipped — the check accusing the fix of the defect. Comments are stripped
  // first, not the whole hole, so `{/* note */ done ? "A" : "B"}` still
  // reports A and B. (Same intent as the commented-out-prop skip below.)
  let stripped = expression.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
  for (let pass = 0; pass < 8; pass++) {
    const next = stripped.replace(/\b[A-Za-z_$][\w$.]*\s*\([^()]*\)/g, " ");
    if (next === stripped) break;
    stripped = next;
  }
  stripped = stripped
    // comparisons against a literal, either side
    .replace(/(===|!==|==|!=)\s*(["'`])(?:[^\\]|\\.)*?\2/g, " ")
    .replace(/(["'`])(?:[^\\]|\\.)*?\1\s*(===|!==|==|!=)/g, " ")
    // property keys and index lookups are data addresses, not copy
    .replace(/\[\s*(["'`])(?:[^\\]|\\.)*?\1\s*\]/g, " ");
  return [...stripped.matchAll(/(["'`])((?:[^\\]|\\.)*?)\1/g)]
    .map((m) => m[2])
    // A bare camelCase or dotted token is a message key, not copy. Multi-line
    // and arrow-containing translator calls (`t("peopleCount", { count:
    // xs.filter((x) => …).length })`) survive the call stripper, and their key
    // would otherwise be reported as untranslated text.
    .filter((literal) => !/^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9]+)*$/.test(literal.trim()));
}

/** Props whose value is read aloud or rendered. */
const COPY_PROPS = ["accessibilityLabel", "accessibilityHint", "placeholder", "label", "title", "body"];
const PROP_START = new RegExp(`\\b(${COPY_PROPS.join("|")})=\\{?\\s*(["'\`])`, "g");

/** Read the string literal starting at `open` (its quote char), returning its
 *  raw contents and the index just past the closing quote. Handles escapes,
 *  and for backticks tracks `${…}` nesting so an inner backtick or brace does
 *  not end the scan early. */
function readLiteral(source, open, quote) {
  let out = "";
  let i = open + 1;
  let depth = 0;
  while (i < source.length) {
    const ch = source[i];
    if (ch === "\\") { out += ch + (source[i + 1] ?? ""); i += 2; continue; }
    if (quote === "`" && ch === "$" && source[i + 1] === "{") { depth++; out += "${"; i += 2; continue; }
    if (depth > 0) {
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      out += ch; i++; continue;
    }
    if (ch === quote) return { text: out, end: i + 1 };
    if (quote !== "`" && ch === "\n") return null; // unterminated — not a literal
    out += ch; i++;
  }
  return null;
}

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "__tests__" || name === "node_modules") continue;
      yield* walk(full);
    } else if (/\.tsx?$/.test(name)) {
      yield full;
    }
  }
}

/** src/ plus the app-root components. App.tsx lives OUTSIDE src/ and used to
 *  escape this audit entirely — which is how "Switch role" / "Sign out" /
 *  ROLE_LABEL shipped hardcoded while the audit stayed green. */
function* sources() {
  yield* walk(SRC);
  const appRoot = join(ROOT, "App.tsx");
  if (statSync(appRoot, { throwIfNoEntry: false })) yield appRoot;
}

const findings = [];
for (const file of sources()) {
  const source = readFileSync(file, "utf8");
  const lines = source.split("\n");
  const lineOf = (index) => source.slice(0, index).split("\n").length;

  for (const m of source.matchAll(TEXT_TAG)) {
    const bodyStart = endOfOpenTag(source, m.index);
    if (bodyStart == null) continue; // self-closing or unterminated
    const children = readTextChildren(source, bodyStart);
    if (children == null) continue;
    const line = lineOf(m.index);
    if (isCopy(children.text)) {
      findings.push({
        file: relative(ROOT, file), line, kind: "text",
        text: children.text.replace(/\s+/g, " ").trim(),
      });
    }
    for (const hole of children.holes) {
      for (const literal of literalsIn(hole)) {
        if (!isCopy(literal)) continue;
        findings.push({ file: relative(ROOT, file), line, kind: "text-expr", text: literal.trim() });
      }
    }
  }
  for (const m of source.matchAll(PROP_START)) {
    const quoteAt = m.index + m[0].length - 1;
    const literal = readLiteral(source, quoteAt, m[2]);
    if (!literal || !isCopy(literal.text)) continue;
    const line = lineOf(m.index);
    // A commented-out example is not shipped copy.
    if (/^\s*(\/\/|\*)/.test(lines[line - 1] ?? "")) continue;
    findings.push({ file: relative(ROOT, file), line, kind: m[1], text: literal.text.trim() });
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Ratcheted rules (RT-63, RT-64)
// ─────────────────────────────────────────────────────────────────────────────

/** Object-literal fields whose string value is shown or read aloud. */
const OBJECT_COPY_FIELDS = [
  "title", "body", "message", "label", "subtitle", "description", "hint",
  "accessibilityLabel", "accessibilityHint", "placeholder",
];
const OBJECT_FIELD_START = new RegExp(
  `(?:^|[{,\\s])(${OBJECT_COPY_FIELDS.join("|")})\\s*:\\s*(["'\`])`, "gm",
);
/** JSX copy props whose value is an expression rather than a literal. */
const PROP_EXPR_START = new RegExp(`\\b(${COPY_PROPS.join("|")})=\\{`, "g");

/** Source of the `{…}` expression whose open brace is at `open`. */
function readBraced(source, open) {
  let depth = 0;
  let quote = null;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return source.slice(open + 1, i);
  }
  return null;
}

/** Text with sentence shape: a space and a lowercase letter. Stricter than
 *  isCopy, because object fields also carry ids, enum values and log text. */
const looksLikeSentence = (raw) => {
  const text = stripHoles(raw).trim();
  return isCopy(raw) && /\s/.test(text) && /[a-z]/.test(text);
};

const ratchetFindings = [];
for (const file of sources()) {
  const source = readFileSync(file, "utf8");
  const lines = source.split("\n");
  const lineOf = (index) => source.slice(0, index).split("\n").length;
  const rel = relative(ROOT, file);
  const isCommentLine = (line) => /^\s*(\/\/|\*|\/\*)/.test(lines[line - 1] ?? "");

  for (const m of source.matchAll(OBJECT_FIELD_START)) {
    const quoteAt = m.index + m[0].length - 1;
    const literal = readLiteral(source, quoteAt, m[2]);
    if (!literal || !looksLikeSentence(literal.text)) continue;
    const line = lineOf(quoteAt);
    if (isCommentLine(line)) continue;
    ratchetFindings.push({ file: rel, line, kind: `object:${m[1]}`, text: literal.text.trim() });
  }

  for (const m of source.matchAll(PROP_EXPR_START)) {
    const braceAt = m.index + m[0].length - 1;
    const expr = readBraced(source, braceAt);
    if (expr == null) continue;
    // `prop={"literal"}` is already the strict prop rule's finding.
    if (/^\s*(["'`])(?:[^\\]|\\.)*\1\s*$/.test(expr)) continue;
    const line = lineOf(m.index);
    if (isCommentLine(line)) continue;
    for (const literal of literalsIn(expr)) {
      if (!isCopy(literal)) continue;
      ratchetFindings.push({ file: rel, line, kind: `prop-expr:${m[1]}`, text: literal.trim() });
    }
  }
}

// RT-63: demo personas in the mobile catalog. The names are the ones the
// design mocks used; a real learner or parent is never called this by the app.
const DEMO_NAMES = ["Jordan", "Sarah", "Liam", "Ms. Alvarez", "Grandma Lee", "David Reyes", "Maya Chen"];
const DEMO_NAME_RE = new RegExp(`\\b(${DEMO_NAMES.map((n) => n.replace(/\./g, "\\.")).join("|")})\\b`);
/** Values that use a name as an example of what to type, not as a person the
 *  screen talks about. */
const DEMO_NAME_ALLOWED = /^(e\.g\.|z\.\s?B\.|p\.\s?ej\.|ex\.|por ex)/i;

const CATALOG = join(ROOT, "..", "web", "messages", "en.json");

/** Every string literal and template prefix in the app sources, per file. */
function referenceIndex() {
  const index = [];
  for (const file of sources()) {
    const source = readFileSync(file, "utf8");
    const literals = new Set();
    const prefixes = new Set();
    for (const m of source.matchAll(/(["'])([A-Za-z][\w-]*(?:\.[\w-]+)*)\1/g)) literals.add(m[2]);
    // Only a dotted prefix is a key: `roleName.${r}`, not an SVG path `M${x}`.
    for (const m of source.matchAll(/`([A-Za-z][\w-]*(?:\.[\w-]+)*\.)\$\{/g)) prefixes.add(m[1]);
    index.push({ literals, prefixes });
  }
  return index;
}

/**
 * Whether app code can reach catalog key `key`. Over-approximates on purpose:
 * a key counts as reached when one file holds a literal equal to the key or
 * to an ancestor (t.raw subtrees), or a namespace literal and a key literal
 * that join to it, or a template prefix (`roleName.${r}`) under either. So
 * "dead" is a claim this check only makes when no file could plausibly read
 * the key.
 */
function isReferenced(key, index) {
  // Array items are read with their array (`t.raw("recap")`), so drop index
  // segments first.
  const parts = key.split(".").filter((seg) => !/^\d+$/.test(seg));
  // The key itself or its parent: `t.raw("perms")` reads an array,
  // `t.raw("roles")` a small subtree. A bare namespace ("mobile") is not a
  // read of everything under it.
  const near = (segs) => segs.map((_, i) => segs.slice(0, i + 1).join(".")).filter((_, i) => i >= segs.length - 2);
  const ancestors = near(parts).filter((a) => a.includes("."));
  for (const { literals, prefixes } of index) {
    if (ancestors.some((a) => literals.has(a))) return true;
    for (let i = 1; i < parts.length; i++) {
      const ns = parts.slice(0, i).join(".");
      if (!literals.has(ns)) continue;
      const rest = parts.slice(i);
      if (near(rest).some((r) => literals.has(r))) return true;
      const tail = rest.join(".");
      for (const p of prefixes) if (tail.startsWith(p)) return true;
    }
    for (const p of prefixes) if (key.startsWith(p)) return true;
  }
  return false;
}

if (existsSync(CATALOG)) {
  const en = JSON.parse(readFileSync(CATALOG, "utf8"));
  const index = referenceIndex();
  const visit = (node, path) => {
    if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) visit(v, path ? `${path}.${k}` : k);
      return;
    }
    const text = String(node);
    if (!DEMO_NAME_RE.test(text) || DEMO_NAME_ALLOWED.test(text.trim())) return;
    // An input's example value ("Jordan Rivera" in a name field) is not a
    // claim about who is using the app.
    if (/Placeholder$/.test(path)) return;
    const live = isReferenced(path, index);
    ratchetFindings.push({
      file: "../web/messages/en.json",
      line: 0,
      kind: live ? "catalog:demo-name" : "catalog:dead-demo-key",
      text: `${path} = ${text.replace(/\s+/g, " ")}`,
    });
  };
  visit(en.mobile ?? {}, "mobile");
}

const BASELINE = join(ROOT, "scripts", "audit-hardcoded-copy.baseline.json");
const ratchetId = (f) => `${f.file} | ${f.kind} | ${f.text}`;

if (process.argv.includes("--update-baseline")) {
  const ids = [...new Set(ratchetFindings.map(ratchetId))].sort();
  writeFileSync(BASELINE, `${JSON.stringify({
    $comment: "Findings of the ratcheted audit:copy rules (RT-63, RT-64) that predate them. Fix entries, then run `node scripts/audit-hardcoded-copy.mjs --update-baseline`. Never add to this list by hand.",
    findings: ids,
  }, null, 2)}\n`);
  console.log(`wrote ${ids.length} baseline entr${ids.length === 1 ? "y" : "ies"} to ${relative(ROOT, BASELINE)}`);
  process.exit(findings.length ? 1 : 0);
}

const baseline = new Set(existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, "utf8")).findings : []);
const seen = new Set(ratchetFindings.map(ratchetId));
const fresh = ratchetFindings.filter((f) => !baseline.has(ratchetId(f)));
const stale = [...baseline].filter((id) => !seen.has(id));

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ findings, ratchet: { fresh, stale, baselined: baseline.size } }, null, 2));
} else {
  if (findings.length) {
    console.error(`✗ ${findings.length} hardcoded user-visible string(s) in apps/mobile:\n`);
    for (const f of findings) {
      console.error(`  ${f.file}:${f.line}  [${f.kind}]  ${JSON.stringify(f.text)}`);
    }
    console.error("\nMove each to a message key in apps/web/messages/*.json and render it with useTranslations().");
  }
  if (fresh.length) {
    console.error(`✗ ${fresh.length} new finding(s) from the ratcheted rules (object fields, prop expressions, demo names):\n`);
    for (const f of fresh) {
      console.error(`  ${f.file}:${f.line}  [${f.kind}]  ${JSON.stringify(f.text)}`);
    }
    console.error("\nMove copy to the catalog; replace demo names with the real person's name or remove the dead key.");
  }
  if (stale.length) {
    console.error(`✗ ${stale.length} baseline entr${stale.length === 1 ? "y is" : "ies are"} fixed; shrink the baseline with --update-baseline:\n`);
    for (const id of stale) console.error(`  ${id}`);
  }
  if (!findings.length && !fresh.length && !stale.length) {
    console.log(`✓ no hardcoded user-visible copy in apps/mobile (${baseline.size} older finding(s) baselined for RT-63/RT-64)`);
  }
}

process.exit(findings.length || fresh.length || stale.length ? 1 : 0);
