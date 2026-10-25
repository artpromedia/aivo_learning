#!/usr/bin/env node
/**
 * BFF call-site extractor + allowlist coverage gate (B01).
 *
 * The generic BFF proxies forward a request only when (svc, method, path)
 * matches an explicit allowlist entry:
 *   web            apps/web/src/lib/services/bff-allowlist.ts
 *                  (callers: apps/web/src and apps/mobile/src → apps/web /api/bff)
 *   platform-admin apps/platform-admin/src/lib/platform-api/bff-allowlist.ts
 *                  (callers: apps/platform-admin/src → its own /api/bff)
 *
 * This script finds every request those frontends send through the proxies and
 * checks each one is covered, so a new frontend call without an allowlist entry
 * fails CI instead of 404ing in production.
 *
 * How sites are found. A "sink" is a `fetch(url, init)` call (also `x.fetch`
 * and `fetchImpl`) or a JSX `href`/`src`. The URL and `init.method` are
 * evaluated statically: string and template literals (a substitution becomes
 * `:param`), `const`s (local or imported), `a ? b : c`, `a ?? b`, `+`, and
 * calls to single-expression helpers are folded; a query string is dropped.
 * When the URL or method depends on a parameter of the enclosing function
 * (`viaService(svc, path)`, `bffGet(path)`, `jsonCall(path, body, method)`,
 * ...), every call of that function in the scanned sources is instantiated in
 * turn, up the call graph. Only URLs containing `/api/bff/` are kept.
 *
 * A request the evaluator cannot pin (service, path start or method unknown,
 * or a substitution glued to the end of a segment), and any "/api/bff" string
 * literal that never reached a resolved sink, must be acknowledged in that
 * allowlist's MANUAL_REVIEW list, keyed by file + `expr`.
 *
 * Tests, fixtures and stories are not scanned.
 *
 * Usage:
 *   node apps/web/scripts/extract-bff-calls.mjs --check   # CI gate: exit 1 on an uncovered/unacknowledged site
 *   node apps/web/scripts/extract-bff-calls.mjs --print   # extracted entries as allowlist TS + the manual-review list
 *   node apps/web/scripts/extract-bff-calls.mjs --json    # raw sites
 *   add `--target web` or `--target platform-admin` to limit to one proxy.
 */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ts = require("typescript");

export const REPO_ROOT = resolve(here, "..", "..", "..");

export const TARGETS = {
  web: {
    roots: ["apps/web/src", "apps/mobile/src"],
    allowlist: "apps/web/src/lib/services/bff-allowlist.ts",
    aliases: [
      ["@mobile/", "apps/mobile/src/"],
      ["@/", "apps/web/src/"],
    ],
  },
  "platform-admin": {
    roots: ["apps/platform-admin/src"],
    allowlist: "apps/platform-admin/src/lib/platform-api/bff-allowlist.ts",
    aliases: [["@/", "apps/platform-admin/src/"]],
  },
};

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];
const MAX_DEPTH = 6;
const MAX_ALTS = 64;
const UNDEF = Symbol("undefined");
const SKIP_DIRS = new Set(["node_modules", "__tests__", "__fixtures__", "__mocks__", ".next", "dist", "e2e"]);
const SKIP_FILE = /\.(test|spec|stories|fixtures?)\.[cm]?[jt]sx?$/;
const PASS_THROUGH_CALLS = new Set(["apiUrl", "String"]);
const PASS_THROUGH_METHODS = new Set(["toUpperCase", "toLowerCase", "trim", "toString"]);
const FETCH_SINKS = new Set(["fetch", "fetchImpl", "fetchFn"]);
let currentTarget = "web";
const STRING_METHODS = new Set(["startsWith", "endsWith", "includes", "indexOf", "lastIndexOf", "split", "match", "test", "search"]);

const hole = (text, owner = null) => ({ hole: true, text, owner });
const isHole = (p) => typeof p === "object" && p !== null && p.hole === true;

// ---------------------------------------------------------------------------
// files

function walk(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(full, out);
    } else if (/\.[cm]?[jt]sx?$/.test(name) && !name.endsWith(".d.ts") && !SKIP_FILE.test(name)) {
      out.push(full);
    }
  }
  return out;
}

const sourceCache = new Map();
function parse(file) {
  let sf = sourceCache.get(file);
  if (!sf) {
    const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : file.endsWith(".ts") ? ts.ScriptKind.TS : ts.ScriptKind.JSX;
    sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, kind);
    sourceCache.set(file, sf);
  }
  return sf;
}

function rel(file) {
  return relative(REPO_ROOT, file).split(sep).join("/");
}

