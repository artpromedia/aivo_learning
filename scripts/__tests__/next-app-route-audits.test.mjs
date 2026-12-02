/**
 * The release-gate auditors (check-rbac-audit, check-audit-trail,
 * check-persistence-stubs) scan the route files of apps/platform-admin,
 * apps/help-center and apps/shop as well as apps/web's BFF, and judge each
 * app's routes by that app's own exemptions: a web exemption never covers
 * another app's route that shares its path.
 *
 * Each auditor runs from a scratch repository root holding only the files a
 * test plants (the same harness as next-route-handlers.test.mjs), so the
 * tests do not depend on the live tree.
 *
 * Run: node --test scripts/__tests__/next-app-route-audits.test.mjs
 * (also run by release:gate:meta)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NEXT_ROUTE_FILE_RE, NEXT_ROUTE_SCAN_ROOTS, nextRouteLocation } from "../release/next-route-handlers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Run an auditor from a scratch repository root holding only `files`. */
function runInScratchRoot(script, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "next-app-audits-"));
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
    return JSON.parse(stdout.slice(stdout.indexOf("{"))).findings ?? [];
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const UNGUARDED_POST = `export async function POST(req: Request) {\n  const body = await req.json();\n  await db.orders.insert(body);\n  return Response.json({ ok: true });\n}\n`;
const at = (findings, file) => findings.filter((f) => f.file === file);

test("route locations: app, URL path, dynamic segments and route groups", () => {
  assert.deepEqual(nextRouteLocation("apps/web/src/app/api/foo/[bar]/route.ts"), { app: "web", routePath: "/api/foo/:bar" });
  assert.deepEqual(nextRouteLocation("/apps/shop/src/app/api/checkout/route.ts"), { app: "shop", routePath: "/api/checkout" });
  assert.deepEqual(nextRouteLocation("apps/platform-admin/src/app/health/route.ts"), { app: "platform-admin", routePath: "/health" });
  assert.deepEqual(
    nextRouteLocation("apps/platform-admin/src/app/api/bff/[svc]/[...path]/route.ts"),
    { app: "platform-admin", routePath: "/api/bff/:svc/:path" },
  );
  assert.deepEqual(nextRouteLocation("apps/help-center/src/app/(site)/api/x/[[...slug]]/route.ts"), { app: "help-center", routePath: "/api/x/:slug" });
  // apps/web is scanned under src/app/api only, as before; pages are never route files.
  assert.equal(nextRouteLocation("apps/web/src/app/learner/home/route.ts"), null);
  assert.equal(NEXT_ROUTE_FILE_RE.test("/apps/shop/src/app/cart/page.tsx"), false);
  assert.deepEqual(NEXT_ROUTE_SCAN_ROOTS.map((r) => r.app), ["web", "platform-admin", "help-center", "shop"]);
});

test("the scan roots hold every route file of the three apps in this tree", () => {
  for (const app of ["platform-admin", "help-center", "shop"]) {
    const root = NEXT_ROUTE_SCAN_ROOTS.find((r) => r.app === app).root;
    const files = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory() && e.name !== "node_modules" && e.name !== ".next") walk(full);
        else if (e.name === "route.ts") files.push(path.relative(ROOT, full).split(path.sep).join("/"));
      }
    };
    walk(path.join(ROOT, root));
    assert.ok(files.length > 0, `${app} has route files`);
    for (const f of files) assert.ok(NEXT_ROUTE_FILE_RE.test(`/${f}`), `${f} is a scanned route file`);
  }
});

test("check-rbac-audit: an unguarded mutation in each of the three apps is a P0", () => {
  const files = {
    "apps/shop/src/app/api/probe/route.ts": UNGUARDED_POST,
    "apps/help-center/src/app/api/probe/route.ts": UNGUARDED_POST,
    "apps/platform-admin/src/app/api/probe/route.ts": UNGUARDED_POST,
    "apps/shop/src/app/cart/page.tsx": UNGUARDED_POST.replace("POST", "Page"),
  };
  const findings = runInScratchRoot("check-rbac-audit.mjs", files);
  for (const app of ["shop", "help-center", "platform-admin"]) {
    const mine = at(findings, `apps/${app}/src/app/api/probe/route.ts`);
    assert.ok(mine.some((f) => f.severity === "P0" && /POST \/api\/probe .*missing_auth/.test(f.message)), `${app}: ${JSON.stringify(findings)}`);
  }
  assert.deepEqual(at(findings, "apps/shop/src/app/cart/page.tsx"), [], "pages are not route files");
});

