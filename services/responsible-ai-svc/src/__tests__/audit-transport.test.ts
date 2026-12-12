/**
 * The audit-svc write that carries a safety decision's violation codes was
 * refused with HTTP 401 on staging (7 of 7 lesson-draft escalations). The
 * emitter sent `x-service-token` alone; audit-svc's enterprise auth hook
 * resolves that header with `resolveServiceIdentity()`, which answers
 * `invalid / service_name_missing` (-> 401) unless the caller also names
 * itself on `x-internal-service`.
 *
 * These tests run the REAL receiver chain (registerEnterpriseAuthHook with
 * sourceService "audit-svc" + the audit-svc producer check) against the
 * headers each emitter actually sends. On the old code the first test fails
 * with 401. Synthetic values only.
 */
import Fastify, { type FastifyInstance } from "fastify";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createLogger, type Logger } from "@aivo/observability";
import { registerEnterpriseAuthHook } from "@aivo/enterprise-core";
import { resolveServiceIdentity } from "@aivo/security";
import { emitResponsibleAiAudit } from "../lib/audit.js";
import { emitRegistryAudit } from "../lib/registry-audit.js";
import { emitImpersonationRequestAudit } from "../lib/impersonation-audit.js";
import { responsibleAiRouteLog } from "../lib/route-log.js";
import {
  auditFailureReason,
  auditServiceHeaders,
  safeSeverity,
  safeViolationCodes,
} from "../lib/audit-transport.js";

const TOKEN = "synthetic-audit-transport-token-0123456789";
const SAVED_TOKEN = process.env.INTERNAL_SERVICE_TOKEN;
const realFetch = globalThis.fetch;

/** Mirror of audit-svc's auth wiring + POST /api/audit-events producer gate. */
async function auditSvcReceiver(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerEnterpriseAuthHook(app, {
    sourceService: "audit-svc",
    resolveService: resolveServiceIdentity,
  });
  app.post("/api/audit-events", async (request, reply) => {
    const ctx = (request as any).enterpriseContext;
    if (ctx?.actorRole !== "service" || !ctx.actorId) {
      return reply.code(403).send({ error: "verified producer required" });
    }
    const body = request.body as any;
    if (ctx.tenant?.tenantId && ctx.tenant.tenantId !== body?.tenantId) {
      return reply.code(403).send({ error: "verified producer required" });
    }
    return reply.code(201).send({ ok: true, serviceName: ctx.serviceName });
  });
  await app.ready();
  return app;
}

let app: FastifyInstance;
const statuses: number[] = [];
const lines: Array<Record<string, any>> = [];
let originalLogger: Logger;

beforeAll(async () => {
  process.env.INTERNAL_SERVICE_TOKEN = TOKEN;
  app = await auditSvcReceiver();
  originalLogger = responsibleAiRouteLog.logger;
  responsibleAiRouteLog.logger = createLogger("responsible-ai-svc.routes", undefined, {
    write(line: string) {
      lines.push(JSON.parse(line));
    },
  });
});
afterAll(async () => {
  await app.close();
  responsibleAiRouteLog.logger = originalLogger;
  if (SAVED_TOKEN === undefined) delete process.env.INTERNAL_SERVICE_TOKEN;
  else process.env.INTERNAL_SERVICE_TOKEN = SAVED_TOKEN;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  statuses.length = 0;
  lines.length = 0;
});

/** Route the emitters' fetch into the in-process audit-svc receiver. */
function routeFetchToReceiver(): void {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const res = await app.inject({
      method: "POST",
      url: new URL(url).pathname,
      headers: init.headers as Record<string, string>,
      payload: init.body as string,
    });
    statuses.push(res.statusCode);
    return new Response(res.body, { status: res.statusCode });
  }) as any;
}

const request = { headers: {}, auth: { sub: "service", role: "service" } } as any;