function unwrap(node) {
  while (
    node &&
    (ts.isParenthesizedExpression(node) ||
      ts.isAsExpression(node) ||
      ts.isNonNullExpression(node) ||
      ts.isTypeAssertionExpression(node) ||
      ts.isAwaitExpression(node) ||
      (ts.isSatisfiesExpression && ts.isSatisfiesExpression(node)))
  ) {
    node = node.expression;
  }
  return node;
}

function isFunctionLike(n) {
  return ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n);
}

// ---------------------------------------------------------------------------
// name resolution

function resolveModule(fromFile, spec, target) {
  let base = null;
  if (spec.startsWith(".")) base = resolve(dirname(fromFile), spec);
  else {
    for (const [prefix, dir] of TARGETS[target].aliases) {
      if (spec.startsWith(prefix)) {
        base = join(REPO_ROOT, dir, spec.slice(prefix.length));
        break;
      }
    }
  }
  if (!base) return null;
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(cand) && statSync(cand).isFile()) return cand;
  }
  return null;
}

/** A top-level (exported) declaration of `name` in `sf`, following re-exports. */
function findExport(sf, name, target, depth) {
  const local = findInStatements(sf.statements, name);
  if (local) return local;
  if (depth > 4) return null;
  for (const st of sf.statements) {
    if (!ts.isExportDeclaration(st) || !st.moduleSpecifier) continue;
    const file = resolveModule(sf.fileName, st.moduleSpecifier.text, target);
    if (!file) continue;
    if (!st.exportClause) {
      const found = findExport(parse(file), name, target, depth + 1);
      if (found) return found;
    } else if (ts.isNamedExports(st.exportClause)) {
      for (const el of st.exportClause.elements) {
        if (el.name.text === name) return findExport(parse(file), (el.propertyName ?? el.name).text, target, depth + 1);
      }
    }
  }
  // `import { x } from "..."; export { x };`
  return findImport(sf, name, target, depth + 1);
}

function findImport(sf, name, target, depth) {
  if (depth > 5) return null;
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st)) continue;
    const named = st.importClause?.namedBindings;
    if (!named || !ts.isNamedImports(named)) continue;
    for (const el of named.elements) {
      if (el.name.text !== name) continue;
      const file = resolveModule(sf.fileName, st.moduleSpecifier.text, target);
      if (!file) return null;
      return findExport(parse(file), (el.propertyName ?? el.name).text, target, depth + 1);
    }
  }
  return null;
}

function findInStatements(stmts, name) {
  for (const st of stmts) {
    if (ts.isFunctionDeclaration(st) && st.name?.text === name && st.body) return { kind: "function", fn: st };
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (!ts.isIdentifier(d.name) || d.name.text !== name || !d.initializer) continue;
        const init = unwrap(d.initializer);
        if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return { kind: "function", fn: init };
        // `const call = createTransport(deps)` where the factory returns a function.
        const made = ts.isCallExpression(init) ? factoryProduct(init, stmts) : null;
        if (made) return { kind: "function", fn: made };
        if (st.declarationList.flags & ts.NodeFlags.Const) return { kind: "const", init: d.initializer };
        return null;
      }
    }
  }
  return null;
}

function factoryProduct(call, stmts) {
  const callee = unwrap(call.expression);
  if (!ts.isIdentifier(callee)) return null;
  const d = findDecl(callee.text, callee, currentTarget);
  if (!d || d.kind !== "function") return null;
  const [ret] = returnedExpressions(d.fn);
  const fn = ret ? unwrap(ret) : null;
  return fn && (ts.isFunctionExpression(fn) || ts.isArrowFunction(fn)) ? fn : null;
}

/** Resolve an identifier from `node`: a parameter, a const, a function, or an import. */
function findDecl(name, node, target) {
  for (let scope = node.parent; scope; scope = scope.parent) {
    if (isFunctionLike(scope)) {
      for (const p of scope.parameters) {
        if (ts.isIdentifier(p.name) && p.name.text === name) return { kind: "param", decl: p, fn: scope };
        if (ts.isObjectBindingPattern(p.name)) {
          for (const el of p.name.elements) {
            if (ts.isIdentifier(el.name) && el.name.text === name) return { kind: "param", decl: el, fn: scope, pattern: p };
          }
        }
      }
    }
    const stmts = ts.isSourceFile(scope) || ts.isBlock(scope) || ts.isModuleBlock(scope) ? scope.statements : null;
    if (stmts) {
      const found = findInStatements(stmts, name);
      if (found) return found;
    }
    if (ts.isSourceFile(scope)) return findImport(scope, name, target, 0);
  }
  return null;
}

