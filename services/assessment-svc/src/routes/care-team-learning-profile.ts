import { withCurrentMeasurementClaims } from "../services/current-measurement-claims.js";
/**
 * Care-team learning profile (four-area Discovery contract §2.4, §7) — the
 * role-scoped projection of the SAME governing revision the family view
 * serves, for a teacher, therapist or caregiver:
 *
 *   GET /api/assessments/learner/:learnerId/profile/care-team-view[?role=teacher|therapist|caregiver]
 *        → RoleScopedPlacementSummary (@aivo/aivo-intelligence-contracts)
 *
 * The server decides what each role sees; clients never hide fields from a
 * wider payload:
 *   - the audience is PROVEN from the caller's live canonical authorities
 *     (lib/profile-read-authorization.ts); `?role=` only selects among the
 *     caller's proven audiences and is echoed as `role`;
 *   - the DTO is built by allowlist (services/family-profile-projection.ts),
 *     validated against the contracts Zod schema, and serialized through a
 *     closed response schema (additionalProperties: false) — a field the
 *     projector did not put there cannot reach the wire;
 *   - denials are the uniform policy 403 (a missing learner answers the
 *     same), `authorization_unavailable` is a 503, and 404
 *     `no_profile_revision` is only ever answered AFTER authorization;
 *   - every response is `cache-control: private, no-store`; the body's
 *     `authorization.fingerprint` changes whenever the grant facts do, so a
 *     client cache keyed on learnerId + revisionId + fingerprint never serves
 *     a narrowed grant its wider past answer.
 * Audited: PROFILE_CARE_TEAM_VIEWED on success, PROFILE_READ_DENIED on a
 * denial — ids, audience, tiers and codes only, never profile content.
 */
import { FastifyInstance } from "fastify";
import { CARE_TEAM_ROLES, OMITTED_GROUPS } from "@aivo/aivo-intelligence-contracts";
import { roleScopedPlacementSummarySchema } from "@aivo/aivo-intelligence-contracts/schema";
import { selectGoverningRevision } from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  PROFILE_READ_CACHE_CONTROL,
  authenticateProfileCaller,
  authorizationUnavailable,
  authorizeProfileRead,
  loadProfileLearner,
  profileLearnerOf,
  sendProfileReadDenial,
  type ProfileReadDecision,
} from "../lib/profile-read-authorization.js";
import { loadMeasuredFromRevision } from "../lib/measured-from-revision.js";
import { projectCareTeamView } from "../services/family-profile-projection.js";

// The service logger: the app runs Fastify with `logger: false`, so a
// request logger would drop these drift signals.
const logger = createLogger("assessment-svc");

const nullableString = { type: ["string", "null"] } as const;
const stringArray = { type: "array", items: { type: "string" } } as const;

/**
 * Closed serialization schema for the 200 body — the RoleScopedPlacementSummary
 * shape. Fastify's serializer drops any key not declared here.
 */
export const CARE_TEAM_VIEW_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "role",
    "learnerLabel",
    "revisionId",
    "profileVersion",
    "approvedAt",
    "areas",
    "communication",
    "sel",
    "readingDemand",
    "omitted",
    "authorization",
  ],
  properties: {
    role: { type: "string", enum: [...CARE_TEAM_ROLES] },
    learnerLabel: { type: "string" },
    revisionId: { type: "string" },
    profileVersion: { type: "integer" },
    approvedAt: nullableString,
    areas: {
      type: "array",
      minItems: 4,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["key", "classTarget", "instructionalStart", "supports", "evidence"],
        properties: {
          key: { type: "string" },
          classTarget: nullableString,
          instructionalStart: nullableString,
          supports: stringArray,
          evidence: {
            type: "object",
            additionalProperties: false,
            required: ["assessedAt", "state"],
            properties: { assessedAt: nullableString, state: { type: "string" } },
          },
        },
      },
    },
    communication: {
      type: "object",
      nullable: true,
      additionalProperties: false,
      required: ["dimensions", "accessMode", "measureId"],
      properties: {
        dimensions: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            required: ["key", "level"],
            properties: { key: { type: "string" }, level: { type: "string" } },
          },
        },
        accessMode: nullableString,
        measureId: nullableString,
      },
    },
    sel: {
      type: "object",
      nullable: true,
      additionalProperties: false,
      required: ["supports", "strengths"],
      properties: {
        supports: stringArray,
        strengths: { type: "array", nullable: true, items: { type: "string" } },
      },
    },
    readingDemand: nullableString,
    omitted: { type: "array", items: { type: "string", enum: [...OMITTED_GROUPS] } },
    authorization: {
      type: "object",
      additionalProperties: false,
      required: ["audience", "fingerprint"],
      properties: { audience: { type: "string", enum: [...CARE_TEAM_ROLES] }, fingerprint: { type: "string" } },
    },
  },
} as const;

