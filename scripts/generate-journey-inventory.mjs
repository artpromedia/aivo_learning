#!/usr/bin/env node
/**
 * WS1 — machine-readable journey inventory generator + CI gate.
 *
 * Produces docs/journey-inventory.json: one row per learner-facing route in
 * apps/web (App Router page.tsx), each carrying the six audit dimensions the
 * E2E brief requires:
 *
 *   persona   — who reaches the route (from the route-group/prefix contract)
 *   route     — the URL path (route groups stripped, dynamic segments kept)
 *   controls  — the api.* methods reachable from the page's import graph
 *               (depth-limited BFS over relative/@ imports — the buttons and
 *               forms on a page act through exactly these methods)
 *   API       — where each method dispatches (service via viaService/
 *               viaServiceWrite, Next-local /api/** via call()/fetch, or none)
 *   store     — the owning backend (services/<svc>-svc, or the web BFF's
 *               Next route handlers for next-local paths)
 *   audit     — whether the resolved next-local handler calls appendAudit
 *               (service-owned handlers audit downstream; reported as null)
 *
 * Modes:
 *   default   — GATE: regenerate in-memory, compare with the committed doc,
 *               write .sweep findings evidence, exit 1 on any P0/P1:
 *                 P1 drift        — committed inventory is stale
 *                 P1 unclassified — a new top-level segment has no persona
 *                 P1 dangling     — a page references api.<m> that has no
 *                                   export in apps/web/src/lib/api/index.ts
 *   --write   — regenerate AND update docs/journey-inventory.json.
 *   --json / --quiet — same semantics as the sibling check-* auditors.
 *
 * The output is deterministic (sorted, no timestamps) so the gate can diff it.
 * Conventions follow scripts/check-prod-surface-contract.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const WRITE = args.has("--write");
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const APP_DIR = path.join(root, "apps", "web", "src", "app");
const SRC_DIR = path.join(root, "apps", "web", "src");
const API_INDEX = path.join(root, "apps", "web", "src", "lib", "api", "index.ts");
const DOC_OUT = path.join(root, "docs", "journey-inventory.json");
const FINDINGS_OUT = path.join(root, ".sweep", "findings-journey-inventory.json");

const readText = (f) => fs.readFileSync(f, "utf8");
const fromRoot = (f) => path.relative(root, f).replaceAll("\\", "/");

// ── persona contract ─────────────────────────────────────────────────────────
// Route groups and top-level segments map to the persona that reaches them.
// A NEW top-level segment MUST be added here (or the gate fails P1) — that is
// the point: nobody ships a surface without declaring who it is for.
const GROUP_PERSONAS = { "(auth)": "public", "(marketing)": "public", "(staff)": "staff" };
const SEGMENT_PERSONAS = {
  "": "public",
  learner: "learner",
  quiz: "learner",
  parent: "parent",
  // Canonical IEP family surface (/family/[learnerId]/iep) — parent/guardian
  // projection of the canonical plane, flag-gated by iep_canonical_cutover.
  family: "parent",
  onboarding: "parent",
  caregiver: "caregiver",
  teacher: "teacher",
  therapist: "therapist",
  assessment: "any_authenticated",
  "profile-review": "staff",
  legal: "public",
  invite: "public",
  "accept-invite": "public",
  "design-system": "internal",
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
function findPages(dir, segs = [], out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name === "api" && segs.length === 0) continue; // route handlers, not pages
      findPages(path.join(dir, entry.name), [...segs, entry.name], out);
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

const doc = { schemaVersion: 1, generator: "scripts/generate-journey-inventory.mjs", summary, routes };
const rendered = JSON.stringify(doc, null, 2) + "\n";

if (WRITE) {
  fs.mkdirSync(path.dirname(DOC_OUT), { recursive: true });
  fs.writeFileSync(DOC_OUT, rendered);
} else {
  const committed = fs.existsSync(DOC_OUT) ? readText(DOC_OUT) : null;
  if (committed === null) {
    add("P1", DOC_OUT, 1, "docs/journey-inventory.json is missing — run `pnpm journeys:inventory:write` and commit it");
  } else if (committed !== rendered) {
    add("P1", DOC_OUT, 1, "docs/journey-inventory.json is stale — routes/controls changed; run `pnpm journeys:inventory:write` and commit the diff");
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
