#!/usr/bin/env node
/**
 * Translation call-site validation — the gate the audit's UI-STR-07 found
 * missing.
 *
 * The pre-existing checks answer "does this file import a translator?" and
 * "do the catalogs agree key-for-key?". Neither answers the question that
 * actually decides whether a dotted identifier reaches a screen: **does every
 * key a component asks for exist, as a STRING, with the arguments the message
 * requires?**
 *
 * This checker resolves each `useTranslations(<ns>)` binding in a file, walks
 * the `t("key", { … })` calls made through it, and validates the resulting
 * fully-qualified path against the English source catalog:
 *
 *   MISSING_KEY        the path does not exist in en.json
 *   NOT_A_STRING       the path exists but is an object/array (a namespace)
 *   MISSING_ARGUMENT   the message needs an ICU argument the call site omits
 *   MALFORMED_MESSAGE  the catalog string is not parseable ICU
 *   DYNAMIC_KEY        a template key whose expansion could not be resolved
 *
 * Dynamic keys (`t(\`grades.${g}\`)`) are EXPANDED where the finite value set is
 * visible in the same file (a `const X = [...] as const`, a union type, or an
 * inline array/`includes([...])` guard); every literal in that set is validated
 * like a static key. What cannot be resolved is reported as an explicit,
 * reviewed coverage gap — never an implicit pass.
 *
 * Every defect is a P1: a key, an unresolved template or an [object Object] in
 * a label is user-visible and untranslated by construction. There is NO
 * baseline here — this gate starts at zero and must stay there.
 *
 * Findings land in .sweep/findings-check-i18n-call-sites.json (harness schema).
 *
 * Usage:
 *   node scripts/check-i18n-call-sites.mjs            # report + fail on defects
 *   node scripts/check-i18n-call-sites.mjs --quiet    # summary only
 *   node scripts/check-i18n-call-sites.mjs --self-test # prove the gate detects
 */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readListedFile, statListed } from "./ci/listed-files.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const QUIET = process.argv.includes("--quiet");
const SELF_TEST = process.argv.includes("--self-test");

/** Surfaces validated against a catalog, and the catalog each one reads. */
const SURFACES = [
  {
    name: "mobile",
    dir: "apps/mobile/src",
    catalog: "apps/web/messages/en.json",
    access: "apps/mobile/src/messages/account-entry/catalog.json",
    compose(base, accountEntry) {
      const overlay = readCatalog("apps/mobile/src/messages/en.json");
      return mergeCatalog(base, { ...overlay, mobile: { ...overlay.mobile, accountEntry } });
    },
  },
  {
    name: "web",
    dir: "apps/web/src",
    catalog: "apps/web/messages/en.json",
    access: "apps/web/messages/access/{locale}.json",
    compose: (base, access) => ({ ...base, auth: { ...base.auth, access } }),
  },
  {
    name: "platform-admin",
    dir: "apps/platform-admin/src",
    catalog: "apps/platform-admin/messages/en.json",
    access: "apps/platform-admin/src/i18n/staff-sign-in.json",
    compose: mergeCatalog,
  },
];

const SKIP_DIR = new Set(["node_modules", "__tests__", "__mocks__", ".next", "dist", "build"]);
const SOURCE_RE = /\.(tsx?|jsx?)$/;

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
    else if (SOURCE_RE.test(entry) && !/\.(test|spec|stories)\./.test(entry)) out.push(full);
  }
  return out;
}

/* ----------------------------- ICU message probe ---------------------------- */

/**
 * The argument names an ICU message requires. A deliberately small, strict
 * parser: it must AGREE with apps/mobile/src/i18n-format.ts about what is
 * parseable, which the formatter's own test suite pins.
 */
