/**
 * D18 Choice 5: Real-Postgres RBAC reconciliation for learning-svc content
 * consoles (`content-reviews.ts` and `corrections.ts`).
 *
 * Proves:
 *  - MARKETING (default and narrowed to `["content:read"]` alone) gets 200 on
 *    every content-review and correction-incident read, and 403 on every write;
 *  - `content:manage` implies `content:read` at the service read boundary.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { eq } from "drizzle-orm";
import { signJWT, verifyJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { registerContentReviewRoutes } from "../src/routes/content-reviews.js";
import { registerCorrectionRoutes } from "../src/routes/corrections.js";

const SKIP = dbSuiteSkip();
const RUN = randomUUID().slice(0, 8);

let db: any;
let closeDbFn: any;
let app: any;
let incidentId: string;
let marketingDefault: string;
let marketingNarrowed: string;
let managerNarrowed: string;

before(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  closeDbFn = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);

  const [inc] = await db
    .insert(dbmod.learningCorrectionIncidents)
    .values({
      incidentKey: `d18-c5-inc-${RUN}`,
      tenantId: null,
      kind: "content_error",
      status: "identified",
      version: 1,
      affectedRef: { kind: "pack", id: `pack-${RUN}` },
      servingWindowStart: new Date("2026-01-01T00:00:00.000Z"),
      servingWindowEnd: null,
      authoritativeRefs: [],
      reason: "D18 Choice 5 real-Postgres RBAC test",
      openedBy: "00000000-0000-4000-8000-000000000001",
      openedByRole: "PLATFORM_ADMIN",
    })
    .returning({ id: dbmod.learningCorrectionIncidents.id });
  incidentId = inc.id;

  app = Fastify();
  app.addHook("preHandler", async (req: any) => {
    const auth = req.headers.authorization;
    if (typeof auth === "string" && auth.startsWith("Bearer ")) {
      req.auth = await verifyJWT(auth.slice("Bearer ".length).trim());
    }
  });
  registerContentReviewRoutes(app, db);
  registerCorrectionRoutes(app, db);
  await app.ready();

  marketingDefault = await signJWT({
    sub: "00000000-0000-4000-80d8-000000000601",
    role: "MARKETING",
    email: "mkt-default@aivo.test",
  } as any);
  marketingNarrowed = await signJWT({
    sub: "00000000-0000-4000-80d8-000000000602",
    role: "MARKETING",
    email: "mkt-narrow@aivo.test",
    permissions: ["content:read"],
  } as any);
  managerNarrowed = await signJWT({
    sub: "00000000-0000-4000-80d8-000000000603",
    role: "PLATFORM_ADMIN",
    email: "mgr-narrow@aivo.test",
    permissions: ["content:manage"],
  } as any);
});

after(async () => {
  if (SKIP) return;
  const dbmod = await import("@aivo/db");
  if (incidentId) {
    await db.delete(dbmod.learningCorrectionIncidents).where(eq(dbmod.learningCorrectionIncidents.id, incidentId));
  }
  await app?.close();
  await closeDbFn?.();
});

test("D18 Choice 5 (learning-svc): MARKETING (default + narrowed content:read) and narrowed content:manage get 200 on every content-review and correction read", { skip: SKIP }, async () => {
  const reads = [
    "/api/learning/content-reviews/items",
    "/api/learning/content-reviewers",
    "/api/learning/content-reviews/queue",
    "/api/learning/corrections/incidents",
    `/api/learning/corrections/incidents/${incidentId}`,
    `/api/learning/corrections/incidents/${incidentId}/impact-records`,
    `/api/learning/corrections/incidents/${incidentId}/receipts`,
  ];

  for (const [label, tok] of [
    ["MARKETING default", marketingDefault],
    ["MARKETING narrowed [content:read]", marketingNarrowed],
    ["PLATFORM_ADMIN narrowed [content:manage]", managerNarrowed],
  ] as const) {
    for (const url of reads) {
      const res = await app.inject({
        method: "GET",
        url,
        headers: { authorization: `Bearer ${tok}` },
      });
      assert.equal(res.statusCode, 200, `${label} GET ${url} expected 200, got ${res.statusCode}: ${res.body}`);
    }
  }
});

test("D18 Choice 5 (learning-svc): MARKETING (default + narrowed content:read) gets 403 on every content-review and correction write", { skip: SKIP }, async () => {
  const writes: Array<{ url: string; payload: Record<string, unknown> }> = [
    { url: "/api/learning/content-reviews", payload: { contentKind: "lesson", contentKey: "k", contentVersion: 1, contentDigest: "a".repeat(64), decision: "approved" } },
    { url: "/api/learning/content-reviewers", payload: { reviewerId: "rev-1", userId: randomUUID(), qualifications: ["math"], subjectKeys: ["math"] } },
    { url: "/api/learning/content-reviews/assignments", payload: { contentKind: "lesson", contentKey: "k", reviewerId: "rev-1" } },
    { url: "/api/learning/corrections/incidents", payload: { incidentKey: `denied-${RUN}`, kind: "content_error", affectedRef: { kind: "pack", id: "p1" }, servingWindowStart: "2026-01-01T00:00:00.000Z", reason: "nope" } },
    { url: `/api/learning/corrections/incidents/${incidentId}/impact-preview`, payload: { expectedVersion: 1 } },
    { url: `/api/learning/corrections/incidents/${incidentId}/quarantine`, payload: { expectedVersion: 1 } },
    { url: `/api/learning/corrections/incidents/${incidentId}/adjudications`, payload: { expectedVersion: 1, adjudications: [{ recordId: "r1", outcome: "void" }] } },
    { url: `/api/learning/corrections/incidents/${incidentId}/close`, payload: { expectedVersion: 1, closureReason: "nope" } },
    { url: `/api/learning/corrections/incidents/${incidentId}/cancel`, payload: { expectedVersion: 1 } },
  ];

  for (const [label, tok] of [
    ["MARKETING default", marketingDefault],
    ["MARKETING narrowed [content:read]", marketingNarrowed],
  ] as const) {
    for (const w of writes) {
      const res = await app.inject({
        method: "POST",
        url: w.url,
        headers: { authorization: `Bearer ${tok}` },
        payload: w.payload,
      });
      assert.equal(res.statusCode, 403, `${label} POST ${w.url} expected 403, got ${res.statusCode}: ${res.body}`);
    }
  }
});
