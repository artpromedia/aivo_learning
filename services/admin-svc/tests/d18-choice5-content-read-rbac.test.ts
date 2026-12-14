/**
 * D18 Choice 5: Real-Postgres RBAC reconciliation across all admin-svc content
 * consoles (content-cms, content-workflow, content-sufficiency,
 * curriculum-mappings, domain-items).
 *
 * Proves:
 *  - MARKETING (default and narrowed to `["content:read"]` alone) gets 200 on
 *    every content read and 403 on every content write;
 *  - `content:manage` implies `content:read` at the service read boundary
 *    (a manager token narrowed to `["content:manage"]` alone gets 200 on reads).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import Fastify from "fastify";
import { eq } from "drizzle-orm";

const SKIP = !process.env.DATABASE_URL;
const RUN = randomUUID().slice(0, 8);
const PACK_ID = `d18-c5-pack-${RUN}`;

let db: any;
let closeDbFn: any;
let app: any;
let stubServer: Server;
let scopeId: string;
let marketingDefault: string;
let marketingNarrowed: string;
let managerNarrowed: string;

before(async () => {
  if (SKIP) return;

  stubServer = createServer((req, res) => {
    res.setHeader("content-type", "application/json");
    if (req.url?.startsWith("/api/curriculum/admin/districts")) {
      res.end(JSON.stringify({ districts: [] }));
      return;
    }
    if (req.url?.startsWith("/api/curriculum/jurisdictions/resolve")) {
      res.end(JSON.stringify({ status: "resolved", country: "US", districtId: "us-tx", framework: "TEKS" }));
      return;
    }
    if (req.url?.startsWith("/api/learning/domain-items")) {
      res.end(JSON.stringify({ items: [], total: 0, stats: { attempts: 0 } }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "not_found" }));
  });
  await new Promise<void>((resolve) => stubServer.listen(0, "127.0.0.1", resolve));
  const stubPort = (stubServer.address() as AddressInfo).port;
  process.env.CURRICULUM_SVC_URL = `http://127.0.0.1:${stubPort}`;
  process.env.LEARNING_SVC_URL = `http://127.0.0.1:${stubPort}`;

  const dbmod = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { registerContentCmsRoutes } = await import("../src/routes/content-cms.js");
  const { registerContentWorkflowRoutes } = await import("../src/routes/content-workflow.js");
  const { registerContentSufficiencyRoutes } = await import("../src/routes/content-sufficiency.js");
  const { registerCurriculumMappingRoutes } = await import("../src/routes/curriculum-mappings.js");
  const { registerDomainItemRoutes } = await import("../src/routes/domain-items.js");

  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);

  await db.insert(dbmod.contentPacks).values({
    packKey: PACK_ID,
    title: `D18 Choice 5 Pack ${RUN}`,
    version: "1.0.0",
    subject: "math",
    gradeBand: "3-5",
    status: "draft",
    pack: { id: PACK_ID, version: "1.0.0", subject: "math", gradeBand: "3-5", items: [] },
  });

  const [scope] = await db
    .insert(dbmod.contentSufficiencyScopes)
    .values({
      scopeKey: `d18-c5-scope-${RUN}`,
      name: `D18 Choice 5 Scope ${RUN}`,
      status: "active",
      targetSkills: [{ skillId: "math.fractions.1", subject: "math", gradeBand: "3-5" }],
      scenario: {
        sessionsPerWeek: 3,
        horizonWeeks: 4,
        itemsPerSession: { teaching: 2, practice: 4, independent_check: 2, delayed_transfer_probe: 1 },
      },
      requiredAccommodations: [],
      createdBy: "00000000-0000-4000-8000-000000000001",
    })
    .returning({ id: dbmod.contentSufficiencyScopes.id });
  scopeId = scope.id;

  app = Fastify();
  registerContentCmsRoutes(app, db);
  registerContentWorkflowRoutes(app, db);
  registerContentSufficiencyRoutes(app, db);
  registerCurriculumMappingRoutes(app, db);
  registerDomainItemRoutes(app, db);
  await app.ready();

  marketingDefault = await signJWT({
    sub: "00000000-0000-4000-80d8-000000000501",
    role: "MARKETING",
    email: "mkt-default@aivo.test",
  } as any);
  marketingNarrowed = await signJWT({
    sub: "00000000-0000-4000-80d8-000000000502",
    role: "MARKETING",
    email: "mkt-narrow@aivo.test",
    permissions: ["content:read"],
  } as any);
  managerNarrowed = await signJWT({
    sub: "00000000-0000-4000-80d8-000000000503",
    role: "PLATFORM_ADMIN",
    email: "mgr-narrow@aivo.test",
    permissions: ["content:manage"],
  } as any);
});

after(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  if (scopeId) {
    await db.delete(dbmod.contentSufficiencyScopes).where(eq(dbmod.contentSufficiencyScopes.id, scopeId));
  }
  await db.delete(dbmod.contentPacks).where(eq(dbmod.contentPacks.packKey, PACK_ID));
  await app?.close();
  await new Promise<void>((resolve) => stubServer?.close(() => resolve()));
  await closeDbFn?.();
});

test("D18 Choice 5 (admin-svc): MARKETING (default + narrowed content:read) and narrowed content:manage get 200 on every content read", { skip: SKIP }, async () => {
  const reads: Array<{ method: "GET" | "POST"; url: string; payload?: Record<string, unknown> }> = [
    { method: "GET", url: "/api/admin/content-cms/packs" },
    { method: "GET", url: `/api/admin/content-cms/packs/${PACK_ID}` },
    { method: "GET", url: `/api/admin/content-cms/packs/${PACK_ID}/workflow` },
    { method: "GET", url: "/api/admin-svc/platform/content-sufficiency/scopes" },
    { method: "GET", url: `/api/admin-svc/platform/content-sufficiency/scopes/${scopeId}` },
    { method: "GET", url: `/api/admin-svc/platform/content-sufficiency/scopes/${scopeId}/forecasts` },
    { method: "GET", url: "/api/admin-svc/platform/content-sufficiency/tasks" },
    { method: "GET", url: "/api/admin-svc/curriculum/jurisdictions" },
    { method: "POST", url: "/api/admin-svc/curriculum/jurisdictions/preview", payload: { country: "US" } },
    { method: "GET", url: "/api/admin-svc/domain-items/summary" },
    { method: "GET", url: "/api/admin-svc/domain-items" },
    { method: "GET", url: "/api/admin-svc/domain-items/item-1/stats" },
  ];

  for (const [label, tok] of [
    ["MARKETING default", marketingDefault],
    ["MARKETING narrowed [content:read]", marketingNarrowed],
    ["PLATFORM_ADMIN narrowed [content:manage]", managerNarrowed],
  ] as const) {
    for (const r of reads) {
      const res = await app.inject({
        method: r.method,
        url: r.url,
        headers: { authorization: `Bearer ${tok}` },
        payload: r.payload,
      });
      assert.equal(res.statusCode, 200, `${label} ${r.method} ${r.url} expected 200, got ${res.statusCode}: ${res.body}`);
    }
  }
});

test("D18 Choice 5 (admin-svc): MARKETING (default + narrowed content:read) gets 403 on every content write", { skip: SKIP }, async () => {
  const writes: Array<{ method: "POST" | "PATCH" | "DELETE"; url: string; payload?: Record<string, unknown> }> = [
    { method: "POST", url: "/api/admin/content-cms/packs/validate", payload: { pack: {} } },
    { method: "POST", url: "/api/admin/content-cms/packs", payload: { pack: {} } },
    { method: "POST", url: `/api/admin/content-cms/packs/${PACK_ID}/publish`, payload: {} },
    { method: "POST", url: `/api/admin/content-cms/packs/${PACK_ID}/tasks`, payload: { kind: "author" } },
    { method: "POST", url: `/api/admin/content-cms/packs/${PACK_ID}/reviews`, payload: { decision: "approved" } },
    { method: "POST", url: `/api/admin/content-cms/packs/${PACK_ID}/publications`, payload: {} },
    { method: "POST", url: `/api/admin/content-cms/packs/${PACK_ID}/withdrawals`, payload: { mode: "withdraw" } },
    { method: "POST", url: "/api/admin-svc/platform/content-sufficiency/scopes", payload: {} },
    { method: "PATCH", url: `/api/admin-svc/platform/content-sufficiency/scopes/${scopeId}`, payload: { expectedVersion: 1 } },
    { method: "POST", url: `/api/admin-svc/platform/content-sufficiency/scopes/${scopeId}/forecasts`, payload: {} },
    { method: "POST", url: `/api/admin-svc/platform/content-sufficiency/tasks/${randomUUID()}/review`, payload: {} },
    { method: "POST", url: "/api/admin-svc/curriculum/jurisdictions", payload: { id: "us-zz", name: "Test" } },
    { method: "PATCH", url: "/api/admin-svc/curriculum/jurisdictions/us-zz", payload: { name: "Test" } },
    { method: "DELETE", url: "/api/admin-svc/curriculum/jurisdictions/us-zz" },
    { method: "POST", url: "/api/admin-svc/domain-items", payload: {} },
    { method: "POST", url: "/api/admin-svc/domain-items/item-1/submit", payload: {} },
    { method: "POST", url: "/api/admin-svc/domain-items/item-1/approve", payload: {} },
    { method: "POST", url: "/api/admin-svc/domain-items/item-1/retire", payload: {} },
  ];

  for (const [label, tok] of [
    ["MARKETING default", marketingDefault],
    ["MARKETING narrowed [content:read]", marketingNarrowed],
  ] as const) {
    for (const w of writes) {
      const res = await app.inject({
        method: w.method,
        url: w.url,
        headers: { authorization: `Bearer ${tok}` },
        payload: w.payload,
      });
      assert.equal(res.statusCode, 403, `${label} ${w.method} ${w.url} expected 403, got ${res.statusCode}: ${res.body}`);
    }
  }
});