// ---------------------------------------------------------------------------
// evaluation
//
// A value is a list of alternatives; an alternative is a list of parts, each a
// string, a hole (unknown text; `owner` is the function whose unbound parameter
// produced it) or UNDEF (the value `undefined`). `null` means "not string-ish".
// `env` maps parameter declarations to their bindings for one instantiation.

function concatAlts(a, b) {
  const out = [];
  for (const x of a) for (const y of b) out.push([...x, ...y]);
  return out.slice(0, MAX_ALTS);
}

function bindingValue(binding, ctx) {
  if (binding === UNDEF) return [[UNDEF]];
  if (binding.prop) {
    const v = objectProp(binding.node, binding.prop, ctx);
    return v ?? [[hole(binding.prop)]];
  }
  return evaluate(binding.node, ctx) ?? [[hole(binding.node.getText())]];
}

function evaluate(node, ctx) {
  node = unwrap(node);
  if (!node) return null;
  if (ctx.depth > 40) return [[hole("…")]];
  const sub = { ...ctx, depth: ctx.depth + 1 };
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    ctx.touched.add(node);
    return [[node.text]];
  }
  if (ts.isTemplateExpression(node)) {
    ctx.touched.add(node);
    let alts = [[node.head.text]];
    for (const span of node.templateSpans) {
      const v = evaluate(span.expression, sub) ?? [[hole(span.expression.getText())]];
      alts = concatAlts(alts, v.map((a) => a.map((p) => (p === UNDEF ? "undefined" : p))));
      alts = concatAlts(alts, [[span.literal.text]]);
    }
    return alts;
  }
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.PlusToken) {
      const l = evaluate(node.left, sub);
      const r = evaluate(node.right, sub);
      if (!l && !r) return null;
      return concatAlts(l ?? [[hole(node.left.getText())]], r ?? [[hole(node.right.getText())]]);
    }
    if (op === ts.SyntaxKind.QuestionQuestionToken || op === ts.SyntaxKind.BarBarToken) {
      const l = evaluate(node.left, sub);
      if (!l) return null;
      const keep = l.filter((a) => !(a.length === 1 && a[0] === UNDEF) && !(op === ts.SyntaxKind.BarBarToken && a.length === 1 && a[0] === ""));
      if (keep.length === l.length && !l.some((a) => a.some(isHole))) return l;
      const r = evaluate(node.right, sub) ?? [[hole(node.right.getText())]];
      return [...keep, ...r].slice(0, MAX_ALTS);
    }
    return null;
  }
  if (ts.isConditionalExpression(node)) {
    const verdict = truthiness(node.condition, sub);
    if (verdict === true) return evaluate(node.whenTrue, sub);
    if (verdict === false) return evaluate(node.whenFalse, sub);
    const a = evaluate(node.whenTrue, sub);
    const b = evaluate(node.whenFalse, sub);
    if (!a && !b) return null;
    return [...(a ?? [[hole(node.whenTrue.getText())]]), ...(b ?? [[hole(node.whenFalse.getText())]])].slice(0, MAX_ALTS);
  }
  if (ts.isIdentifier(node)) {
    if (node.text === "undefined") return [[UNDEF]];
    const d = findDecl(node.text, node, ctx.target);
    if (!d) return null;
    if (d.kind === "const") return evaluate(d.init, sub);
    if (d.kind === "param") {
      if (ctx.env.has(d.decl)) return bindingValue(ctx.env.get(d.decl), sub);
      return [[hole(node.text, d.fn)]];
    }
    return null;
  }
  if (ts.isPropertyAccessExpression(node)) return objectProp(node.expression, node.name.text, sub);
  if (ts.isCallExpression(node)) return inlineCall(node, sub);
  return null;
}

/** `cond` → true / false when statically known (undefined checks), else null. */
function truthiness(cond, ctx) {
  cond = unwrap(cond);
  if (ts.isPrefixUnaryExpression(cond) && cond.operator === ts.SyntaxKind.ExclamationToken) {
    const v = truthiness(cond.operand, ctx);
    return v === null ? null : !v;
  }
  if (ts.isBinaryExpression(cond)) {
    const op = cond.operatorToken.kind;
    const eq = op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.EqualsEqualsToken;
    const ne = op === ts.SyntaxKind.ExclamationEqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsToken;
    if ((eq || ne) && unwrap(cond.right).getText() === "undefined") {
      const v = evaluate(cond.left, ctx);
      const known = valueKind(v);
      if (known === null) return null;
      return eq ? known === "undef" : known !== "undef";
    }
    return null;
  }
  if (ts.isIdentifier(cond) || ts.isPropertyAccessExpression(cond)) {
    const v = evaluate(cond, ctx);
    const known = valueKind(v);
    if (known === "undef") return false;
    if (known === "string" && v.every((a) => a.join("") !== "")) return true;
    return null;
  }
  return null;
}

