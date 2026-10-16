/**
 * F1 — /api/recommendations/internal/evidence-corrections: service identity
 * only (learning-svc), fail-closed without a database, and the owner-side
 * supersede: open findings citing retracted evidence are superseded, open
 * recommendations derived from them are withdrawn, their pending tasks are
 * suppressed; APPLIED recommendations and findings citing other evidence are
 * untouched; a redelivery is a no-op replay.
 */
import { describe, expect, it } from "vitest";
import Fastify from "fastify";
import { resolveServiceIdentity } from "@aivo/security";
import { registerInternalEvidenceCorrectionRoutes, applyEvidenceCorrection } from "../routes/internal-evidence-corrections.js";

const TENANT = "11111111-1111-4111-8111-111111111111";
const LEARNER = "22222222-2222-4222-8222-222222222222";
const INCIDENT = "33333333-3333-4333-8333-333333333333";

/** Minimal table-dispatching fake with the three tables the route touches. */
function fakeDb() {
  const findings = [
    { id: "f-open-cited", learnerId: LEARNER, tenantId: TENANT, status: "open", evidenceIds: ["ev-bad", "ev-other"] },
    { id: "f-open-uncited", learnerId: LEARNER, tenantId: TENANT, status: "open", evidenceIds: ["ev-good"] },
    { id: "f-resolved-cited", learnerId: LEARNER, tenantId: TENANT, status: "resolved", evidenceIds: ["ev-bad"] },
  ];
  const recs = [
    { id: "r-pending", findingId: "f-open-cited", status: "PENDING" },
    { id: "r-applied", findingId: "f-open-cited", status: "APPLIED" },
    { id: "r-other", findingId: "f-open-uncited", status: "PENDING" },
  ];
  const tasks = [
    { id: "t-pending", findingId: "f-open-cited", status: "pending" },
    { id: "t-done", findingId: "f-open-cited", status: "completed" },
    { id: "t-other", findingId: "f-open-uncited", status: "pending" },
  ];
  const tableName = (t: unknown): string => {
    const sym = Object.getOwnPropertySymbols(t as object).find((s) => String(s).includes("Name"));
    return (sym ? (t as any)[sym] : "") as string;
  };
  const db: any = {
    select() {
      return {
        from: (table: unknown) => ({
          where: async (cond: any) => {
            // The findings select is the only select; emulate the evidence `?|` filter.
            const sqlText = collectStrings(cond).join(" ");
            const cited = (f: any) => f.evidenceIds.some((e: string) => sqlText.includes(`'${e}'`));
            return findings.filter((f) => f.learnerId === LEARNER && f.status === "open" && cited(f)).map((f) => ({ id: f.id }));
          },
        }),
      };
    },
    update(table: unknown) {
      const name = tableName(table);
      return {
        set: (patch: any) => ({
          where: (cond: any) => {
            const ids = extractIds(cond);
            const apply = () => {
              if (name === "main_brain_findings") {
                findings.filter((f) => ids.includes(f.id)).forEach((f) => Object.assign(f, patch));
                return findings.filter((f) => ids.includes(f.id)).map((f) => ({ id: f.id }));
              }
              if (name === "profile_recommendations_v2") {
                const hit = recs.filter((r) => ids.includes(r.findingId) && ["CORROBORATING", "READY_FOR_REVIEW", "PENDING", "CHANGES_REQUESTED", "DEFERRED"].includes(r.status));
                hit.forEach((r) => Object.assign(r, patch));
                return hit.map((r) => ({ id: r.id }));
              }
              if (name === "notification_tasks") {
                const hit = tasks.filter((t) => ids.includes(t.findingId) && ["pending", "delivered", "read"].includes(t.status));
                hit.forEach((t) => Object.assign(t, patch));
                return hit.map((t) => ({ id: t.id }));
              }
              return [];
            };
            const chain: any = { returning: async () => apply(), then: (resolve: any) => resolve(apply()) };
            return chain;
          },
        }),
      };
    },
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(db),
    _state: { findings, recs, tasks },
  };
  return db;
}

/** Every string literal inside a drizzle SQL AST (StringChunk values + Params). */
function collectStrings(node: unknown, out: string[] = [], seen = new Set<unknown>()): string[] {
  if (!node || typeof node !== "object" || seen.has(node)) return out;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const c of node) collectStrings(c, out, seen);
    return out;
  }
  const n = node as Record<string, unknown>;
  if (typeof n.value === "string") out.push(n.value);
  if (Array.isArray(n.value)) for (const v of n.value) if (typeof v === "string") out.push(v);
  if (Array.isArray(n.queryChunks)) for (const c of n.queryChunks as unknown[]) collectStrings(c, out, seen);
  return out;
}

