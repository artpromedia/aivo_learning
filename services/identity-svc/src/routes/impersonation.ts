/**
 * Secure impersonation ("View As") routes — Sprint 9.
 *
 *   POST /api/impersonation/start   { subject_user_id, reason, ttl_seconds, allow_writes, ... }
 *   POST /api/impersonation/stop
 *   GET  /api/impersonation/active
 *   GET  /api/impersonation/history?adminId=&cursor=&limit=
 *
 * /start validates the RBAC matrix and consent rules, requires step-up MFA,
 * then issues a NEW signed JWT carrying the impersonation claims (act/sub/imp/
 * imp_exp/imp_writes_ok/imp_reason/imp_sid). The actor's token MUST be a
 * normal (non-impersonation) token — no transitive impersonation.
 *
 * Resolvers (subject lookup, consent, tenant settings, audit) are injectable
 * so the route is testable without a database; the production wiring uses the
 * identity-svc `db` decorator.
 */
import { SupportAccessError } from "../lib/durable-impersonation.js";
import { maskIp, uaFamily } from "../lib/client-masking.js";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { signJWT, verifyJWT, type JWTPayload } from "@aivo/security";
import {
  buildImpersonationClaims,
  clampTtlSeconds,
  evaluateConsent,
  evaluateRbac,
  type Actor,
  type AdminRole,
  type ConsentContext,
  type Subject,
  type TenantImpersonationSettings,
} from "../lib/impersonation.js";
import {
  getImpersonationStore,
  pageSessionsInMemory,
  type HistoryPage,
  type HistoryPageQuery,
  type ImpersonationSession,
  type ImpersonationStore,
} from "../lib/impersonation-store.js";

/** History page cap; also the default (the legacy unpaged cap). */
export const HISTORY_MAX_LIMIT = 200;
/** Round 2 D1: how history rows' `ip` / `ua` are coarsened (additive body field). */
export const CLIENT_MASKING = { ip: "network_prefix_v4_24_v6_48", ua: "client_family" } as const;

interface HistoryCursor {
  startedAt: string;
  id: string;
  snapshotAt: string;
}

const isIso = (v: unknown): v is string =>
  typeof v === "string" && v.length <= 40 && !Number.isNaN(new Date(v).getTime());

export function encodeHistoryCursor(c: HistoryCursor): string {
  return Buffer.from(JSON.stringify({ t: c.startedAt, i: c.id, s: c.snapshotAt }), "utf8").toString("base64url");
}

export function decodeHistoryCursor(raw: string): HistoryCursor | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 512) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (!v || !isIso(v.t) || !isIso(v.s) || typeof v.i !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(v.i)) {
      return null;
    }
    return {
      startedAt: new Date(v.t).toISOString(),
      id: v.i,
      snapshotAt: new Date(v.s).toISOString(),
    };
  } catch {
    return null;
  }
}

// Customer-side impersonation stays role-gated to org admins; the PLATFORM
// path is decided by the canonical capability policy (impersonation.start:
// PLATFORM_ADMIN, SECURITY, SUPPORT — never Customer Care), so Security &
// Trust and Support operators stop being locked out of the authority their
// grant carries.
const CUSTOMER_IMPERSONATOR_ROLES = new Set(["district_admin", "school_admin"]);

function normalizeRole(role: string | undefined): string {
  return (role ?? "").toLowerCase();
}

export interface ImpersonationAuditEvent {
  action: string;
  actorId: string;
  subjectId: string;
  reason?: string;
  basis?: string | null;
  justificationTicketId?: string | null;
  ip?: string | null;
  ua?: string | null;
  requestId?: string;
  details?: Record<string, unknown>;
}