describe("responsible-ai-svc -> audit-svc auth", () => {
  it("evaluation audit (violation codes) is accepted by audit-svc", async () => {
    routeFetchToReceiver();
    await emitResponsibleAiAudit({
      request,
      eventType: "RESPONSIBLE_AI_ESCALATED",
      learnerId: "l-1",
      contextType: "lesson",
      severity: "critical",
      violationCodes: ["age_inappropriate_content"],
    });
    expect(statuses).toEqual([201]);
    expect(lines.filter((l) => /audit emit/.test(l.msg))).toEqual([]);
  });

  it("registry and impersonation audits are accepted by audit-svc", async () => {
    routeFetchToReceiver();
    await emitRegistryAudit({ enterpriseContext: undefined } as any, "RAI_MODEL_REGISTERED", "m-1");
    emitImpersonationRequestAudit({
      action: "IMPERSONATION_REQUEST",
      sessionId: "s-1",
      actorId: "a-1",
      subjectId: "u-1",
      reason: "support",
      method: "GET",
      path: "/x",
      ip: "203.0.113.9",
      userAgent: "test",
    } as any);
    await new Promise((r) => setTimeout(r, 50));
    expect(statuses).toEqual([201, 201]);
  });

  it("headers name the caller and the audit-svc audience, and never a tenant", () => {
    const h = auditServiceHeaders("t");
    expect(h["x-service-token"]).toBe("t");
    expect(h["x-internal-service"]).toBe("responsible-ai-svc");
    expect(h["x-aivo-audience"]).toBe("audit-svc");
    expect(h["x-tenant-id"]).toBeUndefined();
  });

  it("token alone (the old headers) is refused with 401 service_name_missing", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/api/audit-events",
      headers: { "content-type": "application/json", "x-service-token": TOKEN },
      payload: "{}",
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().reason).toBe("service_name_missing");
  });
});

describe("failed audit write log line", () => {
  it("carries status, the code-shaped reason, severity and validated codes only", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Invalid service credential", reason: "service_token_mismatch" }), {
        status: 401,
      })) as any;
    await emitResponsibleAiAudit({
      request: { headers: {}, auth: { tenantId: "tenant-secret-1" } } as any,
      eventType: "RESPONSIBLE_AI_ESCALATED",
      learnerId: "l-1",
      contextType: "lesson",
      severity: "critical",
      violationCodes: ["age_inappropriate_content", "Lesson text: convert 3 feet to inches", "x".repeat(200)],
    });
    const line = lines.find((l) => l.msg === "responsible-ai-svc audit emit non-2xx");
    expect(line).toBeTruthy();
    expect(line!.status).toBe(401);
    expect(line!.reason).toBe("service_token_mismatch");
    expect(line!.severity).toBe("critical");
    expect(line!.violationCodes).toEqual(["age_inappropriate_content"]);
    const raw = JSON.stringify(lines);
    expect(raw).not.toMatch(/tenant-secret-1/);
    expect(raw).not.toMatch(/convert 3 feet/);
    expect(raw).not.toContain(TOKEN);
  });

  it("registry audit non-2xx also carries the reason", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: "Invalid service credential", reason: "service_name_missing" }), {
        status: 401,
      })) as any;
    await emitRegistryAudit({} as any, "RAI_MODEL_REGISTERED", "m-1");
    const line = lines.find((l) => l.msg === "rai registry audit non-2xx");
    expect(line?.status).toBe(401);
    expect(line?.reason).toBe("service_name_missing");
  });
});

describe("auditFailureReason / safe fields", () => {
  const r = (body: string, status = 401) => auditFailureReason(new Response(body, { status }));
  it("keeps only code-shaped reasons", async () => {
    expect(await r(JSON.stringify({ reason: "service_audience_mismatch" }))).toBe("service_audience_mismatch");
    expect(await r(JSON.stringify({ error: "verified producer required" }), 403)).toBe("unrecognized");
    expect(await r(JSON.stringify({ error: { code: "safety_denied" } }), 503)).toBe("safety_denied");
    expect(await r("<html>bad gateway</html>", 502)).toBe("unrecognized");
    expect(await r(JSON.stringify({ reason: "a".repeat(65) }))).toBe("unrecognized");
  });
  it("bounds violation codes and severity", () => {
    const many = Array.from({ length: 40 }, (_, i) => `code_${i}`);
    expect(safeViolationCodes(many)).toHaveLength(16);
    expect(safeViolationCodes(["ok_code", "ok_code", "Has Space", 7, "UPPER"])).toEqual(["ok_code"]);
    expect(safeViolationCodes("nope")).toEqual([]);
    expect(safeSeverity("critical")).toBe("critical");
    expect(safeSeverity("Critical: learner said ...")).toBe("unrecognized");
  });
});