const ERROR_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["error"],
  properties: { error: { type: "string" }, message: { type: "string" } },
} as const;

export async function registerCareTeamLearningProfileRoutes(app: FastifyInstance) {
  app.get(
    "/api/assessments/learner/:learnerId/profile/care-team-view",
    {
      schema: {
        tags: ["Family Learning Profile"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        querystring: {
          type: "object",
          properties: { role: { type: "string", enum: [...CARE_TEAM_ROLES] } },
          additionalProperties: false,
        },
        response: {
          200: CARE_TEAM_VIEW_RESPONSE_SCHEMA,
          404: ERROR_RESPONSE_SCHEMA,
          500: ERROR_RESPONSE_SCHEMA,
        },
      },
    },
    async (req, reply) => {
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);
      const claims = await authenticateProfileCaller(req, reply);
      if (!claims) return;
      (req as any).auth = claims;
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };
      const { role: requestedRole } = (req.query ?? {}) as { role?: string };
      const now = new Date();

      let row: any | null = null;
      let decision: ProfileReadDecision;
      try {
        row = await loadProfileLearner(db, learnerId);
        decision = await authorizeProfileRead(db, claims, profileLearnerOf(row), {
          surface: "care_team_view",
          requestedRole,
          now,
        });
      } catch {
        decision = authorizationUnavailable();
      }
      const learner = profileLearnerOf(row);
      if (!decision.allow || !row || !learner) {
        return sendProfileReadDenial(req, reply, db, {
          decision: decision.allow ? { allow: false, code: "policy.denied_no_grant", status: 403 } : decision,
          surface: "care_team_view",
          learner,
          requestedLearnerId: learnerId,
          claims,
          requestedRole,
        });
      }

      // The SAME governing revision every reader resolves (tenant-scoped,
      // newest approved — never displaced by newer pending rows).
      const governing = await selectGoverningRevision(db, { tenantId: learner.tenantId, learnerId: learner.id });
      if (!governing) {
        return reply.status(404).send({
          error: "no_profile_revision",
          message: "No canonical learning-profile revision exists yet for this learner.",
        });
      }

      // A synthesis / recommendation revision carries a baseline's
      // placements: its coverage and evidence dates are that baseline's —
      // the same tenant-scoped row the family view reads.
      const measuredFrom = await loadMeasuredFromRevision(
        db,
        { tenantId: learner.tenantId, learnerId: learner.id },
        governing,
      );
      const current = await withCurrentMeasurementClaims(db, governing, row.gradeLevel ?? null, now);
      const summary = projectCareTeamView(current, { name: row.name ?? null }, decision, now, {
        measuredFrom,
        // A persisted coverage or stored section that fails the contracts
        // schema is drift, not a legacy row: say so (paths and codes only)
        // before the legacy rule decides the area states / the section is
        // withheld.
        onInvalidPersistedCoverage: (issues) =>
          logger.warn("care_team_view_persisted_coverage_invalid", { revisionId: governing.id, issues }),
        onInvalidProfileSection: (section, issues) =>
          logger.warn("care_team_view_profile_section_invalid", { revisionId: governing.id, section, issues }),
      });
      const parsed = roleScopedPlacementSummarySchema.safeParse(summary);
      if (!parsed.success) {
        // Paths and codes only — never the offending values (learner data).
        logger.error("care_team_view_projection_invalid", {
          revisionId: governing.id,
          issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })),
        });
        return reply.status(500).send({ error: "care_team_view_unavailable" });
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "PROFILE_CARE_TEAM_VIEWED",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceId: governing.id,
        resourceType: "learner_adaptive_profile",
        details: {
          role: decision.audience,
          via: decision.via,
          relationship: decision.relationship,
          profileVersion: governing.profileVersion,
          omitted: parsed.data.omitted,
          fingerprint: decision.fingerprint,
        },
      });
      return reply.send(parsed.data);
    },
  );
}