export interface ImpersonationDeps {
  store?: ImpersonationStore;
  /** Resolve the subject user to impersonate. */
  resolveSubject: (subjectUserId: string) => Promise<Subject | null>;
  /** Resolve consent context for (actor, subject). */
  resolveConsent: (actor: Actor, subject: Subject, body: StartBody) => Promise<ConsentContext>;
  /** Resolve tenant impersonation settings. */
  resolveTenantSettings: (tenantId: string) => Promise<TenantImpersonationSettings>;
  /** Emit an audit event. */
  audit: (event: ImpersonationAuditEvent) => void | Promise<void>;
  /**
   * Round 2 suspension enforcement: may a session be minted AS this subject
   * in its tenant? The production wiring answers with the shared
   * `decideTenantSessionAccess`; a refusal carries the typed code. Absent
   * (DB-less unit wiring) ⇒ not gated.
   */
  resolveTenantAccess?: (
    subject: Subject,
  ) => Promise<{ allowed: true } | { allowed: false; status: number; code: string }>;
  /** Test clock. */
  now?: () => number;
  /**
   * Optional step-up gate. Returns null when satisfied or a 403/401 reason
   * string when step-up is required/invalid. Defaults to checking for an
   * `x-step-up-token` header presence (the real wiring uses requireStepUp).
   */
  verifyStepUp?: (req: FastifyRequest) => Promise<string | null>;
}

export interface StartBody {
  subject_user_id: string;
  reason: string;
  ttl_seconds?: number;
  allow_writes?: boolean;
  justification_ticket_id?: string | null;
  break_glass_code?: string | null;
  /** Adult subject self-consent (verified upstream). */
  subject_consent?: boolean;
  /** Minor subject guardian consent (verified against consent_ledger upstream). */
  guardian_consent?: boolean;
  /** An open compliance/safety incident covers the subject. */
  open_incident?: boolean;
  /** Platform-admin explicit override (adult subjects only). */
  platform_override?: boolean;
}

function clientIp(req: FastifyRequest): string | null {
  return req.ip ?? null;
}

function userAgent(req: FastifyRequest): string | null {
  const ua = req.headers["user-agent"];
  return typeof ua === "string" ? ua : null;
}

async function readActor(req: FastifyRequest, checkedWorkforceStart = false): Promise<JWTPayload | null> {
  const auth = req.headers["authorization"];
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) return null;
  try {
    return await verifyJWT<JWTPayload>(auth.slice(7), { acceptWorkforceAccess: checkedWorkforceStart, impersonationRequest: { method: req.method, path: req.url.split("?")[0], service: "identity-svc" } });
  } catch {
    return null;
  }
}

