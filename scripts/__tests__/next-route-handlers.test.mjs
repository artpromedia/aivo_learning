/**
 * next-route-handlers.test.mjs — the release-gate auditors read a Next.js
 * route handler whatever its export form (scripts/release/next-route-handlers.mjs).
 *
 * They used to match only `export (const|async function) METHOD`, so a
 * non-async `export function POST` (11 route files use the form, e.g.
 * apps/web/src/app/api/public/locale-options/route.ts) and every re-export
 * were never audited, and `export const POST = handler;` was audited against
 * the text after it instead of the handler.
 *
 *   1. the helper reads every form, and follows aliases and re-exports to
 *      the handler body;
 *   2. every route file in the repository: each exported method an
 *      independent line-based reading finds is read by the helper, with a
 *      non-empty body;
 *   3. check-rbac-audit, check-audit-trail, check-billing-audit and
 *      check-persistence-stubs, run against a scratch repository root,
 *      report an unguarded / unaudited / Map-backed handler in each form
 *      (these cases fail on the auditors before the fix).
 *
 * Run: node --test scripts/__tests__/next-route-handlers.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  NEXT_HTTP_METHODS,
  findNextRouteHandlers,
  nextRouteHandlerMethods,
} from "../release/next-route-handlers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

test("reads async, non-async, const, alias, local and module re-export forms", () => {
  const other = `
export async function GET(req: Request) { await requireSession(req); return ok(); }
export function helper() { await authorize("x"); }
`;
  const files = { "/repo/app/api/x/other.ts": other };
  const src = `
import { thing } from "y";
async function route(req: Request): Promise<{ ok: boolean }> { await requireAuth(req); return thing; }
export const PUT = route;
export function POST(req: Request): Response { const a = { b: 1 }; return guard(a); }
export async function HEAD() { return new Response(null); }
const h = async (r: Request) => { await authorize("scope:x"); };
export { h as PATCH };
export const DELETE = (r: Request) => wrap(async () => { await y(r); });
export { GET, helper as OPTIONS } from "./other";
export type { Foo as GETType } from "./types";
export const dynamic = "force-dynamic";
`;
  const handlers = findNextRouteHandlers(src, {
    filePath: "/repo/app/api/x/route.ts",
    readFile: (f) => files[f] ?? null,
  });
  const by = Object.fromEntries(handlers.map((h) => [h.method, h]));
  assert.deepEqual(Object.keys(by).sort(), ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]);
  assert.equal(by.POST.form, "function");
  assert.match(by.POST.handlerSlice, /return guard\(a\)/);
  assert.doesNotMatch(by.POST.handlerSlice, /b: 1 \}; return guard\(a\); \}\s*export/);
  assert.equal(by.HEAD.form, "async-function");
  assert.equal(by.PUT.form, "const");
  assert.match(by.PUT.handlerSlice, /requireAuth\(req\)/, "alias followed to the local function body");
  assert.equal(by.PATCH.form, "re-export");
  assert.match(by.PATCH.handlerSlice, /authorize\("scope:x"\)/);
  assert.match(by.DELETE.handlerSlice, /wrap\(async/);
  assert.equal(by.GET.form, "re-export-from");
  assert.match(by.GET.handlerSlice, /requireSession\(req\)/, "module re-export followed");
  assert.match(by.OPTIONS.handlerSlice, /authorize\("x"\)/);
  // Without a file path the module re-export is not followed, but its
  // methods still count.
  assert.deepEqual(nextRouteHandlerMethods(src), ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]);
  assert.equal(by.POST.lineNumber, 5);
});

test("a module re-export that cannot be resolved is still a handler, with an empty body", () => {
  const [h] = findNextRouteHandlers(`export { GET } from "./missing";\n`, {
    filePath: "/repo/route.ts",
    readFile: () => null,
  });
  assert.equal(h.method, "GET");
  assert.equal(h.handlerSlice, "", "an auditor sees no guard and fails closed");
});

test("export * from a route module re-exports its methods", () => {
  const files = { "/repo/impl.ts": "export function POST() { return audited(); }\n" };
  const hs = findNextRouteHandlers(`export * from "./impl";\n`, { filePath: "/repo/route.ts", readFile: (f) => files[f] ?? null });
  assert.deepEqual(hs.map((h) => [h.method, h.form]), [["POST", "export-star"]]);
  assert.match(hs[0].handlerSlice, /audited\(\)/);
});

test("a module re-export through the Next `@/` alias is followed to <app>/src", () => {
  const files = { "/repo/apps/web/src/lib/impl.ts": "export function POST() { return audited(); }\n" };
  const hs = findNextRouteHandlers(`export { POST } from "@/lib/impl";\nexport { GET } from "some-package";\n`, {
    filePath: "/repo/apps/web/src/app/api/x/route.ts",
    readFile: (f) => files[f] ?? null,
  });
  const by = Object.fromEntries(hs.map((h) => [h.method, h]));
  assert.match(by.POST.handlerSlice, /audited\(\)/);
  assert.equal(by.POST.sourceFile, "/repo/apps/web/src/lib/impl.ts");
  assert.equal(by.GET.handlerSlice, "", "a package specifier is not followed (fails closed)");
});

function routeFiles() {
  const out = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === ".next") continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/^route\.(?:ts|tsx|js|mjs)$/.test(e.name)) out.push(p);
    }
  };
  for (const app of fs.readdirSync(path.join(ROOT, "apps"))) {
    const dir = path.join(ROOT, "apps", app, "src", "app");
    if (fs.existsSync(dir)) walk(dir);
  }
  return out;
}

test("every route file in the repository: each exported method is read, with its body", () => {
  const M = NEXT_HTTP_METHODS.join("|");
  const files = routeFiles();
  assert.ok(files.length > 100, `found ${files.length} route files`);
  const forms = new Set();
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    // Independent line-based reading of the exported method names.
    const expected = new Set();
    for (const m of text.matchAll(new RegExp(`^export\\s+(?:async\\s+)?function\\s+(${M})\\b`, "gm"))) expected.add(m[1]);
    for (const m of text.matchAll(new RegExp(`^export\\s+(?:const|let|var)\\s+(${M})\\b`, "gm"))) expected.add(m[1]);
    for (const m of text.matchAll(/^export\s*\{([^}]*)\}/gm)) {
      for (const s of m[1].split(",")) {
        const n = s.trim().split(/\s+as\s+/).pop();
        if (new RegExp(`^(?:${M})$`).test(n)) expected.add(n);
      }
    }
    const handlers = findNextRouteHandlers(text, { filePath: file });
    const rel = path.relative(ROOT, file);
    assert.deepEqual([...new Set(handlers.map((h) => h.method))].sort(), [...expected].sort(), rel);
    for (const h of handlers) {
      forms.add(h.form);
      assert.ok(h.handlerSlice.trim().length > 0, `${rel} ${h.method}: handler body not found`);
    }
  }
  // The forms the tree uses today, so a regression in any of them shows.
  for (const f of ["async-function", "function", "const"]) assert.ok(forms.has(f), `no ${f} handler read`);
});

/** Run an auditor from a scratch repository root holding only `files`. */
function runInScratchRoot(script, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "route-forms-"));
  try {
    fs.mkdirSync(path.join(root, "scripts", "release"), { recursive: true });
    fs.copyFileSync(path.join(ROOT, "scripts", script), path.join(root, "scripts", script));
    fs.copyFileSync(
      path.join(ROOT, "scripts", "release", "next-route-handlers.mjs"),
      path.join(root, "scripts", "release", "next-route-handlers.mjs"),
    );
    // The auditors import these two as well: audit-root.mjs for --repo
    // (check-persistence-stubs) and listed-files.mjs for the reads that
    // tolerate a file removed mid-scan.
    fs.mkdirSync(path.join(root, "scripts", "ci"), { recursive: true });
    for (const helper of ["audit-root.mjs", "listed-files.mjs"]) {
      fs.copyFileSync(path.join(ROOT, "scripts", "ci", helper), path.join(root, "scripts", "ci", helper));
    }
    for (const [rel, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
      fs.writeFileSync(path.join(root, rel), text);
    }
    let stdout;
    try {
      stdout = execFileSync("node", [path.join(root, "scripts", script), "--json"], { cwd: root, encoding: "utf8" });
    } catch (err) {
      stdout = String(err.stdout ?? "");
    }
    const json = JSON.parse(stdout.slice(stdout.indexOf("{")));
    return json.findings ?? [];
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const UNGUARDED_FORMS = {
  function: `export function POST(req: Request) {\n  const id = new URL(req.url).searchParams.get("learnerId");\n  return db.learners.delete(id);\n}\n`,
  alias: `function handler(req: Request) {\n  const id = new URL(req.url).searchParams.get("learnerId");\n  return db.learners.delete(id);\n}\nexport const POST = handler;\n`,
  "local re-export": `const handler = (req: Request) => {\n  const id = new URL(req.url).searchParams.get("learnerId");\n  return db.learners.delete(id);\n};\nexport { handler as POST };\n`,
  "module re-export": `export { POST } from "./impl";\n`,
};
const IMPL = `export function POST(req: Request) {\n  const id = new URL(req.url).searchParams.get("learnerId");\n  return db.learners.delete(id);\n}\n`;

for (const [form, src] of Object.entries(UNGUARDED_FORMS)) {
  test(`check-rbac-audit reports an unguarded handler exported as ${form}`, () => {
    const findings = runInScratchRoot("check-rbac-audit.mjs", {
      "apps/web/src/app/api/probe-forms/route.ts": src,
      "apps/web/src/app/api/probe-forms/impl.ts": IMPL,
    });
    assert.ok(
      findings.some((f) => f.file === "apps/web/src/app/api/probe-forms/route.ts" && /POST \/api\/probe-forms .*missing_auth/.test(f.message)),
      JSON.stringify(findings),
    );
  });

  test(`check-audit-trail reports an unaudited mutation exported as ${form}`, () => {
    const findings = runInScratchRoot("check-audit-trail.mjs", {
      "apps/web/src/app/api/probe-forms/route.ts": src,
      "apps/web/src/app/api/probe-forms/impl.ts": IMPL,
    });
    assert.ok(
      findings.some((f) => f.file === "apps/web/src/app/api/probe-forms/route.ts" && /POST \/api\/probe-forms mutates state/.test(f.message)),
      JSON.stringify(findings),
    );
  });
}

test("check-billing-audit reports an unaudited billing mutation exported as a non-async function", () => {
  const findings = runInScratchRoot("check-billing-audit.mjs", {
    "apps/web/src/app/api/billing/probe-forms/route.ts": `export function POST(req: Request) {\n  return db.subscriptions.cancel(req);\n}\n`,
  });
  assert.ok(
    findings.some((f) => f.file === "apps/web/src/app/api/billing/probe-forms/route.ts" && /POST .* emits NO audit event/.test(f.message)),
    JSON.stringify(findings),
  );
});

test("check-persistence-stubs reads non-async and const handlers (fake success, empty read)", () => {
  const findings = runInScratchRoot("check-persistence-stubs.mjs", {
    "apps/web/src/app/api/probe-forms/route.ts": `export function POST(req: Request) {\n  void req;\n  return { ok: true };\n}\n`,
    "apps/web/src/app/api/probe-read/route.ts": `export function GET(req: Request) {\n  const q = new URL(req.url);\n  void q;\n  return [];\n}\n`,
    "apps/web/src/app/api/probe-arrow/route.ts": `export const PUT = async (req: Request) => {\n  void req;\n  return { ok: true };\n};\n`,
  });
  for (const [file, re] of [
    ["apps/web/src/app/api/probe-forms/route.ts", /fake-success/],
    ["apps/web/src/app/api/probe-read/route.ts", /returns empty literal/],
    ["apps/web/src/app/api/probe-arrow/route.ts", /fake-success/],
  ]) {
    assert.equal(
      findings.filter((f) => f.file === file && re.test(f.message)).length,
      1,
      `${file}: ${JSON.stringify(findings)}`,
    );
  }
});

test("check-persistence-stubs reads handlers re-exported from another module (relative, @/ alias, export *)", () => {
  const IMPL = `export function POST(req: Request) {\n  void req;\n  return { ok: true };\n}\nexport function GET(req: Request) {\n  const q = new URL(req.url);\n  void q;\n  return [];\n}\n`;
  const findings = runInScratchRoot("check-persistence-stubs.mjs", {
    "apps/web/src/lib/probe-impl.ts": IMPL,
    "apps/web/src/app/api/probe-alias-mod/route.ts": `export { POST, GET } from "@/lib/probe-impl";\n`,
    "apps/web/src/app/api/probe-rel-mod/route.ts": `export { POST, GET } from "../../../lib/probe-impl";\n`,
    "apps/web/src/app/api/probe-star/route.ts": `export * from "@/lib/probe-impl";\n`,
  });
  for (const dir of ["probe-alias-mod", "probe-rel-mod", "probe-star"]) {
    const file = `apps/web/src/app/api/${dir}/route.ts`;
    const mine = findings.filter((f) => f.file === file);
    assert.equal(mine.filter((f) => /fake-success/.test(f.message)).length, 1, `${file}: ${JSON.stringify(findings)}`);
    assert.equal(mine.filter((f) => /returns empty literal/.test(f.message)).length, 1, `${file}: ${JSON.stringify(findings)}`);
    assert.ok(mine.every((f) => f.line === 1), "reported at the route file's export line");
  }
});

// The generic BFF proxy's handlers became visible with the export-form fix
// (`export const POST = handler`, which calls a same-file proxy()). It is a
// transport to the service route it names, like viaService: check-audit-trail
// recognizes it only when the relay goes through the registry's
// buildUpstreamUrl().
const RELAY = (importLine) => `${importLine}
async function proxy(req: Request, svc: string, segments: string[]): Promise<Response> {
  const base = serviceBaseUrl(svc);
  const target = buildUpstreamUrl(base, segments, "");
  return fetch(target, { method: req.method, body: req.body });
}
async function handler(req: Request, { params }: { params: Promise<{ svc: string; path?: string[] }> }) {
  const { svc, path } = await params;
  return proxy(req, svc, path ?? []);
}
export const POST = handler;
`;

test("check-audit-trail treats the registry relay as transport, and nothing else", () => {
  const relayed = runInScratchRoot("check-audit-trail.mjs", {
    "apps/web/src/app/api/probe-relay/[svc]/route.ts": RELAY('import { serviceBaseUrl, buildUpstreamUrl } from "@/lib/services/registry";'),
  });
  assert.deepEqual(relayed, [], JSON.stringify(relayed));
  const local = runInScratchRoot("check-audit-trail.mjs", {
    "apps/web/src/app/api/probe-relay/[svc]/route.ts": RELAY('import { serviceBaseUrl, buildUpstreamUrl } from "./local-urls";'),
  });
  assert.equal(local.length, 1, JSON.stringify(local));
  assert.match(local[0].message, /POST \/api\/probe-relay\/:svc mutates state/);
});
