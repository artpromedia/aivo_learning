/**
 * Redesign B1 — GET /api/admin-svc/platform/learning-evidence
 *
 * The Learner Evidence Dashboard model (EvidenceDashboardVM, unchanged from
 * apps/web's GET /api/evidence) read at PLATFORM scope, so platform-admin can
 * own the board instead of the district console.
 *
 * Auth: registered inside the platform namespace (requirePlatformActor —
 * customer roles never reach the handler) and gated on `audit:read`, the
 * same permission the web route uses. The owner route policy answers ahead of
 * the handler: a customer role gets `platform.forbidden`; a platform role
 * without `audit:read` gets `permission_required` with `required_permission`.
 *
 * Query: days (1–400, default 42), optional tenantId (omit = all tenants),
 * optional cohort filters ageBand|profile|inputMethod|locale|deviceClass|
 * context.
 *
 * Every read is audit-logged (operator id, tenant filter, window, cohort
 * filter) BEFORE the body is returned; an audit write that fails refuses the
 * read with 503 — an unaudited cross-tenant read is not served.
 *
 * Fail closed: an unconfigured or unreadable event store is
 * 503 {code:"temporarily_unavailable"}, never an empty board.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { Permission, hasEffectivePermission, isPlatformRole } from "@aivo/security";
import { matrixCoverageForSha } from "@aivo/accessibility-evidence";
import { logAuditEvent } from "./audit.js";
import {
  EVIDENCE_COHORT_KEYS,
  EVIDENCE_DEFAULT_DAYS,
  EVIDENCE_MAX_DAYS,
  buildEvidenceDashboardViewModel,
  buildEvidenceModelsFromProjection,
  projectRawLearnerEvents,
} from "../lib/learning-evidence.js";
import { readLearnerEvidenceRows } from "../lib/web-learner-evidence.js";
import { adminRouteLog } from "../lib/route-log.js";
import { requirePlatformPermissionPolicy } from "../lib/owner-route-policy.js";

const TENANT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const COHORT_VALUE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

interface OperatorClaims {
  sub: string;
  role: string;
  email?: string;
  permissions?: readonly string[];
  impersonatedBy?: string;
}

function forbidden(reply: FastifyReply): void {
  reply.code(403).send({ error: "forbidden", code: "platform.forbidden" });
}

export function registerPlatformLearningEvidenceRoutes(app: FastifyInstance, db: unknown): void {
  app.get(
    "/api/admin-svc/platform/learning-evidence",
    { preHandler: requirePlatformPermissionPolicy }, async (req: FastifyRequest, reply: FastifyReply) => {
      // The namespace guard verified the JWT and stashed the payload.
      const user = (req as FastifyRequest & { user?: OperatorClaims }).user;
      if (!user?.sub || !isPlatformRole(user.role)) return forbidden(reply);
      const explicit = Array.isArray(user.permissions) ? user.permissions : null;
      if (!hasEffectivePermission(user.role, explicit, Permission.AuditRead)) return forbidden(reply);

      const q = (req.query ?? {}) as Record<string, string | undefined>;

      let days = EVIDENCE_DEFAULT_DAYS;
      if (q.days !== undefined && q.days !== "") {
        const n = Number(q.days);
        if (!Number.isInteger(n) || n < 1 || n > EVIDENCE_MAX_DAYS) {
          return reply.code(422).send({ error: "validation", code: "invalid_days", min: 1, max: EVIDENCE_MAX_DAYS });
        }
        days = n;
      }

      let tenantId: string | null = null;
      if (q.tenantId !== undefined && q.tenantId !== "") {
        if (!TENANT_ID_RE.test(q.tenantId)) {
          return reply.code(422).send({ error: "validation", code: "invalid_tenant_id" });
        }
        tenantId = q.tenantId;
      }

      const cohortFilter: Record<string, string> = {};
      for (const k of EVIDENCE_COHORT_KEYS) {
        const v = q[k];
        if (v === undefined || v === "") continue;
        if (!COHORT_VALUE_RE.test(v)) {
          return reply.code(422).send({ error: "validation", code: "invalid_cohort_filter", field: k });
        }
        cohortFilter[k] = v;
      }
      const filter = Object.keys(cohortFilter).length > 0 ? cohortFilter : null;

      const now = new Date();
      const nowIso = now.toISOString();
      const since = new Date(now.getTime() - days * 86_400_000);

      const read = await readLearnerEvidenceRows({ tenantId, since });
      if (!read.ok) {
        if (read.reason === "window_too_large") {
          return reply.code(422).send({
            error: "validation",
            code: "evidence_window_too_large",
            message: "Narrow the window (days) or filter to one tenant.",
          });
        }
        return reply.code(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          retryable: true,
        });
      }

      // Audit BEFORE disclosure; a failed audit refuses the read.
      try {
        await logAuditEvent(db, {
          action: "PLATFORM_LEARNING_EVIDENCE_READ",
          actorId: user.impersonatedBy ?? user.sub,
          actorEmail: user.email ?? "",
          actorRole: user.role,
          onBehalfOfId: user.impersonatedBy ? user.sub : null,
          resourceType: "learning_evidence",
          resourceId: tenantId ?? "all_tenants",
          details: {
            tenantFilter: tenantId,
            days,
            cohortFilter: filter,
            eventsRead: read.rows.length,
          },
          ipAddress: req.ip,
          userAgent: (req.headers["user-agent"] as string | undefined) ?? undefined,
        });
      } catch (err) {
        adminRouteLog.logger.error({ err: (err as Error)?.message }, "learning-evidence read audit failed");
        return reply.code(503).send({
          error: "temporarily_unavailable",
          code: "temporarily_unavailable",
          reason: "audit_unavailable",
          retryable: true,
        });
      }

      const projection = projectRawLearnerEvents(read.rows, filter ?? undefined);
      const models = buildEvidenceModelsFromProjection(projection, days);

      const gitSha = process.env.GIT_SHA || null;
      const buildNumber = process.env.BUILD_NUMBER || null;
      // Coverage for the EXACT running SHA; with no GIT_SHA it is empty by
      // construction — never a match.
      const coverage = matrixCoverageForSha(gitSha ?? "unknown", nowIso);

      reply.header("cache-control", "no-store");
      return buildEvidenceDashboardViewModel({
        models,
        accessibility: {
          sha: gitSha ?? "unknown",
          total: coverage.total,
          satisfied: coverage.satisfied,
          complete: coverage.complete,
          unsatisfied: coverage.unsatisfied,
        },
        release: { gitSha, buildNumber },
        cohortFilter: filter,
        generatedAtIso: nowIso,
      });
    },
  );
}