test("check-rbac-audit: web's public paths do not exempt another app's route; each app's own list does", () => {
  const findings = runInScratchRoot("check-rbac-audit.mjs", {
    // /api/auth/register and /api/waitlist are public in web's list.
    "apps/platform-admin/src/app/api/auth/register/route.ts": UNGUARDED_POST,
    "apps/shop/src/app/api/waitlist/route.ts": UNGUARDED_POST,
    "apps/web/src/app/api/waitlist/route.ts": UNGUARDED_POST,
    // Public in help-center's own list.
    "apps/help-center/src/app/api/feedback/route.ts": UNGUARDED_POST,
  });
  assert.equal(at(findings, "apps/platform-admin/src/app/api/auth/register/route.ts").length, 1, JSON.stringify(findings));
  assert.equal(at(findings, "apps/shop/src/app/api/waitlist/route.ts").length, 1);
  assert.deepEqual(at(findings, "apps/web/src/app/api/waitlist/route.ts"), [], "web keeps its own exemptions");
  assert.deepEqual(at(findings, "apps/help-center/src/app/api/feedback/route.ts"), []);
});

test("check-rbac-audit: a platform-admin route is guarded only by a validated platform session", () => {
  const validated = `import { readPlatformSession } from "@/lib/auth/session";\nimport { validatePlatformClaims } from "@/lib/auth/claims";\nimport { actorFromSession, can, Permission } from "@/lib/auth/rbac";\nexport async function POST(req: Request) {\n  const session = await readPlatformSession();\n  const verdict = validatePlatformClaims(session, { audience: "a", issuer: "i" });\n  if (!verdict.ok || !session) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });\n  if (!can(actorFromSession(session), Permission.X)) return Response.json({}, { status: 403 });\n  await db.orders.insert(await req.json());\n  return Response.json({ ok: true });\n}\n`;
  const unvalidated = validated.replace(/  const verdict = [^\n]*\n  if \(!verdict\.ok \|\| !session\) [^\n]*\n/, "");
  const findings = runInScratchRoot("check-rbac-audit.mjs", {
    "apps/platform-admin/src/app/api/validated/route.ts": validated,
    "apps/platform-admin/src/app/api/unvalidated/route.ts": unvalidated,
  });
  assert.deepEqual(at(findings, "apps/platform-admin/src/app/api/validated/route.ts"), [], JSON.stringify(findings));
  assert.ok(at(findings, "apps/platform-admin/src/app/api/unvalidated/route.ts").some((f) => /missing_auth/.test(f.message)));
});

test("check-audit-trail: the three apps' unaudited mutations are reported, by each app's own exemptions", () => {
  const findings = runInScratchRoot("check-audit-trail.mjs", {
    "apps/shop/src/app/api/probe/route.ts": UNGUARDED_POST,
    // /api/auth/login is exempt in web's list, not in platform-admin's.
    "apps/platform-admin/src/app/api/auth/login/route.ts": UNGUARDED_POST,
    "apps/help-center/src/app/api/feedback/route.ts": UNGUARDED_POST,
  });
  assert.ok(at(findings, "apps/shop/src/app/api/probe/route.ts").some((f) => /POST \/api\/probe mutates state/.test(f.message)), JSON.stringify(findings));
  assert.equal(at(findings, "apps/platform-admin/src/app/api/auth/login/route.ts").length, 1);
  assert.deepEqual(at(findings, "apps/help-center/src/app/api/feedback/route.ts"), []);
});

test("check-audit-trail: the shop's two accepted routes are exactly checkout and the Stripe webhook", () => {
  // Owner decision, 2026-11-15: the shop has no audit sink; its order and
  // payment-event rows are the record of these two writes. The acceptance is
  // by app and exact path: any other shop mutation, and the same paths in
  // another app, are still reported.
  const findings = runInScratchRoot("check-audit-trail.mjs", {
    "apps/shop/src/app/api/checkout/route.ts": UNGUARDED_POST,
    "apps/shop/src/app/api/webhooks/stripe/route.ts": UNGUARDED_POST,
    "apps/shop/src/app/api/checkout/refund/route.ts": UNGUARDED_POST,
    "apps/shop/src/app/api/orders/route.ts": UNGUARDED_POST,
    "apps/help-center/src/app/api/checkout/route.ts": UNGUARDED_POST,
  });
  assert.deepEqual(at(findings, "apps/shop/src/app/api/checkout/route.ts"), [], JSON.stringify(findings));
  assert.deepEqual(at(findings, "apps/shop/src/app/api/webhooks/stripe/route.ts"), []);
  assert.equal(at(findings, "apps/shop/src/app/api/checkout/refund/route.ts").length, 1, "a longer path is not covered");
  assert.equal(at(findings, "apps/shop/src/app/api/orders/route.ts").length, 1, "another shop mutation is still reported");
  assert.equal(at(findings, "apps/help-center/src/app/api/checkout/route.ts").length, 1, "the same path in another app is still reported");
});

