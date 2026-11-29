#!/usr/bin/env node
/**
 * Production surface-contract auditor.
 *
 * For every api.<method>(...) call site inside apps/web/src or apps/mobile/src,
 * resolve the matching definition in apps/web/src/lib/api/index.ts and verify:
 *
 *   - it actually performs a fetch (not just resolves a literal or a fixture),
 *   - it points at a path that is wired:
 *       /api/bff/<svc>/...          → BFF proxy → a real services/<svc>-svc route
 *       /api/<svc>/<rest>           → resolves to services/<svc>-svc route
 *       /api/<rest> with no service → a Next route at apps/web/src/app/api/<rest>/route.ts
 *
 * Severity:
 *   P0 — body returns `fx.*`, `Promise.resolve(...)`, `[]`, `ok<...>({...})`
 *        with no fetch / viaService / viaServiceWrite / call(), or generates a
 *        `${Date.now()}` id while returning a synthetic "saved" / "ok" envelope.
 *   P1 — body calls /api/... but no Next route handler matches AND no service
 *        route registers it (orphan client request).
 *   P1 — viaService("svc", "/api/<svc>/...") with no registered route file under
 *        services/<svc>-svc/src/.
 *
 * Conventions: see scripts/check-admin-e2e-wiring.mjs for the in-repo style
 *              this script extends (plain ESM, node-only, deterministic output).
 *
 * Flags: --json  --quiet  (see check-prod-gaps.mjs).
 * Exit code: 1 if any P0/P1 finding, 0 otherwise.
 * Writes findings to .sweep/findings-prod-surface-contract.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const FINDINGS_OUT = path.join(root, ".sweep", "findings-prod-surface-contract.json");

const EXCLUDE_DIRS = new Set([
  "node_modules", ".next", ".turbo", "dist", "build", ".git", "coverage",
  "__tests__", "__mocks__", ".storybook", ".sweep",
  "e2e", "docs", "design_handoff_aivo_lms", "ops", ".github",
]);
const EXCLUDE_NAME_RE = /(\.test|\.spec|\.stories)\.(ts|tsx|js|jsx|mjs|cjs)$/;
const SCRIPTS_DIR_RE = /(^|\/)scripts\/check-[^/]+\.mjs$/;
const NESTED_SCRIPTS_RE = /(^|\/)(?:packages|apps|services)\/[^/]+\/scripts\//;

// Allowlist: api methods whose body is intentionally a contract-only stub that
// returns `unavailable<>(...)` — these are NOT fake successes; they document
// "this surface needs a learner-scoped backend" or "this provider isn't wired
// yet". The whole point of the check is to flag fake SUCCESSES; explicit
// unavailable returns are the right shape. Add an api name here ONLY when the
// definition delegates to `unavailable<>(...)` (grep before adding!).
const STUB_UNAVAILABLE_ALLOW = new Set([
  // (intentionally empty — the check looks for `unavailable<...>(` directly,
  // so a true stub is auto-allowed without listing it. Keep the seam.)
]);

// Allowlist: exports from api/index.ts that are NOT api.* network methods but
// pure, synchronous helpers (normalizers, mappers, operation-key generators)
// that real api methods delegate to. They legitimately have no fetch/viaService
// because they never touch the network. A name belongs here ONLY if it is a
// synchronous helper (returns a concrete value, not a Promise) and is never
// invoked through the `api.<name>(` namespace. The guard below only
// short-circuits when the body has NO network dispatch AND NO fake-success shape,
// so this seam cannot be abused to hide a fake-success
// method (the moment a listed name returns ok({...})/Promise.resolve/fx.*/a
// `${Date.now()}` id, it is classified — and flagged — normally).
const PURE_HELPER_ALLOW = new Set([
  "isAuthoritativePolicyDenial",
  "normalizeDistrictSettings", // fills DistrictSettings wire defaults; getDistrictSettings (a real viaService method) calls it
  "iepArtifactUrl", // pure same-origin URL builder for the signed-artifact download <a href> (the GET route streams the attachment; an anchor, not a fetch)
  "adaptRecommendation", // pure brain_recommendations row → Recommendation mapper; listRecommendations (a real viaService method) maps every row through it, and it is exported only so its mapping table is unit-tested
  "homeworkChatFailureOf", // pure reader of the typed homework-help-availability/1 block on a failed sendHomeworkMessage result (lib/api/homework-help.ts); no request of its own
  "adaptHomeworkReply", // pure homework wire → HomeworkReply mapper; sendHomeworkMessage (a real viaService method) adapts every reply through it, and it is exported only so its outcome/rung mapping is unit-tested
]);

