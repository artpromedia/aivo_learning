#!/usr/bin/env node
/**
 * WS1 — machine-readable journey inventory generator + CI gate.
 *
 * FOUR-APP coverage (Finding D): apps/web, apps/platform-admin,
 * apps/help-center (Next.js App Router pages + API handlers) and apps/mobile
 * (screen registry). Each app's interactive surface is traced SEMANTICALLY to
 * its transport and store:
 *
 *   web            — api.* methods reachable from each page's import graph
 *                    (depth-limited BFS), classified by viaService/call/fetch
 *                    into service / next-local / none, with appendAudit
 *                    detection on resolved next-local handlers.
 *   platform-admin — named platform-api wrappers reachable from each page
 *                    (server getters → admin-svc et al. reads; client
 *                    bffGet/bffMutate wrappers → BFF → namespaced service).
 *   help-center    — fetch("/api/**") calls + persistence-lib functions
 *                    (support/feedback/content-service) reachable from each
 *                    page, resolved against the app's own route handlers.
 *   mobile         — screens from the App.tsx registry; api.* calls resolve
 *                    against the SAME apps/web api index (the @/ alias), so
 *                    web/mobile wire parity is measured, not assumed.
 *
 * Outputs (all deterministic — sorted, no timestamps — so gates can diff):
 *   docs/journey-inventory.json              — the full inventory
 *   docs/completion/route-control-contract.json — Phase-1 route/control
 *       contract: every route, API handler, screen and traced control with
 *       per-app + repo totals
 *   docs/completion/route-control-contract.md   — the human-readable matrix
 *
 * Modes:
 *   default   — GATE: regenerate in-memory, compare with the committed docs,
 *               write .sweep findings evidence, exit 1 on any P0/P1:
 *                 P1 drift        — a committed doc is stale (a route or
 *                                   control exists that the inventory lacks)
 *                 P1 unclassified — a new top-level segment has no persona
 *                 P1 dangling     — a page references api.<m> that has no
 *                                   export in apps/web/src/lib/api/index.ts
 *   --write   — regenerate AND update the committed docs.
 *   --json / --quiet — same semantics as the sibling check-* auditors.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { nextRouteHandlerMethods } from "./release/next-route-handlers.mjs";
import { readListedDir, readListedFile } from "./ci/listed-files.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const WRITE = args.has("--write");
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const APP_DIR = path.join(root, "apps", "web", "src", "app");
const SRC_DIR = path.join(root, "apps", "web", "src");
const API_INDEX = path.join(root, "apps", "web", "src", "lib", "api", "index.ts");
const PA_SRC = path.join(root, "apps", "platform-admin", "src");
const PA_APP = path.join(PA_SRC, "app");
const PA_API_INDEX = path.join(PA_SRC, "lib", "platform-api", "index.ts");
const PA_API_SERVER = path.join(PA_SRC, "lib", "platform-api", "server.ts");
const HC_SRC = path.join(root, "apps", "help-center", "src");
const HC_APP = path.join(HC_SRC, "app");
const MOBILE_SRC = path.join(root, "apps", "mobile", "src");
const MOBILE_APP_TSX = path.join(root, "apps", "mobile", "App.tsx");
const DOC_OUT = path.join(root, "docs", "journey-inventory.json");
const CONTRACT_JSON_OUT = path.join(root, "docs", "completion", "route-control-contract.json");
const CONTRACT_MD_OUT = path.join(root, "docs", "completion", "route-control-contract.md");
const FINDINGS_OUT = path.join(root, ".sweep", "findings-journey-inventory.json");

const readText = (f) => fs.readFileSync(f, "utf8");
const fromRoot = (f) => path.relative(root, f).replaceAll("\\", "/");

// ── persona contract ─────────────────────────────────────────────────────────
// Route groups and top-level segments map to the persona that reaches them.
// A NEW top-level segment MUST be added here (or the gate fails P1) — that is
// the point: nobody ships a surface without declaring who it is for.
// `(iep-workspace)` is the learner IEP workspace split out of `(staff)` so its
// gate can also admit the school-console SPED roles (apps/web
// lib/iep/workspaceAccess.ts); it is still a staff surface.
const GROUP_PERSONAS = { "(auth)": "public", "(marketing)": "public", "(approved-marketing)": "public", "(staff)": "staff", "(iep-workspace)": "staff" };
const SEGMENT_PERSONAS = {
  "": "public",
  learner: "learner",
  quiz: "learner",
  parent: "parent",
  // Canonical IEP family surface (/family/[learnerId]/iep) — parent/guardian
  // projection of the canonical plane, flag-gated by iep_canonical_cutover.
  family: "parent",
  onboarding: "parent",
  // S14 sponsor voucher redemption entry (/redeem) — family/parent flow.
  redeem: "parent",
  caregiver: "caregiver",
  // CMP10 Community Facilitator cohort workspace (/facilitator) — gated to
  // community_facilitator and sponsor/district admins.
  facilitator: "any_authenticated",
  // W5 student participation view (/student/[learnerId]/plan) — the eligible
  // student's own-plan projection, scoped to the transition-authority reads.
  student: "learner",
  teacher: "teacher",
  therapist: "therapist",
  assessment: "any_authenticated",
  "profile-review": "staff",
  // School-proctored Discovery runner (/discovery/[learnerId]): role-gated to
  // a linked teacher, a school admin or a SPED lead. A district admin sets the
  // policy and never runs it; parents and learners have their own runners.
  discovery: "staff",
  legal: "public",
  invite: "public",
  "accept-invite": "public",
  // District administrator invitation entry (DISTRICT_ADMIN invites only), reached from the
  // invite link before sign-in, like /invite and /accept-invite.
  "district-access": "public",
  "design-system": "internal",
  // Account security center (ADR 0022) — any signed-in adult manages their
  // own sign-in methods; learners never see it (adult-gated in the page).
  account: "any_authenticated",
  // §17 control-plane hand-off interstitial (red-team WS-R1/round 3): shown
  // to a credential-verified PLATFORM identity that knocked on a customer
  // door — sessionless by design (the customer app never holds a platform
  // session), so the surface itself is public; the door it names is only
  // disclosed behind the sealed platform-surface notice.
  "platform-handoff": "public",
  // Paid-campaign landing (/start, design_handoff_family_landing): a public
  // acquisition page that only hands off to the app-host signup.
  start: "public",
  // Safety notice a responsible adult opens from the notifier's link
  // (/safety/notice/[reviewId]): session-gated and self-scoped — a guardian
  // or an assigned counselor sees only their own notification rows.
  safety: "any_authenticated",
  // Public calibrated N=47 Before/After disability outcomes dashboard (/case-study)
  // built exclusively from FERPA Safe Harbor k>=5 synthetic twin aggregates.
  "case-study": "public",
  // Platform console sandbox for Virtual Brain check-in walkthroughs (/console/pilot-monitor).
  console: "staff",
  // Standalone printable 1-page investor outcome brief (/investor-teaser, rewritten from /admin/investor-teaser).
  "investor-teaser": "internal",
  // Adult workspace (/adult-workspace, design adult-journeys afb50e5c): the
  // signed-in adult's cross-role chooser/workspace (invitations, school-staff
  // selection, authority grants). Any signed-in adult reaches it; learners are
  // redirected to their role home in the page (adult-gated, like /account).
  // Its A1 entry renders signed-out only to hand off to /signin.
  "adult-workspace": "any_authenticated",
  // Pre-learner assessment preparation opened from an emailed request link
  // (/assessment-request/[token], prelearner 9d4f595c): the unguessable token
  // is the capability, a session is optional (the invited adult may not have
  // an account yet) — a public token-link surface like /invite.
  "assessment-request": "public",
  // Discovery preparation workspace (/discovery-preparation/[learnerId],
  // prelearner 9d4f595c): session-gated in the page to a parent, a teacher,
  // or the learner themself (self-scoped) — no single role owns it.
  "discovery-preparation": "any_authenticated",
  // LTI 1.3 browser surfaces (/lti/launch, /lti/deep-link,
  // /lti/activities/[assignmentId]): reached from an LMS launch that has
  // already minted an AIVO session. Each page refuses without a session and
  // behind the per-tenant lti13 flag; deep-link additionally requires an
  // instructor role, activities serve the launched learner or teacher.
  lti: "any_authenticated",
};
function personaFor(fileAbs, routeSegments) {
  const rel = fromRoot(fileAbs);
  for (const [group, persona] of Object.entries(GROUP_PERSONAS)) {
    if (rel.includes(`/app/${group}/`)) return persona;
  }
  const top = routeSegments[0] ?? "";
  if (top === "admin") {
    const second = routeSegments[1] ?? "";
    if (second.startsWith("district")) return "district_admin";
    if (second.startsWith("school")) return "school_admin";
    return "org_admin";
  }
  return SEGMENT_PERSONAS[top] ?? null;
}

// ── route discovery ──────────────────────────────────────────────────────────
// The app root must exist. A directory below it came from a listing and may
// have been removed since (scripts/ci/listed-files.mjs).
function findPages(dir, segs = [], out = [], list = fs.readdirSync) {
  for (const entry of list(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === "api" && segs.length === 0) continue; // route handlers, not pages
      findPages(path.join(dir, entry.name), [...segs, entry.name], out, readListedDir);
    } else if (entry.name === "page.tsx" || entry.name === "page.ts") {
      const routeSegs = segs.filter((s) => !(s.startsWith("(") && s.endsWith(")")));
      out.push({ file: path.join(dir, entry.name), route: "/" + routeSegs.join("/"), routeSegs });
    }
  }
  return out;
}

// ── api/index.ts definition parse ────────────────────────────────────────────
function parseApiDefs() {
  const text = readText(API_INDEX);
  const defs = parseApiDeclarations(text);
  // Split API modules can expose named exports through the index. Resolve
  // the declaration where its transport call is defined.
  const namedReExport = /^export\s+\{([^}]+)\}\s+from\s+["'](\.[^"']+)["']/gm;
  for (const [, specifiers, spec] of text.matchAll(namedReExport)) {
    const source = resolveImport(spec, API_INDEX);
    if (!source) continue;
    const declarations = parseApiDeclarations(readText(source));
    for (const specifier of specifiers.split(",")) {
      const match = specifier.trim().match(/^([A-Za-z_]\w*)(?:\s+as\s+([A-Za-z_]\w*))?$/);
      if (!match) continue;
      const [, name, alias = name] = match;
      const declaration = declarations.get(name);
      if (declaration) defs.set(alias, declaration);
    }
  }
  return defs;
}

function parseApiDeclarations(text) {
  const defs = new Map();
  const defRe = /^export\s+(?:const\s+([A-Za-z_][A-Za-z0-9_]*)\s*=|(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\()/gm;
  const starts = [];
  let m;
  while ((m = defRe.exec(text)) !== null) starts.push({ name: m[1] ?? m[2], idx: m.index });
  // Strip the generic type-argument list that may sit between a transport
  // helper and its call parens BEFORE classifying. The old inline matcher
  // `(?:<[^>]*>)?` could not span a NESTED generic — `viaService<Partial<T>,
  // T>(...)` halts at the first inner `>`, matches neither branch, and the
  // control silently lands in the `none` bucket. 22 genuinely service-wired
  // controls were mis-reported as unwired this way (and the summary never
  // disclosed a `none` count, so nobody saw it). Handles three levels of
  // nesting, which covers every shape in api/index.ts, including multi-line
  // `call<{...Record<string, Foo<T>>}>(...)` literals.
  const GENERIC_ARGS = "<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>";
  const stripGenerics = (s) =>
    s.replace(
      new RegExp(`\\b(viaServiceWrite|viaService|callDownload|call|downloadArtifact)\\s*${GENERIC_ARGS}`, "g"),
      "$1",
    );
  starts.forEach((s, i) => {
    const body = stripGenerics(text.slice(s.idx, i + 1 < starts.length ? starts[i + 1].idx : text.length));
    const svc = body.match(/\bviaService(?:Write)?\s*\(\s*["'`]([a-z0-9-]+)["'`]/);
    const pathLit = body.match(/["'`](\/api\/[^"'`\s]+)/);
    let wire = "none";
    let service = null;
    if (svc) {
      wire = "service";
      service = svc[1];
    } else if (/\bcall(?:Download)?\s*\(/.test(body) || /\bdownloadArtifact\s*\(/.test(body) || /\bfetch\s*\(/.test(body)) {
      // downloadArtifact wraps fetch against a Next handler — it was missing
      // from this list, so exportTrace landed in `none`.
      wire = "next-local";
    } else if (pathLit) {
      // Pure href builders (e.g. iepArtifactUrl) return an /api/** path for an
      // <a href> download. The transport is the browser's own navigation to the
      // Next route handler — that IS a wire, not an unwired control.
      wire = "next-local";
    }
    defs.set(s.name, { wire, service, path: pathLit ? pathLit[1] : null });
  });
  return defs;
}

// Controls that legitimately terminate in the client (no backend seam at all).
// Every entry needs a justification; an UNLISTED `wire: none` control fails
// the gate as P1 — after the classifier fix above, `none` means "this api
// method reaches no transport", which is either dead code or a masked defect.
const UNWIRED_ALLOWLIST = new Map([
  // e.g. ["copyToClipboard", "pure browser API, no server effect"],
]);

// ── import graph BFS (page → components → api.* references) ─────────────────
const IMPORT_RE = /import\s+[^"']*from\s+["']([^"']+)["']/g;
const API_NS_RE = /import\s+\*\s+as\s+api\s+from\s+["'][@\w./-]*api["']|import\s+\{\s*api\s*\}\s+from\s+["']/;
const API_CALL_RE = /\bapi\.([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;

function resolveImport(spec, fromFile) {
  let base = null;
  if (spec.startsWith("@/")) base = path.join(SRC_DIR, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(fromFile), spec);
  else return null; // package import
  for (const cand of [base, `${base}.tsx`, `${base}.ts`, path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

function collectApiMethods(pageFile, maxDepth = 4) {
  const methods = new Set();
  const visited = new Set();
  let frontier = [pageFile];
  for (let depth = 0; depth <= maxDepth && frontier.length; depth++) {
    const next = [];
    for (const file of frontier) {
      if (visited.has(file)) continue;
      visited.add(file);
      let text;
      try {
        text = readText(file);
      } catch {
        continue;
      }
      if (API_NS_RE.test(text)) {
        let m;
        while ((m = API_CALL_RE.exec(text)) !== null) methods.add(m[1]);
      }
      let im;
      while ((im = IMPORT_RE.exec(text)) !== null) {
        const resolved = resolveImport(im[1], file);
        if (resolved && !visited.has(resolved) && resolved.startsWith(SRC_DIR)) next.push(resolved);
      }
    }
    frontier = next;
  }
  return [...methods].sort();
}

// ── next-local handler resolution + audit signal ─────────────────────────────
function resolveNextRoute(apiPath) {
  // "/api/foo/${id}/bar" → segments; template holes match [param] dirs (or any dir).
  const segs = apiPath.replace(/^\/api\//, "").replace(/\$\{[^}]*\}/g, "[hole]").split("/").filter(Boolean);
  let dirs = [path.join(APP_DIR, "api")];
  for (const seg of segs) {
    const nextDirs = [];
    for (const d of dirs) {
      if (!fs.existsSync(d)) continue;
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const isParam = entry.name.startsWith("[");
        if (entry.name === seg || (seg === "[hole]" && isParam) || (isParam && seg !== "[hole]")) {
          nextDirs.push(path.join(d, entry.name));
        }
      }
    }
    dirs = nextDirs;
    if (!dirs.length) return null;
  }
  for (const d of dirs) {
    const route = path.join(d, "route.ts");
    if (fs.existsSync(route)) return route;
  }
  return null;
}

const auditCache = new Map();
function handlerAudits(routeFile) {
  if (!auditCache.has(routeFile)) auditCache.set(routeFile, /\bappendAudit\s*\(/.test(readText(routeFile)));
  return auditCache.get(routeFile);
}

// ── generic helpers shared by the non-web app tracers ────────────────────────

/**
 * The HTTP methods a Next.js route handler exports, in every form the App
 * Router accepts: `export (async) function GET`, `export const GET = ...`
 * (also let/var, with or without a type annotation), `export { handler as
 * GET, POST }` and module re-exports. Sorted, de-duplicated (T5: the function
 * form alone left `"methods": []` for seven const-exported handlers). The
 * reading is shared with the release-gate auditors:
 * scripts/release/next-route-handlers.mjs.
 */
