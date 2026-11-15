/**
 * next-route-handlers.mjs — one reading of the HTTP method handlers a Next.js
 * App Router route file exports, shared by the release-gate auditors
 * (check-rbac-audit, check-audit-trail, check-billing-audit,
 * check-persistence-stubs, check-backend-parity) and the journey inventory
 * (generate-journey-inventory).
 *
 * Every export form the App Router accepts is read:
 *
 *   export async function GET(...) { ... }
 *   export function GET(...) { ... }                 (non-async)
 *   export const GET = async (req) => { ... };       (also let / var, typed)
 *   export const GET = handler;                      (alias of a local)
 *   export { handler as GET, POST };                 (local re-export)
 *   export { GET } from "./other";                   (module re-export)
 *   export { handler as GET } from "./other";
 *   export * from "./other";
 *
 * The auditors used to match only `export (const|async function) METHOD`, so
 * a non-async `export function GET` (and every re-export) was never audited,
 * and `export const GET = handler;` was audited against whatever text
 * followed it instead of the handler's body.
 *
 * Each handler carries the span the auditors inspect:
 *   - `handlerSlice`: the handler's body (a function's `{...}` contents, or a
 *     const initializer's whole expression), resolved through local aliases
 *     and, when `readFile` is given, through module re-exports;
 *   - `registerSlice`: the export statement plus that body;
 *   - `index` / `lineNumber`: where the export appears in THIS file.
 * A handler whose body cannot be found has an empty `handlerSlice` (an auditor
 * then sees no guard in it, which fails closed).
 */
import fs from "node:fs";
import path from "node:path";

export const NEXT_HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

/**
 * The Next.js apps whose route handlers the release-gate auditors scan, and
 * where. apps/web: its BFF under src/app/api. platform-admin, help-center and
 * shop: every route.ts under src/app (their /health probes live outside
 * /api). Each auditor keeps its own exemptions for the other apps, by app:
 * an exemption written for a web route never covers another app's route that
 * shares its path.
 */
export const NEXT_ROUTE_SCAN_ROOTS = [
  { app: "web", root: "apps/web/src/app/api" },
  { app: "platform-admin", root: "apps/platform-admin/src/app" },
  { app: "help-center", root: "apps/help-center/src/app" },
  { app: "shop", root: "apps/shop/src/app" },
];

/** A scanned Next route file, as a "/"-led repo-relative path. */
export const NEXT_ROUTE_FILE_RE =
  /\/apps\/(?:web\/src\/app\/api\/.+|(?:platform-admin|help-center|shop)\/src\/app\/(?:.+\/)?)route\.ts$/;

/**
 * The app a Next route file belongs to and its URL path, or null:
 *   apps/web/src/app/api/foo/[bar]/route.ts -> { app: "web", routePath: "/api/foo/:bar" }
 *   apps/shop/src/app/api/checkout/route.ts -> { app: "shop", routePath: "/api/checkout" }
 *   apps/platform-admin/src/app/health/route.ts -> { app: "platform-admin", routePath: "/health" }
 * Dynamic segments become ":name" ([id], [...path], [[...slug]]); route
 * groups ("(staff)") are not URL segments.
 */
export function nextRouteLocation(relPath) {
  const slashed = String(relPath).replace(/\\/g, "/");
  const led = slashed.startsWith("/") ? slashed : `/${slashed}`;
  if (!NEXT_ROUTE_FILE_RE.test(led)) return null;
  const m = /\/apps\/([^/]+)\/src\/app\/(?:(.+)\/)?route\.ts$/.exec(led);
  const segments = (m[2] ?? "")
    .split("/")
    .filter((seg) => seg && !/^\(.+\)$/.test(seg))
    .map((seg) => seg.replace(/^\[\[?(?:\.\.\.)?([^\]]+)\]\]?$/, ":$1"));
  return { app: m[1], routePath: `/${segments.join("/")}` };
}
const METHOD_ALT = NEXT_HTTP_METHODS.join("|");
const METHOD_RE = new RegExp(`^(?:${METHOD_ALT})$`);
const IDENT = "[A-Za-z_$][\\w$]*";