// Allowlist: paths where a Next route handler is intentionally not present
// because the path is served by a downstream upstream we don't host. These all
// flow through /api/bff/<svc>/... and the BFF proxy handles them transparently.
const PATH_ALLOW_PREFIXES = [
  "/api/bff/",   // BFF proxy — verified separately below by checking service routes
  "/api/health", // generic infra probes
];

// Map from frontend `viaService("<key>", ...)` to the on-disk services/<dir>-svc
// directory. Source of truth: apps/web/src/lib/services/registry.ts.
const SVC_KEY_TO_DIR = {
  identity: "identity-svc",
  family: "family-svc",
  admin: "admin-svc",
  billing: "billing-svc",
  comms: "comms-svc",
  tutor: "tutor-svc",
  learning: "learning-svc",
  assessment: "assessment-svc",
  engagement: "engagement-svc",
  integrations: "integration-svc",   // env key: INTEGRATION_SVC_URL
  i18n: "i18n-svc",
  research: "research-svc",
  status: "status-page-svc",         // env key: STATUS_PAGE_SVC_URL
  reports: "reports-svc",
  recommendations: "recommendation-svc", // env key: RECOMMENDATION_SVC_URL
  governance: "data-governance-svc",     // env key: DATA_GOVERNANCE_SVC_URL
};

const rel = (...parts) => path.join(root, ...parts);
const fromRoot = (abs) => path.relative(root, abs).split(path.sep).join("/");

// ----- shared walker (memoized) ---------------------------------------------------

const walkCache = new Map();
function walk(dir) {
  if (walkCache.has(dir)) return walkCache.get(dir);
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { walkCache.set(dir, out); return out; }
  for (const e of entries) {
    if (EXCLUDE_DIRS.has(e.name)) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      out.push(...walk(full));
    } else if (e.isFile()) {
      if (EXCLUDE_NAME_RE.test(e.name)) continue;
      const r = fromRoot(full);
      if (SCRIPTS_DIR_RE.test(r) || NESTED_SCRIPTS_RE.test(r)) continue;
      out.push(full);
    }
  }
  walkCache.set(dir, out);
  return out;
}

const readCache = new Map();
function readText(file) {
  if (readCache.has(file)) return readCache.get(file);
  let t = "";
  try { t = fs.readFileSync(file, "utf8"); } catch { t = ""; }
  readCache.set(file, t);
  return t;
}

const findings = [];
function add(severity, file, line, message, evidence = "") {
  findings.push({ severity, file: fromRoot(file), line, message, evidence: evidence.slice(0, 240) });
}

// ----- 1) parse apps/web/src/lib/api/index.ts definitions -------------------------

const apiIndexPath = rel("apps/web/src/lib/api/index.ts");
const apiText = readText(apiIndexPath);
const apiLines = apiText.split("\n");