function routeHandlerMethods(text, filePath) {
  return nextRouteHandlerMethods(text, { filePath });
}

/** Walk an App Router tree for page + API-handler files. */
function findNextFiles(appDir) {
  const pages = [];
  const apis = [];
  const walkDir = (dir, segs) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walkDir(full, [...segs, entry.name]);
      } else if (entry.name === "page.tsx" || entry.name === "page.ts") {
        const routeSegs = segs.filter((s) => !(s.startsWith("(") && s.endsWith(")")));
        pages.push({ file: full, route: "/" + routeSegs.join("/"), routeSegs });
      } else if (entry.name === "route.ts" || entry.name === "route.tsx") {
        const routeSegs = segs.filter((s) => !(s.startsWith("(") && s.endsWith(")")));
        const text = readListedFile(full);
        if (text === null) continue; // listed, then removed: nothing to scan
        apis.push({ file: full, route: "/" + routeSegs.join("/"), methods: routeHandlerMethods(text, full) });
      }
    }
  };
  walkDir(appDir, []);
  pages.sort((a, b) => (a.route < b.route ? -1 : 1));
  apis.sort((a, b) => (a.route < b.route ? -1 : 1));
  return { pages, apis };
}

/** BFS a page's import graph inside srcDir, returning visited file texts. */
function bfsTexts(entryFile, srcDir, maxDepth = 4) {
  const texts = [];
  const visited = new Set();
  let frontier = [entryFile];
  for (let depth = 0; depth <= maxDepth && frontier.length; depth++) {
    const next = [];
    for (const file of frontier) {
      if (visited.has(file)) continue;
      visited.add(file);
      let text;
      try {
        text = readText(file);
      } catch {
        continue;
      }
      texts.push({ file, text });
      let im;
      const re = new RegExp(IMPORT_RE.source, "g");
      while ((im = re.exec(text)) !== null) {
        const spec = im[1];
        let base = null;
        if (spec.startsWith("@/")) base = path.join(srcDir, spec.slice(2));
        else if (spec.startsWith(".")) base = path.resolve(path.dirname(file), spec);
        else continue;
        for (const cand of [base, `${base}.tsx`, `${base}.ts`, path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
          if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
            if (!visited.has(cand) && cand.startsWith(srcDir)) next.push(cand);
            break;
          }
        }
      }
    }
    frontier = next;
  }
  return texts;
}