export function registerImpersonationRoutes(app: FastifyInstance, deps: ImpersonationDeps): void {
  const store = deps.store ?? getImpersonationStore();
  const now = deps.now ?? Date.now;
  const verifyStepUp =
    deps.verifyStepUp ??
    (async (req: FastifyRequest) => {
      const t = req.headers["x-step-up-token"];
      return typeof t === "string" && t.length > 0 ? null : "STEP_UP_REQUIRED";
    });

  app.post<{ Body: StartBody }>("/api/impersonation/start", async (req, reply) => {
    const actorClaims = await readActor(req, true);
    if (!actorClaims) return reply.code(401).send({ error: "Authentication required" });

    if ([process.env.NODE_ENV, process.env.ENV].some(v => v === "production" || v === "staging") && !store.durable) {
      return reply.code(503).send({ error: "impersonation_unavailable", retryable: false });
    }

    // No transitive impersonation: an impersonation token can never start a
    // new impersonation.
    if (actorClaims.imp === true || actorClaims.impersonatedBy || actorClaims.act) {
      await deps.audit({
        action: "auth.impersonation.refused",
        actorId: actorClaims.act ?? actorClaims.sub,
        subjectId: req.body?.subject_user_id ?? "",
        reason: req.body?.reason,
        ip: clientIp(req),
        ua: userAgent(req),
        details: { code: "TRANSITIVE_IMPERSONATION" },
      });
      return reply.code(403).send({
        error: "Cannot impersonate while impersonating",
        code: "TRANSITIVE_IMPERSONATION",
        reason: "impersonated_token",
      });
    }

    const actorRole = normalizeRole(actorClaims.role);
    const platformDecision = decidePlatformCapability(actorClaims, "impersonation.start");
    const platformImpersonator = platformDecision.allowed;
    // A staff role without the view-session capability (Customer Care, or a
    // narrowed permission bag) gets the typed platform denial, before any
    // workforce, consent or subject lookup.
    if (!platformDecision.allowed && isPlatformRole(actorClaims.role)) {
      await deps.audit({
        action: "auth.impersonation.refused",
        actorId: actorClaims.sub,
        subjectId: req.body?.subject_user_id ?? "",
        reason: req.body?.reason,
        ip: clientIp(req),
        ua: userAgent(req),
        details: { code: platformDecision.reason },
      });
      return reply.code(403).send({
        error: "forbidden",
        required_capability: "impersonation.start",
        reason: platformDecision.reason,
      });
    }
    if (platformImpersonator && (!store.durable || !await verifiedWorkforceBearer(req.headers.authorization))) {
      return reply.code(403).send({error:"workforce_case_session_required"});
    }
    if (!platformImpersonator && !CUSTOMER_IMPERSONATOR_ROLES.has(actorRole)) {
      return reply.code(403).send({ error: "Only admins may impersonate" });
    }

    const body = req.body ?? ({} as StartBody);
    if (!body.subject_user_id || !body.reason) {
      return reply.code(400).send({ error: "subject_user_id and reason are required" });
    }

    if (store.durable && !platformImpersonator) return reply.code(403).send({error:"platform_support_capability_required"});
    if (store.durable && body.allow_writes) return reply.code(403).send({error:"support_read_only"});
    const operationKey = req.headers["idempotency-key"];
    if (store.durable && (typeof operationKey !== "string" || !/^[A-Za-z0-9_.:-]{16,128}$/.test(operationKey))) return reply.code(428).send({error:"idempotency_key_required"});
    if (store.durable && (!actorClaims.sid || body.reason.trim().length < 3 || body.reason.length > 1000)) return reply.code(400).send({error:"invalid_support_context"});

    // Step-up MFA gate.
    const stepUpError = await verifyStepUp(req);
    if (stepUpError) {
      return reply.code(401).send({ error: "Step-up MFA required", code: stepUpError });
    }

    const subject = await deps.resolveSubject(body.subject_user_id);
    if (!subject) return reply.code(404).send({ error: "Subject not found" });

    const actor: Actor = {
      userId: actorClaims.sub,
      role: (platformImpersonator ? "platform_admin" : actorRole) as AdminRole,
      tenantId: actorClaims.tenantId,
      districtId: (actorClaims as unknown as Record<string, unknown>).districtId as
        | string
        | undefined,
      schoolId: (actorClaims as unknown as Record<string, unknown>).schoolId as string | undefined,
    };

    // 1) RBAC matrix.
    const rbac = evaluateRbac(actor, subject);
    if (!rbac.allowed) {
      await deps.audit({
        action: "auth.impersonation.refused",
        actorId: actor.userId,
        subjectId: subject.userId,
        reason: body.reason,
        ip: clientIp(req),
        ua: userAgent(req),
        details: { code: rbac.reason },
      });
      return reply.code(403).send({ error: "Forbidden by RBAC", code: rbac.reason });
    }

    // 2) Consent + tenant settings.
    const tenantSettings = await deps.resolveTenantSettings(subject.tenantId);
    const consent = await deps.resolveConsent(actor, subject, body);
    const consentResult = evaluateConsent(subject, consent, tenantSettings, rbac);
    if (!consentResult.allowed) {
      await deps.audit({
        action: "auth.impersonation.refused",
        actorId: actor.userId,
        subjectId: subject.userId,
        reason: body.reason,
        justificationTicketId: body.justification_ticket_id ?? null,
        ip: clientIp(req),
        ua: userAgent(req),
        details: { code: consentResult.reason },
      });
      return reply
        .code(403)
        .send({ error: "Consent requirements not met", code: consentResult.reason });
    }

    // 2b) Tenant suspension (shared decision): the token acts AS the subject
    //     in the subject's tenant, so a suspended workspace refuses it like
    //     the subject's own sign-in. Checked after RBAC and consent so an
    //     unauthorized actor learns nothing about the tenant's status.
    if (deps.resolveTenantAccess) {
      const tenantAccess = await deps.resolveTenantAccess(subject);
      if (!tenantAccess.allowed) {
        await deps.audit({
          action: "auth.impersonation.refused",
          actorId: actor.userId,
          subjectId: subject.userId,
          reason: body.reason,
          justificationTicketId: body.justification_ticket_id ?? null,
          ip: clientIp(req),
          ua: userAgent(req),
          details: { code: tenantAccess.code },
        });
        return reply.code(tenantAccess.status).send({ error: tenantAccess.code });
      }
    }

    // 3) Clamp TTL and mint the impersonation token.
    const configuredTtl = clampTtlSeconds(body.ttl_seconds, tenantSettings);
    const ttl = platformImpersonator ? Math.min(configuredTtl, 900) : configuredTtl;
    const startedAt = new Date(now()).toISOString();
    const endsAt = new Date(now() + ttl * 1000).toISOString();

    let session: ImpersonationSession;
    try { session = await store.create({
      actorId: actor.userId,
      subjectId: subject.userId,
      tenantId: subject.tenantId,
      startedAt,
      endsAt,
      endedAt: null,
      reason: body.reason,
      allowWrites: store.durable ? false : !!body.allow_writes,
      consentBasis: consentResult.basis,
      ip: clientIp(req),
      ua: userAgent(req),
      justificationTicketId: body.justification_ticket_id ?? null,
      consentId: consent.consentRecordId,
      actorAuthSessionId: actorClaims.sid,
      ttlSeconds: ttl,
      operationKey: typeof operationKey === "string" ? operationKey : undefined,
    }); } catch (error) {
      if (error instanceof SupportAccessError) return reply.code(error.statusCode).send({error:error.code});
      identityRouteLog.logger.error({event:"support_start_unavailable"},"Support start failed");
      return reply.code(503).send({error:"support_start_unavailable"});
    }

    const claims = buildImpersonationClaims({
      actorId: actor.userId,
      subject,
      reason: body.reason,
      ttlSeconds: ttl,
      allowWrites: session.allowWrites,
      sessionId: session.id,
      subjectEmail: (subject as unknown as Record<string, unknown>).email as string | undefined,
      subjectAvailableRoles: subject.role ? [subject.role] : undefined,
      now: now(),
    });

    const remaining = Math.floor((new Date(session.endsAt).getTime() - now()) / 1000);
    if (store.durable) {
      claims.role = String(claims.role).toUpperCase() as any;
      (claims as any).availableRoles = [claims.role];
      (claims as any).sid = session.actorAuthSessionId;
      claims.imp_exp = Math.floor(new Date(session.endsAt).getTime() / 1000);
    }
    const token = await signJWT(claims as unknown as JWTPayload, `${Math.max(1, remaining)}s`);

    if (!store.durable) await deps.audit({
      action: "auth.impersonation.start",
      actorId: actor.userId,
      subjectId: subject.userId,
      reason: body.reason,
      basis: consentResult.basis,
      justificationTicketId: body.justification_ticket_id ?? null,
      ip: clientIp(req),
      ua: userAgent(req),
      details: { sessionId: session.id, ttlSeconds: ttl, allowWrites: !!body.allow_writes },
    });

    return reply.code(201).send({
      token,
      session: {
        id: session.id,
        subjectId: subject.userId,
        endsAt: session.endsAt,
        allowWrites: session.allowWrites,
        consentBasis: consentResult.basis,
      },
    });
  });

  app.post("/api/impersonation/stop", async (req: FastifyRequest, reply: FastifyReply) => {
    const claims = await readActor(req);
    if (!claims) return reply.code(401).send({ error: "Authentication required" });

    // The stop call may carry either the impersonation token or the original
    // admin token (with an explicit session id).
    const sessionId =
      claims.imp === true
        ? claims.imp_sid
        : ((req.body as { session_id?: string } | undefined)?.session_id ?? undefined);
    if (!sessionId) return reply.code(400).send({ error: "No active impersonation session" });

    const existing = await store.get(sessionId);
    if (!existing) return reply.code(404).send({ error: "Session not found" });
    const actorId = claims.imp === true ? claims.act : claims.sub;
    if (!actorId || existing.actorId !== actorId) return reply.code(404).send({ error: "Session not found" });
    const session = await store.end(sessionId, new Date(now()).toISOString());
    if (!session) return reply.code(404).send({ error: "Session not found" });

    await deps.audit({
      action: "auth.impersonation.stop",
      actorId: session.actorId,
      subjectId: session.subjectId,
      reason: session.reason,
      ip: clientIp(req),
      ua: userAgent(req),
      details: { sessionId: session.id },
    });
    return { stopped: true, sessionId: session.id };
  });

  // D-09 (F21): remote kill switch for a stuck-active session. Unlike /stop
  // (the acting admin ends their OWN session), this ends ANY active session
  // by id — platform operators only, step-up-gated, reason required, audited
  // with the original actor recorded. Idempotent: ending an already-ended
  // session reports alreadyEnded rather than failing.
  app.post<{ Params: { id: string }; Body: { reason?: string } }>(
    "/api/impersonation/sessions/:id/end",
    async (req, reply) => {
      const claims = await readActor(req);
      if (!claims) return reply.code(401).send({ error: "Authentication required" });
      // No transitive control: an impersonation token cannot end sessions.
      if (claims.imp === true) {
        return reply.code(403).send({ error: "Impersonation tokens cannot end sessions" });
      }
      // Remote end rides the same capability as start (HIGH_RISK
      // "impersonation.remote_end") — those who may open a session may kill
      // a stuck one, with the same step-up wall below.
      if (!hasPlatformCapability(claims, "impersonation.start")) {
        return reply.code(403).send({ error: "forbidden" });
      }
      const stepUpError = await verifyStepUp(req);
      if (stepUpError) return reply.code(401).send({ error: "step_up_required", detail: stepUpError });
      const reason = String((req.body as { reason?: string } | undefined)?.reason ?? "").trim();
      if (reason.length < 3) return reply.code(400).send({ error: "reason_required" });

      const session = await store.get(req.params.id);
      if (!session) return reply.code(404).send({ error: "Session not found" });
      if (session.endedAt) return { ended: true, sessionId: session.id, alreadyEnded: true };

      const ended = await store.end(session.id, new Date(now()).toISOString());
      if (!ended) return reply.code(404).send({ error: "Session not found" });

      await deps.audit({
        action: "auth.impersonation.remote_end",
        actorId: claims.sub,
        subjectId: session.subjectId,
        reason,
        ip: clientIp(req),
        ua: userAgent(req),
        details: { sessionId: session.id, originalActorId: session.actorId },
      });
      return { ended: true, sessionId: session.id };
    },
  );

  app.get("/api/impersonation/active", async (req: FastifyRequest, reply: FastifyReply) => {
    const claims = await readActor(req);
    if (!claims) return reply.code(401).send({ error: "Authentication required" });
    const actorId = claims.imp === true ? (claims.act ?? "") : claims.sub;
    const active = await store.activeForActor(actorId, now());
    return { active: active ?? null };
  });

  // C6 (impersonation history): snapshot-pinned keyset pages + a snapshot
  // total. Additive over the legacy `{ sessions }` body: `items` mirrors
  // `sessions` (the console grid reads rows|items|data), plus nextCursor,
  // total, totalAsOf and readAt. Without `limit`/`size` the page size is
  // 200, the legacy cap, so an old caller sees the same first page.
  // Platform reviewers read across tenants, so each of their reads is
  // audited BEFORE the body is returned; an audit failure refuses the read.
  app.get<{ Querystring: { adminId?: string; cursor?: string; limit?: string; size?: string } }>(
    "/api/impersonation/history",
    async (req, reply) => {
      const claims = await readActor(req);
      if (!claims) {
        return reply.code(401).send({ error: "Authentication required", code: "authentication_required" });
      }
      const rawLimit = req.query.limit ?? req.query.size;
      let limit = HISTORY_MAX_LIMIT;
      if (rawLimit !== undefined) {
        const n = Number(rawLimit);
        if (!Number.isInteger(n) || n < 1 || n > HISTORY_MAX_LIMIT) {
          return reply.code(422).send({ error: "invalid_limit", code: "invalid_limit" });
        }
        limit = n;
      }
      let cursor: HistoryCursor | null = null;
      if (req.query.cursor !== undefined) {
        cursor = decodeHistoryCursor(req.query.cursor);
        if (!cursor) return reply.code(422).send({ error: "invalid_cursor", code: "invalid_cursor" });
      }
      // Platform reviewers (impersonation capability) see all; others see
      // only their own history.
      const platformReviewer = hasPlatformCapability(claims, "impersonation.start");
      const actorFilter = platformReviewer
        ? (typeof req.query.adminId === "string" && req.query.adminId.length > 0 ? req.query.adminId : undefined)
        : claims.sub;
      const readAt = new Date(now()).toISOString();
      const snapshotAt = cursor?.snapshotAt ?? readAt;
      let page: HistoryPage;
      try {
        const query: HistoryPageQuery = {
          actorId: actorFilter,
          limit,
          snapshotAt,
          after: cursor ? { startedAt: cursor.startedAt, id: cursor.id } : undefined,
        };
        page = store.historyPage
          ? await store.historyPage(query)
          : pageSessionsInMemory(
              await (actorFilter === undefined ? store.all() : store.historyForActor(actorFilter)),
              query,
            );
      } catch {
        identityRouteLog.logger.error({ event: "impersonation_history_unavailable" }, "impersonation history read failed");
        return reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
      }
      if (platformReviewer) {
        try {
          await deps.audit({
            action: "auth.impersonation.history_read",
            actorId: claims.sub,
            subjectId: actorFilter ?? "all_actors",
            ip: clientIp(req),
            ua: userAgent(req),
            details: {
              actorFilter: actorFilter ?? null,
              returned: page.sessions.length,
              total: page.total,
              snapshotAt,
              page: cursor ? "continuation" : "first",
            },
          });
        } catch {
          identityRouteLog.logger.error({ event: "impersonation_history_audit_failed" }, "history read refused: audit unavailable");
          return reply.code(503).send({
            error: "temporarily_unavailable",
            code: "temporarily_unavailable",
            reason: "audit_unavailable",
            retryable: true,
          });
        }
      }
      const last = page.sessions[page.sessions.length - 1];
      // Round 2 D1: no raw client IP or user agent leaves this list read.
      // `ip` is the /24 (IPv4) or /48 (IPv6) network and `ua` the client
      // family ("Chrome on macOS"); same keys, same types. The raw values
      // stay on the session row and in the hash-chained audit events, read
      // under audit.read when an investigation needs them.
      const sessions = page.sessions.map((s) => ({ ...s, ip: maskIp(s.ip), ua: uaFamily(s.ua) }));
      return {
        sessions,
        items: sessions,
        clientMasking: CLIENT_MASKING,
        nextCursor:
          page.hasMore && last ? encodeHistoryCursor({ startedAt: last.startedAt, id: last.id, snapshotAt }) : null,
        total: page.total,
        totalAsOf: snapshotAt,
        readAt,
      };
    },
  );
}
import {
  decidePlatformCapability,
  hasPlatformCapability,
  isPlatformRole,
  verifiedWorkforceBearer,
} from "@aivo/security";
import { identityRouteLog } from "../lib/route-log.js";
