/**
 * F4 — independent learning-outcome measurement infrastructure
 * (docs/product-success/feature-contracts.md#f4), all under
 * `/api/research/measurement`:
 *
 *   POST  /protocols                                        create (idempotent on protocolKey)
 *   GET   /protocols/:id                                    protocol + amendments + assignments + export index
 *   PATCH /protocols/:id                                    REFUSED (409 AMENDMENT_REQUIRED) — fields change only via amendments
 *   POST  /protocols/:id/activate                           freeze digest; research_study needs governance refs
 *   POST  /protocols/:id/amendments                         auditable amendment row, version +1, status amended
 *   POST  /protocols/:id/participants                       funnel ledger (pseudonym minted server-side)
 *   PATCH /protocols/:id/participants/:participantId        stage forward / exit (stage reached is kept)
 *   POST  /protocols/:id/observations                       owner or mastery-svc / assessment-svc / learning-svc
 *   POST  /protocols/:id/observations/:observationId/correct  supersession with lineage
 *   POST  /protocols/:id/reviewers                          PLATFORM_ADMIN; model/service identities refused
 *   POST  /protocols/:id/reviews                            the assigned reviewer only; HMAC-signed, attributed
 *   POST  /protocols/:id/exports                            owner or assigned analyst; minimized + suppressed
 *   GET   /protocols/:id/exports/:exportId                  parties
 *
 * Authorization is server-owned (role + relationship + tenant on every
 * request): PLATFORM_ADMIN platform-wide; DISTRICT_ADMIN only for protocols
 * pinned to its own tenant (a foreign protocol is a 404, audited); reviewer
 * routes need an ACTIVE reviewer assignment whose reviewerUserId is the JWT
 * `sub`; service callers (x-service-token + x-internal-service, audience
 * research-svc) may post observations only. UI visibility is never
 * authorization.
 *
 * This module is MEASUREMENT INFRASTRUCTURE. It computes no efficacy,
 * effect, improvement or equivalence figure, and every export states that
 * the `efficacy-metrics` public claim stays withdrawn.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createLogger } from "@aivo/observability";
import {
  keyringFromEnv,
  resolveServiceIdentity,
  signingKeyringFromEnv,
  verifyJWT,
  type JWTPayload,
} from "@aivo/security";
import {
  activateProtocolSchema,
  amendProtocolSchema,
  assignReviewerSchema,
  correctObservationSchema,
  createExportSchema,
  createProtocolSchema,
  directEditRefusedSchema,
  getExportSchema,
  getProtocolSchema,
  recordObservationsSchema,
  recordParticipantsSchema,
  recordReviewSchema,
  updateParticipantSchema,
} from "./schemas.js";
import { MeasurementConflict, UUID_RE } from "../services/measurement/errors.js";
import { createExport, exportView, getExport } from "../services/measurement/export-store.js";
import { computeDenominators } from "../services/measurement/exports.js";
import { correctObservation, recordObservations } from "../services/measurement/observations.js";
import { listParticipants, recordParticipants, updateParticipant } from "../services/measurement/participants.js";
import {
  activateProtocol,
  amendProtocol,
  createProtocol,
  getProtocol,
  listAmendments,
  type ProtocolRow,
} from "../services/measurement/protocols.js";
import {
  activeAssignmentFor,
  assignReviewer,
  listAssignments,
  recordReview,
  reviewView,
} from "../services/measurement/reviews.js";
import { measurementExports } from "@aivo/db";
import { desc, eq } from "drizzle-orm";

const logger = createLogger("research-svc", { component: "measurement" });

export const MEASUREMENT_SOURCE = { service: "research-svc", contract: "product-success/v1" } as const;
export const SERVICE_AUDIENCE = "research-svc";
/** Services that may post observations (owners of the evidence ledgers). */
export const OBSERVATION_SERVICES = new Set(["mastery-svc", "assessment-svc", "learning-svc"]);

export type MeasurementCaller =
  | {
      kind: "user";
      actorId: string;
      role: string;
      tenantId: string | null;
      /** platform_admin = platform-wide; tenant_admin = own tenant only; other = relationship-based only (reviewer). */
      authority: "platform_admin" | "tenant_admin" | "other";
    }
  | { kind: "service"; actorId: string; serviceName: string; role: "service"; tenantId: string | null };

function refuse(reply: FastifyReply, status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
  return reply.code(status).send({ error: { code, message, retryable: status === 503, ...extra } });
}

function ok(body: Record<string, unknown>) {
  return { source: MEASUREMENT_SOURCE, asOf: new Date().toISOString(), ...body };
}

