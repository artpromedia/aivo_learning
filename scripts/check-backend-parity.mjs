#!/usr/bin/env node
/**
 * Backend parity audit (production-readiness).
 *
 * Walks every exported function in apps/web/src/lib/api/index.ts and asks:
 *   1. Does the body actually call fetch / viaService / call (a network call)?
 *      If not — the function is a frontend stub (returns a literal). → P1 frontend_stub.
 *   2. For each URL path it does call, does some services/<svc>/src/routes/*
 *      register that same path? (allowing the /api/<svc>/ prefix or BFF-prefix
 *      to resolve to one of:
 *        - viaService("<svc>", "/api/<svc>/foo") → service must register "/api/<svc>/foo"
 *        - call("/api/<svc>/foo")               → either a service route OR a local
 *                                                 apps/web/src/app/api/<svc>/foo/route.ts is fine
 *      If no service registers it AND no local Next route handler exists → P1 backend_missing.
 *   3. If a service registers the SAME path but only with a DIFFERENT HTTP method
 *      than the UI calls → P1 method_mismatch.
 *
 * Reads .sweep/inventory if present only for context; this script is the SOURCE of
 * truth for parity and runs deterministically across the whole repo.
 *
 * Flags:
 *   --json    Emit machine-readable JSON to stdout (in addition to the .sweep file).
 *   --quiet   Suppress the banner.
 *
 * Exit code: 1 if ANY P0 or P1 finding, else 0.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const ARG_JSON = process.argv.includes("--json");
const ARG_QUIET = process.argv.includes("--quiet");

const API_FILE = "apps/web/src/lib/api/index.ts";
const SERVICES_DIR = path.join(ROOT, "services");
const WEB_API_DIR = path.join(ROOT, "apps/web/src/app/api");

// -- Allowlist ----------------------------------------------------------------
// Each entry MUST be justified: these are functions whose bodies legitimately
// return a literal (no backend) — never use this list to silence real defects.
const ALLOW_FNS = new Set([
  // Pure synchronous predicate against fixture data — used by other API fns to
  // gate parent access before any backend read. Lives next to the real reads.
  "parentCanAccessLearner",
  // Explicit "not wired" guards that intentionally return a typed error envelope
  // (the surface needs to render a clear NOT_WIRED message until a backend lands).
  "connectAccount",
  "disconnectAccount",
  "inviteGuardian",
  "requestDataExport",
]);

// Paths the script will not flag as backend_missing — they're stable local-only
// surfaces (Next route handler exists OR upstream is one of these registries):
const ALLOW_LOCAL_API_PREFIXES = [
  "/api/auth/", // local Next auth route handlers
];

// Exclusions for path-resolution glob walks. Tests/storybook/etc never count.
const EXCLUDED_PATH_PARTS = new Set([
  "node_modules", ".next", ".turbo", "dist", "build", ".git", "coverage",
  "__tests__", "test", "tests", "__mocks__", ".storybook", ".sweep",
  "e2e", "docs", "design_handoff_aivo_lms", "ops",
]);
const EXCLUDED_FILE_RE = /\.(test|spec|stories)\.(ts|tsx|js|jsx|mjs|cjs)$/;

// -- Filesystem walker (memoized) --------------------------------------------
const _walkCache = new Map();
function walk(dir, ext = /\.(ts|tsx)$/) {
  const key = `${dir}::${ext.source}`;
  if (_walkCache.has(key)) return _walkCache.get(key);
  const out = [];
  if (!existsSync(dir)) { _walkCache.set(key, out); return out; }
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    let entries;
    try { entries = readdirSync(cur, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const full = path.join(cur, entry.name);
      // `build` is excluded as build OUTPUT, but an App Router ROUTE SEGMENT
      // named build/ (e.g. api/brain/[learnerId]/build/route.ts) is source —
      // skipping it made this gate report the handler as backend_missing.
      const isAppRouteSegment = entry.name === "build" && /[\\/]src[\\/]app[\\/]/.test(full);
      if (EXCLUDED_PATH_PARTS.has(entry.name) && !isAppRouteSegment) continue;
      if (entry.isDirectory()) stack.push(full);
      else if (ext.test(entry.name) && !EXCLUDED_FILE_RE.test(entry.name)) out.push(full);
    }
  }
  _walkCache.set(key, out);
  return out;
}

// -- Step 1: collect all service route registrations -------------------------
// Returns Map<normalized-path, Set<METHOD>>.
function collectServiceRoutes() {
  const routeMap = new Map();
  if (!existsSync(SERVICES_DIR)) return routeMap;
  const svcDirs = readdirSync(SERVICES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(SERVICES_DIR, d.name, "src"));
  for (const srcDir of svcDirs) {
    if (!existsSync(srcDir)) continue;
    for (const file of walk(srcDir)) {
      let text;
      try { text = readFileSync(file, "utf8"); } catch { continue; }

      // Pre-pass: collect file-local `const NAME = "string-literal";` so we can
      // expand template-literal URLs that reference a static base prefix. We
      // only consider single-line string-literal const assignments here.
      const constMap = new Map();
      const constRe = /\bconst\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?::\s*[A-Za-z<>[\] ,]+)?\s*=\s*["'`]([^"'`]+)["'`]\s*;?/g;
      let cm;
      while ((cm = constRe.exec(text)) !== null) constMap.set(cm[1], cm[2]);

      const expand = (url) => url.replace(/\$\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}/g, (whole, name) => {
        return constMap.has(name) ? constMap.get(name) : whole;
      });

      // Match Fastify-style: app.get("/path"  | server.post('/path'  | router.put(`/path`
      // also: app.post<{Body: T}>("/path"  (TS generics between verb and paren)
      // also: .route({ method: "GET", url: "/path" })
      const verbRe = /\b(?:app|server|router|fastify|instance)\.(get|post|put|delete|patch|all|head|options)(?:\s*<[^>]*(?:<[^>]*>[^>]*)*>)?\s*\(\s*["'`]([^"'`]+)["'`]/gi;
      let m;
      while ((m = verbRe.exec(text)) !== null) {
        const method = m[1].toUpperCase();
        const expanded = expand(m[2]);
        const url = normalizePath(expanded);
        if (!url.startsWith("/")) continue;
        if (!routeMap.has(url)) routeMap.set(url, new Set());
        routeMap.get(url).add(method);
      }
      // .route({ method: "X", url: "Y" })
      const routeRe = /\.route\s*\(\s*\{[^}]*method\s*:\s*["'`]([A-Z]+)["'`][^}]*url\s*:\s*["'`]([^"'`]+)["'`]/g;
      while ((m = routeRe.exec(text)) !== null) {
        const method = m[1].toUpperCase();
        const expanded = expand(m[2]);
        const url = normalizePath(expanded);
        if (!url.startsWith("/")) continue;
        if (!routeMap.has(url)) routeMap.set(url, new Set());
        routeMap.get(url).add(method);
      }
    }
  }
  return routeMap;
}

// -- Step 1b: collect Next.js local API route handlers (for call<T> paths) ---
function collectLocalApiRoutes() {
  const out = new Map(); // path -> Set<METHOD>
  if (!existsSync(WEB_API_DIR)) return out;
  // Match both separators: walk() returns OS-native paths (backslashes on
  // Windows), so a "/route.ts$" filter would silently match nothing there and
  // flag every Next-handler route as missing.
  const files = walk(WEB_API_DIR).filter((f) => /[\\/]route\.ts$/.test(f));
  for (const file of files) {
    const rel = path.relative(WEB_API_DIR, file).replace(/\\/g, "/");
    const segments = rel.replace(/\/route\.ts$/, "").split("/");
    const urlPath = "/api/" + segments.join("/");
    const norm = normalizePath(urlPath);
    let text;
    try { text = readFileSync(file, "utf8"); } catch { continue; }
    const methods = new Set();
    for (const verb of ["GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS"]) {
      const re = new RegExp(`\\bexport\\s+(?:const|async\\s+function|function)\\s+${verb}\\b`);
      if (re.test(text)) methods.add(verb);
    }
    if (methods.size === 0) methods.add("GET"); // be permissive
    if (!out.has(norm)) out.set(norm, new Set());
    for (const v of methods) out.get(norm).add(v);
  }
  return out;
}

// Normalize a path so `:foo`, `{foo}`, `[foo]`, and `${...}` interpolation all
// collapse to `:param`. Trailing slash + query string stripped. Lowercased.
//
// Special handling: when `${...}` appears MID-SEGMENT (no `/` between it and
// neighbours in that segment) AND that segment is the LAST segment, it's almost
// always a query-string builder like `/foo${qs}` or `/foo/bar${qs(...)}`. We
// drop the `${...}` and any trailing chars in that last segment. When `${...}`
// IS the entire segment (e.g. `/foo/${id}/bar`), we keep it as `:param`.
function normalizePath(p) {
  let s = p;
  // Greedy balance-aware collapse for ${...} — handles ${fn({a:1, b:2})} too.
  s = collapseTemplateExpressions(s, "\x00PARAM\x00");
  // Per-segment rewrite.
  const segments = s.split("/");
  const last = segments.length - 1;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (!seg.includes("\x00PARAM\x00")) continue;
    if (seg === "\x00PARAM\x00") {
      segments[i] = ":param";
    } else if (i === last) {
      // Last segment is mixed. Two sub-cases:
      //   "PARAM?qs=x"      → ":param" (marker IS the path value; rest is QS).
      //   "foo PARAM bar"  → "foo" (text + builder/QS suffix; drop builder).
      // We special-case the leading marker to preserve the path :param.
      if (seg.startsWith("\x00PARAM\x00")) {
        segments[i] = ":param";
      } else {
        segments[i] = seg.replace(/\x00PARAM\x00.*$/, "");
      }
    } else {
      // middle segment is mixed — collapse to :param (rare)
      segments[i] = ":param";
    }
  }
  s = segments.join("/");
  // Strip any trailing query string before further normalization.
  const q = s.indexOf("?");
  if (q !== -1) s = s.slice(0, q);
  s = s.replace(/:[A-Za-z0-9_]+/g, ":param");      // express :foo / fastify :foo
  s = s.replace(/\{[A-Za-z0-9_]+\}/g, ":param");   // openapi {foo}
  s = s.replace(/\[\[?\.\.\.[A-Za-z0-9_]+\]?\]/g, ":splat"); // next [[...path]] / [...slug]
  s = s.replace(/\[[A-Za-z0-9_]+\]/g, ":param");   // next [foo]
  if (s.length > 1 && s.endsWith("/")) s = s.slice(0, -1);
  return s.toLowerCase();
}

// Replace each balanced `${...}` (allowing inner braces) with `replacement`.
function collapseTemplateExpressions(s, replacement) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "$" && s[i + 1] === "{") {
      let depth = 1;
      let j = i + 2;
      while (j < s.length && depth > 0) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") depth--;
        if (depth === 0) break;
        j++;
      }
      out += replacement;
      i = j; // skip past closing brace
      continue;
    }
    out += s[i];
  }
  return out;
}

// Some api/index calls go directly through the BFF (`apiUrl('/api/bff/<svc>/<path>')`).
// The BFF strips `/api/bff/<svc>/` and forwards `<path>` to the upstream — so to find
// the registration, also probe the URL with that prefix removed.
function bffStripVariants(url) {
  const variants = new Set([url]);
  const m = url.match(/^\/api\/bff\/([^/]+)(\/.*)$/);
  if (m) variants.add(m[2]); // /api/bff/<svc>/api/foo → /api/foo
  return [...variants];
}

// -- Step 2: parse api/index.ts and extract exported fn → URL calls ---------
function parseApiSurface() {
  const file = path.join(ROOT, API_FILE);
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n");
  const fns = [];
  // Match BOTH `export const name = ...` and `export (async )?function name(`.
  // We then need to slurp the body up to a matching closing line. We do a
  // lightweight scan: collect tokens until we hit the next top-level export or EOF.
  const headerRe = /^export\s+(?:const|let|var|async\s+function|function)\s+([A-Za-z0-9_]+)\b/;
  for (let i = 0; i < lines.length; i++) {
    const m = headerRe.exec(lines[i]);
    if (!m) continue;
    const name = m[1];
    // Slurp body lines until next top-level `export ` OR a closing `};` `)`
    // at column-0 followed by an empty line. We just go until next header or EOF.
    let endLine = lines.length - 1;
    for (let j = i + 1; j < lines.length; j++) {
      if (headerRe.test(lines[j])) { endLine = j - 1; break; }
    }
    const body = lines.slice(i, endLine + 1).join("\n");
    fns.push({ name, line: i + 1, body });
  }
  return { file: API_FILE, fns };
}

// Extract URL/method pairs invoked from one fn's body.
// Recognizes:
//   fetch("...")             | fetch(`...`)            | fetch(apiUrl("/api/..."))
//   call<T>("/api/...")      | call<T>(`/api/...`, { method: "POST" })
//   viaService("svc", "...")
//   viaServiceWrite("svc", "...", { method: "POST" })
function extractCalls(body) {
  const calls = []; // { method, urlRaw, urlNormalized, svc?: string }
  // viaService("svc", `/path`...)  -> GET
  const viaServiceRe = /\bviaService\s*<[^>]*>?\s*\(\s*["'`]([^"'`]+)["'`]\s*,\s*[`"']([^`"']+)[`"']/g;
  let m;
  while ((m = viaServiceRe.exec(body)) !== null) {
    calls.push({ method: "GET", svc: m[1], urlRaw: m[2], urlNormalized: normalizePath(m[2]) });
  }
  // viaServiceWrite("svc", `/path`, { method: "POST" })
  const viaServiceWriteRe = /\bviaServiceWrite\s*<[^>]*>?\s*\(\s*["'`]([^"'`]+)["'`]\s*,\s*[`"']([^`"']+)[`"']\s*,\s*\{[^}]*?method\s*:\s*["'`]([A-Z]+)["'`]/g;
  while ((m = viaServiceWriteRe.exec(body)) !== null) {
    calls.push({ method: m[3].toUpperCase(), svc: m[1], urlRaw: m[2], urlNormalized: normalizePath(m[2]) });
  }
  // call<T>(`/api/...`, { method: "POST" }) — second-arg method override
  const callWithMethodRe = /\bcall\s*<[^>]*>?\s*\(\s*[`"']([^`"']+)[`"']\s*,\s*\{[^}]*?method\s*:\s*["'`]([A-Z]+)["'`]/g;
  while ((m = callWithMethodRe.exec(body)) !== null) {
    calls.push({ method: m[2].toUpperCase(), urlRaw: m[1], urlNormalized: normalizePath(m[1]) });
  }
  // call<T>(`/api/...`)                  — no method, defaults to GET
  // (must skip ones already captured above — we re-walk and exclude when method follows on same call)
  const callBareRe = /\bcall\s*<[^>]*>?\s*\(\s*[`"']([^`"']+)[`"']\s*\)/g;
  while ((m = callBareRe.exec(body)) !== null) {
    calls.push({ method: "GET", urlRaw: m[1], urlNormalized: normalizePath(m[1]) });
  }
  // assessmentRaw<T>(`/api/...`, { method: "POST" }) — the assessment-svc BFF
  // dispatcher (real fetch; multipart + native error codes). Attribute its
  // call-site paths to the assessment service so they are route-checked
  // against services/assessment-svc exactly like viaService("assessment", …).
  const assessmentRawRe = /\bassessmentRaw\s*<[^>]*(?:<[^>]*>[^>]*)*>?\s*\(\s*[`"']([^`"']+)[`"']\s*(?:,\s*\{([^}]*)\})?/g;
  while ((m = assessmentRawRe.exec(body)) !== null) {
    const opts = m[2] || "";
    const mm = /method\s*:\s*["'`]([A-Z]+)["'`]/.exec(opts);
    calls.push({ method: (mm ? mm[1] : "GET").toUpperCase(), svc: "assessment", urlRaw: m[1], urlNormalized: normalizePath(m[1]) });
  }

  // raw fetch(apiUrl(`...`) ...) — capture url + method (default GET if no method:)
  const fetchApiUrlRe = /\bfetch\s*\(\s*apiUrl\s*\(\s*[`"']([^`"']+)[`"']\s*\)\s*(?:,\s*\{([^}]*)\})?/g;
  while ((m = fetchApiUrlRe.exec(body)) !== null) {
    // Skip a dispatcher's own internal template (`/api/bff/<svc>${path}`):
    // the concrete per-call paths are captured at its call sites above.
    if (/^\/api\/bff\/[a-z-]+\$\{/.test(m[1])) continue;
    const opts = m[2] || "";
    const mm = /method\s*:\s*["'`]([A-Z]+)["'`]/.exec(opts);
    calls.push({ method: (mm ? mm[1] : "GET").toUpperCase(), urlRaw: m[1], urlNormalized: normalizePath(m[1]) });
  }
  // bare fetch("...") not via apiUrl
  const fetchBareRe = /\bfetch\s*\(\s*[`"']([^`"']+)[`"']\s*(?:,\s*\{([^}]*)\})?/g;
  while ((m = fetchBareRe.exec(body)) !== null) {
    if (!m[1].startsWith("/api/")) continue;
    const opts = m[2] || "";
    const mm = /method\s*:\s*["'`]([A-Z]+)["'`]/.exec(opts);
    calls.push({ method: (mm ? mm[1] : "GET").toUpperCase(), urlRaw: m[1], urlNormalized: normalizePath(m[1]) });
  }
  return calls;
}

// Heuristic to detect a "frontend stub" body: no fetch / call / viaService /
// viaServiceWrite, and no `unavailable<` (typed not-wired guard).
function isFrontendStub(body) {
  if (/\b(?:fetch|call|viaService|viaServiceWrite)\b/.test(body)) return false;
  if (/\bunavailable\s*</.test(body)) return false; // typed not-wired
  // ok< / fail< / resolve< / Promise.resolve on its own → static return.
  if (/\b(?:ok|fail|resolve)\s*</.test(body)) return true;
  if (/Promise\.resolve\s*\(/.test(body)) return true;
  // Plain arrow `=> {` with literal return — anything else is too noisy to flag.
  return false;
}

// -- Step 3: cross-reference each call against service / local route maps ---
function checkOne(fn, call, serviceRoutes, localRoutes) {
  const findings = [];
  const url = call.urlNormalized;
  const method = call.method;

  if (ALLOW_LOCAL_API_PREFIXES.some((p) => url.startsWith(p))) return findings;

  // viaService("svc", "/api/..") sends "/api/.." through BFF; the BFF strips
  // "/api/bff/<svc>/" before forwarding, so upstream sees "/api/..". Likewise
  // `apiUrl('/api/bff/<svc>/api/foo')` is forwarded as "/api/foo". Probe BOTH
  // the raw URL and the BFF-stripped variant against each registry.
  const variants = bffStripVariants(url);
  let matchedService;
  let matchedLocal;
  for (const v of variants) {
    if (!matchedService && serviceRoutes.has(v)) matchedService = serviceRoutes.get(v);
    if (!matchedLocal && localRoutes.has(v)) matchedLocal = localRoutes.get(v);
  }

  if (!matchedService && !matchedLocal) {
    findings.push({
      severity: "P1",
      file: API_FILE,
      line: fn.line,
      message: `backend_missing: ${fn.name} calls ${method} ${call.urlRaw} but no service route or Next handler registers ${url}`,
      evidence: `(searched services/*/src/routes/* and apps/web/src/app/api)`,
    });
    return findings;
  }

  // Method-mismatch: at least one registration exists, but not for this method.
  const allMethods = new Set([
    ...(matchedService || []),
    ...(matchedLocal || []),
  ]);
  if (!allMethods.has(method) && !allMethods.has("ALL")) {
    findings.push({
      severity: "P1",
      file: API_FILE,
      line: fn.line,
      message: `method_mismatch: ${fn.name} calls ${method} ${call.urlRaw} but only [${[...allMethods].sort().join(", ")}] registered for ${url}`,
      evidence: `(call.method=${method}, registered=${[...allMethods].sort().join(",")})`,
    });
  }
  return findings;
}

// -- Drive ------------------------------------------------------------------
function main() {
  if (!ARG_QUIET) process.stderr.write("check-backend-parity: scanning api surface…\n");

  const findings = [];
  if (!existsSync(path.join(ROOT, API_FILE))) {
    findings.push({
      severity: "P0", file: API_FILE, line: 0,
      message: `Cannot read api index file at ${API_FILE}`,
      evidence: "missing file",
    });
  } else {
    const { fns } = parseApiSurface();
    const serviceRoutes = collectServiceRoutes();
    const localRoutes = collectLocalApiRoutes();

    for (const fn of fns) {
      if (ALLOW_FNS.has(fn.name)) continue;
      const calls = extractCalls(fn.body);

      // 1) Frontend stub?
      if (calls.length === 0 && isFrontendStub(fn.body)) {
        findings.push({
          severity: "P1",
          file: API_FILE,
          line: fn.line,
          message: `frontend_stub: ${fn.name} returns a literal — no fetch / call / viaService / unavailable`,
          evidence: shortExcerpt(fn.body),
        });
        continue;
      }
      // 2) Per-call backend_missing / method_mismatch
      for (const call of calls) {
        findings.push(...checkOne(fn, call, serviceRoutes, localRoutes));
      }
    }
  }

  return emit(findings);
}

function shortExcerpt(body) {
  return body.split("\n").slice(0, 3).join(" ").replace(/\s+/g, " ").slice(0, 200);
}

function summarize(findings) {
  const summary = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of findings) summary[f.severity.toLowerCase()]++;
  return summary;
}

function emit(findings) {
  const summary = summarize(findings);
  const payload = {
    script: "check-backend-parity",
    ran_at: null,
    findings,
    summary,
  };
  // Always write the .sweep findings file.
  const sweepDir = path.join(ROOT, ".sweep");
  if (!existsSync(sweepDir)) mkdirSync(sweepDir, { recursive: true });
  const outFile = path.join(sweepDir, "findings-backend-parity.json");
  writeFileSync(outFile, JSON.stringify(payload, null, 2) + "\n", "utf8");

  if (ARG_JSON) {
    process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
  } else {
    if (!ARG_QUIET) process.stderr.write(`check-backend-parity: ${findings.length} findings → ${path.relative(ROOT, outFile)}\n`);
    for (const f of findings) {
      process.stdout.write(`[${f.severity}] ${f.file}:${f.line}  ${f.message}\n`);
      if (f.evidence) process.stdout.write(`    > ${f.evidence}\n`);
    }
  }

  const fail = (summary.p0 + summary.p1) > 0;
  if (!ARG_JSON) {
    process.stdout.write(fail
      ? `\nFAIL: backend-parity (P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3})\n`
      : `\nPASS: backend-parity (no P0/P1 findings)\n`);
  }
  process.exit(fail ? 1 : 0);
}

main();