// A definition runs from `export const <name> = ...` (or async function) until
// the next top-level `export ` or `// ---------- ` section banner. We slice on
// line boundaries so each finding can carry an accurate line number.
const apiDefs = new Map(); // name → { line, endLine, body, raw, file }
const defRe = /^export\s+(?:const|async\s+function|function)\s+([A-Za-z_][A-Za-z0-9_]*)\s*[:=(]/;
const boundaryRe = /^(export\s+(?:const|async\s+function|function)\s+[A-Za-z_]|export\s+interface|export\s+type|\/\/\s*-{3,}|export\s*\{)/;
function parseDefs(lines, file, only = null) {
  let i = 0;
  while (i < lines.length) {
    const m = lines[i].match(defRe);
    if (m && (!only || only.has(m[1]))) {
      const name = m[1];
      const start = i;
      let j = i + 1;
      while (j < lines.length && !boundaryRe.test(lines[j])) j += 1;
      const slice = lines.slice(start, j).join("\n");
      apiDefs.set(name, { line: start + 1, endLine: j, body: slice, raw: slice, file });
      i = j;
    } else {
      i += 1;
    }
  }
}
parseDefs(apiLines, apiIndexPath);
// A one-line named value re-export of a sibling module
// (`export { a, b } from "./homework-help";`) makes `api.a` callable, so its
// definition is read from that module and judged by exactly the same rules,
// with findings reported against the file that defines it. `export type`,
// `export *` and multi-line lists are not followed (unchanged behaviour).
{
  const reexportRe = /^export\s*\{([^}]*)\}\s*from\s*["'](\.\/[\w./-]+)["']\s*;?\s*$/;
  for (const line of apiLines) {
    const m = line.match(reexportRe);
    if (!m) continue;
    const names = new Set(
      m[1].split(",").map((part) => part.trim()).filter((part) => part && !part.startsWith("type ") && !/\sas\s/.test(part)),
    );
    if (names.size === 0) continue;
    const base = path.join(path.dirname(apiIndexPath), m[2]);
    const file = [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")].find((candidate) => fs.existsSync(candidate));
    if (!file) continue;
    parseDefs(readText(file).split("\n"), file, names);
  }
}

// ----- 2) classify each definition body -------------------------------------------

// A definition is REAL when it dispatches through fetch/call/viaService/
// viaServiceWrite. Otherwise it must explicitly return an `unavailable<>` (stub)
// — anything else is a P0 fake-success.
const FAKE_INDICATORS = [
  // fixture-only or local-resolve returns with no fetch:
  { re: /=>\s*Promise\.resolve\s*\(/, msg: "returns Promise.resolve(...) literal — no fetch" },
  { re: /=>\s*ok\s*<[^>]*>\s*\(\s*\[\s*\]\s*\)/, msg: "returns ok([]) literal — no fetch" },
  { re: /=>\s*ok\s*<[^>]*>\s*\(\s*\{\s*[^}]*\}\s*\)\s*;?\s*$/m, msg: "returns ok({...}) literal — no fetch" },
  { re: /=>\s*resolve\s*\(/, msg: "returns scenario `resolve(...)` literal — no fetch" },
  { re: /=>\s*fx\./, msg: "returns fixture (fx.*) directly — no fetch" },
  { re: /id:\s*[`"']?[a-z]+-\$\{Date\.now\(\)\}/, msg: "synthesises an id via `${Date.now()}` — not a server id" },
  { re: /id:\s*[`"']?evt-\$\{Date\.now\(\)\}/, msg: "synthesises an event id via `${Date.now()}` — not a server id" },
];
// `<(?:[^<>]|<[^<>]*>)*>` accepts up to one level of nested generics so
// patterns like `call<Partial<SpecialNeedsData>>(...)` are recognised as real.
const GENERIC = "<(?:[^<>]|<[^<>]*>)*>";
const REAL_INDICATORS = [
  new RegExp(`\\bviaService(?:Write)?\\s*${GENERIC}`),
  new RegExp(`\\bcall\\s*${GENERIC}\\s*\\(`),
  /\bfetch\s*\(/,
  // downloadArtifact(path) is the streaming-export helper (real fetch +
  // attachment save in apps/web/src/lib/api/index.ts) — a real dispatch, and
  // its path is route-checked below exactly like call<>() paths.
  /\bdownloadArtifact\s*\(/,
  // assessmentRaw<T>(path) is the assessment-svc BFF dispatcher (real fetch in
  // apps/web/src/lib/api/index.ts; multipart + native service error codes that
  // the generic viaService envelope cannot carry). Its call-site paths are
  // route-checked by check-backend-parity against services/assessment-svc.
  new RegExp(`\\bassessmentRaw\\s*${GENERIC}`),
  new RegExp(`\\bunavailable\\s*${GENERIC}\\s*\\(`),
];

const realByName = new Map(); // name → { paths: string[], svc: string|null }
for (const [name, def] of apiDefs) {
  if (name === "SCENARIO") continue;
  const body = def.body;
  const isReal = REAL_INDICATORS.some((r) => r.test(body));
  // Pure synchronous helper (normalizer/mapper) — not part of the api.* network
  // surface. Skip classification ONLY when the body neither dispatches a network
  // call (isReal) NOR exhibits any fake-success shape (ok({...}), Promise.resolve,
  // fx.*, `${Date.now()}` ids …). If a name in this set is ever rewritten into a
  // real method or a fake success, the allowlist stops short-circuiting and the
  // body is classified normally — so this seam can never mask a defect.
  if (
    PURE_HELPER_ALLOW.has(name) &&
    !isReal &&
    !FAKE_INDICATORS.some((ind) => ind.re.test(body))
  ) {
    continue;
  }
  if (!isReal) {
    // Fake success — body returns fixture / literal with no network.
    for (const ind of FAKE_INDICATORS) {
      const m = body.match(ind.re);
      if (m) {
        const lineOffset = body.slice(0, m.index).split("\n").length - 1;
        add("P0", def.file ?? apiIndexPath, def.line + lineOffset, `api.${name}: ${ind.msg}`, m[0]);
        break;
      }
    }
    // Even with no indicator hit, a body with no fetch/call/viaService and no
    // explicit `unavailable<>` is a contract bug. Catch that too.
    if (!body.includes("unavailable<") && !FAKE_INDICATORS.some((i) => i.re.test(body))) {
      add("P0", def.file ?? apiIndexPath, def.line, `api.${name}: definition has no fetch / call / viaService / unavailable — silent stub`, body.split("\n")[0].trim());
    }
    continue;
  }
  // Real — extract the path(s) it calls.
  const paths = [];
  // viaService("svc", "/api/...", ...)  /  viaServiceWrite("svc", "/api/...", ...)
  // The generic may carry a nested generic (`<X, Y<Z>>`); allow one level of
  // nesting in the same way REAL_INDICATORS does above.
  const vs = new RegExp(
    `\\bviaService(?:Write)?\\s*${GENERIC}\\s*\\(\\s*\\n?\\s*["']([a-zA-Z_-]+)["']\\s*,\\s*\\n?\\s*([\`"'])((?:(?!\\2).)+)\\2`,
    "g",
  );
  let m;
  while ((m = vs.exec(body)) !== null) {
    paths.push({ svc: m[1], path: m[3] });
  }
  // call<...>("/api/...") — a Next-route call (apps/web/src/app/api/...).
  // The path may be a template literal with ${encodeURIComponent(id)} segments.
  const cc = new RegExp(`\\bcall\\s*${GENERIC}\\s*\\(\\s*([\`"'])((?:(?!\\1).)+)\\1`, "g");
  while ((m = cc.exec(body)) !== null) {
    paths.push({ svc: null, path: m[2] });
  }
  // bare fetch(apiUrl(`...`)) for the few hand-rolled call sites in this file
  const fc = /\bfetch\s*\(\s*apiUrl\s*\(\s*([`"'])((?:(?!\1).)+)\1/g;
  while ((m = fc.exec(body)) !== null) {
    paths.push({ svc: null, path: m[2] });
  }
  // downloadArtifact("/api/...") — streaming export downloads; the first
  // argument is a Next-route path, verified like call<>() paths.
  const da = /\bdownloadArtifact\s*\(\s*([`"'])((?:(?!\1).)+)\1/g;
  while ((m = da.exec(body)) !== null) {
    paths.push({ svc: null, path: m[2] });
  }
  realByName.set(name, paths);
}

// ----- 3) inventory of real routes (Next + service) --------------------------------

// Next route paths: /api/<a>/<b>/[id]/<c> from apps/web/src/app/api/**/route.ts.
const nextRoutes = new Set();
const apiRoot = rel("apps/web/src/app/api");
for (const f of walk(apiRoot)) {
  // Match on the normalized repo-relative path: walk() yields OS-native
  // separators, and on Windows the `\/route\.` test never matched, leaving
  // nextRoutes empty and flagging every Next-served api.* path as a P1.
  const r0 = fromRoot(f);
  if (!/\/route\.(ts|tsx)$/.test(r0)) continue;
  const r = r0.replace(/^apps\/web\/src\/app/, "").replace(/\/route\.(ts|tsx)$/, "");
  nextRoutes.add(r);
}

// Service route paths: scan services/*/src for `app.<method>("/api/...")` and
// `fastify.<method>("/api/...")`. Both styles appear; we accept either.
const serviceRoutes = new Set();
const serviceRoutesBySvc = new Map(); // svcDir -> Set<path>
const servicesRoot = rel("services");
{
  const svcDirs = fs.existsSync(servicesRoot)
    ? fs.readdirSync(servicesRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)
    : [];
  for (const svcDir of svcDirs) {
    const srcDir = path.join(servicesRoot, svcDir, "src");
    if (!fs.existsSync(srcDir)) continue;
    const bag = new Set();
    serviceRoutesBySvc.set(svcDir, bag);
    for (const f of walk(srcDir)) {
      if (!/\.(ts|js)$/.test(f)) continue;
      const text = readText(f);
      // First pass: capture file-local `const FOO = "/api/..."` definitions so
      // we can resolve template-literal route bases like `${base}/:id`.
      const constMap = new Map();
      const constRe = /\bconst\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*["'`](\/[A-Za-z0-9_\-/:.{}\[\]]+)["'`]/g;
      let cm;
      while ((cm = constRe.exec(text)) !== null) constMap.set(cm[1], cm[2]);
      // Route extractor — see notes above on multi-line and typed-generic forms.
      const routeRe = /\b(?:app|fastify|server|router)\s*\.(?:get|post|put|patch|delete)\s*(?:<[^]*?>)?\s*\(\s*["'`]([^"'`]+)["'`]/gm;
      let mm;
      while ((mm = routeRe.exec(text)) !== null) {
        let p = mm[1];
        if (!p.startsWith("/") && !p.startsWith("$")) continue;
        // Substitute file-local const bases (`${base}/:id` → `/api/foo/:id`).
        p = p.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_, n) => constMap.get(n) ?? `__SEG__`);
        if (!p.startsWith("/")) continue;
        bag.add(p);
        serviceRoutes.add(p);
      }
    }
  }
}

// ----- 4) verify each definition's path(s) ----------------------------------------

// A captured template path like `/api/parent/learners/${encodeURIComponent(id)}/pin`
// can't be matched literally — strip ${...} segments and try a prefix match
// against the registered route (which preserves [id] / :id placeholders).
function normaliseToSegments(p) {
  // Reduce both frontend call literals AND backend route patterns to a uniform
  // array of segments where placeholders ("any string") are represented as
  // `__SEG__` and a wildcard tail (Next [...slug]) as `__WILD__`. Strips query
  // strings and trailing slashes. (NOTE: replace `${…}` BEFORE stripping query
  // strings — a template like `${x ?? "y"}` contains a `?` we must not treat
  // as the URL query separator.)
  let s = p;
  // Strip `${...}` template substitutions; the inner expression may itself
  // contain one level of `{…}` (e.g. `${districtQs({ search })}`), so the
  // brace pattern allows a single nested pair.
  s = s.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, "__SEG__");
  s = s.replace(/\[\.\.\.[^\]]+\]/g, "__WILD__");                // Next [...slug]
  s = s.replace(/\[[^\]]+\]/g, "__SEG__");                        // Next [id]
  s = s.replace(/:[A-Za-z_][A-Za-z0-9_]*/g, "__SEG__");           // Fastify :id
  s = s.replace(/\?.*$/, "").replace(/\/+$/, "");
  return s.split("/").filter((x) => x !== "");
}
function segmentMatchesPair(a, b) {
  // Exact placeholder/literal match — `__SEG__` on either side wins.
  if (a === b) return true;
  if (a === "__SEG__" || b === "__SEG__") return true;
  if (a === "__WILD__" || b === "__WILD__") return true;
  // The call may glue a `__SEG__` onto a literal (e.g. `schools__SEG__` from a
  // `${districtQs(p)}` query-string interpolation). Accept a prefix/suffix
  // match against the corresponding literal route segment.
  const stripA = a.replace(/__SEG__/g, "");
  const stripB = b.replace(/__SEG__/g, "");
  return stripA === stripB && stripA.length > 0;
}
function segmentsMatch(callSegs, routeSegs) {
  // Both sides may carry __SEG__ placeholders — they match a literal in the
  // OTHER side. __WILD__ on either side absorbs the remaining tail.
  let i = 0;
  let j = 0;
  while (i < callSegs.length && j < routeSegs.length) {
    const a = callSegs[i];
    const b = routeSegs[j];
    if (a === "__WILD__" || b === "__WILD__") return true;
    if (!segmentMatchesPair(a, b)) return false;
    i += 1; j += 1;
  }
  return i === callSegs.length && j === routeSegs.length;
}
const nextRouteSegs = [...nextRoutes].map((r) => ({ raw: r, segs: normaliseToSegments(r) }));
const serviceRouteSegsByDir = new Map();
for (const [dir, bag] of serviceRoutesBySvc) {
  serviceRouteSegsByDir.set(dir, [...bag].map((r) => ({ raw: r, segs: normaliseToSegments(r) })));
}
const allServiceRouteSegs = [...serviceRoutes].map((r) => ({ raw: r, segs: normaliseToSegments(r) }));

function isAllowedPath(p) {
  return PATH_ALLOW_PREFIXES.some((pre) => p.startsWith(pre));
}

function matchesNextRoute(p) {
  const callSegs = normaliseToSegments(p);
  return nextRouteSegs.some(({ segs }) => segmentsMatch(callSegs, segs));
}

function matchesServiceRoute(p, svcDir) {
  const callSegs = normaliseToSegments(p);
  if (svcDir) {
    const list = serviceRouteSegsByDir.get(svcDir);
    if (!list) return false;
    return list.some(({ segs }) => segmentsMatch(callSegs, segs));
  }
  return allServiceRouteSegs.some(({ segs }) => segmentsMatch(callSegs, segs));
}

for (const [name, paths] of realByName) {
  const def = apiDefs.get(name);
  for (const { svc, path: rawPath } of paths) {
    const p = rawPath.trim();
    if (!p.startsWith("/")) continue;
    if (isAllowedPath(p)) continue;

    if (svc) {
      // The transport prepends /api/bff/<svc>; the path passed in starts with
      // /api/<svc>/... already (e.g. "/api/family/teacher/students"). Verify
      // the actual service registers a matching route.
      const svcDir = SVC_KEY_TO_DIR[svc];
      if (!svcDir) {
        add("P1", def.file ?? apiIndexPath, def.line, `api.${name}: viaService key "${svc}" is not in the service registry (apps/web/src/lib/services/registry.ts)`, p);
        continue;
      }
      // Admin-svc accepts the route both with the /api/admin-svc prefix and the
      // plain /admin prefix (some BFF forwards strip it). Try both.
      const candidates = [p];
      if (p.startsWith("/admin/")) candidates.push("/api/admin-svc" + p);
      if (p.startsWith("/api/admin-svc/")) candidates.push(p.replace("/api/admin-svc", ""));
      const ok = candidates.some((c) => matchesServiceRoute(c, svcDir));
      if (!ok) {
        add("P1", def.file ?? apiIndexPath, def.line, `api.${name}: path "${p}" is not registered by services/${svcDir}/src/routes/* (no app.<method>("${p}") found)`,
          `service key "${svc}" → services/${svcDir}`);
      }
    } else {
      // call<>("/api/...") → must land on a Next route under apps/web/src/app/api.
      if (!matchesNextRoute(p)) {
        add("P1", def.file ?? apiIndexPath, def.line, `api.${name}: path "${p}" has no Next route at apps/web/src/app/api/.../route.ts and no rewrite in next.config.mjs`,
          `looked for "/" + ${normaliseToSegments(p).join("/")}`);
      }
    }
  }
}

// ----- 5) flag api.* call sites that don't resolve to a known export --------------

// A call site like `api.foo()` whose export doesn't exist in index.ts is a dead
// call (compile would catch it, but a missing import would too — and the audit
// helps document the contract). Walk apps/web/src + apps/mobile/src.
const callSiteFiles = [];
for (const base of [rel("apps/web/src"), rel("apps/mobile/src")]) {
  if (!fs.existsSync(base)) continue;
  for (const f of walk(base)) {
    if (!/\.(ts|tsx|js|jsx)$/.test(f)) continue;
    // Skip the api index itself — it's the source of truth, not a caller.
    if (f === apiIndexPath) continue;
    callSiteFiles.push(f);
  }
}

const knownDefs = new Set(apiDefs.keys());
const callRe = /\bapi\.([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
for (const f of callSiteFiles) {
  const text = readText(f);
  if (!text.includes("api.")) continue;
  // Make sure this file actually imports `api` as a namespace; otherwise `api.`
  // could be a different identifier (Stripe's `api`, an axios `api`, etc).
  if (!/import\s+\*\s+as\s+api\s+from\s+["'][@\w./-]*api["']/.test(text)
   && !/import\s+\{\s*api\s*\}\s+from\s+["']/.test(text)) continue;
  const lines = text.split("\n");
  lines.forEach((line, idx) => {
    let m;
    while ((m = callRe.exec(line)) !== null) {
      const name = m[1];
      if (!knownDefs.has(name) && name !== "default") {
        add("P1", f, idx + 1, `call site api.${name}(...) has no matching export in apps/web/src/lib/api/index.ts`,
          line.trim().slice(0, 200));
      }
    }
  });
}

// ----- emit ------------------------------------------------------------------------

findings.sort((a, b) => {
  const sev = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (sev[a.severity] !== sev[b.severity]) return sev[a.severity] - sev[b.severity];
  if (a.file !== b.file) return a.file < b.file ? -1 : 1;
  return a.line - b.line;
});

const counts = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) counts[f.severity.toLowerCase()] += 1;

const payload = { script: "check-prod-surface-contract", ran_at: null, findings, summary: counts };

fs.mkdirSync(path.dirname(FINDINGS_OUT), { recursive: true });
fs.writeFileSync(FINDINGS_OUT, JSON.stringify(payload, null, 2) + "\n");

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
} else {
  if (!QUIET) {
    console.log(`[check-prod-surface-contract] ${apiDefs.size} api defs, ${realByName.size} real, ${nextRoutes.size} Next routes, ${serviceRoutes.size} service routes, ${callSiteFiles.length} call-site files`);
  }
  for (const f of findings) {
    console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
    if (f.evidence) console.log(`    > ${f.evidence}`);
  }
  const blocking = counts.p0 + counts.p1;
  const status = blocking ? "FAIL" : "PASS";
  console.log(`\n${status}: ${counts.total} finding(s) — P0=${counts.p0} P1=${counts.p1} P2=${counts.p2} P3=${counts.p3}. Written ${fromRoot(FINDINGS_OUT)}.`);
}

process.exit(counts.p0 + counts.p1 > 0 ? 1 : 0);