// ── platform-admin: wrapper catalogs (client BFF + server reads) ─────────────

/** Parse lib/platform-api/index.ts: name → {kind, method, path, service}. */
function parsePlatformClientDefs() {
  if (!fs.existsSync(PA_API_INDEX)) return new Map();
  const text = readText(PA_API_INDEX);
  const defs = new Map();
  const defRe = /^export\s+const\s+([A-Za-z_][A-Za-z0-9_]*)\s*=/gm;
  const starts = [];
  let m;
  while ((m = defRe.exec(text)) !== null) starts.push({ name: m[1], idx: m.index });
  starts.forEach((s, i) => {
    const body = text.slice(s.idx, i + 1 < starts.length ? starts[i + 1].idx : text.length);
    const mut = body.match(/\bbffMutate(?:<[^>]*>)?\s*\(\s*"(POST|PUT|PATCH|DELETE)"\s*,\s*(?:`([^`]+)`|"([^"]+)")/);
    const get = body.match(/\bbffGet(?:<[^>]*>)?\s*\(\s*(?:`([^`]+)`|"([^"]+)")/);
    if (mut) {
      const p = (mut[2] ?? mut[3] ?? "").replace(/\$\{[^}]*\}/g, "*");
      defs.set(s.name, { kind: "mutation", method: mut[1], path: p, service: p.split("/")[0] || null });
    } else if (get) {
      const p = (get[1] ?? get[2] ?? "").replace(/\$\{[^}]*\}/g, "*");
      defs.set(s.name, { kind: "read", method: "GET", path: p, service: p.split("/")[0] || null });
    }
  });
  return defs;
}