function valueKind(v) {
  if (!v || !v.length) return null;
  const undef = v.every((a) => a.length === 1 && a[0] === UNDEF);
  if (undef) return "undef";
  if (v.every((a) => a.every((p) => typeof p === "string"))) return "string";
  if (v.some((a) => a.some((p) => p === UNDEF))) return null;
  return v.some((a) => a.some(isHole)) ? null : "string";
}

/** Every expression `fn` can return (nested functions excluded). */
function returnedExpressions(fn) {
  if (!fn.body) return [];
  if (!ts.isBlock(fn.body)) return [fn.body];
  const out = [];
  const visit = (n) => {
    if (isFunctionLike(n)) return;
    if (ts.isReturnStatement(n) && n.expression) out.push(n.expression);
    ts.forEachChild(n, visit);
  };
  fn.body.statements.forEach(visit);
  return out;
}

function unionOf(values) {
  const known = values.filter(Boolean);
  if (!known.length) return null;
  return known.flat().slice(0, MAX_ALTS);
}

/** Bind `fn`'s parameters to `call`'s arguments in a copy of `env`. */
function bindCall(fn, call, env) {
  const next = new Map(env);
  fn.parameters.forEach((p, i) => {
    const arg = call.arguments[i];
    const isUndef = !arg || unwrap(arg).getText() === "undefined";
    if (ts.isIdentifier(p.name)) {
      if (!isUndef) next.set(p, { node: arg });
      else if (p.initializer) next.set(p, { node: p.initializer });
      else next.set(p, UNDEF);
    } else if (ts.isObjectBindingPattern(p.name)) {
      for (const el of p.name.elements) {
        if (!ts.isIdentifier(el.name)) continue;
        const prop = (el.propertyName ?? el.name).getText();
        if (!isUndef) next.set(el, { node: arg, prop });
        else if (el.initializer) next.set(el, { node: el.initializer });
        else next.set(el, UNDEF);
      }
    }
  });
  return next;
}

function inlineCall(call, ctx) {
  const callee = unwrap(call.expression);
  const name = calleeName(call);
  if (PASS_THROUGH_CALLS.has(name) && call.arguments[0]) return evaluate(call.arguments[0], ctx);
  if (ts.isPropertyAccessExpression(callee) && PASS_THROUGH_METHODS.has(name)) return evaluate(callee.expression, ctx);
  if (!ts.isIdentifier(callee)) return null;
  const d = findDecl(callee.text, callee, ctx.target);
  if (!d || d.kind !== "function") return null;
  const exprs = returnedExpressions(d.fn);
  if (!exprs.length) return null;
  const env = bindCall(d.fn, call, ctx.env);
  return unionOf(exprs.map((e) => evaluate(e, { ...ctx, env }) ?? [[hole(e.getText())]]));
}