/** Pull drizzle Param values out of a condition AST (inArray / eq). */
function extractIds(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    for (const c of node) extractIds(c, out);
    return out;
  }
  if (node && typeof node === "object") {
    const n = node as Record<string, unknown>;
    if ("value" in n && (n as { constructor?: { name?: string } }).constructor?.name === "Param") {
      const v = n.value;
      if (Array.isArray(v)) out.push(...v.map(String));
      else if (typeof v === "string") out.push(v);
    }
    if (Array.isArray(n.queryChunks)) for (const c of n.queryChunks as unknown[]) extractIds(c, out);
  }
  return out;
}

async function appWith(db: unknown) {
  const app = Fastify({ logger: false });
  app.addHook("onRequest", async (req, reply) => {
    const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: "recommendation-svc" });
    if (resolved.kind === "invalid") return reply.code(401).send({ error: "invalid" });
    if (resolved.kind === "service") {
      req.enterpriseContext = {
        requestId: "test",
        actorId: resolved.identity.actorId,
        actorRole: "service",
        serviceName: resolved.identity.serviceName,
        tenantContext: { tenantId: TENANT, role: "service" },
      } as never;
    }
  });
  registerInternalEvidenceCorrectionRoutes(app, db);
  await app.ready();
  return app;
}

const serviceHeaders = (service = "learning-svc") => ({
  "x-service-token": "aivo-internal-dev-token",
  "x-internal-service": service,
  "x-aivo-audience": "recommendation-svc",
  "x-tenant-id": TENANT,
  "content-type": "application/json",
});

const body = { incidentId: INCIDENT, incidentKey: "inc-1", learnerId: LEARNER, tenantId: TENANT, eventIds: ["ev-bad"] };

describe("F1 evidence corrections (owner-side supersede)", () => {
  it("refuses callers without a learning-svc service identity", async () => {
    const app = await appWith(fakeDb());
    try {
      expect((await app.inject({ method: "POST", url: "/api/recommendations/internal/evidence-corrections", payload: body })).statusCode).toBe(401);
      expect((await app.inject({ method: "POST", url: "/api/recommendations/internal/evidence-corrections", headers: serviceHeaders("tutor-svc"), payload: body })).statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it("fails closed without a database and validates the body", async () => {
    const app = await appWith(null);
    try {
      expect((await app.inject({ method: "POST", url: "/api/recommendations/internal/evidence-corrections", headers: serviceHeaders(), payload: body })).statusCode).toBe(503);
    } finally {
      await app.close();
    }
    const app2 = await appWith(fakeDb());
    try {
      const res = await app2.inject({ method: "POST", url: "/api/recommendations/internal/evidence-corrections", headers: serviceHeaders(), payload: { ...body, learnerId: "nope" } });
      expect(res.statusCode).toBe(400);
    } finally {
      await app2.close();
    }
  });

  it("supersedes only the open finding citing the retracted evidence, withdraws its undecided recommendation, suppresses its pending task; applied effects stay", async () => {
    const db = fakeDb();
    const app = await appWith(db);
    try {
      const res = await app.inject({ method: "POST", url: "/api/recommendations/internal/evidence-corrections", headers: serviceHeaders(), payload: body });
      expect(res.statusCode, res.payload).toBe(200);
      expect(res.json()).toMatchObject({ findingsSuperseded: 1, recommendationsWithdrawn: 1, notificationTasksSuppressed: 1, replayed: false });
      const { findings, recs, tasks } = db._state;
      expect(findings.find((f: any) => f.id === "f-open-cited").status).toBe("superseded");
      expect(findings.find((f: any) => f.id === "f-open-cited").resolvedReason).toBe("evidence_corrected:inc-1");
      expect(findings.find((f: any) => f.id === "f-open-uncited").status).toBe("open");
      expect(findings.find((f: any) => f.id === "f-resolved-cited").status).toBe("resolved");
      expect(recs.find((r: any) => r.id === "r-pending").status).toBe("WITHDRAWN");
      expect(recs.find((r: any) => r.id === "r-applied").status).toBe("APPLIED");
      expect(recs.find((r: any) => r.id === "r-other").status).toBe("PENDING");
      expect(tasks.find((t: any) => t.id === "t-pending").status).toBe("suppressed");
      expect(tasks.find((t: any) => t.id === "t-done").status).toBe("completed");
      expect(tasks.find((t: any) => t.id === "t-other").status).toBe("pending");
      // redelivery: nothing open any more → replayed, same shape
      const again = await applyEvidenceCorrection(db, { ...body, tenantId: TENANT });
      expect(again).toMatchObject({ findingsSuperseded: 0, recommendationsWithdrawn: 0, notificationTasksSuppressed: 0, replayed: true });
    } finally {
      await app.close();
    }
  });
});