/** Parse lib/platform-api/server.ts: getter name → {service, path}. */
function parsePlatformServerDefs() {
  if (!fs.existsSync(PA_API_SERVER)) return new Map();
  const text = readText(PA_API_SERVER);
  const defs = new Map();
  const defRe = /^export\s+(?:const|async\s+function|function)\s+([A-Za-z_][A-Za-z0-9_]*)/gm;
  const starts = [];
  let m;
  while ((m = defRe.exec(text)) !== null) starts.push({ name: m[1], idx: m.index });
  starts.forEach((s, i) => {
    const body = text.slice(s.idx, i + 1 < starts.length ? starts[i + 1].idx : text.length);
    const call =
      body.match(/\bread(?:Source)?\s*(?:<[^>]*>)?\s*\(\s*\{?\s*(?:svc:\s*)?["'`]([a-z-]+)["'`]\s*,?\s*(?:path:\s*)?[`"']([^`"']+)[`"']/) ??
      body.match(/\bsvcJson(?:Meta)?\s*\(\s*["'`]([a-z-]+)["'`]\s*,\s*[`"']([^`"']+)[`"']/);
    if (call) {
      defs.set(s.name, { kind: "read", method: "GET", service: call[1], path: call[2].replace(/\$\{[^}]*\}/g, "*") });
    }
  });
  return defs;
}

/** Service-registry key → owning backend service directory. */
const PA_SERVICE_STORE = {
  admin: "services/admin-svc",
  audit: "services/audit-svc",
  billing: "services/billing-svc",
  identity: "services/identity-svc",
  "model-serving": "services/model-serving-svc",
  tutor: "services/tutor-svc",
};

const PA_PERSONAS = (route) =>
  route === "/" || route.startsWith("/login") ? "public" : route === "/platform/denied" ? "operator" : "operator";

function tracePlatformAdmin() {
  const { pages, apis } = findNextFiles(PA_APP);
  const clientDefs = parsePlatformClientDefs();
  const serverDefs = parsePlatformServerDefs();
  const routes = pages.map(({ file, route }) => {
    const texts = bfsTexts(file, PA_SRC);
    const controls = new Map();
    for (const { text } of texts) {
      // Named identifiers invoked anywhere in the tree that match a wrapper.
      for (const [name, def] of clientDefs) {
        if (controls.has(name)) continue;
        if (new RegExp(`\\b${name}\\s*\\(`).test(text)) {
          controls.set(name, {
            name,
            kind: def.kind,
            wire: "bff-service",
            method: def.method,
            path: def.path,
            store: PA_SERVICE_STORE[def.service] ?? def.service,
          });
        }
      }
      for (const [name, def] of serverDefs) {
        if (controls.has(name)) continue;
        if (new RegExp(`\\b${name}\\s*\\(`).test(text)) {
          controls.set(name, {
            name,
            kind: "read",
            wire: "server-read",
            method: "GET",
            path: def.path,
            store: PA_SERVICE_STORE[def.service] ?? def.service,
          });
        }
      }
    }
    return {
      route,
      file: fromRoot(file),
      persona: PA_PERSONAS(route),
      controls: [...controls.values()].sort((a, b) => (a.name < b.name ? -1 : 1)),
    };
  });
  return {
    routes,
    apis: apis.map((a) => ({ route: a.route, file: fromRoot(a.file), methods: a.methods })),
    middleware: fs.existsSync(path.join(PA_SRC, "middleware.ts")),
  };
}

// ── help-center tracer ───────────────────────────────────────────────────────

// Persistence-lib functions that are DURABLE mutations/reads (store column).
const HC_LIB_FNS = new Map([
  ["createSupportRequest", { kind: "mutation", store: "help-center-db" }],
  ["createAttachment", { kind: "mutation", store: "object-storage" }],
  ["deleteUnassociatedAttachment", { kind: "mutation", store: "object-storage" }],
  ["getOwnSupportRequest", { kind: "read", store: "help-center-db" }],
  ["getRequestForConfirmation", { kind: "read", store: "help-center-db" }],
  ["recordFeedback", { kind: "mutation", store: "help-center-db" }],
  ["recordSearchFailure", { kind: "mutation", store: "help-center-db" }],
  ["listDrafts", { kind: "read", store: "help-center-db" }],
]);

const HC_PERSONA = (route) =>
  route.startsWith("/admin") ? "hc_editor" : route.startsWith("/requests") ? "authed_owner" : "public";

function traceHelpCenter() {
  const { pages, apis } = findNextFiles(HC_APP);
  const routes = pages.map(({ file, route }) => {
    const texts = bfsTexts(file, HC_SRC);
    const controls = new Map();
    for (const { text } of texts) {
      // Browser calls to the app's own route handlers.
      let m;
      const fetchRe = /fetch\s*\(\s*[`"'](\/api\/[^`"'\s?]+)/g;
      while ((m = fetchRe.exec(text)) !== null) {
        const p = m[1].replace(/\$\{[^}]*\}/g, "*");
        if (!controls.has(p)) controls.set(p, { name: p, kind: "call", wire: "next-local", path: p, store: "help-center-app" });
      }
      for (const [name, def] of HC_LIB_FNS) {
        if (controls.has(name)) continue;
        if (new RegExp(`\\b${name}\\s*\\(`).test(text)) {
          controls.set(name, { name, kind: def.kind, wire: "server-lib", path: null, store: def.store });
        }
      }
    }
    return {
      route,
      file: fromRoot(file),
      persona: HC_PERSONA(route),
      controls: [...controls.values()].sort((a, b) => (a.name < b.name ? -1 : 1)),
    };
  });
  return {
    routes,
    apis: apis.map((a) => ({ route: a.route, file: fromRoot(a.file), methods: a.methods })),
    middleware: fs.existsSync(path.join(HC_SRC, "middleware.ts")),
  };
}

// ── mobile tracer ────────────────────────────────────────────────────────────

function traceMobile(apiDefs) {
  const screens = [];
  const screensDir = path.join(MOBILE_SRC, "screens");
  const registered = new Set();
  const deepLinks = [];
  if (fs.existsSync(MOBILE_APP_TSX)) {
    const text = readText(MOBILE_APP_TSX);
    let m;
    const caseRe = /case\s+"([^"]+)"\s*:/g;
    while ((m = caseRe.exec(text)) !== null) registered.add(m[1]);
    const eqRe = /screen\s*===\s*"([^"]+)"/g;
    while ((m = eqRe.exec(text)) !== null) registered.add(m[1]);
    // Screens are rendered as JSX in the navigator's conditional trees
    // (`body = <Rewards/>`, `role === "caregiver" ? <CaregiverHome/> : …`) —
    // any PascalCase component RENDERED by App.tsx is a registered screen.
    const jsxRe = /<([A-Z][A-Za-z0-9_]*)\b/g;
    while ((m = jsxRe.exec(text)) !== null) registered.add(m[1]);
  }
  // Registry-driven navigation: every mobileScreen id in @aivo/nav-registry is
  // a registered destination, and deepLink entries are the documented links.
  const registryFile = path.join(root, "packages", "nav-registry", "src", "registry.ts");
  if (fs.existsSync(registryFile)) {
    const text = readText(registryFile);
    let m;
    const msRe = /mobileScreen:\s*"([^"]+)"/g;
    while ((m = msRe.exec(text)) !== null) registered.add(m[1]);
    const dlRe = /deepLink:\s*"([^"]+)"/g;
    while ((m = dlRe.exec(text)) !== null) deepLinks.push(m[1]);
  }
  deepLinks.sort();

  // Sub-screens (PinGate inside Login, canonical variants inside their parent
  // screens) register through REACHABILITY: the mobile import graph rooted at
  // App.tsx. A screen file no path reaches is dead code and stays
  // unregistered — that is a finding, not noise.
  const reachable = new Set();
  {
    const visited = new Set();
    let frontier = [MOBILE_APP_TSX];
    while (frontier.length) {
      const next = [];
      for (const file of frontier) {
        if (visited.has(file)) continue;
        visited.add(file);
        let text;
        try {
          text = readText(file);
        } catch {
          continue;
        }
        let im;
        const re = /import\s+[^"']*from\s+["']([^"']+)["']/g;
        while ((im = re.exec(text)) !== null) {
          const spec = im[1];
          let base = null;
          if (spec.startsWith("@mobile/")) base = path.join(MOBILE_SRC, spec.slice(8));
          else if (spec.startsWith(".")) base = path.resolve(path.dirname(file), spec);
          else continue;
          for (const cand of [base, `${base}.tsx`, `${base}.ts`, path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
            if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
              if (!visited.has(cand)) next.push(cand);
              break;
            }
          }
        }
      }
      frontier = next;
    }
    for (const f of visited) reachable.add(f);
  }
  if (fs.existsSync(screensDir)) {
    for (const entry of fs.readdirSync(screensDir).sort()) {
      const nm = /^([A-Za-z0-9_-]+)\.tsx$/.exec(entry);
      if (!nm) continue;
      const file = path.join(screensDir, entry);
      // Mobile aliases @/ → apps/web/src, so api.* resolves against the SAME
      // web api catalog — wire parity is measured on the shared definitions.
      // Gated the same way the web-side collectApiMethods() gates: a variable
      // literally named `api` only means "the shared index.ts catalog" when
      // it is imported from that barrel (API_NS_RE). A file that imports
      // `* as api` from a split module (e.g. "@/lib/api/learner-recognition",
      // aliased to `api` on purpose so mobile:parity:strict can compare call
      // shape against its web twin) is not making an index.ts call at all,
      // and scanning it here would be a false "dangling" positive the web
      // side already knows to skip.
      const texts = bfsTexts(file, MOBILE_SRC, 2);
      const methods = new Set();
      for (const { text } of texts) {
        if (!API_NS_RE.test(text)) continue;
        let m2;
        const callRe = new RegExp(API_CALL_RE.source, "g");
        while ((m2 = callRe.exec(text)) !== null) methods.add(m2[1]);
      }
      const controls = [...methods].sort().map((name) => {
        const def = apiDefs.get(name);
        if (!def) return { name, wire: "dangling", store: null, path: null };
        return {
          name,
          wire: def.wire,
          store: def.wire === "service" ? `services/${def.service}-svc` : def.wire === "next-local" ? "web-bff" : null,
          path: def.path,
        };
      });
      const isRegistered =
        registered.has(nm[1]) ||
        registered.has(nm[1].toLowerCase()) ||
        registered.has(nm[1].replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase()) ||
        reachable.has(file);
      screens.push({ screen: nm[1], file: fromRoot(file), registered: isRegistered, controls });
    }
  }
  return { screens, deepLinks: [...new Set(deepLinks)] };
}

// ── build ────────────────────────────────────────────────────────────────────
const findings = [];
const add = (severity, file, line, message, evidence) =>
  findings.push({ severity, file: fromRoot(file), line, message, ...(evidence ? { evidence } : {}) });

const apiDefs = parseApiDefs();
const pages = findPages(APP_DIR).sort((a, b) => (a.route < b.route ? -1 : 1));

const routes = pages.map(({ file, route, routeSegs }) => {
  const persona = personaFor(file, routeSegs);
  if (!persona) {
    add("P1", file, 1, `route ${route} has no persona mapping — add its top-level segment to SEGMENT_PERSONAS in this script`);
  }
  const methods = collectApiMethods(file).map((name) => {
    const def = apiDefs.get(name);
    if (!def) {
      add("P1", file, 1, `page references api.${name}(...) but apps/web/src/lib/api/index.ts exports no such method`);
      return { name, wire: "dangling", store: null, path: null, auditWired: null };
    }
    let store = null;
    let auditWired = null;
    if (def.wire === "service") {
      store = `services/${def.service}-svc`;
    } else if (def.wire === "next-local") {
      store = "web-bff";
      if (def.path) {
        const handler = resolveNextRoute(def.path);
        auditWired = handler ? handlerAudits(handler) : null;
      }
    }
    if (def.wire === "none" && !UNWIRED_ALLOWLIST.has(name)) {
      add(
        "P1",
        file,
        1,
        `control api.${name}(...) on ${route} is wire:none — it reaches no transport. ` +
          `Wire it, remove it, or allowlist it with a justification in UNWIRED_ALLOWLIST.`,
      );
    }
    return { name, wire: def.wire, store, path: def.path, auditWired };
  });
  return { route, file: fromRoot(file), persona: persona ?? "unclassified", controls: methods };
});

const summary = {
  routes: routes.length,
  personas: Object.fromEntries(
    [...new Set(routes.map((r) => r.persona))].sort().map((p) => [p, routes.filter((r) => r.persona === p).length]),
  ),
  controls: routes.reduce((n, r) => n + r.controls.length, 0),
  serviceWired: routes.reduce((n, r) => n + r.controls.filter((c) => c.wire === "service").length, 0),
  nextLocal: routes.reduce((n, r) => n + r.controls.filter((c) => c.wire === "next-local").length, 0),
  // Disclosed on purpose: this bucket was previously non-zero (22 classifier
  // false-negatives) and invisible — the summary published only the two happy
  // counts, so a wrong-but-stable inventory diffed clean forever.
  unwired: routes.reduce((n, r) => n + r.controls.filter((c) => c.wire === "none").length, 0),
  auditedNextLocalHandlers: routes.reduce((n, r) => n + r.controls.filter((c) => c.auditWired === true).length, 0),
};

// ── the three non-web app inventories (Finding D) ────────────────────────────
const platformAdmin = tracePlatformAdmin();
const helpCenter = traceHelpCenter();
const mobile = traceMobile(apiDefs);

for (const s of mobile.screens) {
  if (!s.registered) {
    add("P1", path.join(root, s.file), 1, `mobile screen ${s.screen} is unreachable — no App.tsx dispatch, nav-registry entry, or import path renders it (dead screen: wire it or delete it)`);
  }
  for (const c of s.controls) {
    if (c.wire === "dangling") {
      add("P1", path.join(root, s.file), 1, `mobile screen ${s.screen} references api.${c.name}(...) but apps/web/src/lib/api/index.ts exports no such method`);
    }
  }
}

const perAppTotals = {
  web: { routes: routes.length, apis: findNextFiles(APP_DIR).apis.length, controls: summary.controls },
  "platform-admin": {
    routes: platformAdmin.routes.length,
    apis: platformAdmin.apis.length,
    controls: platformAdmin.routes.reduce((n, r) => n + r.controls.length, 0),
  },
  "help-center": {
    routes: helpCenter.routes.length,
    apis: helpCenter.apis.length,
    controls: helpCenter.routes.reduce((n, r) => n + r.controls.length, 0),
  },
  mobile: {
    screens: mobile.screens.length,
    registered: mobile.screens.filter((s) => s.registered).length,
    controls: mobile.screens.reduce((n, s) => n + s.controls.length, 0),
  },
};
const repoTotals = {
  routes: perAppTotals.web.routes + perAppTotals["platform-admin"].routes + perAppTotals["help-center"].routes,
  apis: perAppTotals.web.apis + perAppTotals["platform-admin"].apis + perAppTotals["help-center"].apis,
  screens: perAppTotals.mobile.screens,
  controls:
    perAppTotals.web.controls + perAppTotals["platform-admin"].controls + perAppTotals["help-center"].controls + perAppTotals.mobile.controls,
};

const doc = {
  schemaVersion: 2,
  generator: "scripts/generate-journey-inventory.mjs",
  summary: { ...summary, perApp: perAppTotals, repo: repoTotals },
  routes,
  platformAdmin,
  helpCenter,
  mobile,
};
const rendered = JSON.stringify(doc, null, 2) + "\n";

// T5: an API handler whose exported methods the generator cannot read would
// enter the contract as `"methods": []` and claim nothing about the route.
for (const a of [...findNextFiles(APP_DIR).apis.map((x) => ({ ...x, file: fromRoot(x.file) })), ...platformAdmin.apis, ...helpCenter.apis]) {
  if (a.methods.length === 0) {
    add("P1", path.join(root, a.file), 1, `API handler ${a.route} exports no HTTP method this generator can read — export GET/POST/... as a function, a const or an export list`);
  }
}

// ── Phase-1 route/control contract (docs/completion) ─────────────────────────
const contract = {
  schemaVersion: 1,
  generator: "scripts/generate-journey-inventory.mjs",
  totals: { perApp: perAppTotals, repo: repoTotals },
  apps: {
    web: { routes, apis: findNextFiles(APP_DIR).apis.map((a) => ({ route: a.route, methods: a.methods })) },
    "platform-admin": platformAdmin,
    "help-center": helpCenter,
    mobile,
  },
};
const contractRendered = JSON.stringify(contract, null, 2) + "\n";

function renderContractMd() {
  const lines = [];
  lines.push("# Route & control contract");
  lines.push("");
  lines.push("Generated by `scripts/generate-journey-inventory.mjs` (do not edit by hand;");
  lines.push("run `pnpm journeys:inventory:write`). The release gate fails when any");
  lines.push("production route, API handler, screen, or traced control is absent from");
  lines.push("this contract — drift means an unreviewed surface shipped.");
  lines.push("");
  lines.push("## Totals");
  lines.push("");
  lines.push("| App | Routes/Screens | API handlers | Traced controls |");
  lines.push("|---|---|---|---|");
  lines.push(`| apps/web | ${perAppTotals.web.routes} | ${perAppTotals.web.apis} | ${perAppTotals.web.controls} |`);
  lines.push(`| apps/platform-admin | ${perAppTotals["platform-admin"].routes} | ${perAppTotals["platform-admin"].apis} | ${perAppTotals["platform-admin"].controls} |`);
  lines.push(`| apps/help-center | ${perAppTotals["help-center"].routes} | ${perAppTotals["help-center"].apis} | ${perAppTotals["help-center"].controls} |`);
  lines.push(`| apps/mobile | ${perAppTotals.mobile.screens} (${perAppTotals.mobile.registered} registered) | — | ${perAppTotals.mobile.controls} |`);
  lines.push(`| **Repo** | **${repoTotals.routes} + ${repoTotals.screens} screens** | **${repoTotals.apis}** | **${repoTotals.controls}** |`);
  lines.push("");
  const routeTable = (rows) => {
    lines.push("| Route | Persona | Controls (wire → store) |");
    lines.push("|---|---|---|");
    for (const r of rows) {
      const ctl = r.controls.length
        ? r.controls.map((c) => `${c.name} (${c.wire}${c.store ? ` → ${c.store}` : ""})`).join("<br>")
        : "—";
      lines.push(`| \`${r.route}\` | ${r.persona} | ${ctl} |`);
    }
    lines.push("");
  };
  lines.push("## apps/web");
  lines.push("");
  routeTable(routes);
  lines.push("## apps/platform-admin");
  lines.push("");
  routeTable(platformAdmin.routes);
  lines.push("### API handlers");
  lines.push("");
  for (const a of platformAdmin.apis) lines.push(`- \`${a.route}\` (${a.methods.join(", ") || "handler"})`);
  lines.push("");
  lines.push("## apps/help-center");
  lines.push("");
  routeTable(helpCenter.routes);
  lines.push("### API handlers");
  lines.push("");
  for (const a of helpCenter.apis) lines.push(`- \`${a.route}\` (${a.methods.join(", ") || "handler"})`);
  lines.push("");
  lines.push("## apps/mobile");
  lines.push("");
  lines.push("| Screen | Registered | Controls (wire → store) |");
  lines.push("|---|---|---|");
  for (const s of mobile.screens) {
    const ctl = s.controls.length
      ? s.controls.map((c) => `${c.name} (${c.wire}${c.store ? ` → ${c.store}` : ""})`).join("<br>")
      : "—";
    lines.push(`| ${s.screen} | ${s.registered ? "yes" : "NO"} | ${ctl} |`);
  }
  lines.push("");
  return lines.join("\n") + "\n";
}
const contractMdRendered = `${renderContractMd().trimEnd()}\n`;

const OUTPUTS = [
  [DOC_OUT, rendered, "docs/journey-inventory.json"],
  [CONTRACT_JSON_OUT, contractRendered, "docs/completion/route-control-contract.json"],
  [CONTRACT_MD_OUT, contractMdRendered, "docs/completion/route-control-contract.md"],
];

if (WRITE) {
  for (const [out, content] of OUTPUTS) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, content);
  }
} else {
  for (const [out, content, label] of OUTPUTS) {
    const committed = fs.existsSync(out) ? readText(out) : null;
    if (committed === null) {
      add("P1", out, 1, `${label} is missing — run \`pnpm journeys:inventory:write\` and commit it`);
    } else if (committed !== content) {
      add("P1", out, 1, `${label} is stale — routes/controls changed; run \`pnpm journeys:inventory:write\` and commit the diff`);
    }
  }
}