/** Resolve the caller: verified service identity first, then a bearer JWT. */
async function resolveCaller(req: FastifyRequest, reply: FastifyReply): Promise<MeasurementCaller | null> {
  const svc = resolveServiceIdentity(req.headers as Record<string, unknown>, { audience: SERVICE_AUDIENCE });
  if (svc.kind === "invalid") {
    refuse(reply, 401, "INVALID_SERVICE_CREDENTIAL", `service credential rejected (${svc.reason})`);
    return null;
  }
  if (svc.kind === "service") {
    return {
      kind: "service",
      actorId: svc.identity.actorId,
      serviceName: svc.identity.serviceName,
      role: "service",
      tenantId: svc.identity.tenantId ?? null,
    };
  }
  const auth = req.headers.authorization;
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    refuse(reply, 401, "UNAUTHENTICATED", "Missing authorization header");
    return null;
  }
  let payload: JWTPayload;
  try {
    payload = await verifyJWT(auth.slice(7));
  } catch {
    refuse(reply, 401, "UNAUTHENTICATED", "Invalid token");
    return null;
  }
  if (!payload.sub || payload.role === "service") {
    refuse(reply, 401, "UNAUTHENTICATED", "Invalid token");
    return null;
  }
  const authority = payload.role === "PLATFORM_ADMIN" ? "platform_admin" : payload.role === "DISTRICT_ADMIN" && payload.tenantId ? "tenant_admin" : "other";
  return { kind: "user", actorId: payload.sub, role: payload.role, tenantId: payload.tenantId ?? null, authority };
}

/** Owner authority over a protocol: platform-wide, or the protocol's own tenant. */
function ownsProtocol(caller: MeasurementCaller, protocol: ProtocolRow): boolean {
  if (caller.kind !== "user") return false;
  if (caller.authority === "platform_admin") return true;
  if (caller.authority === "tenant_admin") return protocol.tenantId === caller.tenantId;
  return false;
}

/** A tenant-scoped operator never learns a foreign protocol exists. */
function hiddenFrom(caller: MeasurementCaller, protocol: ProtocolRow): boolean {
  return caller.kind === "user" && caller.authority === "tenant_admin" && protocol.tenantId !== caller.tenantId;
}

function auditRefusal(req: FastifyRequest, caller: MeasurementCaller, code: string, protocolId: string | null) {
  logger.warn({ event: "measurement.refused", code, actorId: caller.actorId, role: caller.kind === "user" ? caller.role : "service", protocolId, path: req.url });
}