function lineFromOffset(text, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

/**
 * Index just past the bracket that closes the one at `openIdx`, skipping
 * strings, template literals and comments. -1 when unbalanced.
 */
export function matchBalancedEnd(text, openIdx) {
  const pairs = { "(": ")", "{": "}", "[": "]" };
  const stack = [];
  for (let i = openIdx; i < text.length; i++) {
    const c = text[i];
    const n = text[i + 1];
    if (c === "/" && n === "/") {
      const nl = text.indexOf("\n", i);
      if (nl === -1) return -1;
      i = nl;
      continue;
    }
    if (c === "/" && n === "*") {
      const end = text.indexOf("*/", i + 2);
      if (end === -1) return -1;
      i = end + 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      i = skipString(text, i);
      if (i === -1) return -1;
      continue;
    }
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ")" || c === "}" || c === "]") {
      if (stack.pop() !== c) return -1;
      if (stack.length === 0) return i + 1;
    }
  }
  return -1;
}

/** Index of the closing quote of the string starting at `i`. */
function skipString(text, i) {
  const q = text[i];
  for (let j = i + 1; j < text.length; j++) {
    const c = text[j];
    if (c === "\\") {
      j++;
      continue;
    }
    if (q === "`" && c === "$" && text[j + 1] === "{") {
      const end = matchBalancedEnd(text, j + 1);
      if (end === -1) return -1;
      j = end - 1;
      continue;
    }
    if (c === q) return j;
  }
  return -1;
}

/** Body of `function NAME(...) ...{ body }` whose `function` keyword region starts at `from`. */
function functionBodySpan(text, from) {
  const sigOpen = text.indexOf("(", from);
  if (sigOpen === -1) return null;
  const sigEnd = matchBalancedEnd(text, sigOpen);
  if (sigEnd === -1) return null;
  // Skip an optional return-type annotation up to the body's opening brace.
  // A `{` where a type is expected (after `:`, `|`, `&`, `<`, `,`, `(`, `=>`)
  // opens a type literal and is skipped; any other `{` opens the body.
  let prev = "";
  for (let cursor = sigEnd; cursor < text.length; cursor++) {
    const c = text[cursor];
    if (/\s/.test(c)) continue;
    if (c === "{") {
      const end = matchBalancedEnd(text, cursor);
      if (end === -1) return null;
      const typeExpected = prev === ":" || prev === "|" || prev === "&" || prev === "<" || prev === "," || prev === "(" || prev === "=>";
      if (!typeExpected) return { open: cursor, end };
      cursor = end - 1;
      prev = "}";
      continue;
    }
    if (c === "(" || c === "[") {
      const end = matchBalancedEnd(text, cursor);
      if (end === -1) return null;
      cursor = end - 1;
      prev = c === "(" ? ")" : "]";
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const end = skipString(text, cursor);
      if (end === -1) return null;
      cursor = end;
      prev = "lit";
      continue;
    }
    if (c === ";") return null; // an overload signature has no body
    prev = c === ">" && text[cursor - 1] === "=" ? "=>" : c;
  }
  return null;
}

/** End index (exclusive) of an initializer expression starting at `from`. */
function initializerEnd(text, from) {
  const STATEMENT_START = /^(?:export|import|const|let|var|function|async\s+function|class|type|interface|enum|declare|\/\/|\/\*)\b/;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "{" || c === "[") {
      const end = matchBalancedEnd(text, i);
      if (end === -1) return text.length;
      i = end - 1;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      const end = skipString(text, i);
      if (end === -1) return text.length;
      i = end;
      continue;
    }
    if (c === "/" && text[i + 1] === "/") {
      const nl = text.indexOf("\n", i);
      return nl === -1 ? text.length : nl;
    }
    if (c === ";") return i;
    if (c === "\n") {
      const rest = text.slice(i + 1).replace(/^\s*/, "");
      if (rest === "" || STATEMENT_START.test(rest)) return i;
    }
  }
  return text.length;
}