// ── emit (release-gate evidence contract) ────────────────────────────────────
findings.sort((a, b) => {
  const sev = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (sev[a.severity] !== sev[b.severity]) return sev[a.severity] - sev[b.severity];
  return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
});
const counts = { total: findings.length, p0: 0, p1: 0, p2: 0, p3: 0 };
for (const f of findings) counts[f.severity.toLowerCase()] += 1;

const payload = { script: "generate-journey-inventory", ran_at: null, findings, summary: { ...counts, ...summary } };
fs.mkdirSync(path.dirname(FINDINGS_OUT), { recursive: true });
fs.writeFileSync(FINDINGS_OUT, JSON.stringify(payload, null, 2) + "\n");

if (JSON_OUT) {
  process.stdout.write(JSON.stringify(payload, null, 2) + "\n");
} else {
  if (!QUIET) {
    console.log(
      `[journey-inventory] ${summary.routes} routes, ${summary.controls} controls (${summary.serviceWired} service-wired, ${summary.nextLocal} next-local, ${summary.auditedNextLocalHandlers} audited handlers)${WRITE ? ` — wrote ${fromRoot(DOC_OUT)}` : ""}`,
    );
  }
  for (const f of findings) console.log(`[${f.severity}] ${f.file}  ${f.message}`);
  const blocking = counts.p0 + counts.p1;
  console.log(`\n${blocking ? "FAIL" : "PASS"}: ${counts.total} finding(s) — P0=${counts.p0} P1=${counts.p1} P2=${counts.p2} P3=${counts.p3}. Written ${fromRoot(FINDINGS_OUT)}.`);
}
process.exit(counts.p0 + counts.p1 > 0 ? 1 : 0);
