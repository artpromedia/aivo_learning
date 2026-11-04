/**
 * Adaptive-onboarding projection API (AdaptiveOnboardingProjectionV1).
 *
 *   GET /api/assessments/onboarding/:learnerId/projection
 *
 * The ONE server-derived onboarding resume/next-action projection web and
 * mobile consume. Evaluated fresh on every read; the response carries NO
 * client cursor and accepts none — a `?cursor=` query param is ignored, and
 * nothing here may override the embedded readiness gates.
 *
 * Authorization (same ladder as baseline-requirements.ts):
 *   • Full read: parent-owner (learners.parentId), an ACCEPTED/ACTIVE
 *     learner_parents co-parent seat (equal standing), PLATFORM_ADMIN,
 *     internal SERVICE token, DISTRICT_ADMIN / SPED_LEAD / SCHOOL_ADMIN
 *     in-tenant.
 *   • Contributors (teacher/therapist/caregiver with an ACCEPTED link) get a
 *     NARROWED projection: only their own contributor entry — never other
 *     members' identities, blockers, or per-requirement next-action detail.
 *   • LEARNER tokens are always refused (403): onboarding is adult-facing.
 */
import { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import { verifyJWT, matchesLegacyInternalSecret } from "@aivo/security";
import {
  learners,
  learnerParents,
  learnerTeachers,
  learnerCaregivers,
  learnerTherapists,
} from "@aivo/db";
import {
  loadOnboardingProjection,
  type AdaptiveOnboardingProjectionV1,
} from "../services/onboarding-projection.js";
import type {
  BaselineReadinessProjection,
  ReadinessRequirementEntry,
} from "../services/baseline-readiness.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

interface AuthClaims {
  sub: string;
  role: string;
  tenantId: string | null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

async function authenticate(req: any, reply: any) {
  const internalToken = process.env.INTERNAL_SERVICE_TOKEN;
  const presented = req.headers["x-service-token"];
  if (matchesLegacyInternalSecret(presented, internalToken)) {
    req.user = {
      sub: `service:${req.headers["x-internal-service"] || "unknown"}`,
      role: "SERVICE",
      tenantId: "*",
    };
    return;
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function loadLearner(db: any, learnerId: string) {
  if (!isUuid(learnerId)) return null;
  const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  return learner ?? null;
}

type ReadAccess = "full" | "contributor" | null;

/** Read-access level (fail closed) — the exact baseline-requirements ladder. */
async function readAccessFor(db: any, user: AuthClaims, learner: any): Promise<ReadAccess> {
  const role = String(user.role ?? "").toUpperCase();
  if (role === "SERVICE" || role === "PLATFORM_ADMIN") return "full";
  if (role === "LEARNER") return null;
  if (role === "PARENT" && learner.parentId && learner.parentId === user.sub) return "full";
  // Equal-standing rule (spec §19 role matrix): an ACCEPTED/ACTIVE
  // learner_parents seat (invited co-parent / guardian) reads exactly what
  // the primary parent reads. Keyed on the seat row, not the JWT role,
  // because an invited guardian's role depends on how they registered.
  if (isUuid(user.sub)) {
    const seats = await db
      .select({ id: learnerParents.id })
      .from(learnerParents)
      .where(
        and(
          eq(learnerParents.learnerId, learner.id),
          eq(learnerParents.userId, user.sub),
          inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]),
        ),
      )
      .limit(1);
    if (seats.length > 0) return "full";
  }
  if (role === "PARENT") return null;
  const sameTenant =
    learner.tenantId && user.tenantId && String(user.tenantId) === String(learner.tenantId);
  if (!sameTenant) return null;
  if (role === "DISTRICT_ADMIN" || role === "SPED_LEAD" || role === "SCHOOL_ADMIN") return "full";
  const contributorTables: Record<string, { table: any; userCol: any }> = {
    TEACHER: { table: learnerTeachers, userCol: learnerTeachers.teacherUserId },
    THERAPIST: { table: learnerTherapists, userCol: learnerTherapists.therapistUserId },
    CAREGIVER: { table: learnerCaregivers, userCol: learnerCaregivers.caregiverUserId },
  };
  const contributor = contributorTables[role];
  if (contributor && isUuid(user.sub)) {
    const rows = await db
      .select({ id: contributor.table.id })
      .from(contributor.table)
      .where(
        and(
          eq(contributor.table.learnerId, learner.id),
          eq(contributor.userCol, user.sub),
          eq(contributor.table.status, "ACCEPTED"),
        ),
      )
      .limit(1);
    return rows.length > 0 ? "contributor" : null;
  }
  return null;
}

/** Contributor readiness view: strip every entry that isn't the caller's own
 *  (mirrors baseline-requirements filterForContributor). */
function filterReadinessForContributor(
  readiness: BaselineReadinessProjection,
  sub: string,
): BaselineReadinessProjection {
  const own = (e: ReadinessRequirementEntry) => e.member?.id === sub;
  const required = readiness.required.filter(own);
  const optional = readiness.optional.filter(own);
  const ownIds = new Set(
    [...required, ...optional].map((e) => e.requirementId).filter((id): id is string => !!id),
  );
  return {
    ...readiness,
    required,
    optional,
    blockers: readiness.blockers.filter((b) => b.requirementId && ownIds.has(b.requirementId)),
    nextActions: readiness.nextActions.filter(
      (a) => a.requirementId && ownIds.has(a.requirementId),
    ),
  };
}

/**
 * Narrowed projection for contributor readers: only their own contributor
 * entry and their own blocker codes; per-stage blocker detail and cross-
 * member input lists are stripped. Stage statuses and the coarse flow
 * position stay (contributors already read canStart/canFinalize on the
 * readiness endpoint) — member identities and per-member progress do not.
 */
function filterProjectionForContributor(
  projection: AdaptiveOnboardingProjectionV1,
  sub: string,
): AdaptiveOnboardingProjectionV1 {
  const readiness = filterReadinessForContributor(projection.readiness, sub);
  const ownCodes = new Set(readiness.blockers.map((b) => b.code));
  return {
    ...projection,
    readiness,
    contributors: projection.contributors.filter((c) => c.member?.id === sub),
    requiredInputs: readiness.required,
    optionalInputs: readiness.optional,
    blockers: readiness.blockers.map((b) => b.code),
    primaryParentAssessment: {
      // The primary parent's progress is not the contributor's to read.
      status: projection.primaryParentAssessment.status === "completed" ? "completed" : "pending",
      completedAt: null,
      assessmentId: null,
    },
    stages: projection.stages.map((s) => ({
      ...s,
      blockers: s.blockers.filter((code) => ownCodes.has(code)),
    })),
  };
}

export async function registerOnboardingProjectionRoutes(app: FastifyInstance) {
  const db = () => (app as any).db;

  app.get(
    "/api/assessments/onboarding/:learnerId/projection",
    {
      schema: {
        tags: ["Onboarding Projection"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const user = (req as any).user as AuthClaims;
      const { learnerId } = req.params as { learnerId: string };
      const learner = await loadLearner(db(), learnerId);
      if (!learner) return reply.status(404).send({ error: "Learner not found" });
      const access = await readAccessFor(db(), user, learner);
      if (!access) return reply.status(403).send({ error: "Access denied" });

      // On-demand view, evaluated fresh. No querystring is read on purpose:
      // the projection is cursorless and a `?cursor=` param must not change
      // the response.
      const projection = await loadOnboardingProjection(db(), { learner });
      return reply.send(
        access === "contributor"
          ? filterProjectionForContributor(projection, user.sub)
          : projection,
      );
    },
  );
}