/** Span of a local (or exported) definition of `name`, or null. */
function localDefinitionSpan(text, name, seen = new Set()) {
  if (seen.has(name)) return null;
  seen.add(name);
  const esc = name.replace(/\$/g, "\\$");
  const fnRe = new RegExp(`(?:^|[^\\w$.])(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?function\\s*\\*?\\s*${esc}\\s*[<(]`, "m");
  const fm = fnRe.exec(text);
  if (fm) {
    const at = fm.index + fm[0].indexOf("function");
    const body = functionBodySpan(text, at);
    if (body) return { start: at, sliceStart: body.open + 1, sliceEnd: body.end - 1, end: body.end };
  }
  const varRe = new RegExp(`(?:^|[^\\w$.])(?:export\\s+)?(?:const|let|var)\\s+${esc}\\s*(?::[^=]+)?=(?!=|>)`, "m");
  const vm = varRe.exec(text);
  if (vm) {
    const eq = vm.index + vm[0].length;
    const end = initializerEnd(text, eq);
    const expr = text.slice(eq, end).trim();
    // `const GET = handler` — follow the alias to the local it names.
    if (new RegExp(`^${IDENT}$`).test(expr)) {
      const inner = localDefinitionSpan(text, expr, seen);
      if (inner) return { ...inner, start: vm.index };
    }
    return { start: vm.index, sliceStart: eq, sliceEnd: end, end };
  }
  return null;
}

