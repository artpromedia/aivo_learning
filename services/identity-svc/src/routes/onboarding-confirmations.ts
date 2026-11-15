/**
 * Welcome confirmations (docs/onboarding/dob-grade-design.md §1, migration
 * 0382): the parent's acceptance of the terms and the guardian attestation,
 * each its OWN versioned record — never merged into one consent.
 *
 *   POST /api/users/me/onboarding-confirmations
 *     body { kind: "terms" | "guardian_attestation", documentVersion }
 *     201 { confirmation, created: true }   first acceptance (audited)
 *     200 { confirmation, created: false }  already recorded (idempotent on
 *                                           user + kind + documentVersion)
 *     400 { code: INVALID_CONFIRMATION_KIND | INVALID_DOCUMENT_VERSION, error, retryable: false }
 *     403 { code: PARENT_ONLY, ... }
 *   GET  /api/users/me/onboarding-confirmations
 *     200 { confirmations: [confirmation…] } oldest first
 *
 *   confirmation = { id, kind, documentVersion, acceptedAt (ISO 8601) }
 *
 * The identity comes from the verified session only (no user id parameter).
 */
import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import {
  ONBOARDING_CONFIRMATION_KINDS,
  appendAudit,
  auditEvents,
  userOnboardingConfirmations,
  users,
} from "@aivo/db";
import { safeErrorForLog } from "../lib/learner-grade.js";
import { identityRouteLog } from "../lib/route-log.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOCUMENT_VERSION = /^[A-Za-z0-9][A-Za-z0-9._:+-]{0,63}$/;

function wire(row: any) {
  return {
    id: row.id,
    kind: row.kind,
    documentVersion: row.documentVersion,
    acceptedAt: row.acceptedAt instanceof Date ? row.acceptedAt.toISOString() : new Date(row.acceptedAt).toISOString(),
  };
}

function typed(reply: any, status: number, code: string, error: string, retryable = false) {
  return reply.status(status).send({ code, error, retryable });
}

export async function registerOnboardingConfirmationRoutes(
  app: FastifyInstance,
  deps: { authenticate: (req: any, reply: any) => Promise<unknown> },
) {
  const parentOnly = (req: any, reply: any): string | null => {
    const user = req.user;
    if (user?.role !== "PARENT" || !UUID_RE.test(String(user?.sub ?? "")) || user?.act || user?.imp_sid) {
      typed(reply, 403, "PARENT_ONLY", "Only a signed-in parent can record onboarding confirmations.");
      return null;
    }
    return String(user.sub);
  };

  app.post(
    "/api/users/me/onboarding-confirmations",
    {
      schema: {
        tags: ["Users"],
        security: [{ bearerAuth: [] }],
        body: {
          type: "object",
          properties: { kind: { type: "string" }, documentVersion: { type: "string" } },
        },
      },
      preHandler: deps.authenticate,
    },
    async (req: any, reply: any) => {
      const db = (app as any).db;
      const userId = parentOnly(req, reply);
      if (!userId) return reply;
      const body = (req.body ?? {}) as { kind?: unknown; documentVersion?: unknown };
      const kind = typeof body.kind === "string" ? body.kind : "";
      if (!(ONBOARDING_CONFIRMATION_KINDS as readonly string[]).includes(kind)) {
        return typed(reply, 400, "INVALID_CONFIRMATION_KIND", `kind must be one of ${ONBOARDING_CONFIRMATION_KINDS.join(", ")}.`);
      }
      const documentVersion = typeof body.documentVersion === "string" ? body.documentVersion.trim() : "";
      if (!DOCUMENT_VERSION.test(documentVersion)) {
        return typed(
          reply,
          400,
          "INVALID_DOCUMENT_VERSION",
          "documentVersion is required: up to 64 letters, digits, dots, dashes, underscores, colons or pluses.",
        );
      }
      try {
        const result = await db.transaction(async (tx: any) => {
          let tenantId: string | null = UUID_RE.test(String(req.user.tenantId ?? "")) ? String(req.user.tenantId) : null;
          if (!tenantId) {
            const [self] = await tx.select({ tenantId: users.tenantId }).from(users).where(eq(users.id, userId)).limit(1);
            tenantId = self?.tenantId ?? null;
          }
          const inserted = await tx
            .insert(userOnboardingConfirmations)
            .values({ userId, tenantId, kind, documentVersion })
            .onConflictDoNothing({
              target: [
                userOnboardingConfirmations.userId,
                userOnboardingConfirmations.kind,
                userOnboardingConfirmations.documentVersion,
              ],
            })
            .returning();
          if (inserted.length > 0) {
            await appendAudit(tx, "audit_events", auditEvents, {
              tenantId,
              userId,
              eventType: "ONBOARDING_CONFIRMATION_RECORDED",
              resourceType: "user_onboarding_confirmation",
              resourceId: inserted[0].id,
              details: { kind, documentVersion },
              ipAddress: (req.headers["x-forwarded-for"]?.toString().split(",")[0]?.trim() || req.ip) ?? null,
              userAgent: (req.headers["user-agent"] as string) || null,
            });
            return { row: inserted[0], created: true };
          }
          const [existing] = await tx
            .select()
            .from(userOnboardingConfirmations)
            .where(
              and(
                eq(userOnboardingConfirmations.userId, userId),
                eq(userOnboardingConfirmations.kind, kind),
                eq(userOnboardingConfirmations.documentVersion, documentVersion),
              ),
            )
            .limit(1);
          return { row: existing, created: false };
        });
        return reply.status(result.created ? 201 : 200).send({ confirmation: wire(result.row), created: result.created });
      } catch (err) {
        identityRouteLog.logger.error({ err: safeErrorForLog(err) }, "onboarding confirmation write failed");
        return typed(reply, 503, "TEMPORARILY_UNAVAILABLE", "We could not record this yet. Please try again.", true);
      }
    },
  );

  app.get(
    "/api/users/me/onboarding-confirmations",
    { schema: { tags: ["Users"], security: [{ bearerAuth: [] }] }, preHandler: deps.authenticate },
    async (req: any, reply: any) => {
      const db = (app as any).db;
      const userId = parentOnly(req, reply);
      if (!userId) return reply;
      reply.header("cache-control", "private, no-store");
      try {
        const rows = await db
          .select()
          .from(userOnboardingConfirmations)
          .where(eq(userOnboardingConfirmations.userId, userId))
          .orderBy(asc(userOnboardingConfirmations.acceptedAt), asc(userOnboardingConfirmations.kind));
        return { confirmations: rows.map(wire) };
      } catch (err) {
        identityRouteLog.logger.error({ err: safeErrorForLog(err) }, "onboarding confirmation read failed");
        return typed(reply, 503, "TEMPORARILY_UNAVAILABLE", "We could not load this yet. Please try again.", true);
      }
    },
  );
}