test("check-audit-trail: platform-admin's identity and service transports are recognized, nothing else", () => {
  const forwards = `import { platformVerifyMfa } from "@/lib/auth/identity";\nexport async function POST(req: Request) {\n  const result = await platformVerifyMfa("t", "c");\n  return Response.json(result);\n}\n`;
  const local = `async function verifyHere(t: string, c: string) { return db.mfa.update({ t, c }); }\nexport async function POST(req: Request) {\n  const result = await verifyHere("t", "c");\n  return Response.json(result);\n}\n`;
  const proxy = `import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/platform-api/service-registry";\nasync function proxy(req: Request) {\n  const url = buildUpstreamUrl(serviceBaseUrl("x"), [], "");\n  return fetch(url, { method: req.method });\n}\nexport const POST = proxy;\n`;
  const findings = runInScratchRoot("check-audit-trail.mjs", {
    "apps/platform-admin/src/app/api/auth/mfa/route.ts": forwards,
    "apps/platform-admin/src/app/api/auth/mfa/webauthn/verify/route.ts": local,
    "apps/platform-admin/src/app/api/bff/[svc]/[...path]/route.ts": proxy,
    // The identity transport is a platform-admin shape only.
    "apps/shop/src/app/api/auth/mfa/route.ts": forwards,
  });
  assert.deepEqual(at(findings, "apps/platform-admin/src/app/api/auth/mfa/route.ts"), [], JSON.stringify(findings));
  assert.ok(at(findings, "apps/platform-admin/src/app/api/auth/mfa/webauthn/verify/route.ts").some((f) => f.severity === "P0" && /sensitive mfa/.test(f.message)));
  assert.deepEqual(at(findings, "apps/platform-admin/src/app/api/bff/[svc]/[...path]/route.ts"), []);
  assert.ok(at(findings, "apps/shop/src/app/api/auth/mfa/route.ts").some((f) => f.severity === "P0"));
});

test("check-persistence-stubs: the three apps' route files are scanned, their pages are not", () => {
  const fixtureImport = `import { orders } from "@/fixtures/orders";\nexport async function GET() {\n  return Response.json(orders);\n}\n`;
  const findings = runInScratchRoot("check-persistence-stubs.mjs", {
    "apps/shop/src/app/api/probe/route.ts": fixtureImport,
    "apps/help-center/src/app/api/probe/route.ts": fixtureImport,
    "apps/platform-admin/src/app/health/route.ts": fixtureImport,
    "apps/shop/src/app/cart/page.tsx": fixtureImport,
  });
  for (const file of ["apps/shop/src/app/api/probe/route.ts", "apps/help-center/src/app/api/probe/route.ts", "apps/platform-admin/src/app/health/route.ts"]) {
    assert.ok(at(findings, file).some((f) => /fixtures\/mock\/sample-data/.test(f.message)), `${file}: ${JSON.stringify(findings)}`);
  }
  assert.deepEqual(at(findings, "apps/shop/src/app/cart/page.tsx"), []);
});

test("check-rbac-audit: help-center maintenance is a token-gated job route, and only with its gate", () => {
  const gated = `import { hasAttachmentScopedToken } from "@/lib/attachments/token";\nexport async function POST(req: Request) {\n  if (!hasAttachmentScopedToken(req.headers.get("authorization"))) {\n    return Response.json({ ok: false }, { status: 401 });\n  }\n  await db.attachments.delete({ expired: true });\n  return Response.json({ ok: true });\n}\n`;
  const findings = runInScratchRoot("check-rbac-audit.mjs", {
    "apps/help-center/src/app/api/support/attachments/maintenance/route.ts": gated,
    "apps/help-center/src/app/api/support/attachments/sweep/route.ts": UNGUARDED_POST,
  });
  assert.deepEqual(at(findings, "apps/help-center/src/app/api/support/attachments/maintenance/route.ts"), [], JSON.stringify(findings));
  assert.ok(at(findings, "apps/help-center/src/app/api/support/attachments/sweep/route.ts").some((f) => f.severity === "P0"));
});
