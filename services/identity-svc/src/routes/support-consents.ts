import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";
import { hasPlatformCapability, verifyJWT, supportReadRequestAllowed } from "@aivo/security";
import {
  assertSupportActorSession,
  SupportAccessError,
  verifyDurableSupportSession,
} from "../lib/durable-impersonation.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

const resultRows = (value: any): any[] =>
  Array.isArray(value) ? value : value.rows;
const uuid = (s: unknown): s is string =>
  typeof s === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    s,
  );
function sameSecret(actual: unknown, expected: string) {
  if (typeof actual !== "string" || !expected) return false;
  const a = Buffer.from(actual),
    b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
function encodeSeqCursor(after: number, snapshot: number): string {
  return Buffer.from(JSON.stringify({ a: after, s: snapshot }), "utf8").toString("base64url");
}
function decodeSeqCursor(raw: string): { after: number; snapshot: number } | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 200) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (!Number.isSafeInteger(v?.a) || !Number.isSafeInteger(v?.s) || v.a < 0 || v.s < v.a) return null;
    return { after: v.a, snapshot: v.s };
  } catch {
    return null;
  }
}
export function registerSupportConsentRoutes(app: FastifyInstance, db: any) {
  async function actor(request: any, reply: any) {
    const token = request.headers.authorization?.replace(/^Bearer /, "");
    if (!token) {
      reply.code(401).send({ error: "authentication_required" });
      return null;
    }
    try {
      const claims = await verifyJWT(token, { audience: BEARER_AUDIENCE });
      if (claims.imp) throw Error("support_cannot_consent");
      const row = resultRows(
        await db.execute(
          sql`SELECT * FROM users WHERE id=${claims.sub}::uuid AND deactivated_at IS NULL`,
        ),
      )[0];
      if (!row || typeof claims.sid !== "string")
        throw Error("actor_unavailable");
      await assertSupportActorSession(db, row.id, claims.sid);
      return row;
    } catch (error) {
      if (error instanceof SupportAccessError && error.statusCode === 503) {
        reply.code(503).send({ error: "support_actor_verifier_unavailable" });
        return null;
      }
      reply.code(401).send({ error: "authentication_required" });
      return null;
    }
  }
  app.post<{
    Body: {
      subjectUserId?: string;
      learnerId?: string;
      expiresInSeconds?: number;
      affirmed?: boolean;
    };
  }>("/api/impersonation/consents", async (request, reply) => {
    const user = await actor(request, reply);
    if (!user) return;
    const body = request.body;
    if (
      (!uuid(body?.subjectUserId) && !uuid(body?.learnerId)) ||
      (body?.subjectUserId !== undefined && body?.learnerId !== undefined) ||
      body.affirmed !== true ||
      !Number.isSafeInteger(body.expiresInSeconds) ||
      body.expiresInSeconds! < 60 ||
      body.expiresInSeconds! > 86400
    )
      return reply
        .code(400)
        .send({ error: "explicit_bounded_consent_required" });
    try {
      const result = await db.transaction(async (tx: any) => {
        const target = resultRows(
          await tx.execute(
            sql`SELECT u.id,u.role,u.tenant_id,l.parent_id,l.date_of_birth FROM users u LEFT JOIN learners l ON l.user_id=u.id WHERE ${body.subjectUserId ? sql`u.id=${body.subjectUserId}::uuid` : sql`l.id=${body.learnerId}::uuid`} AND u.deactivated_at IS NULL FOR SHARE OF u`,
          ),
        )[0];
        if (!target)
          return { statusCode: 404, body: { error: "subject_not_found" } };
        const birth = target.date_of_birth
          ? new Date(target.date_of_birth)
          : null;
        const adult =
          birth &&
          new Date(
            Date.UTC(
              birth.getUTCFullYear() + 18,
              birth.getUTCMonth(),
              birth.getUTCDate(),
            ),
          ).getTime() <= Date.now();
        const minor = target.role === "LEARNER" && !adult;
        if (
          (minor && target.parent_id !== user.id) ||
          (!minor && target.id !== user.id)
        )
          return {
            statusCode: 403,
            body: { error: "subject_or_current_guardian_required" },
          };
        const row = resultRows(
          await tx.execute(
            sql`INSERT INTO consent_records(parent_id,child_id,consent_type,version,expires_at) VALUES(${user.id}::uuid,${target.id}::uuid,'SUPPORT_IMPERSONATION','support-read/v1',now() + (${body.expiresInSeconds!} * interval '1 second')) RETURNING id,expires_at`,
          ),
        )[0];
        const expiresAt = new Date(row.expires_at).toISOString();
        await appendAudit(tx, "audit_events", auditEvents, {
          tenantId: target.tenant_id,
          userId: user.id,
          eventType: "support.consent.granted",
          resourceType: "consent_record",
          resourceId: row.id,
          details: {
            subjectId: target.id,
            policyVersion: "support-read/v1",
            expiresAt,
          },
        });
        return {
          statusCode: 201,
          body: {
            id: row.id,
            subjectUserId: target.id,
            expiresAt,
            scope: "read_only",
          },
        };
      });
      return reply.code(result.statusCode).send(result.body);
    } catch {
      request.log.error(
        { event: "support_consent_grant_failed" },
        "Support consent grant failed",
      );
      return reply.code(503).send({ error: "support_consent_unavailable" });
    }
  });
  // P6 (D05): reviewer-scoped consent evidence for ONE support session —
  // support-consent-state/v1. Authority is the impersonation reviewer
  // capability (the same canonical capability that gates start/remote-end),
  // never the caller-owned /api/impersonation/consents semantics; an
  // impersonation token is refused outright. The consent is JOINED on the
  // session's consent_id and returned only when its subject matches the
  // session's subject (a mismatched join is withheld, logged, never shown as
  // valid); revocations come from the authoritative support.consent.revoked
  // audit events. Nothing here issues or infers a consent.
  // Operator reviewer gate shared by the two support-view evidence reads.
  // Authority is the impersonation reviewer capability (the same canonical
  // capability that gates start/remote-end); an impersonation token is
  // refused outright.
  async function reviewer(request: any, reply: any): Promise<any | null> {
    const token = request.headers.authorization?.replace(/^Bearer /, "");
    if (!token) {
      reply.code(401).send({ error: "authentication_required", code: "authentication_required" });
      return null;
    }
    let claims: any;
    try {
      claims = await verifyJWT(token, { audience: BEARER_AUDIENCE });
    } catch {
      reply.code(401).send({ error: "authentication_required", code: "authentication_required" });
      return null;
    }
    if (claims.imp === true) {
      reply.code(403).send({ error: "impersonation tokens cannot review consent evidence", code: "capability_required" });
      return null;
    }
    if (!hasPlatformCapability(claims, "impersonation.start")) {
      reply.code(403).send({ error: "impersonation reviewer authority required", code: "capability_required" });
      return null;
    }
    return claims;
  }
  const unavailable = (reply: any, reason?: string) =>
    reply.code(503).send({
      error: "support_consent_unavailable",
      code: "temporarily_unavailable",
      retryable: true,
      ...(reason ? { reason } : {}),
    });
  /** Operator evidence reads cross tenants: each one is audited before the
   *  body leaves, and an audit failure refuses the read. */
  async function auditRead(
    claims: any,
    tenantId: string | null,
    resourceId: string,
    eventType: string,
    details: Record<string, unknown>,
  ) {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId,
      userId: uuid(claims.sub) ? claims.sub : null,
      eventType,
      resourceType: "impersonation",
      resourceId,
      details: { callerRole: claims.role ?? null, ...details },
    });
  }

  // P6 (D05): reviewer-scoped consent evidence for ONE support session —
  // support-consent-state/v1. The consent is JOINED on the session's
  // consent_id and returned only when its subject matches the session's
  // subject (a mismatched join is withheld, logged, never shown as valid);
  // revocations come from the authoritative support.consent.revoked audit
  // events. Nothing here issues or infers a consent.
  // C6 additions (all additive): a typed `code` on every error; a malformed
  // id is the same typed 404 as an unknown one (it used to surface as a
  // 503); `revocations[].actorRole` is the revoker's role (it was always
  // null); `readAt`; and the read is audited before the body leaves.
  app.get<{ Params: { sessionId: string } }>(
    "/api/impersonation/sessions/:sessionId/consent",
    async (request, reply) => {
      const claims = await reviewer(request, reply);
      if (!claims) return;
      const { sessionId } = request.params;
      if (!uuid(sessionId)) {
        return reply.code(404).send({ error: "session_not_found", code: "session_not_found" });
      }
      let body: Record<string, unknown>;
      let tenantId: string | null;
      try {
        const session = resultRows(
          await db.execute(
            sql`SELECT id,subject_id,tenant_id,consent_id FROM impersonation_sessions WHERE id=${sessionId}::uuid`,
          ),
        )[0];
        if (!session) return reply.code(404).send({ error: "session_not_found", code: "session_not_found" });
        tenantId = session.tenant_id ?? null;

        let consent: Record<string, unknown> | null = null;
        let revocations: Array<Record<string, unknown>> = [];
        if (session.consent_id) {
          const row = resultRows(
            await db.execute(
              sql`SELECT id,parent_id,child_id,version,granted_at,expires_at,revoked_at FROM consent_records WHERE id=${session.consent_id}::uuid AND consent_type='SUPPORT_IMPERSONATION'`,
            ),
          )[0];
          if (row && row.child_id === session.subject_id) {
            consent = {
              id: row.id,
              subjectUserId: row.child_id,
              tenantId: session.tenant_id,
              policyVersion: row.version,
              scope: "read_only",
              grantedAt: row.granted_at ? new Date(row.granted_at).toISOString() : null,
              expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
              revokedAt: row.revoked_at ? new Date(row.revoked_at).toISOString() : null,
            };
          } else if (row) {
            request.log?.warn?.(
              { event: "support.consent_subject_mismatch", sessionId, consentId: session.consent_id },
              "session consent_id names a consent for a DIFFERENT subject — withheld from the evidence read",
            );
          }
          const events = resultRows(
            await db.execute(
              sql`SELECT e.user_id,e.details,e.created_at,u.role AS actor_role FROM audit_events e LEFT JOIN users u ON u.id=e.user_id WHERE e.event_type='support.consent.revoked' AND e.resource_id=${String(session.consent_id)} ORDER BY e.seq DESC LIMIT 20`,
            ),
          );
          revocations = events.map((e: any) => ({
            event: "support.consent.revoked",
            actorId: e.user_id ?? null,
            actorRole: typeof e.actor_role === "string" ? e.actor_role : null,
            reason: typeof e.details?.reason === "string" ? e.details.reason : null,
            at: e.created_at ? new Date(e.created_at).toISOString() : null,
          }));
        }
        const readAt = new Date().toISOString();
        body = {
          contract: "support-consent-state/v1",
          sessionId: session.id,
          consent,
          revocations,
          asOf: readAt,
          readAt,
        };
      } catch {
        return unavailable(reply);
      }
      try {
        await auditRead(claims, tenantId, sessionId, "support.consent_state.read", {
          consentId: (body.consent as { id?: string } | null)?.id ?? null,
        });
      } catch {
        return unavailable(reply, "audit_unavailable");
      }
      return body;
    },
  );

  // C6 (support-view state): operator-scoped revocation history across
  // every support consent — support-consent-revocations/v1. One item per
  // authoritative support.consent.revoked audit event, joined to the
  // consent it names and to the support sessions that consent backed.
  // Keyset on the audit chain's monotonic seq, pinned to the snapshot the
  // first page saw, so `total` and the page set stay stable while paging.
  // Optional filters: tenantId, subjectUserId (both uuids).
  app.get<{
    Querystring: { cursor?: string; limit?: string; tenantId?: string; subjectUserId?: string };
  }>("/api/impersonation/consent-revocations", async (request, reply) => {
    const claims = await reviewer(request, reply);
    if (!claims) return;
    const q = request.query ?? {};
    let limit = 50;
    if (q.limit !== undefined) {
      const n = Number(q.limit);
      if (!Number.isInteger(n) || n < 1 || n > 100) {
        return reply.code(422).send({ error: "invalid_limit", code: "invalid_limit" });
      }
      limit = n;
    }
    if (q.tenantId !== undefined && !uuid(q.tenantId)) {
      return reply.code(422).send({ error: "invalid_tenant_id", code: "invalid_tenant_id" });
    }
    if (q.subjectUserId !== undefined && !uuid(q.subjectUserId)) {
      return reply.code(422).send({ error: "invalid_subject_user_id", code: "invalid_subject_user_id" });
    }
    let after: number | null = null;
    let snapshotSeq: number | null = null;
    if (q.cursor !== undefined) {
      const decoded = decodeSeqCursor(q.cursor);
      if (!decoded) return reply.code(422).send({ error: "invalid_cursor", code: "invalid_cursor" });
      after = decoded.after;
      snapshotSeq = decoded.snapshot;
    }
    let body: Record<string, unknown>;
    try {
      if (snapshotSeq === null) {
        const [head] = resultRows(
          await db.execute(sql`SELECT coalesce(max(seq),0)::bigint AS s FROM audit_events`),
        );
        snapshotSeq = Number(head.s);
      }
      const filters = sql`e.event_type='support.consent.revoked' AND e.seq <= ${snapshotSeq}${
        q.tenantId ? sql` AND s.tenant_id=${q.tenantId}::uuid` : sql``
      }${q.subjectUserId ? sql` AND c.child_id=${q.subjectUserId}::uuid` : sql``}`;
      // consent_records.id is uuid; audit_events.resource_id is varchar.
      const from = sql`audit_events e JOIN consent_records c ON c.id::text=e.resource_id AND c.consent_type='SUPPORT_IMPERSONATION' LEFT JOIN users s ON s.id=c.child_id LEFT JOIN users r ON r.id=e.user_id`;
      const page = resultRows(
        await db.execute(
          sql`SELECT e.seq,e.user_id,e.details,e.created_at,r.role AS actor_role,c.id AS consent_id,c.child_id,c.version,c.granted_at,c.expires_at,c.revoked_at,s.tenant_id FROM ${from} WHERE ${filters}${
            after !== null ? sql` AND e.seq < ${after}` : sql``
          } ORDER BY e.seq DESC LIMIT ${limit + 1}`,
        ),
      );
      const [{ n }] = resultRows(
        await db.execute(sql`SELECT count(*)::int AS n FROM ${from} WHERE ${filters}`),
      );
      const rowsOnPage = page.slice(0, limit);
      const consentIds = [...new Set(rowsOnPage.map((r: any) => String(r.consent_id)))];
      const sessionsByConsent = new Map<string, Array<Record<string, unknown>>>();
      if (consentIds.length) {
        const sessions = resultRows(
          await db.execute(
            sql`SELECT id,consent_id,actor_id,started_at,ended_at FROM impersonation_sessions WHERE consent_id::text IN (${sql.join(
              consentIds.map((id) => sql`${id}`),
              sql`,`,
            )}) ORDER BY started_at DESC`,
          ),
        );
        for (const sRow of sessions) {
          const list = sessionsByConsent.get(String(sRow.consent_id)) ?? [];
          list.push({
            id: sRow.id,
            actorId: sRow.actor_id,
            startedAt: new Date(sRow.started_at).toISOString(),
            endedAt: sRow.ended_at ? new Date(sRow.ended_at).toISOString() : null,
          });
          sessionsByConsent.set(String(sRow.consent_id), list);
        }
      }
      const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);
      const items = rowsOnPage.map((r: any) => ({
        event: "support.consent.revoked",
        at: iso(r.created_at),
        actorId: r.user_id ?? null,
        actorRole: typeof r.actor_role === "string" ? r.actor_role : null,
        reason: typeof r.details?.reason === "string" ? r.details.reason : null,
        consent: {
          id: r.consent_id,
          subjectUserId: r.child_id,
          tenantId: r.tenant_id ?? null,
          policyVersion: r.version,
          grantedAt: iso(r.granted_at),
          expiresAt: iso(r.expires_at),
          revokedAt: iso(r.revoked_at),
        },
        sessions: sessionsByConsent.get(String(r.consent_id)) ?? [],
      }));
      const last = rowsOnPage[rowsOnPage.length - 1];
      body = {
        contract: "support-consent-revocations/v1",
        items,
        nextCursor:
          page.length > limit && last ? encodeSeqCursor(Number(last.seq), snapshotSeq) : null,
        total: Number(n),
        readAt: new Date().toISOString(),
      };
    } catch {
      return unavailable(reply);
    }
    try {
      await auditRead(
        claims,
        q.tenantId ?? null,
        q.tenantId ?? "all_tenants",
        "support.consent_revocations.read",
        {
          tenantFilter: q.tenantId ?? null,
          subjectFilter: q.subjectUserId ?? null,
          returned: (body.items as unknown[]).length,
        },
      );
    } catch {
      return unavailable(reply, "audit_unavailable");
    }
    return body;
  });

  app.get("/api/impersonation/consents", async (request, reply) => {
    const user = await actor(request, reply);
    if (!user) return;
    try {
      return {
        consents: resultRows(
          await db.execute(
            sql`SELECT id,child_id AS subject_user_id,granted_at,expires_at,revoked_at FROM consent_records WHERE parent_id=${user.id}::uuid AND consent_type='SUPPORT_IMPERSONATION' ORDER BY granted_at DESC LIMIT 100`,
          ),
        ),
      };
    } catch {
      return reply.code(503).send({ error: "support_consent_unavailable" });
    }
  });
  app.delete<{ Params: { id: string } }>(
    "/api/impersonation/consents/:id",
    async (request, reply) => {
      const user = await actor(request, reply);
      if (!user) return;
      if (!uuid(request.params.id))
        return reply.code(404).send({ error: "consent_not_found" });
      return db
        .transaction(async (tx: any) => {
          // Round 2 D1: the revocation event is recorded only when this call
          // actually revokes. The row is locked first, so two concurrent
          // revokes serialize and exactly one of them sees revoked_at NULL.
          // A repeated revoke stays an idempotent success with no new event.
          const row = resultRows(
            await tx.execute(
              sql`SELECT child_id, revoked_at FROM consent_records WHERE id=${request.params.id}::uuid AND parent_id=${user.id}::uuid AND consent_type='SUPPORT_IMPERSONATION' FOR UPDATE`,
            ),
          )[0];
          if (!row) return reply.code(404).send({ error: "consent_not_found" });
          const alreadyRevoked = row.revoked_at != null;
          let revokedAt: unknown = row.revoked_at;
          if (!alreadyRevoked) {
            revokedAt = resultRows(
              await tx.execute(
                sql`UPDATE consent_records SET revoked_at=now() WHERE id=${request.params.id}::uuid RETURNING revoked_at`,
              ),
            )[0]?.revoked_at;
          }
          // Ending sessions is idempotent (COALESCE) and runs either way.
          await tx.execute(
            sql`UPDATE impersonation_sessions SET ended_at=COALESCE(ended_at,now()) WHERE consent_id=${request.params.id}::uuid`,
          );
          if (!alreadyRevoked) {
            await appendAudit(tx, "audit_events", auditEvents, {
              userId: user.id,
              eventType: "support.consent.revoked",
              resourceType: "consent_record",
              resourceId: request.params.id,
              details: { subjectId: row.child_id },
            });
          }
          return {
            revoked: true,
            id: request.params.id,
            // Additive: whether an earlier call had already revoked it, and when.
            alreadyRevoked,
            revokedAt: revokedAt == null ? null : new Date(revokedAt as string).toISOString(),
          };
        })
        .catch(() =>
          reply.code(503).send({ error: "support_consent_unavailable" }),
        );
    },
  );
  app.post<{ Body: { method: string; path: string; service: string } }>(
    "/internal/impersonation/verify",
    async (request, reply) => {
      const expected =
        process.env.INTERNAL_SERVICE_KEY ||
        process.env.INTERNAL_SERVICE_TOKEN ||
        "";
      if (!expected)
        return reply.code(503).send({ error: "support_verifier_unconfigured" });
      if (!sameSecret(request.headers["x-internal-key"], expected))
        return reply.code(401).send({ error: "unauthorized" });
      if (!request.body || !supportReadRequestAllowed(request.body))
        return reply.code(403).send({ error: "support_read_only" });
      try {
        const token = request.headers.authorization?.replace(/^Bearer /, "");
        if (!token) throw new SupportAccessError(401, "invalid_support_bearer");
        const claims = await verifyJWT<any>(token, { tokenUse: "exchange" });
        if (
          claims.imp !== true ||
          !uuid(claims.imp_sid) ||
          !uuid(claims.act) ||
          !uuid(claims.sub) ||
          typeof claims.imp_exp !== "number" ||
          claims.imp_exp <= Date.now() / 1000
        )
          throw new SupportAccessError(401, "invalid_support_bearer");
        return await verifyDurableSupportSession(
          db,
          claims,
          request.body.method,
          request.body.service,
        );
      } catch (error) {
        if (error instanceof SupportAccessError)
          return reply.code(error.statusCode).send({ error: error.code });
        request.log.error(
          { event: "support_verifier_failed" },
          "Support verification failed",
        );
        return reply.code(503).send({ error: "support_verifier_unavailable" });
      }
    },
  );
}
