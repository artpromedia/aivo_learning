import { timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { appendAudit, auditEvents } from "@aivo/db";
import { verifyJWT, supportReadRequestAllowed } from "@aivo/security";
import {
  assertSupportActorSession,
  SupportAccessError,
  verifyDurableSupportSession,
} from "../lib/durable-impersonation.js";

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
export function registerSupportConsentRoutes(app: FastifyInstance, db: any) {
  async function actor(request: any, reply: any) {
    const token = request.headers.authorization?.replace(/^Bearer /, "");
    if (!token) {
      reply.code(401).send({ error: "authentication_required" });
      return null;
    }
    try {
      const claims = await verifyJWT(token);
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
    return db
      .transaction(async (tx: any) => {
        const target = resultRows(
          await tx.execute(
            sql`SELECT u.id,u.role,u.tenant_id,l.parent_id,l.date_of_birth FROM users u LEFT JOIN learners l ON l.user_id=u.id WHERE ${body.subjectUserId ? sql`u.id=${body.subjectUserId}::uuid` : sql`l.id=${body.learnerId}::uuid`} AND u.deactivated_at IS NULL FOR SHARE OF u`,
          ),
        )[0];
        if (!target)
          return reply.code(404).send({ error: "subject_not_found" });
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
          return reply
            .code(403)
            .send({ error: "subject_or_current_guardian_required" });
        const expires = new Date(Date.now() + body.expiresInSeconds! * 1000);
        const row = resultRows(
          await tx.execute(
            sql`INSERT INTO consent_records(parent_id,child_id,consent_type,version,expires_at) VALUES(${user.id}::uuid,${target.id}::uuid,'SUPPORT_IMPERSONATION','support-read/v1',${expires.toISOString()}::timestamptz) RETURNING id,expires_at`,
          ),
        )[0];
        await appendAudit(tx, "audit_events", auditEvents, {
          tenantId: target.tenant_id,
          userId: user.id,
          eventType: "support.consent.granted",
          resourceType: "consent_record",
          resourceId: row.id,
          details: {
            subjectId: target.id,
            policyVersion: "support-read/v1",
            expiresAt: expires.toISOString(),
          },
        });
        return reply.code(201).send({
          id: row.id,
          subjectUserId: target.id,
          expiresAt: new Date(row.expires_at).toISOString(),
          scope: "read_only",
        });
      })
      .catch(() =>
        reply.code(503).send({ error: "support_consent_unavailable" }),
      );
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
          const row = resultRows(
            await tx.execute(
              sql`UPDATE consent_records SET revoked_at=COALESCE(revoked_at,now()) WHERE id=${request.params.id}::uuid AND parent_id=${user.id}::uuid AND consent_type='SUPPORT_IMPERSONATION' RETURNING child_id`,
            ),
          )[0];
          if (!row) return reply.code(404).send({ error: "consent_not_found" });
          await tx.execute(
            sql`UPDATE impersonation_sessions SET ended_at=COALESCE(ended_at,now()) WHERE consent_id=${request.params.id}::uuid`,
          );
          await appendAudit(tx, "audit_events", auditEvents, {
            userId: user.id,
            eventType: "support.consent.revoked",
            resourceType: "consent_record",
            resourceId: request.params.id,
            details: { subjectId: row.child_id },
          });
          return { revoked: true, id: request.params.id };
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
