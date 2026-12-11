import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { Database } from "@aivo/db";
import { Permission } from "@aivo/security";
import {
  platformTenantParamsSchema, platformTenantQuerySchema, platformTenantSectionFor,
  type PlatformTenantParams, type PlatformTenantQuery, type PlatformTenantSection,
} from "@aivo/admin-contracts";
import { controlActor, signCursor, verifyCursor } from "../lib/control-plane.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";
import { readTenantSection, sourceFor, type ContractPage } from "../lib/platform-tenant-read.js";
import { logAuditEvent } from "./audit.js";

type Actor = NonNullable<ReturnType<typeof controlActor>>;
const deadlineMs = 1500;
const tenantRoles = new Set(["PLATFORM_ADMIN", "FINANCE", "SALES", "MARKETING", "SUPPORT", "CUSTOMER_CARE"]);
const commercialRoles = new Set(["PLATFORM_ADMIN", "FINANCE", "SALES"]);

export function canReadTenantSection(
  actor: Actor, pin: unknown, tenantId: string, section: PlatformTenantQuery["section"],
) {
  if (pin != null && pin !== tenantId) return false;
  if (!tenantRoles.has(actor.role) || !actor.has(Permission.TenantRead)) return false;
  if (section === "overview") return true;
  if (!commercialRoles.has(actor.role)) return false;
  return section === "seats" || actor.has(Permission.BillingRead);
}

export function contractPage(
  actor: Actor, pin: unknown, params: PlatformTenantParams, query: PlatformTenantQuery,
): ContractPage | null {
  // Only the last visible ID, a context digest and a short expiry travel in
  // the signed token. Never place actor grants or tenant names in URLs.
  const binding = createHash("sha256").update(JSON.stringify([
    "tenant-contracts.v1", process.env.AIVO_ENV ?? process.env.NODE_ENV,
    actor.sub, actor.role, actor.permissions ? [...actor.permissions].sort() : null,
    pin ?? null, params.tenantId, query.section, query.section === "contracts" ? query.limit : null,
  ])).digest("hex");
  let after: string | null = null;
  if (query.section === "contracts" && query.cursor) {
    try {
      const decoded = verifyCursor(query.cursor);
      if (!decoded || typeof decoded !== "object" || !("binding" in decoded) || decoded.binding !== binding ||
        !("expires" in decoded) || typeof decoded.expires !== "number" || decoded.expires <= Date.now() ||
        !("after" in decoded) || typeof decoded.after !== "string" ||
        !platformTenantParamsSchema.shape.tenantId.safeParse(decoded.after).success) return null;
      after = decoded.after;
    } catch {
      return null;
    }
  }
  return { after, next: id => signCursor({ binding, after: id, expires: Date.now() + 300_000 }) };
}

async function bounded<T>(work: Promise<T>, expires: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("deadline_elapsed")), Math.max(0, expires - Date.now()));
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function unavailable(params: PlatformTenantParams, query: PlatformTenantQuery, reasonCode: string) {
  return platformTenantSectionFor(params, query).parse({
    section: query.section, result: {
      state: "unavailable", source: sourceFor(query.section), reasonCode,
      readAt: new Date().toISOString(), sourceAsOf: null, missingSources: [], data: null,
    },
  });
}

/** Registration is gated by the platform rollout flag in the service bootstrap. */
export function registerPlatformTenantSummary(app: FastifyInstance, db: Database) {
  app.get("/api/admin-svc/platform/tenants/:tenantId/summary", {
    preHandler: requirePlatformPermissionPolicy, exposeHeadRoute: false,
    onRequest: async (_req, reply) => { reply.header("cache-control", "private, no-store"); },
  }, async (req, reply) => {
    const end = Date.now() + deadlineMs;
    const actor = controlActor(req);
    if (!actor) return reply.code(403).send({ error: "forbidden" });
    const p = platformTenantParamsSchema.safeParse(req.params);
    const q = platformTenantQuerySchema.safeParse(req.query);
    if (!p.success || !q.success || req.body !== undefined ||
      req.headers["transfer-encoding"] || Number(req.headers["content-length"] ?? 0) !== 0) {
      return reply.code(422).send({ error: "invalid_request" });
    }
    const params = p.data;
    const query = q.data;
    const pin = actor.tenantId;
    async function audit(outcome: string, reasonCode: string, verifiedTenant = false) {
      const requestId = /^[A-Za-z0-9._:-]{1,96}$/.test(req.id) ? req.id : "invalid_request_id";
      await bounded(logAuditEvent(db, {
        action: "platform.tenant.section.read", actorId: actor.sub, actorRole: actor.role, actorEmail: "",
        resourceType: "tenant", resourceId: params.tenantId,
        // tenantId is a foreign key. Unknown/missing targets are recorded only
        // as resource references so the append cannot leak their existence.
        tenantId: verifiedTenant ? params.tenantId : undefined,
        details: { requestId, section: query.section, outcome, reasonCode,
          environment: process.env.AIVO_ENV ?? process.env.NODE_ENV ?? "unknown" },
      }), end);
    }
    if (!canReadTenantSection(actor, pin, params.tenantId, query.section)) {
      try { await audit("denied", "scope_denied"); } catch { return reply.code(503).send({ error: "audit_unavailable" }); }
      return reply.code(403).send({ error: "forbidden" });
    }
    const page = contractPage(actor, pin, params, query);
    if (!page) {
      try { await audit("denied", "invalid_cursor"); } catch { return reply.code(503).send({ error: "audit_unavailable" }); }
      return reply.code(422).send({ error: "invalid_cursor" });
    }
    let wire: PlatformTenantSection;
    try {
      // Reserve the last 350 ms for the durable pre-disclosure audit.
      wire = await bounded(readTenantSection(db, params, query, page, end - 350), end - 350);
    } catch {
      wire = unavailable(params, query, "source_unavailable");
    }
    try {
      await audit(wire.result.state === "unavailable" ? "failed" : "success",
        wire.result.reasonCode ?? wire.result.state, wire.result.state === "ok");
    } catch {
      return reply.code(503).send(unavailable(params, query, "audit_unavailable"));
    }
    if (Date.now() >= end) return reply.code(503).send(unavailable(params, query, "deadline_elapsed"));
    return reply.send(wire);
  });
}