/** The value of property `prop` on the object expression `node`; UNDEF when absent. */
function objectProp(node, prop, ctx) {
  node = unwrap(node);
  if (!node || ctx.depth > 40) return null;
  const sub = { ...ctx, depth: ctx.depth + 1 };
  if (ts.isObjectLiteralExpression(node)) {
    let value = [[UNDEF]];
    for (const p of node.properties) {
      if (ts.isPropertyAssignment(p) && p.name.getText().replace(/^["']|["']$/g, "") === prop) {
        value = evaluate(p.initializer, sub) ?? [[hole(p.initializer.getText())]];
      } else if (ts.isShorthandPropertyAssignment(p) && p.name.text === prop) {
        value = evaluate(p.name, sub) ?? [[hole(prop)]];
      } else if (ts.isSpreadAssignment(p)) {
        const inner = objectProp(p.expression, prop, sub);
        if (inner === null) value = [...value.filter((a) => !(a.length === 1 && a[0] === UNDEF)), [hole(`...${p.expression.getText()}`)]];
        else {
          const defined = inner.filter((a) => !(a.length === 1 && a[0] === UNDEF));
          if (defined.length === inner.length) value = inner;
          else if (defined.length) value = [...value, ...defined];
        }
      }
    }
    return value;
  }
  if (ts.isConditionalExpression(node)) {
    const verdict = truthiness(node.condition, sub);
    if (verdict === true) return objectProp(node.whenTrue, prop, sub);
    if (verdict === false) return objectProp(node.whenFalse, prop, sub);
    const a = objectProp(node.whenTrue, prop, sub) ?? [[hole(prop)]];
    const b = objectProp(node.whenFalse, prop, sub) ?? [[hole(prop)]];
    return [...a, ...b];
  }
  if (ts.isIdentifier(node)) {
    if (node.text === "undefined") return [[UNDEF]];
    const d = findDecl(node.text, node, ctx.target);
    if (!d) return null;
    if (d.kind === "const") return objectProp(d.init, prop, sub);
    if (d.kind === "param") {
      if (!ctx.env.has(d.decl)) return [[hole(`${node.text}.${prop}`, d.fn)]];
      const b = ctx.env.get(d.decl);
      if (b === UNDEF) return [[UNDEF]];
      if (b.prop) return [[hole(`${node.text}.${prop}`)]];
      return objectProp(b.node, prop, sub);
    }
    return null;
  }
  if (ts.isCallExpression(node)) {
    const callee = unwrap(node.expression);
    if (!ts.isIdentifier(callee)) return null;
    const d = findDecl(callee.text, callee, ctx.target);
    if (!d || d.kind !== "function") return null;
    const exprs = returnedExpressions(d.fn);
    if (!exprs.length) return null;
    const env = bindCall(d.fn, node, ctx.env);
    return unionOf(exprs.map((e) => objectProp(e, prop, { ...sub, env }) ?? [[hole(prop)]]));
  }
  return null;
}

// ---------------------------------------------------------------------------
// normalization

function mergeStrings(parts) {
  const out = [];
  for (const p of parts) {
    if (typeof p === "string" && typeof out[out.length - 1] === "string") out[out.length - 1] += p;
    else out.push(p);
  }
  return out;
}

/** `<anything>/api/bff/<svc>/<rest>` → { svcParts, restParts } or null. */
function splitBff(parts) {
  parts = mergeStrings(parts.map((p) => (p === UNDEF ? "undefined" : p)));
  const i = parts.findIndex((p) => typeof p === "string" && p.includes("/api/bff/"));
  if (i < 0) return null;
  const s = parts[i];
  const after = [s.slice(s.indexOf("/api/bff/") + "/api/bff/".length), ...parts.slice(i + 1)];
  return after;
}

function holeOwners(parts) {
  return parts.filter((p) => isHole(p) && p.owner).map((p) => p.owner);
}

/**
 * From the parts after `/api/bff/`: the service key and the normalized path
 * pattern. `needs` lists the holes that must be bound for an exact answer.
 */
function normalize(after) {
  const parts = [];
  for (const p of after) {
    if (typeof p !== "string") {
      parts.push(p);
      continue;
    }
    const cut = [p.indexOf("?"), p.indexOf("#")].filter((i) => i >= 0);
    if (cut.length) {
      parts.push(p.slice(0, Math.min(...cut)));
      break;
    }
    parts.push(p);
  }
  // split into segments of parts
  const segments = [[]];
  for (const p of parts) {
    if (typeof p !== "string") {
      segments[segments.length - 1].push(p);
      continue;
    }
    p.split("/").forEach((piece, i) => {
      if (i > 0) segments.push([]);
      if (piece) segments[segments.length - 1].push(piece);
    });
  }
  const needs = [];
  const problems = [];
  const svcSeg = segments[0];
  let svc = null;
  if (svcSeg.length === 1 && typeof svcSeg[0] === "string") svc = svcSeg[0];
  else {
    needs.push(...svcSeg.filter(isHole));
    problems.push("service");
  }
  const out = [];
  const rest = segments.slice(1);
  rest.forEach((seg, i) => {
    if (seg.length === 0) return;
    if (seg.every((s) => typeof s === "string")) {
      out.push(seg.join(""));
      return;
    }
    const isLast = i === rest.length - 1;
    if (seg.length === 1) {
      // A whole-segment substitution is a `:param` — unless it is the first
      // path segment (the path itself is unknown) or the last one and could
      // carry a sub-path / query (`${suffix}`).
      if (out.length === 0) {
        needs.push(seg[0]);
        problems.push("path");
      }
      out.push(":param");
      return;
    }
    if (isLast && isHole(seg[seg.length - 1]) && seg.slice(0, -1).every((s) => typeof s === "string")) {
      // `/x${suffix}`: an unresolved suffix glued to a literal segment.
      needs.push(seg[seg.length - 1]);
      problems.push("suffix");
      out.push(seg.slice(0, -1).join(""));
      return;
    }
    out.push(":param");
  });
  return { svc, path: `/${out.join("/")}`, needs, problems };
}

function methodsOf(value) {
  if (!value) return { methods: null, needs: [] };
  const methods = new Set();
  const needs = [];
  let unknown = false;
  for (const a of value) {
    if (a.length === 1 && a[0] === UNDEF) {
      methods.add("GET");
      continue;
    }
    const merged = mergeStrings(a);
    if (merged.length === 1 && typeof merged[0] === "string" && METHODS.includes(merged[0].toUpperCase())) {
      methods.add(merged[0].toUpperCase());
      continue;
    }
    unknown = true;
    needs.push(...merged.filter(isHole));
  }
  return { methods: unknown ? null : [...methods], needs };
}

// ---------------------------------------------------------------------------
// sinks + instantiation

function calleeName(call) {
  const e = unwrap(call.expression);
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return null;
}

function isFetchSink(call) {
  return FETCH_SINKS.has(calleeName(call));
}

function enclosingFunction(node) {
  for (let n = node.parent; n; n = n.parent) if (isFunctionLike(n)) return n;
  return null;
}

function functionName(fn) {
  if ((ts.isFunctionDeclaration(fn) || ts.isMethodDeclaration(fn) || ts.isFunctionExpression(fn)) && fn.name) return fn.name.getText();
  if (ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)) return fn.parent.name.text;
  return null;
}

function locate(node) {
  const sf = node.getSourceFile();
  const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
  return { file: rel(sf.fileName), line: line + 1 };
}

function siteExpr(call) {
  const name = calleeName(call) ?? call.expression.getText();
  const args = call.arguments.slice(0, 2).map((a) => a.getText());
  const firstIsKey = args[0] && /^["'`][\w-]+["'`]$/.test(args[0]);
  const shown = firstIsKey ? args : args.slice(0, 1);
  return `${name}(${shown.join(", ")})`.replace(/\s+/g, " ");
}

/** Evaluate one sink under `env`: the request entries and the holes still needed. */
function evalSink(sink, env, target, touched) {
  const ctx = { target, env, depth: 0, touched };
  const urlValue = evaluate(sink.url, ctx);
  const result = { entries: [], needs: [], problems: [], bff: false };
  if (!urlValue) return result;
  const bffAlts = urlValue.map(splitBff).filter(Boolean);
  if (!bffAlts.length) {
    // A URL that is entirely an unbound parameter may still become a BFF URL.
    const owners = urlValue.flatMap(holeOwners);
    if (owners.length && urlValue.every((a) => mergeStrings(a).some((p) => isHole(p)) && !a.some((p) => typeof p === "string" && /^https?:|^\/[a-z]/.test(p) && !p.includes("/api/bff")))) {
      result.needs.push(...urlValue.flatMap((a) => a.filter((p) => isHole(p) && p.owner)));
      result.pending = true;
    }
    return result;
  }
  result.bff = true;
  let methods;
  if (sink.method === "GET") methods = ["GET"];
  else {
    const m = methodsOf(sink.init ? objectProp(sink.init, "method", ctx) : [[UNDEF]]);
    if (!m.methods) {
      result.needs.push(...m.needs);
      result.problems.push("method");
    }
    methods = m.methods ?? [];
  }
  for (const alt of bffAlts) {
    const n = normalize(alt);
    result.needs.push(...n.needs);
    result.problems.push(...n.problems);
    if (n.svc) for (const method of methods) result.entries.push({ svc: n.svc, method, path: n.path });
  }
  result.problems = [...new Set(result.problems)];
  return result;
}

function buildCallIndex(files) {
  const byName = new Map();
  for (const file of files) {
    const sf = parse(file);
    const visit = (node) => {
      if (ts.isCallExpression(node)) {
        const e = unwrap(node.expression);
        if (ts.isIdentifier(e)) {
          if (!byName.has(e.text)) byName.set(e.text, []);
          byName.get(e.text).push(node);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return byName;
}

const callerCache = new Map();
function callersOf(fn, index, target) {
  if (callerCache.has(fn)) return callerCache.get(fn);
  const name = functionName(fn);
  // A factory's anonymous product is called under whatever name it was bound to.
  const isProduct = !name && fn.parent && (ts.isReturnStatement(fn.parent) || isFunctionLike(fn.parent));
  const candidates = name ? [[name, index.get(name) ?? []]] : isProduct ? [...index.entries()] : [];
  const out = [];
  for (const [callee, calls] of candidates) {
    for (const call of calls) {
      const d = findDecl(callee, unwrap(call.expression), target);
      if (d && d.kind === "function" && d.fn === fn) out.push(call);
    }
  }
  callerCache.set(fn, out);
  return out;
}

function collectSinks(files) {
  const sinks = [];
  for (const file of files) {
    const sf = parse(file);
    const visit = (node) => {
      if (ts.isCallExpression(node) && isFetchSink(node) && node.arguments[0]) {
        sinks.push({ node, url: node.arguments[0], init: node.arguments[1] ?? null });
      }
      if (ts.isJsxAttribute(node) && ["href", "src", "action"].includes(node.name.getText()) && node.initializer) {
        const init = ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer;
        if (init) sinks.push({ node, url: init, init: null, method: "GET" });
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return sinks;
}

function collectBffLiterals(files) {
  const out = [];
  for (const file of files) {
    const sf = parse(file);
    const visit = (node) => {
      const text = ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)
        ? node.text
        : ts.isTemplateExpression(node)
          ? [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join("${}")
          : null;
      if (text !== null && text.includes("/api/bff")) {
        const p = node.parent;
        const stringMethodArg = ts.isCallExpression(p) && ts.isPropertyAccessExpression(p.expression) && STRING_METHODS.has(p.expression.name.text);
        if (!stringMethodArg && !ts.isLiteralTypeNode(p) && !ts.isImportDeclaration(p)) out.push(node);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return out;
}

export function extractSites(targetName) {
  currentTarget = targetName;
  callerCache.clear();
  const target = TARGETS[targetName];
  const allowlists = new Set(Object.values(TARGETS).map((t) => join(REPO_ROOT, t.allowlist)));
  const files = target.roots.flatMap((r) => walk(join(REPO_ROOT, r))).filter((f) => !allowlists.has(f));
  const index = buildCallIndex(files);
  const sinks = collectSinks(files);
  const touchedOk = new Set();
  const sites = [];

  const instantiate = (sink, env, chain, depth) => {
    const touched = new Set();
    const r = evalSink(sink, env, targetName, touched);
    if (!r.bff && !r.pending) return;
    const owners = [...new Set(r.needs.map((h) => h.owner).filter(Boolean))];
    if (owners.length && depth < MAX_DEPTH) {
      for (const fn of owners) {
        const callers = callersOf(fn, index, targetName);
        if (!callers.length) continue;
        for (const call of callers) instantiate(sink, bindCall(fn, call, env), [call, ...chain], depth + 1);
        return;
      }
    }
    if (!r.bff) return;
    for (const n of touched) touchedOk.add(n);
    const at = chain[0] ?? sink.node;
    const unresolved = r.problems.length > 0;
    sites.push({
      ...locate(at),
      expr: ts.isCallExpression(at) ? siteExpr(at) : at.getText().replace(/\s+/g, " ").slice(0, 160),
      via: chain.slice(1).map((c) => `${locate(c).file}:${locate(c).line}`).concat(chain.length ? [`${locate(sink.node).file}:${locate(sink.node).line}`] : []),
      entries: r.entries,
      unresolved,
      reasons: r.problems,
    });
  };
  for (const sink of sinks) instantiate(sink, new Map(), [], 0);

  // "/api/bff" literals that never reached a resolved sink (data-driven URLs,
  // queued outbox endpoints, rewrite tables): each needs a manual review.
  for (const lit of collectBffLiterals(files)) {
    if (touchedOk.has(lit)) continue;
    sites.push({ ...locate(lit), expr: lit.getText().replace(/\s+/g, " ").slice(0, 160), via: [], entries: [], unresolved: true, reasons: ["literal"] });
  }

  // de-duplicate identical sites
  const seen = new Set();
  return sites.filter((s) => {
    const key = `${s.file}:${s.line}:${s.expr}:${JSON.stringify(s.entries)}:${s.reasons}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ---------------------------------------------------------------------------
// coverage check

/** Load an allowlist module (it has no runtime imports, so it runs standalone once transpiled). */
export async function loadAllowlist(targetName) {
  const file = join(REPO_ROOT, TARGETS[targetName].allowlist);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, verbatimModuleSyntax: false },
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}

/** A concrete path for a pattern (`:param` → a sample value) to run through `isAllowed`. */
export function samplePath(pattern) {
  return pattern.split("/").filter(Boolean).map((seg) => (seg === ":param" ? "sample-id" : seg));
}

/**
 * Coverage of `sites` by an allowlist module (`isAllowed` + `MANUAL_REVIEW`).
 * `mod` defaults to the target's allowlist file; tests pass the imported module.
 * @param {string} targetName
 * @param {any[]} [sites]
 * @param {{ isAllowed: (svc: string, method: string, segments: string[]) => boolean, MANUAL_REVIEW?: any[] } | null} [mod]
 */
export async function checkTarget(targetName, sites = extractSites(targetName), mod = null) {
  mod ??= await loadAllowlist(targetName);
  const manual = mod.MANUAL_REVIEW ?? [];
  const uncovered = [];
  const unacknowledged = [];
  const used = new Set();
  for (const s of sites) {
    for (const e of s.entries) {
      if (!mod.isAllowed(e.svc, e.method, samplePath(e.path))) uncovered.push({ ...s, entry: e });
    }
    if (s.unresolved) {
      const ack = manual.find((m) => m.file === s.file && m.expr === s.expr);
      if (ack) used.add(ack);
      else unacknowledged.push(s);
    }
  }
  const stale = manual.filter((m) => !used.has(m));
  // Every manual entry's own patterns must be allowlisted too.
  for (const m of manual) {
    for (const e of m.covers ?? []) {
      const [method, svc, path] = e.split(" ");
      if (!mod.isAllowed(svc, method, samplePath(path))) uncovered.push({ file: m.file, line: 0, expr: m.expr, entry: { svc, method, path } });
    }
  }
  return { sites, uncovered, unacknowledged, stale };
}

function printAllowlist(sites) {
  const bySvc = new Map();
  for (const s of sites) {
    for (const e of s.entries) {
      if (!bySvc.has(e.svc)) bySvc.set(e.svc, new Set());
      bySvc.get(e.svc).add(`${e.method} ${e.path}`);
    }
  }
  const lines = [];
  for (const svc of [...bySvc.keys()].sort()) {
    lines.push(`  ${/^[a-zA-Z_$][\w$]*$/.test(svc) ? svc : JSON.stringify(svc)}: [`);
    const sorted = [...bySvc.get(svc)].sort((a, b) => {
      const [ma, pa] = a.split(" ");
      const [mb, pb] = b.split(" ");
      return pa === pb ? METHODS.indexOf(ma) - METHODS.indexOf(mb) : pa < pb ? -1 : 1;
    });
    for (const k of sorted) {
      const [m, p] = k.split(" ");
      lines.push(`    { method: "${m}", pattern: "${p}" },`);
    }
    lines.push("  ],");
  }
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const ti = args.indexOf("--target");
  const targets = ti >= 0 ? [args[ti + 1]] : Object.keys(TARGETS);
  for (const t of targets) {
    if (!TARGETS[t]) {
      console.error(`unknown --target ${t}`);
      process.exit(2);
    }
  }
  if (args.includes("--json")) {
    console.log(JSON.stringify(Object.fromEntries(targets.map((t) => [t, extractSites(t)])), null, 2));
    return;
  }
  if (args.includes("--print")) {
    for (const t of targets) {
      const sites = extractSites(t);
      console.log(`// ${t}: ${sites.length} call sites`);
      console.log(printAllowlist(sites));
      const unresolved = sites.filter((s) => s.unresolved);
      console.log(`// ${t}: ${unresolved.length} site(s) need MANUAL_REVIEW`);
      for (const s of unresolved) {
        console.log(`//   ${s.file}:${s.line} [${s.reasons.join(",")}] ${s.expr}${s.via.length ? `  via ${s.via.join(" > ")}` : ""}`);
        for (const e of s.entries) console.log(`//       partial: ${e.method} ${e.svc} ${e.path}`);
      }
    }
    return;
  }
  if (args.includes("--check")) {
    let failed = false;
    for (const t of targets) {
      const { sites, uncovered, unacknowledged, stale } = await checkTarget(t);
      const allowlist = TARGETS[t].allowlist;
      if (uncovered.length) {
        failed = true;
        console.error(`\n[${t}] ${uncovered.length} BFF call(s) with no allowlist entry in ${allowlist}:`);
        for (const u of uncovered) console.error(`  ${u.file}:${u.line}  ${u.entry.svc}: { method: "${u.entry.method}", pattern: "${u.entry.path}" }`);
      }
      if (unacknowledged.length) {
        failed = true;
        console.error(`\n[${t}] ${unacknowledged.length} BFF call(s) the extractor cannot fully resolve; review each and add a MANUAL_REVIEW entry in ${allowlist}:`);
        for (const u of unacknowledged) {
          console.error(`  ${u.file}:${u.line} [${u.reasons.join(",")}]`);
          console.error(`    { file: ${JSON.stringify(u.file)}, expr: ${JSON.stringify(u.expr)}, covers: [/* "METHOD svc /pattern" */], note: "" },`);
        }
      }
      if (stale.length) {
        failed = true;
        console.error(`\n[${t}] ${stale.length} stale MANUAL_REVIEW entr${stale.length === 1 ? "y" : "ies"} in ${allowlist} (the call site is gone or changed):`);
        for (const s of stale) console.error(`  ${s.file}: ${s.expr}`);
      }
      if (!uncovered.length && !unacknowledged.length && !stale.length) {
        const n = sites.reduce((acc, s) => acc + s.entries.length, 0);
        console.log(`[${t}] ok: ${sites.length} BFF call sites (${n} requests) covered by ${allowlist}`);
      }
    }
    if (failed) {
      console.error("\nHow to add an entry: see the header of the allowlist file.");
      process.exit(1);
    }
    return;
  }
  console.error("usage: extract-bff-calls.mjs --check | --print | --json [--target web|platform-admin]");
  process.exit(2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