/** Where `@/` points for `fromFile`: its nearest ancestor directory named `src`. */
function aliasRoot(fromFile) {
  let dir = path.dirname(fromFile);
  for (;;) {
    if (path.basename(dir) === "src") return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

/** Resolve a relative (or Next `@/`-aliased) module specifier from `fromFile`. */
function resolveModule(fromFile, spec, readFile) {
  if (!fromFile) return null;
  let base;
  if (spec.startsWith(".")) base = path.resolve(path.dirname(fromFile), spec);
  else if (spec.startsWith("@/")) {
    // The Next apps' tsconfig maps `@/*` to `./src/*`.
    const root = aliasRoot(fromFile);
    if (!root) return null;
    base = path.join(root, spec.slice(2));
  } else return null; // package specifiers are not followed (empty body: fails closed)
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.mjs`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
    path.join(base, "index.js"),
  ];
  for (const c of candidates) {
    try {
      const text = readFile(c.replace(/\.js$/, ".ts")) ?? readFile(c);
      if (typeof text === "string") return { file: c, text };
    } catch {
      /* try the next candidate */
    }
  }
  return null;
}

function defaultReadFile(file) {
  try {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
}

/**
 * Every HTTP method handler the route file exports, in source order.
 *
 * @param {string} text  the route file's source
 * @param {{ filePath?: string, readFile?: (file: string) => string | null, depth?: number }} [opts]
 *   `filePath` (absolute) lets module re-exports be followed; `readFile`
 *   defaults to the file system.
 * @returns {Array<{ method: string, form: string, index: number, lineNumber: number,
 *   registerStart: number, registerEnd: number, registerSlice: string, handlerSlice: string,
 *   sourceFile?: string }>}
 */
export function findNextRouteHandlers(text, opts = {}) {
  const readFile = opts.readFile ?? defaultReadFile;
  const depth = opts.depth ?? 0;
  const out = [];
  const add = (h) => out.push({ ...h, lineNumber: lineFromOffset(text, h.index) });

  // export (async) function METHOD
  for (const m of text.matchAll(new RegExp(`\\bexport\\s+(?:async\\s+)?function\\s+(${METHOD_ALT})\\b`, "g"))) {
    const body = functionBodySpan(text, m.index);
    add({
      method: m[1],
      form: /\basync\b/.test(m[0]) ? "async-function" : "function",
      index: m.index,
      registerStart: m.index,
      registerEnd: body ? body.end : m.index + m[0].length,
      registerSlice: text.slice(m.index, body ? body.end : m.index + m[0].length),
      handlerSlice: body ? text.slice(body.open + 1, body.end - 1) : "",
    });
  }

  // export const|let|var METHOD (: Type)? = expr
  for (const m of text.matchAll(new RegExp(`\\bexport\\s+(?:const|let|var)\\s+(${METHOD_ALT})\\b\\s*(?::[^=]+)?=(?!=)`, "g"))) {
    const eq = m.index + m[0].length;
    const end = initializerEnd(text, eq);
    const expr = text.slice(eq, end).trim();
    let handlerSlice = expr;
    if (new RegExp(`^${IDENT}$`).test(expr)) {
      const def = localDefinitionSpan(text, expr);
      handlerSlice = def ? text.slice(def.sliceStart, def.sliceEnd) : "";
    }
    add({
      method: m[1],
      form: "const",
      index: m.index,
      registerStart: m.index,
      registerEnd: end,
      registerSlice: `${text.slice(m.index, end)}\n${handlerSlice === expr ? "" : handlerSlice}`,
      handlerSlice,
    });
  }

  // export { a as GET, POST } [from "./x"]
  for (const m of text.matchAll(/\bexport\s*(type\s*)?\{([^}]*)\}\s*(?:from\s*(["'])([^"']+)\3)?/g)) {
    if (m[1]) continue; // `export type { ... }` carries no runtime handler
    const from = m[4];
    let target = null;
    for (const raw of m[2].split(",")) {
      const spec = raw.trim().replace(/^type\s+/, "");
      if (!spec || /^type\s/.test(raw.trim())) continue;
      const parts = spec.split(/\s+as\s+/);
      const local = parts[0].trim();
      const exported = (parts[1] ?? parts[0]).trim();
      if (!METHOD_RE.test(exported)) continue;
      let handlerSlice = "";
      let sourceFile;
      if (from) {
        if (target === null) target = depth < 4 ? resolveModule(opts.filePath, from, readFile) || false : false;
        if (target) {
          sourceFile = target.file;
          const inner = findNextRouteHandlers(target.text, { filePath: target.file, readFile, depth: depth + 1 });
          const hit = METHOD_RE.test(local) ? inner.find((h) => h.method === local) : null;
          if (hit) handlerSlice = hit.handlerSlice;
          else {
            const def = localDefinitionSpan(target.text, local);
            if (def) handlerSlice = target.text.slice(def.sliceStart, def.sliceEnd);
          }
        }
      } else {
        const def = localDefinitionSpan(text, local);
        if (def) handlerSlice = text.slice(def.sliceStart, def.sliceEnd);
      }
      const end = m.index + m[0].length;
      add({
        method: exported,
        form: from ? "re-export-from" : "re-export",
        index: m.index,
        registerStart: m.index,
        registerEnd: end,
        registerSlice: `${text.slice(m.index, end)}\n${handlerSlice}`,
        handlerSlice,
        ...(sourceFile ? { sourceFile } : {}),
      });
    }
  }

  // export * from "./x" — the methods the target exports.
  for (const m of text.matchAll(/\bexport\s*\*\s*from\s*(["'])([^"']+)\1/g)) {
    const target = depth < 4 ? resolveModule(opts.filePath, m[2], readFile) : null;
    if (!target) continue;
    for (const h of findNextRouteHandlers(target.text, { filePath: target.file, readFile, depth: depth + 1 })) {
      const end = m.index + m[0].length;
      add({
        method: h.method,
        form: "export-star",
        index: m.index,
        registerStart: m.index,
        registerEnd: end,
        registerSlice: `${text.slice(m.index, end)}\n${h.handlerSlice}`,
        handlerSlice: h.handlerSlice,
        sourceFile: h.sourceFile ?? target.file,
      });
    }
  }

  return out.sort((a, b) => a.index - b.index);
}

/** The HTTP methods the route file exports: sorted, de-duplicated. */
export function nextRouteHandlerMethods(text, opts = {}) {
  return [...new Set(findNextRouteHandlers(text, opts).map((h) => h.method))].sort();
}
