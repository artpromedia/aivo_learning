/**
 * Adaptive-onboarding projection API (AdaptiveOnboardingProjectionV1).
 *
 *   GET /api/assessments/onboarding/:learnerId/projection
 *   GET /api/assessments/onboarding/:learnerId/next-action
 *
 * The ONE server-derived onboarding resume/next-action projection web and
 * mobile consume. Evaluated fresh on every read; the response carries NO
 * client cursor and accepts none — a `?cursor=` query param is ignored, and
 * nothing here may override the embedded readiness gates.
 *
 * Authorization (the one shared rule, lib/readiness-read-access.ts — the
 * caller's CURRENT relationship to this learner, never tenant membership
 * alone):
 *   • Full read: the primary parent, a LIVE guardian seat (equal standing),
 *     PLATFORM_ADMIN, the internal SERVICE token, and school-scoped staff
 *     (SCHOOL_ADMIN / SPED_LEAD with an active assignment to the learner's
 *     campus; DISTRICT_ADMIN for a campus of their district).
 *   • Contributors (teacher / therapist / caregiver with a LIVE relationship
 *     — a revoked canonical grant tombstones a stale legacy link) get a
 *     NARROWED projection: only their own contributor entry — never other
 *     members' identities, blockers, or per-requirement next-action detail —
 *     and the run reduced to a neutral state (no session, pool or revision).
 *   • LEARNER tokens are always refused (403): onboarding is adult-facing.
 *     The learner's own neutral waiting view is
 *     GET /api/baseline/:learnerId/waiting.
 */
import { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { verifyJWT } from "@aivo/security";
import { learners } from "@aivo/db";
import { readinessReadAccessFor, type ReadinessReadAccess } from "../lib/readiness-read-access.js";
import {
  loadOnboardingProjection,
  loadOnboardingProjectionWithEvidence,
  type AdaptiveOnboardingProjectionV1,
} from "../services/onboarding-projection.js";
import { evaluateAdultNextAction, type AdultAudience } from "../services/onboarding-next-action.js";
import type {
  BaselineReadinessProjection,
  ReadinessRequirementEntry,
} from "../services/baseline-readiness.js";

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
  if (internalToken && typeof presented === "string" && presented === internalToken) {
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
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

async function loadLearner(db: any, learnerId: string) {
  if (!isUuid(learnerId)) return null;
  const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  return learner ?? null;
}

type ReadAccess = ReadinessReadAccess;

/**
 * Read-access level (fail closed) — the ONE shared rule in
 * lib/readiness-read-access.ts: the caller's CURRENT relationship to this
 * learner (a live guardian seat, school scope to the learner's campus, a live
 * contributor relationship), never tenant membership alone.
 */
const readAccessFor = (db: any, user: AuthClaims, learner: any): Promise<ReadAccess> =>
  readinessReadAccessFor(db, user, learner);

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
  const run = projection.baselineRun;
  return {
    ...projection,
    readiness,
    // ROLE-MINIMIZED: a contributor gives adult evidence; the learner's run,
    // its pool and the profile it produces are not theirs to read. They keep
    // the coarse run state (so "waiting on the baseline" is honest) with no
    // session, policy pin, pool, revision, hold or finalize detail.
    activeBaselineSession: null,
    baselineSourceMode: null,
    baselinePersonalizationProvenance: null,
    currentProfileRevisionId: null,
    currentProfileVersion: null,
    baselineRun: {
      state: run.state,
      resolution: { action: run.resolution.action, blockerCodes: [] },
      run: null,
      rebaselinePending: run.rebaselinePending,
      activeLearningPermitted: false,
      expectedProfileRevisionId: null,
    },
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

  // The SCOPED next action: what THIS adult can do next for this learner —
  // their own obligations (relationship, instrument, sync and whether
  // canonical evidence counts, each as its own fact, with the receipt that
  // counts) and one typed action naming the exact requirement, session or
  // revision. Same access rule as the projection; a contributor is only ever
  // told about their own instrument.
  app.get(
    "/api/assessments/onboarding/:learnerId/next-action",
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

      const { projection, satisfiedEvidence } = await loadOnboardingProjectionWithEvidence(db(), { learner });
      return reply.send(
        evaluateAdultNextAction({
          projection,
          satisfiedEvidence,
          actor: { sub: user.sub, audience: audienceOf(user, learner, access) },
          learnerParentId: learner.parentId ?? null,
        }),
      );
    },
  );
}

/** Who the caller is to this learner, from the access the shared rule granted. */
function audienceOf(user: AuthClaims, learner: any, access: "full" | "contributor"): AdultAudience {
  const role = String(user.role ?? "").toUpperCase();
  if (access === "contributor") {
    return role === "TEACHER" ? "teacher" : role === "THERAPIST" ? "therapist" : "caregiver";
  }
  if (role === "SERVICE") return "service";
  if (role === "PLATFORM_ADMIN") return "platform_support";
  if (learner.parentId && learner.parentId === user.sub) return "primary_parent";
  if (role === "DISTRICT_ADMIN" || role === "SPED_LEAD" || role === "SCHOOL_ADMIN") return "school_staff";
  // Full access through a live guardian seat.
  return "guardian";
}
