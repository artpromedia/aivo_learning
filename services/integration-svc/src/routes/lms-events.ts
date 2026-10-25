/**
 * IX04 — POST /internal/lms/events (contract §E): the passback intake.
 *
 * Callers: the learning-svc / assessment-svc / homework-svc outbox drains
 * (callInternalService, audience `integration-svc`). Registered on the OUTER
 * app (self-authenticating, like the internal instructional-focus read) and
 * NOT flag-gated: with no assignments nothing matches and nothing is
 * recorded; the drain applies the provider flags before anything is sent.
 *
 * Auth: `x-service-token` checked with matchesInternalServiceToken
 *   → 401 {error:"service_token_required"}; 503
 *   {error:"internal_auth_unconfigured"} when no token is configured
 *   (production without INTERNAL_SERVICE_TOKEN fails closed).
 * Tenant: `x-tenant-id` must equal the body's tenantId → else 400
 *   {error:"tenant_mismatch"}. Every lookup below is scoped by that tenant.
 * Body: validated + allowlist-picked by passback/event.ts — 400
 *   {error:"invalid_event", field} / 422 {error:"forbidden_field", field}.
 * Response: 200 {matched, recorded} (a replay returns recorded 0).
 */
import type { FastifyInstance } from "fastify";
import { hasInternalServiceToken, matchesInternalServiceToken } from "@aivo/security";
import { parseLmsActivityEvent } from "../passback/event.js";
import { recordLmsActivityEvent } from "../passback/intake.js";

export const LMS_EVENTS_PATH = "/internal/lms/events";

export function registerLmsEventRoutes(app: FastifyInstance, db: any): void {
  app.post(LMS_EVENTS_PATH, { bodyLimit: 64 * 1024 }, async (req: any, reply: any) => {
    if (!hasInternalServiceToken()) {
      return reply.code(503).send({ error: "internal_auth_unconfigured" });
    }
    const presented = req.headers["x-service-token"];
    if (!matchesInternalServiceToken(Array.isArray(presented) ? presented[0] : presented)) {
      return reply.code(401).send({ error: "service_token_required" });
    }
    const headerTenant = req.headers["x-tenant-id"];
    const tenantHeader = Array.isArray(headerTenant) ? headerTenant[0] : headerTenant;
    const bodyTenant = req.body && typeof req.body === "object" ? (req.body as any).tenantId : undefined;
    if (typeof tenantHeader !== "string" || !tenantHeader || tenantHeader !== bodyTenant) {
      return reply.code(400).send({ error: "tenant_mismatch" });
    }
    const parsed = parseLmsActivityEvent(req.body);
    if (!parsed.ok) {
      return reply.code(parsed.status).send({ error: parsed.error, field: parsed.field });
    }
    if (!db) {
      return reply.code(503).send({ error: "database_unavailable" });
    }
    const result = await recordLmsActivityEvent(db, parsed.event);
    return reply.code(200).send(result);
  });
}
