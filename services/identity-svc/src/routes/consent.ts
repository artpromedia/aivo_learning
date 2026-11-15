import { FastifyInstance } from "fastify";
import crypto from "crypto";
import { consentRecords, learners, auditEvents, appendAudit } from "@aivo/db";
import { verifyJWT } from "@aivo/security";
import { eq, and, isNull } from "drizzle-orm";
import { errorCode, identityRouteLog } from "../lib/route-log.js";

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function clientIp(req: any): string | null {
  return req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip || null;
}

function ipHash(ip: string | null): string | null {
  if (!ip) return null;
  return crypto.createHash("sha256").update(ip).digest("hex");
}

export async function registerConsentRoutes(app: FastifyInstance) {
  app.get(
    "/api/consent",
    {
      schema: { tags: ["Consent"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req) => {
      const db = (app as any).db;
      const user = (req as any).user;
      return db
        .select()
        .from(consentRecords)
        .where(and(eq(consentRecords.parentId, user.sub), isNull(consentRecords.revokedAt)));
    },
  );

  app.post(
    "/api/consent",
    {
      schema: {
        tags: ["Consent"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          required: ["childId", "consentType", "version"],
          properties: {
            childId: { type: "string" },
            consentType: { type: "string" },
            version: { type: "string" },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const body = req.body as any;

      if (user.role !== "PARENT")
        throw { statusCode: 403, message: "Only parents can grant consent" };

      // `childId` names the child by its learners.id (ownership is proven on
      // learners.parent_id). consent_records.child_id references users.id —
      // the learner's own account — which is what every reader joins on
      // (family-svc consent, admin-svc school overview / actions,
      // data-governance reconciliation). X33: this route used to store the
      // learners.id itself, which the users.id foreign key refused, so every
      // grant for a real learner failed with a 500 and no row was written.
      const [child] = await db
        .select({ id: learners.id, userId: learners.userId })
        .from(learners)
        .where(and(eq(learners.id, body.childId), eq(learners.parentId, user.sub)))
        .limit(1);

      // learners.user_id is NOT NULL; the guard keeps a row that somehow has
      // none from being recorded as an account-level (child_id NULL) consent.
      if (!child || !child.userId) throw { statusCode: 403, message: "Child does not belong to this parent" };

      const ip = clientIp(req);
      // The record and its audit row commit together.
      const record = await db.transaction(async (tx: any) => {
        const [inserted] = await tx
          .insert(consentRecords)
          .values({
            parentId: user.sub,
            childId: child.userId,
            consentType: body.consentType,
            version: body.version,
          })
          .returning();
        await appendAudit(tx, "audit_events", auditEvents, {
          tenantId: user.tenantId || null,
          userId: user.sub,
          eventType: "CONSENT_GRANTED",
          resourceType: "consent_record",
          resourceId: inserted.id,
          details: {
            consentType: body.consentType,
            childId: child.userId,
            learnerId: child.id,
            version: body.version,
            ipHash: ipHash(ip),
          },
          ipAddress: ip,
          userAgent: (req.headers["user-agent"] as string) || null,
        });
        return inserted;
      });

      return record;
    },
  );

  app.delete(
    "/api/consent/:id",
    {
      schema: { tags: ["Consent"], security: [{ bearerAuth: [] }] },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { id } = req.params as any;

      if (user.role !== "PARENT") {
        return reply.status(403).send({ error: "Only parents can revoke consent" });
      }
      // A non-UUID id names no record; answer as for an unknown one instead
      // of letting Postgres refuse the cast.
      if (typeof id !== "string" || !UUID_RE.test(id)) {
        return reply.status(404).send({ error: "Consent record not found" });
      }

      const ip = clientIp(req);
      // The revocation and its CONSENT_REVOKED audit row commit together, as
      // the grant above does (and as 87f2e0a40 made the SCIM group and roster
      // writes do). The audit row used to be appended after the update had
      // committed, so a failed append left a revoked consent with no audit
      // row. Now a failed append rolls the revocation back and the request
      // fails; the caller sees no query text.
      //
      // A repeat revoke is a no-op that answers as the first did (P1 review):
      // the first revocation time is evidence, so it is never overwritten,
      // and the record keeps exactly one CONSENT_REVOKED row. The update only
      // matches an unrevoked record, so two concurrent revokes cannot both
      // write.
      const NOT_FOUND = Symbol("consent-not-found");
      let record: any;
      try {
        record = await db.transaction(async (tx: any) => {
          const [updated] = await tx
            .update(consentRecords)
            .set({ revokedAt: new Date() })
            .where(
              and(eq(consentRecords.id, id), eq(consentRecords.parentId, user.sub), isNull(consentRecords.revokedAt)),
            )
            .returning();
          if (!updated) {
            const [existing] = await tx
              .select()
              .from(consentRecords)
              .where(and(eq(consentRecords.id, id), eq(consentRecords.parentId, user.sub)))
              .limit(1);
            return existing ?? NOT_FOUND;
          }
          await appendAudit(tx, "audit_events", auditEvents, {
            tenantId: user.tenantId || null,
            userId: user.sub,
            eventType: "CONSENT_REVOKED",
            resourceType: "consent_record",
            resourceId: updated.id,
            details: {
              consentType: updated.consentType,
              childId: updated.childId,
              version: updated.version,
              ipHash: ipHash(ip),
            },
            ipAddress: ip,
            userAgent: (req.headers["user-agent"] as string) || null,
          });
          return updated;
        });
      } catch (err) {
        identityRouteLog.logger.error(
          { err: errorCode(err), consentId: id, userId: user.sub },
          "consent revocation rolled back: the revocation or its audit row could not be written",
        );
        return reply.status(500).send({ error: "Consent was not revoked. Try again." });
      }

      if (record === NOT_FOUND) {
        return reply.status(404).send({ error: "Consent record not found" });
      }

      return record;
    },
  );
}