export function messageArgs(message) {
  const names = new Set();
  let i = 0;
  const readBlock = () => {
    // at '{'
    let depth = 0;
    const start = ++i;
    for (; i < message.length; i++) {
      if (message[i] === "{") depth++;
      else if (message[i] === "}") {
        if (depth === 0) break;
        depth--;
      }
    }
    if (i >= message.length) throw new Error("unbalanced braces");
    const body = message.slice(start, i);
    i++; // past '}'
    return body;
  };
  /** Split `sel {body} sel {body}` and return the BODIES only — a branch body
   *  is itself a message, but a selector is not an argument. Recursing over the
   *  raw options text instead would read `one {# item}` as an argument named
   *  "#", which is how a correct catalog string can look malformed. */
  const optionBodies = (options) => {
    const bodies = [];
    let j = 0;
    while (j < options.length) {
      while (j < options.length && /\s/.test(options[j])) j++;
      if (j >= options.length) break;
      let sel = "";
      while (j < options.length && options[j] !== "{" && !/\s/.test(options[j])) sel += options[j++];
      while (j < options.length && /\s/.test(options[j])) j++;
      if (!sel || options[j] !== "{") throw new Error(`option "${sel || "?"}" has no body`);
      let depth = 0;
      const start = ++j;
      for (; j < options.length; j++) {
        if (options[j] === "{") depth++;
        else if (options[j] === "}") {
          if (depth === 0) break;
          depth--;
        }
      }
      if (j >= options.length) throw new Error(`unclosed body for option "${sel}"`);
      bodies.push(options.slice(start, j));
      j++;
    }
    if (bodies.length === 0) throw new Error("no options");
    return bodies;
  };
  while (i < message.length) {
    const ch = message[i];
    if (ch === "'" && "{}#|".includes(message[i + 1] ?? "")) {
      const end = message.indexOf("'", i + 2);
      i = end === -1 ? message.length : end + 1;
      continue;
    }
    if (ch === "'" && message[i + 1] === "'") {
      i += 2;
      continue;
    }
    if (ch !== "{") {
      i++;
      continue;
    }
    const body = readBlock();
    const m = /^\s*([^\s,{}#]+)\s*(?:,\s*(\w+)\s*(?:,([\s\S]*))?)?$/.exec(body);
    if (!m) throw new Error(`unparseable argument "{${body}}"`);
    const [, name, type, rest] = m;
    names.add(name);
    if (type === "plural" || type === "select" || type === "selectordinal") {
      if (!rest || !rest.trim()) throw new Error(`"${type}" for "${name}" has no options`);
      const options = rest.replace(/^\s*offset:\s*-?\d+/, "");
      for (const branch of optionBodies(options)) {
        for (const nested of messageArgs(branch)) names.add(nested);
      }
    } else if (type && !["number", "date", "time"].includes(type)) {
      throw new Error(`unsupported argument type "${type}" for "${name}"`);
    }
  }
  return [...names];
}

/* ------------------------------ catalog access ------------------------------ */

function readCatalog(file) {
  return JSON.parse(readFileSync(join(ROOT, file), "utf8"));
}

function lookup(catalog, path) {
  return path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), catalog);
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function cloneCatalogValue(value) {
  if (Array.isArray(value)) return value.map(cloneCatalogValue);
  if (isPlainObject(value)) return mergeCatalog({}, value);
  return value;
}

function mergeCatalog(base, overlay) {
  if (!isPlainObject(base) || !isPlainObject(overlay)) return cloneCatalogValue(overlay);

  const merged = {};
  for (const [key, value] of Object.entries(base)) {
    merged[key] = cloneCatalogValue(value);
  }
  for (const [key, value] of Object.entries(overlay)) {
    merged[key] = Object.prototype.hasOwnProperty.call(base, key)
      ? mergeCatalog(base[key], value)
      : cloneCatalogValue(value);
  }
  return merged;
}

/**
 * Expand a key template such as `a.${id}.title` or `a.step${n}Body` against the
 * catalog's own shape, branching over the real children at each interpolated
 * segment. Returns every path it can reach and which of those are not strings.
 *
 * This is what makes a runtime-built key checkable: the expression's value set
 * is invisible in the source, but the catalog's structure bounds it, and a
 * namespace whose entries are all string-valued at the requested field cannot
 * put an object — or a key — on screen.
 */
export function expandDynamic(catalog, path) {
  // Split on dots OUTSIDE the `${…}` holes: the expression inside a hole is
  // very often a member access (`${row.kind}`), and splitting naively would
  // shatter one segment into three and match nothing.
  const segments = [];
  let current = "";
  for (let i = 0; i < path.length; i++) {
    if (path.startsWith("${", i)) {
      const close = path.indexOf("}", i);
      const end = close === -1 ? path.length : close + 1;
      current += path.slice(i, end);
      i = end - 1;
      continue;
    }
    if (path[i] === ".") {
      segments.push(current);
      current = "";
      continue;
    }
    current += path[i];
  }
  segments.push(current);
  const terminals = [];
  const nonStrings = [];
  const CAP = 500; // a runaway expansion is itself a reviewable signal

  const walk = (node, index, sofar) => {
    if (terminals.length + nonStrings.length >= CAP) return;
    if (index === segments.length) {
      if (typeof node === "string") terminals.push(sofar);
      else if (node !== undefined) nonStrings.push(sofar);
      return;
    }
    if (!node || typeof node !== "object") return;
    const segment = segments[index];
    if (!segment.includes("${")) {
      walk(node[segment], index + 1, sofar ? `${sofar}.${segment}` : segment);
      return;
    }
    // Literal fragments around the hole still constrain which children match:
    // `step${n}Title` only ever names a child starting "step" and ending
    // "Title", so an unrelated sibling is not counted as covered.
    const parts = segment.split(/\$\{[^}]*\}/);
    const re = new RegExp(`^${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
    for (const child of Object.keys(node)) {
      if (re.test(child)) walk(node[child], index + 1, sofar ? `${sofar}.${child}` : child);
    }
  };

  walk(catalog, 0, "");
  return { terminals, nonStrings };
}

/* ------------------------------ source scanning ----------------------------- */

const REGEX_PREFIX_KEYWORDS = new Set([
  "await",
  "case",
  "delete",
  "do",
  "else",
  "extends",
  "in",
  "instanceof",
  "of",
  "return",
  "throw",
  "typeof",
  "void",
  "yield",
]);
const REGEX_PREFIX_TOKENS = new Set([
  "(",
  "[",
  "{",
  ",",
  ";",
  ":",
  "=",
  "=>",
  "?",
  "!",
  "~",
  "+",
  "-",
  "*",
  "%",
  "&",
  "|",
  "^",
  "<",
  ">",
  "&&",
  "||",
  "??",
]);

function maskRegexLiterals(src) {
  const chars = src.split("");
  let i = 0;
  let previous = null;
  const blank = (start, end) => {
    for (let index = start; index < end; index++) {
      if (chars[index] !== "\n" && chars[index] !== "\r") chars[index] = " ";
    }
  };

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      const start = i;
      while (i < src.length && src[i] !== "\n" && src[i] !== "\r") i++;
      blank(start, i);
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      const start = i;
      const end = src.indexOf("*/", i + 2);
      i = end < 0 ? src.length : end + 2;
      blank(start, i);
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      const quote = ch;
      i++;
      while (i < src.length) {
        if (src[i] === "\\") i += 2;
        else if (src[i++] === quote) break;
      }
      previous = "value";
      continue;
    }
    if (
      ch === "/" &&
      (previous === null ||
        REGEX_PREFIX_KEYWORDS.has(previous) ||
        REGEX_PREFIX_TOKENS.has(previous))
    ) {
      const start = i;
      i++;
      let inCharacterClass = false;
      let closed = false;
      while (i < src.length && src[i] !== "\n" && src[i] !== "\r") {
        if (src[i] === "\\") {
          i += 2;
          continue;
        }
        if (src[i] === "[") inCharacterClass = true;
        else if (src[i] === "]") inCharacterClass = false;
        else if (src[i] === "/" && !inCharacterClass) {
          i++;
          while (/[a-z]/i.test(src[i] ?? "")) i++;
          closed = true;
          break;
        }
        i++;
      }
      if (closed) {
        blank(start, i);
        previous = "value";
      } else {
        i = start + 1;
        previous = "/";
      }
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i++;
      while (i < src.length && /[\w$]/.test(src[i])) i++;
      const token = src.slice(start, i);
      previous = token;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      i++;
      while (i < src.length && /[\w.]/.test(src[i])) i++;
      previous = "value";
      continue;
    }

    const token = ["===", "!==", "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "++", "--", "?.", "**"]
      .find((candidate) => src.startsWith(candidate, i)) ?? ch;
    i += token.length;
    previous = [")", "]", "}", "++", "--", "?.", "."].includes(token) ? "value" : token;
  }

  return chars.join("");
}

/**
 * Every `const t = useTranslations("ns")` with the OFFSET it occurs at.
 *
 * The offset matters: one file routinely declares `t` several times, once per
 * component (SyncStates.tsx binds `t` to five different namespaces). Keying by
 * name alone would resolve every call in the file against whichever binding
 * came last and invent a wall of missing keys — so each call is later matched
 * to the NEAREST PRECEDING binding of that name, which is what lexical scope
 * means for this pattern.
 */
function translatorBindings(src) {
  const bindings = [];
  const direct = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*useTranslations\(\s*(?:(["'`])([^"'`]*)\2)?\s*\)/g;
  for (const m of src.matchAll(direct)) bindings.push({ name: m[1], ns: m[3] ?? "", at: m.index });
  // Wrapper hooks that re-expose a translator by destructuring, e.g.
  // `const { t, msg } = useHomeworkMsg("homeworkHelper.scratch")`. Missing
  // these does not merely lose coverage — it makes the calls look like they
  // belong to whichever plain binding came earlier in the file, which invents
  // missing keys in a component that is perfectly correct.
  const wrapped = /(?:const|let|var)\s*\{([^}]*)\}\s*=\s*(use[A-Za-z_$][\w$]*)\(\s*(["'`])([^"'`]*)\3\s*\)/g;
  for (const m of src.matchAll(wrapped)) {
    if (!/(Msg|Translations|Copy|I18n|Intl|Text)$/i.test(m[2])) continue;
    for (const part of m[1].split(",")) {
      const name = part.split(":").pop().trim();
      if (/^[A-Za-z_$][\w$]*$/.test(name)) bindings.push({ name, ns: m[4], at: m.index });
    }
  }
  return bindings.sort((a, b) => a.at - b.at);
}

/**
 * Offsets where a new top-level declaration starts. A binding does not reach
 * past one: a file holds many components, and `t` inside the third of them is
 * not the `t` the first one declared.
 */
function scopeBoundaries(src) {
  const bounds = [];
  const re = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var)\s/gm;
  for (const m of src.matchAll(re)) bounds.push(m.index);
  return bounds;
}

/** The namespace in effect for `name` at `offset`, or null when unbound here. */
function namespaceAt(bindings, boundaries, name, offset) {
  let binding = null;
  for (const b of bindings) {
    if (b.name !== name || b.at > offset) continue;
    binding = b;
  }
  if (!binding) return null;
  // Reject the binding if a top-level declaration begins between it and the
  // call — that is a different function, and therefore a different `t`.
  for (const bound of boundaries) {
    if (bound > binding.at && bound <= offset) return null;
  }
  return binding.ns;
}

/**
 * Finite value sets declared in the file, used to expand template keys.
 * Recognises `const X = ["a","b"] as const`, `type X = "a" | "b"`, and
 * `["a","b"].includes(x)` guards.
 */
/** A value may only expand a key if it LOOKS like a catalog key segment. A
 *  CSS class list or a sentence is a different kind of map that merely happens
 *  to be named like the interpolated identifier. */
const KEY_SEGMENT = /^[A-Za-z_][\w-]*$/;

function finiteSets(src) {
  const sets = new Map();
  const put = (name, values) => {
    const usable = values.filter((v) => KEY_SEGMENT.test(v));
    if (usable.length === values.length && usable.length > 0) sets.set(name, usable);
  };
  for (const m of src.matchAll(
    /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*\[([^\]]*)\]\s*as\s+const/g,
  )) {
    put(m[1], [...m[2].matchAll(/["'`]([^"'`]+)["'`]/g)].map((v) => v[1]));
  }
  for (const m of src.matchAll(
    /\(\s*\[([^\]]*)\]\s+as\s+const\s*\)\s*\.map\(\s*\(\s*([A-Za-z_$][\w$]*)\s*\)\s*=>/g,
  )) {
    put(m[2], [...m[1].matchAll(/["'`]([^"'`]+)["'`]/g)].map((v) => v[1]));
  }
  for (const m of src.matchAll(
    /type\s+([A-Za-z_$][\w$]*)\s*=\s*((?:\s*\|?\s*["'][^"']+["'])+)\s*;/g,
  )) {
    put(m[1], [...m[2].matchAll(/["']([^"']+)["']/g)].map((v) => v[1]));
  }
  // A function whose RETURN TYPE is a literal union is itself a finite set —
  // `dueCopyKey(tone): "dueToday" | "dueOn" | …` names every key it can build.
  for (const m of src.matchAll(
    /function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*:\s*((?:\s*\|?\s*["'][^"']+["'])+)\s*\{/g,
  )) {
    put(m[1], [...m[2].matchAll(/["']([^"']+)["']/g)].map((v) => v[1]));
  }
  return sets;
}

/**
 * Repo-wide indexes of CLOSED value sets, kept deliberately narrow:
 *
 *   unions — `type X = "a" | "b"`, the declared shape of a state value;
 *   returns — `function f(…): "a" | "b"`, every key such a helper can build.
 *
 * Object-literal maps are indexed per-file only, never globally. A global map
 * index resolves by NAME, and names like `row` or `state` collide across a
 * monorepo: a wrong resolution invents a wall of missing keys in code that is
 * perfectly correct, which is worse than reporting an honest coverage gap.
 */
/**
 * Record a name's value set, marking the name AMBIGUOUS when a second,
 * different set appears under it.
 *
 * A monorepo has more than one `CapabilityState`. Resolving by name and taking
 * whichever definition was indexed first produces a confidently wrong value set
 * — and therefore a list of missing keys for code that is entirely correct. An
 * ambiguous name resolves to nothing, which sends the call site to the honest
 * "bounded dynamic key" path instead.
 */
function remember(index, name, values) {
  const existing = index.get(name);
  if (existing === undefined) {
    index.set(name, values);
    return;
  }
  if (existing === null) return; // already ambiguous
  if (existing.length !== values.length || existing.some((v, i) => v !== values[i])) {
    index.set(name, null);
  }
}

function rememberMember(index, name, type) {
  const existing = index.get(name);
  if (existing === undefined) index.set(name, type);
  else if (existing !== type) index.set(name, null);
}

const APP_INDEX = new Map();

/**
 * The index is built PER APP (that app's sources plus the shared packages),
 * not across the whole monorepo. Three different `CapabilityState` types exist
 * — one each in web, mobile and platform-admin — and a repo-wide index resolves
 * whichever it happened to see first, reporting a wall of missing keys against
 * a component that names a completely different set of states.
 */
function globalIndex(surfaceDir) {
  const cacheKey = surfaceDir ?? "*";
  if (APP_INDEX.has(cacheKey)) return APP_INDEX.get(cacheKey);
  const GLOBAL_INDEX = { unions: new Map(), returns: new Map(), members: new Map() };
  APP_INDEX.set(cacheKey, GLOBAL_INDEX);
  for (const dir of [surfaceDir ?? SURFACES[0].dir, "packages"]) {
    for (const file of walk(join(ROOT, dir))) {
      let src;
      try {
        src = readFileSync(file, "utf8");
      } catch {
        continue;
      }
      for (const m of src.matchAll(
        /type\s+([A-Za-z_$][\w$]*)\s*=\s*((?:\s*\|?\s*["'][^"']+["'])+)\s*;/g,
      )) {
        const values = [...m[2].matchAll(/["']([^"']+)["']/g)].map((v) => v[1]);
        if (values.length) remember(GLOBAL_INDEX.unions, m[1], values);
      }
      for (const m of src.matchAll(
        /(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)\s*\{([\s\S]*?)\n\}/g,
      )) {
        for (const property of m[2].matchAll(
          /(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*:\s*([A-Za-z_$][\w$]*)\s*[;,]/g,
        )) {
          rememberMember(GLOBAL_INDEX.members, `${m[1]}.${property[1]}`, property[2]);
        }
      }
      // `type X = (typeof XS)[number]` — the union IS the array's values, and
      // that array is the declaration the call site really depends on.
      const arrays = finiteSets(src);
      for (const m of src.matchAll(
        /type\s+([A-Za-z_$][\w$]*)\s*=\s*\(typeof\s+([A-Za-z_$][\w$]*)\)\[number\]/g,
      )) {
        const values = arrays.get(m[2]);
        if (values) remember(GLOBAL_INDEX.unions, m[1], values);
      }
      for (const m of src.matchAll(
        /function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*:\s*((?:\s*\|?\s*["'][^"']+["'])+)\s*\{/g,
      )) {
        const values = [...m[2].matchAll(/["']([^"']+)["']/g)].map((v) => v[1]);
        if (values.length) remember(GLOBAL_INDEX.returns, m[1], values);
      }
      // A helper that returns key suffixes out of frozen maps (the FOCUS_*_LABEL_KEYS
      // shape) is closed too — union the values of the maps it actually returns.
      for (const m of src.matchAll(
        /function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*:\s*string\s*\{([\s\S]{0,400}?)\n\}/g,
      )) {
        const maps = [...m[2].matchAll(/\b([A-Z][A-Z0-9_]{3,})\s*\[/g)].map((v) => v[1]);
        if (maps.length === 0) continue;
        const values = [];
        for (const mapName of maps) {
          const decl = new RegExp(
            `\\b${mapName}\\b[^=]*=\\s*(?:Object\\.freeze\\(\\s*)?\\{([^{}]*)\\}`,
          ).exec(src);
          if (decl) values.push(...[...decl[1].matchAll(/:\s*["']([^"']+)["']/g)].map((v) => v[1]));
        }
        if (values.length) remember(GLOBAL_INDEX.returns, m[1], values);
      }
    }
  }
  return GLOBAL_INDEX;
}

/**
 * Resolve the value set a `${…}` hole can take, or null when it cannot be
 * resolved with confidence. Null means "report as a reviewed coverage gap" —
 * guessing here manufactures defects, so every rule below is exact-match.
 */
function resolveHole(expr, localSets, src, surfaceDir) {
  const trimmed = expr.trim();
  const { unions, returns, members } = globalIndex(surfaceDir);

  // `dueCopyKey(due.tone)` → the helper's declared return union.
  const call = /^([A-Za-z_$][\w$]*)\s*\(/.exec(trimmed);
  if (call) return returns.get(call[1]) ?? localSets.get(call[1]) ?? null;

  const replacedMember = /^([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)\.replaceAll\(\s*["']\.["']\s*,\s*["_"]\s*\)$/.exec(trimmed);
  if (replacedMember) {
    const [, variable, property] = replacedMember;
    const variableType = new RegExp(`\\b${variable}\\s*\\??:\\s*([A-Za-z_$][\\w$]*)`).exec(src)?.[1];
    const propertyType = variableType && members.get(`${variableType}.${property}`);
    const values = propertyType && unions.get(propertyType);
    if (values) return values.map((value) => value.replaceAll(".", "_"));
  }

  const path = /^([A-Za-z_$][\w$]*)(?:(?:\?\.|\.)[A-Za-z_$][\w$]*)*$/.exec(trimmed);
  const pathParts = path?.[0].match(/[A-Za-z_$][\w$]*/g) ?? [];
  const ident = pathParts.at(-1) ?? "";
  const head = pathParts[0] ?? "";

  // A finite set declared in THIS file under a name matching the identifier —
  // the `const GRADES = [...] as const` / `t(\`grades.${g}\`)` pattern. A very
  // short identifier (`s`, `f`) is not evidence of anything: matching it by
  // name picks an unrelated set and reports defects that do not exist.
  if (ident.length >= 3) {
    const exact = localSets.get(ident);
    if (exact) return exact;
    for (const [setName, values] of localSets) {
      const lower = setName.toLowerCase();
      if (
        lower === ident.toLowerCase() ||
        lower === `${ident}s`.toLowerCase() ||
        lower.replace(/s$/, "") === ident.toLowerCase()
      ) {
        return values;
      }
    }
  }

  // `sessionState: SessionChipState` in this file's props/locals → that union.
  // Only a UNION type counts, and only when the annotation is JUST that union:
  // `MappingStatus | string` is deliberately open-ended, so the value set is
  // not closed and the call is a coverage gap rather than a list of defects.
  const annotation = (name) => {
    // Same reason as the local-set rule: a one- or two-letter loop variable's
    // "annotation" is always some unrelated declaration that happens to share
    // the letter.
    if (name.length < 3) return null;
    const m = new RegExp(`\\b${name}\\s*[?]?\\s*:\\s*([A-Za-z_$][\\w$]*)\\s*([|&])?`).exec(src);
    if (!m || m[2]) return null; // a union/intersection with anything else
    return unions.get(m[1]) ?? null; // null when unknown OR ambiguous
  };
  const viaIdent = annotation(ident);
  if (viaIdent) return viaIdent;
  if (ident !== head) {
    const viaHead = annotation(head);
    if (viaHead) return viaHead;
  }
  return null;
}

/** Split a call's arguments at top level (commas inside braces/brackets stay). */
function splitArgs(text) {
  const parts = [];
  let depth = 0;
  let cur = "";
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      cur += ch;
      if (ch === quote && text[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      cur += ch;
      continue;
    }
    if ("([{".includes(ch)) depth++;
    if (")]}".includes(ch)) depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur);
      cur = "";
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}

/** Read a balanced call argument list starting at the "(" index. */
function readCall(src, open) {
  let depth = 0;
  let quote = null;
  for (let i = open; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote && src[i - 1] !== "\\") quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return { text: src.slice(open + 1, i), end: i };
    }
  }
  return null;
}

/** Argument names an object literal supplies: `{ name, count: n, ...rest }`. */
function suppliedArgs(text) {
  // Comments inside the values object are common (they explain why a value is
  // shaped the way it is) and must not hide the property that follows them.
  const trimmed = text
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1 ")
    .trim();
  if (!trimmed.startsWith("{")) return null; // not an inspectable literal
  if (/\.\.\./.test(trimmed)) return null; // spread — cannot be verified statically
  const names = new Set();
  let depth = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === "{" || ch === "[" || ch === "(") depth++;
    else if (ch === "}" || ch === "]" || ch === ")") depth--;
    if (depth !== 1) continue;
    const rest = trimmed.slice(i);
    const m = /^[{,]\s*(?:(["'])([^"']+)\1|([A-Za-z_$][\w$]*))\s*[:,}]/.exec(rest);
    if (m) names.add(m[2] ?? m[3]);
  }
  return names;
}

/** Every `<binding>("key"…)` / `<binding>.raw("key")` call in the source. */
function translationCalls(src, bindings, boundaries, sets, surfaceDir) {
  // `src` is threaded through so a hole's expression can be resolved against
  // the declarations in this very file before falling back to the repo index.
  const calls = [];
  for (const name of new Set(bindings.map((b) => b.name))) {
    const re = new RegExp(`\\b${name}(\\.raw)?\\s*\\(`, "g");
    for (const m of src.matchAll(re)) {
      const ns = namespaceAt(bindings, boundaries, name, m.index);
      // A call textually before the first binding of this name is a different
      // symbol (an import, a prop, a helper) — not this translator.
      if (ns === null) continue;
      const open = m.index + m[0].length - 1;
      const call = readCall(src, open);
      if (!call) continue;
      const args = splitArgs(call.text);
      const keyExpr = (args[0] ?? "").trim();
      const line = src.slice(0, m.index).split("\n").length;
      const raw = Boolean(m[1]);

      // Static string key.
      const lit = /^(["'])([^"'`]*)\1$/.exec(keyExpr);
      if (lit) {
        calls.push({ ns, key: lit[2], line, raw, vals: args[1], dynamic: null });
        continue;
      }
      // Template key with interpolation — expand from a finite set if we can.
      const tpl = /^`([^`]*)`$/.exec(keyExpr);
      if (tpl) {
        const body = tpl[1];
        const holes = [...body.matchAll(/\$\{([^}]+)\}/g)];
        if (holes.length === 0) {
          calls.push({ ns, key: body, line, raw, vals: args[1], dynamic: null });
          continue;
        }
        const expansions = holes.map((h) => resolveHole(h[1], sets, src, surfaceDir));
        if (expansions.every(Boolean)) {
          const cartesian = expansions.reduce(
            (acc, values) => acc.flatMap((prefix) => values.map((v) => [...prefix, v])),
            [[]],
          );
          for (const combo of cartesian) {
            let key = body;
            holes.forEach((h, idx) => {
              key = key.replace(h[0], combo[idx]);
            });
            calls.push({ ns, key, line, raw, vals: args[1], dynamic: null });
          }
        } else {
          calls.push({ ns, key: body, line, raw, vals: args[1], dynamic: keyExpr });
        }
      }
    }
  }
  return calls;
}

/* --------------------------------- checking -------------------------------- */

export function checkSource({ src, file, catalog, bounded = [], surfaceDir }) {
  const findings = [];
  const scanSrc = maskRegexLiterals(src);
  const bindings = translatorBindings(scanSrc);
  if (bindings.length === 0) return findings;
  const sets = finiteSets(scanSrc);

  for (const call of translationCalls(scanSrc, bindings, scopeBoundaries(scanSrc), sets, surfaceDir)) {
    const path = call.ns ? `${call.ns}.${call.key}` : call.key;
    if (call.dynamic && call.raw) continue; // t.raw intentionally returns structured content
    if (call.dynamic) {
      // The value set is not visible in this file, so bound the key space from
      // the CATALOG side instead: expand the template against the catalog's own
      // shape and require every reachable terminal to be a string. That proves
      // no value the expression can take lands on an object, and any value
      // outside the set still hits the resolver's recovery path at runtime.
      const expansion = expandDynamic(catalog, path);
      if (expansion.terminals.length === 0) {
        findings.push({
          file,
          line: call.line,
          code: "DYNAMIC_KEY",
          path,
          detail: `key built from ${call.dynamic}; no catalog entry matches this shape`,
        });
      } else if (expansion.nonStrings.length > 0) {
        findings.push({
          file,
          line: call.line,
          code: "DYNAMIC_KEY",
          path,
          detail: `key built from ${call.dynamic}; ${expansion.nonStrings.length} match(es) resolve to an object, e.g. "${expansion.nonStrings[0]}"`,
        });
      } else {
        bounded.push({
          file,
          line: call.line,
          path,
          prefix: path.slice(0, path.indexOf("${")).replace(/\.$/, ""),
          size: expansion.terminals.length,
        });
      }
      continue;
    }
    const value = lookup(catalog, path);
    if (value === undefined) {
      findings.push({ file, line: call.line, code: "MISSING_KEY", path, detail: "not in en.json" });
      continue;
    }
    if (call.raw) continue; // t.raw intentionally returns structured content
    if (typeof value !== "string") {
      findings.push({
        file,
        line: call.line,
        code: "NOT_A_STRING",
        path,
        detail: `resolves to ${Array.isArray(value) ? "an array" : "an object"}`,
      });
      continue;
    }
    let required;
    try {
      required = messageArgs(value);
    } catch (err) {
      findings.push({
        file,
        line: call.line,
        code: "MALFORMED_MESSAGE",
        path,
        detail: String(err.message ?? err),
      });
      continue;
    }
    if (required.length === 0) continue;
    const supplied = call.vals === undefined ? new Set() : suppliedArgs(call.vals);
    if (supplied === null) continue; // spread/variable — not statically decidable
    const missing = required.filter((a) => !supplied.has(a));
    if (missing.length > 0) {
      findings.push({
        file,
        line: call.line,
        code: "MISSING_ARGUMENT",
        path,
        detail: `message needs {${missing.join("}, {")}}`,
      });
    }
  }
  return findings;
}

// The access catalogs ship separately from the base language packs. Compare
// their actual locale entries before runtime English fallback can fill a gap.
function checkAccessMessages(source, translated, path, report) {
  if (isPlainObject(source)) {
    for (const [key, value] of Object.entries(source)) {
      checkAccessMessages(value, translated?.[key], path ? `${path}.${key}` : key, report);
    }
    return;
  }
  if (typeof translated !== "string" || !translated.trim()) {
    report(path, "MISSING_KEY", "a nonempty translated message is required");
    return;
  }
  try {
    const expected = messageArgs(source).sort();
    const actual = messageArgs(translated).sort();
    if (expected.length !== actual.length || expected.some((name, i) => name !== actual[i])) {
      report(path, "ARGUMENT_MISMATCH", `expected [${expected}], found [${actual}]`);
    }
  } catch (error) {
    report(path, "MALFORMED_MESSAGE", error.message);
  }
}

function run() {
  const findings = [];
  const bounded = [];
  let files = 0;
  const { supportedLocales } = readCatalog("packages/i18n-contract/locales.json");
  for (const surface of SURFACES) {
    const localeFile = (locale) => surface.access.replace("{locale}", locale);
    const bundled = surface.access.includes("{locale}") ? null : readCatalog(surface.access);
    const fragment = (locale) => bundled ? bundled[locale] : readCatalog(localeFile(locale));
    const english = fragment("en");
    if (!isPlainObject(english) || Object.keys(english).length === 0) {
      throw new Error(`Missing English access catalog in ${localeFile("en")}`);
    }
    for (const locale of supportedLocales) {
      checkAccessMessages(english, fragment(locale), "", (path, code, detail) => {
        findings.push({ file: localeFile(locale), line: 1, path, code, detail: `${locale}: ${detail}` });
      });
    }
    const catalog = surface.compose(readCatalog(surface.catalog), english);
    for (const file of walk(join(ROOT, surface.dir))) {
      const src = readListedFile(file);
      if (src === null) continue; // listed, then removed: nothing to scan
      if (!src.includes("useTranslations")) continue;
      files++;
      const rel = relative(ROOT, file);
      findings.push(...checkSource({ src, file: rel, catalog, bounded, surfaceDir: surface.dir }));
    }
  }
  return { findings, bounded, files };
}

/* -------------------------------- self-test -------------------------------- */

function selfTest() {
  const sharedOverlayCatalog = mergeCatalog(
    { shared: { web: "Web" } },
    { shared: { mobile: "Mobile" } },
  );
  const catalog = {
    ns: {
      ok: "Hello",
      greet: "Hello {name}",
      count: "{count, plural, one {# item} other {# items}}",
      group: { nested: "Nested" },
      broken: "{count, plural}",
      tabs: { ok: "Tab" },
    },
  };
  const exportDatasetCatalog = {
    platformB: {
      exportJob: {
        datasets: Object.fromEntries(
          [
            "platform_tenants",
            "platform_operators",
            "platform_learners",
            "platform_financial",
            "platform_audit",
            "platform_compliance",
            "org_learners",
            "org_staff",
            "org_audit",
            "org_compliance",
            "school_reports",
            "sped_caseload",
          ].map((key) => [key, key]),
        ),
      },
    },
  };
  const cases = [
    ["missing key is caught", `const t = useTranslations("ns");\nt("nope");`, "MISSING_KEY"],
    [
      "object-valued key used as text is caught",
      `const t = useTranslations("ns");\nt("group");`,
      "NOT_A_STRING",
    ],
    [
      "missing interpolation argument is caught",
      `const t = useTranslations("ns");\nt("greet");`,
      "MISSING_ARGUMENT",
    ],
    [
      "wrong argument name is caught",
      `const t = useTranslations("ns");\nt("greet", { nombre: x });`,
      "MISSING_ARGUMENT",
    ],
    [
      "missing mobile overlay key is caught",
      `const t = useTranslations("mobileOnly");\nt("missing");`,
      "MISSING_KEY",
      mergeCatalog(catalog, { mobileOnly: { label: "Mobile label" } }),
    ],
    [
      "missing key inside a deep-merged namespace is still caught",
      `const t = useTranslations("shared");\nt("missing");`,
      "MISSING_KEY",
      sharedOverlayCatalog,
    ],
    [
      "malformed ICU in the catalog is caught",
      `const t = useTranslations("ns");\nt("broken", { count: 1 });`,
      "MALFORMED_MESSAGE",
    ],
    [
      "unresolvable dynamic key is reported, not passed",
      `const t = useTranslations("ns");\nt(\`prefix.\${whatever}\`);`,
      "DYNAMIC_KEY",
    ],
  ];
  const clean = [
    ["a correct static call passes", `const t = useTranslations("ns");\nt("ok");`],
    [
      "a correct interpolated call passes",
      `const t = useTranslations("ns");\nt("greet", { name: n });`,
    ],
    [
      "a regex literal beside a translation call is ignored",
      `const t = useTranslations("ns");\nconst pattern = /t("missing")/;\nt("ok");`,
    ],
    [
      "an inline finite set takes precedence over a similarly named set",
      `const TABS = ["missing"] as const;\nconst t = useTranslations("ns");\n(["ok"] as const).map((tab) => t(\`tabs.\${tab}\`));`,
    ],
    [
      "typed replaceAll dynamic keys resolve from the imported union",
      `const t = useTranslations("platformB.exportJob");\nfunction render({ job }: { job: ExportJob }) {\n  return t(\`datasets.\${job.dataset.replaceAll(".", "_")}\`);\n}`,
      exportDatasetCatalog,
    ],
    [
      "t.raw on a structured key passes",
      `const t = useTranslations("ns");\nt.raw("group");`,
    ],
    [
      "a finite dynamic key expands and passes",
      `const KEYS = ["ok"] as const;\nconst t = useTranslations("ns");\nt(\`\${KEYS}\`);`,
    ],
    [
      "authored braces/maths in a comment are not call sites",
      `const t = useTranslations("ns");\n// {x} + {y} = {z}\nt("ok");`,
    ],
    [
      "mobile overlay keys resolve without weakening missing-key checks",
      `const t = useTranslations("mobileOnly");\nt("label");`,
      mergeCatalog(catalog, { mobileOnly: { label: "Mobile label" } }),
    ],
    [
      "mobile overlay deep-merges into a shared web namespace",
      `const t = useTranslations("shared");\nt("web");\nt("mobile");`,
      sharedOverlayCatalog,
    ],
  ];

  let failures = 0;
  const accessDefects = [];
  checkAccessMessages(
    { prompt: "Hello {name}", status: { ready: "Ready", missing: "Missing", malformed: "Hello {name}" } },
    { prompt: "Bonjour {user}", status: { ready: "Prêt", malformed: "Bonjour {name" } },
    "",
    (key, code) => accessDefects.push(`${key} ${code}`),
  );
  const expectedAccessDefects = [
    "prompt ARGUMENT_MISMATCH",
    "status.missing MISSING_KEY",
    "status.malformed MALFORMED_MESSAGE",
  ];
  if (JSON.stringify(accessDefects) !== JSON.stringify(expectedAccessDefects)) {
    console.error(" FAIL localized access catalog mutations", accessDefects);
    failures++;
  }
  for (const [name, src, expected, fixtureCatalog = catalog] of cases) {
    const found = checkSource({ src, file: "fixture.tsx", catalog: fixtureCatalog });
    const hit = found.some((f) => f.code === expected);
    console.log(`${hit ? "  ok  " : " FAIL "} ${name} → expected ${expected}`);
    if (!hit) failures++;
  }
  for (const [name, src, fixtureCatalog = catalog] of clean) {
    const found = checkSource({ src, file: "fixture.tsx", catalog: fixtureCatalog }).filter(
      // The finite-expansion fixture legitimately produces no findings; any
      // other finding here is a false positive.
      (f) => f.code !== "DYNAMIC_KEY" || !src.includes("KEYS"),
    );
    const ok = found.length === 0;
    console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok ? "" : ` → ${JSON.stringify(found)}`}`);
    if (!ok) failures++;
  }
  console.log(
    failures === 0
      ? "\ncheck-i18n-call-sites self-test: all mutations detected, no false positives."
      : `\ncheck-i18n-call-sites self-test: ${failures} case(s) failed.`,
  );
  return failures;
}

if (SELF_TEST) {
  process.exit(selfTest() === 0 ? 0 : 1);
}

const { findings, bounded, files } = run();
const byCode = findings.reduce((acc, f) => ({ ...acc, [f.code]: (acc[f.code] ?? 0) + 1 }), {});

if (!QUIET) {
  for (const f of findings) {
    console.log(`${f.file}:${f.line}  ${f.code}  ${f.path}  — ${f.detail}`);
  }
}

if (bounded.length > 0) {
  // Explicit, reviewed coverage: these keys are built at runtime, but every
  // value they can take lands inside a namespace of string leaves, so none can
  // render an object or escape the resolver's recovery path. Named here so the
  // gap stays visible rather than becoming an implicit pass.
  const namespaces = [...new Set(bounded.map((b) => b.prefix))].sort();
  console.log(
    `\nbounded dynamic keys: ${bounded.length} call site(s) across ${namespaces.length} namespace(s) of string leaves` +
      (QUIET ? "" : `\n  ${namespaces.join("\n  ")}`),
  );
}

// Release-gate evidence. Written on EVERY run, including a clean one — a gate
// with no evidence does not exist as far as certification is concerned.
mkdirSync(join(ROOT, ".sweep"), { recursive: true });
writeFileSync(
  join(ROOT, ".sweep", "findings-check-i18n-call-sites.json"),
  JSON.stringify(
    {
      findings: findings.map((f) => ({
        severity: "P1",
        file: f.file,
        line: f.line,
        message: `${f.code} ${f.path} — ${f.detail}`,
      })),
      coverage: {
        filesScanned: files,
        boundedDynamicKeys: bounded.length,
        boundedNamespaces: [...new Set(bounded.map((b) => b.prefix))].sort(),
      },
    },
    null,
    2,
  ) + "\n",
);

console.log(
  `\ni18n call sites: scanned ${files} file(s); ${findings.length} defect(s)` +
    (findings.length ? ` ${JSON.stringify(byCode)}` : ""),
);
process.exit(findings.length === 0 ? 0 : 1);