export function registerMeasurementRoutes(app: FastifyInstance, db: any) {
  app.register(async (scoped) => {
    // Shared error envelope for validation failures and service conflicts.
    scoped.setErrorHandler((err: any, _req, reply) => {
      if (err instanceof MeasurementConflict) {
        return reply.code(err.httpStatus).send({
          error: { code: err.code, message: err.message, retryable: false, ...(err.fields.length ? { fields: err.fields } : {}) },
        });
      }
      if (err?.validation) {
        return reply.code(400).send({ error: { code: "VALIDATION", message: err.message, retryable: false } });
      }
      logger.error({ err }, "measurement route failed");
      return reply.code(500).send({ error: { code: "INTERNAL", message: "internal error", retryable: true } });
    });

    type Loaded = { caller: MeasurementCaller; protocol: ProtocolRow };

    /**
     * Load a protocol for a caller. `mode`:
     *   owner    — PLATFORM_ADMIN or own-tenant DISTRICT_ADMIN
     *   party    — owner OR an active reviewer assignment for the caller
     *   analyst  — owner OR an active `analyst` assignment
     *   observer — owner OR an allowed service identity
     *   reviewer — an active reviewer assignment for the caller (owners without one are refused)
     */
    async function load(req: FastifyRequest, reply: FastifyReply, mode: "owner" | "party" | "analyst" | "observer" | "reviewer"): Promise<Loaded | null> {
      const caller = await resolveCaller(req, reply);
      if (!caller) return null;
      const id = (req.params as { id?: string }).id ?? "";
      if (caller.kind === "service") {
        if (mode !== "observer" || !OBSERVATION_SERVICES.has(caller.serviceName)) {
          auditRefusal(req, caller, "SERVICE_NOT_ALLOWED", id);
          refuse(reply, 403, "FORBIDDEN", "service identities may only post observations");
          return null;
        }
      } else if (caller.authority === "other" && (mode === "owner" || mode === "observer")) {
        auditRefusal(req, caller, "ROLE_NOT_ALLOWED", id);
        refuse(reply, 403, "FORBIDDEN", "measurement protocols require PLATFORM_ADMIN or DISTRICT_ADMIN authority");
        return null;
      }
      const protocol = UUID_RE.test(id) ? await getProtocol(db, id) : null;
      if (!protocol || hiddenFrom(caller, protocol)) {
        if (protocol) auditRefusal(req, caller, "FOREIGN_TENANT", id);
        refuse(reply, 404, "PROTOCOL_NOT_FOUND", "protocol not found");
        return null;
      }
      if (caller.kind === "service") return { caller, protocol };
      const owner = ownsProtocol(caller, protocol);
      if (mode === "owner" || mode === "observer") {
        if (!owner) {
          auditRefusal(req, caller, "NOT_OWNER", id);
          refuse(reply, 403, "FORBIDDEN", "not a protocol owner");
          return null;
        }
        return { caller, protocol };
      }
      const assignment = await activeAssignmentFor(db, protocol.id, caller.actorId);
      if (mode === "reviewer") {
        if (!assignment) {
          auditRefusal(req, caller, "NO_ACTIVE_ASSIGNMENT", id);
          refuse(reply, 403, "FORBIDDEN", "reviews require an active reviewer assignment for the caller");
          return null;
        }
        return { caller, protocol };
      }
      if (mode === "analyst") {
        if (owner || assignment?.reviewerRole === "analyst") return { caller, protocol };
        auditRefusal(req, caller, "NOT_OWNER_OR_ANALYST", id);
        refuse(reply, 403, "FORBIDDEN", "exports require protocol ownership or an active analyst assignment");
        return null;
      }
      // party
      if (owner || assignment) return { caller, protocol };
      auditRefusal(req, caller, "NOT_A_PARTY", id);
      refuse(reply, 403, "FORBIDDEN", "not a party to this protocol");
      return null;
    }

    function requireActive(protocol: ProtocolRow) {
      if (protocol.status !== "active" && protocol.status !== "amended") {
        throw new MeasurementConflict("PROTOCOL_NOT_ACTIVE", `protocol is ${protocol.status}; activate it first`);
      }
    }

    // ---- POST /protocols --------------------------------------------------
    scoped.post("/api/research/measurement/protocols", { schema: createProtocolSchema }, async (req, reply) => {
      const caller = await resolveCaller(req, reply);
      if (!caller) return;
      if (caller.kind === "service") {
        auditRefusal(req, caller, "SERVICE_NOT_ALLOWED", null);
        return refuse(reply, 403, "FORBIDDEN", "service identities cannot create protocols");
      }
      if (caller.authority === "other") {
        auditRefusal(req, caller, "ROLE_NOT_ALLOWED", null);
        return refuse(reply, 403, "FORBIDDEN", "measurement protocols require PLATFORM_ADMIN or DISTRICT_ADMIN authority");
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      let tenantId: string | null = typeof body.tenantId === "string" ? body.tenantId : null;
      if (caller.authority === "tenant_admin") {
        if (tenantId && tenantId !== caller.tenantId) {
          auditRefusal(req, caller, "FOREIGN_TENANT", null);
          return refuse(reply, 403, "FORBIDDEN", "a district admin may only create protocols for its own tenant", { fields: ["tenantId"] });
        }
        tenantId = caller.tenantId;
      } else if (tenantId && !UUID_RE.test(tenantId)) {
        return refuse(reply, 400, "VALIDATION", "tenantId must be a uuid", { fields: ["tenantId"] });
      }
      const { protocol, replayed } = await createProtocol(db, { ...(body as any), tenantId }, { actorId: caller.actorId, actorRole: caller.role });
      if (replayed && hiddenFrom(caller, protocol)) {
        auditRefusal(req, caller, "FOREIGN_TENANT", protocol.id);
        return refuse(reply, 404, "PROTOCOL_NOT_FOUND", "protocol not found");
      }
      return reply.code(replayed ? 200 : 201).send(ok({ protocol, replayed }));
    });

    // ---- GET /protocols/:id ----------------------------------------------
    scoped.get("/api/research/measurement/protocols/:id", { schema: getProtocolSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "party");
      if (!loaded) return;
      const { protocol } = loaded;
      const [amendments, assignments, participants, exportRows] = await Promise.all([
        listAmendments(db, protocol.id),
        listAssignments(db, protocol.id),
        listParticipants(db, protocol.id),
        db
          .select({ id: measurementExports.id, exportVersion: measurementExports.exportVersion, protocolVersion: measurementExports.protocolVersion, digest: measurementExports.digest, createdAt: measurementExports.createdAt })
          .from(measurementExports)
          .where(eq(measurementExports.protocolId, protocol.id))
          .orderBy(desc(measurementExports.exportVersion)),
      ]);
      return ok({
        protocol,
        amendments,
        reviewerAssignments: assignments,
        exports: exportRows,
        denominators: computeDenominators(
          participants.map((p: any) => ({ id: p.id, pseudonym: p.pseudonym, stage: p.stage, exit: p.exit, exposure: p.exposure })),
          protocol.invitationDenominatorKnown,
        ),
      });
    });

    // ---- PATCH /protocols/:id — direct edits are refused -------------------
    scoped.patch("/api/research/measurement/protocols/:id", { schema: directEditRefusedSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "owner");
      if (!loaded) return;
      return refuse(reply, 409, "AMENDMENT_REQUIRED", "protocol fields are never edited in place; record an amendment via POST /amendments");
    });
    scoped.put("/api/research/measurement/protocols/:id", { schema: directEditRefusedSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "owner");
      if (!loaded) return;
      return refuse(reply, 409, "AMENDMENT_REQUIRED", "protocol fields are never edited in place; record an amendment via POST /amendments");
    });

    // ---- POST /protocols/:id/activate -------------------------------------
    scoped.post("/api/research/measurement/protocols/:id/activate", { schema: activateProtocolSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "owner");
      if (!loaded) return;
      const body = (req.body ?? {}) as { expectedVersion?: unknown };
      const protocol = await activateProtocol(db, loaded.protocol.id, body.expectedVersion, { actorId: loaded.caller.actorId, actorRole: loaded.caller.role });
      return ok({ protocol });
    });

    // ---- POST /protocols/:id/amendments -----------------------------------
    scoped.post("/api/research/measurement/protocols/:id/amendments", { schema: amendProtocolSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "owner");
      if (!loaded) return;
      const body = (req.body ?? {}) as { expectedVersion?: unknown; changes?: any; reason?: any };
      const result = await amendProtocol(
        db,
        loaded.protocol.id,
        { expectedVersion: body.expectedVersion, changes: body.changes, reason: body.reason },
        { actorId: loaded.caller.actorId, actorRole: loaded.caller.role },
      );
      return ok(result);
    });

    // ---- POST /protocols/:id/participants ---------------------------------
    scoped.post("/api/research/measurement/protocols/:id/participants", { schema: recordParticipantsSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "owner");
      if (!loaded) return;
      if (loaded.protocol.status === "closed") throw new MeasurementConflict("ILLEGAL_TRANSITION", "protocol is closed");
      const keyring = keyringFromEnv();
      if (!keyring) return refuse(reply, 503, "PSEUDONYM_KEYRING_UNAVAILABLE", "pseudonym keyring not configured; participants cannot be recorded without keyed pseudonyms");
      const body = (req.body ?? {}) as { participants?: any };
      const tenantScope = loaded.caller.kind === "user" && loaded.caller.authority === "tenant_admin" ? loaded.caller.tenantId : null;
      const result = await recordParticipants(db, loaded.protocol, body.participants, keyring, tenantScope);
      return ok(result);
    });

    // ---- PATCH /protocols/:id/participants/:participantId -----------------
    scoped.patch("/api/research/measurement/protocols/:id/participants/:participantId", { schema: updateParticipantSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "owner");
      if (!loaded) return;
      const { participantId } = req.params as { participantId: string };
      const body = (req.body ?? {}) as any;
      const participant = await updateParticipant(db, loaded.protocol, participantId, {
        stage: body.stage,
        stageTimes: body.stageTimes,
        exit: body.exit,
        exitReason: body.exitReason,
        exposure: body.exposure,
      });
      return ok({ participant });
    });

    // ---- POST /protocols/:id/observations ---------------------------------
    scoped.post("/api/research/measurement/protocols/:id/observations", { schema: recordObservationsSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "observer");
      if (!loaded) return;
      requireActive(loaded.protocol);
      const body = (req.body ?? {}) as { observations?: any };
      const result = await recordObservations(db, loaded.protocol, body.observations, loaded.caller.actorId);
      return ok(result);
    });

    // ---- POST /protocols/:id/observations/:observationId/correct ----------
    scoped.post("/api/research/measurement/protocols/:id/observations/:observationId/correct", { schema: correctObservationSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "owner");
      if (!loaded) return;
      const { observationId } = req.params as { observationId: string };
      const body = (req.body ?? {}) as any;
      const result = await correctObservation(
        db,
        loaded.protocol,
        observationId,
        { value: body.value, missingReason: body.missingReason, incidentKey: body.incidentKey, reason: body.reason },
        loaded.caller.actorId,
      );
      return ok(result);
    });

    // ---- POST /protocols/:id/reviewers (PLATFORM_ADMIN only) --------------
    scoped.post("/api/research/measurement/protocols/:id/reviewers", { schema: assignReviewerSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "owner");
      if (!loaded) return;
      if (loaded.caller.kind !== "user" || loaded.caller.authority !== "platform_admin") {
        auditRefusal(req, loaded.caller, "REVIEWER_ASSIGNMENT_REQUIRES_PLATFORM_ADMIN", loaded.protocol.id);
        return refuse(reply, 403, "FORBIDDEN", "reviewer assignment requires PLATFORM_ADMIN");
      }
      const body = (req.body ?? {}) as any;
      const result = await assignReviewer(
        db,
        loaded.protocol,
        { reviewerUserId: body.reviewerUserId, reviewerRole: body.reviewerRole, independenceAttestation: body.independenceAttestation },
        loaded.caller.actorId,
      );
      return ok(result);
    });

    // ---- POST /protocols/:id/reviews (the assigned reviewer only) ---------
    scoped.post("/api/research/measurement/protocols/:id/reviews", { schema: recordReviewSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "reviewer");
      if (!loaded) return;
      const keyring = signingKeyringFromEnv();
      if (!keyring) return refuse(reply, 503, "SIGNING_KEYRING_UNAVAILABLE", "receipt signing keyring not configured; reviews cannot be signed");
      const body = (req.body ?? {}) as any;
      const assignment = await activeAssignmentFor(db, loaded.protocol.id, loaded.caller.actorId);
      if (!assignment) return refuse(reply, 403, "FORBIDDEN", "reviews require an active reviewer assignment for the caller");
      if (typeof body.assignmentId === "string" && body.assignmentId !== assignment.id) {
        // The caller may hold several roles; use the one they named if it is theirs.
        const theirs = (await listAssignments(db, loaded.protocol.id)).find(
          (a: any) => a.id === body.assignmentId && a.reviewerUserId === loaded.caller.actorId && a.status === "active",
        );
        if (!theirs) {
          auditRefusal(req, loaded.caller, "ASSIGNMENT_NOT_CALLERS", loaded.protocol.id);
          return refuse(reply, 403, "FORBIDDEN", "the assignment named is not an active assignment of the caller");
        }
        const r = await recordReview(db, loaded.protocol, theirs, body, keyring);
        return ok({ review: reviewView(r.review, theirs), replayed: r.replayed });
      }
      const r = await recordReview(db, loaded.protocol, assignment, { ...body, assignmentId: body.assignmentId ?? assignment.id }, keyring);
      return ok({ review: reviewView(r.review, assignment), replayed: r.replayed });
    });

    // ---- POST /protocols/:id/exports --------------------------------------
    scoped.post("/api/research/measurement/protocols/:id/exports", { schema: createExportSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "analyst");
      if (!loaded) return;
      requireActive(loaded.protocol);
      const body = (req.body ?? {}) as { k?: unknown; minimumObservations?: unknown };
      const fields: string[] = [];
      if (body.k !== undefined && (!Number.isInteger(body.k) || (body.k as number) < 1)) fields.push("k");
      if (body.minimumObservations !== undefined && (!Number.isInteger(body.minimumObservations) || (body.minimumObservations as number) < 1)) fields.push("minimumObservations");
      if (fields.length) return refuse(reply, 400, "VALIDATION", "export options are invalid", { fields });
      const { export: row } = await createExport(
        db,
        loaded.protocol,
        { k: body.k as number | undefined, minimumObservations: body.minimumObservations as number | undefined },
        loaded.caller.actorId,
      );
      return reply.code(201).send(ok({ export: exportView(row) }));
    });

    // ---- GET /protocols/:id/exports/:exportId -----------------------------
    scoped.get("/api/research/measurement/protocols/:id/exports/:exportId", { schema: getExportSchema }, async (req, reply) => {
      const loaded = await load(req, reply, "party");
      if (!loaded) return;
      const { exportId } = req.params as { exportId: string };
      const row = await getExport(db, loaded.protocol.id, exportId);
      return ok({ export: exportView(row) });
    });
  });
}
