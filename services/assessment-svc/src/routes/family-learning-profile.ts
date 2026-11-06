/**
 * Family-facing canonical learning profile (WS5) — the guardian's view of the
 * EXACT learner_adaptive_profiles revision that governs instruction, plus the
 * append-only guardian acknowledgement that pins to it.
 *
 *   GET  /api/assessments/learner/:learnerId/profile/family-view
 *        → family-learning-profile/2.1 (contracts FamilyLearningProfileViewV2_1:
 *          the 2.0 view plus `placementAreas`, BK-F3)
 *   POST /api/assessments/learner/:learnerId/profile/revisions/:revisionId/acknowledge
 *        { decision: "approved" | "changes_requested" | "context_added", note? }
 *
 * Three decisions stay separate by construction:
 *   - measured academic placement: produced only by the learner's own scored
 *     responses; NOTHING here can write a placement (the acknowledge body
 *     carries no levels — a guardian cannot type a higher or lower one);
 *   - guardian acknowledgement: this file — pinned to the revision uuid,
 *     append-only receipts + a denormalized guardian_review_status;
 *   - professional review: the existing role-gated
 *     /profile/revisions/:id/review (SPED/admin) — reported here as its own
 *     status, never conflated.
 *
 * The view is built by THE projection module
 * (services/family-profile-projection.ts `projectFamilyLearningProfile`, the
 * same module the care-team view uses), validated against the contracts Zod
 * schema, and serialized through a closed response schema
 * (additionalProperties: false) — a field the projector did not put there
 * cannot reach the wire, and θ / SE / measurement lineage have no field on it.
 * Every 1.0 field keeps its name and type (1.0 clients keep working), every
 * 2.0 field keeps its name, type and meaning (2.0 readers ignore the one 2.1
 * field, `placementAreas`); the acknowledge wire is unchanged. The placement
 * areas' bank half comes from the bank the baseline serves now
 * (services/placement-area-bank.ts); a failed bank read is logged and served
 * as an unknown area set (`servedBank: null`), never a failed view and never
 * an invented subject.
 *
 * Deliberately NOT behind AIVO_FEATURE_EVIDENCE_PROFILE_SYNTHESIS: baseline
 * revisions exist and govern instruction with the synthesis feature off.
 *
 * Authorization (four-area Discovery contract §7): the family view is the
 * GUARDIAN surface — the owner or a guardian seat (primary AND valid
 * secondary guardians), decided by the canonical @aivo/db policy engine
 * through lib/profile-read-authorization.ts, plus audited platform support.
 * Care-team professionals read their own projection (care-team-view); a
 * revoked or expired canonical grant beside a stale ACCEPTED legacy link, an
 * unrelated same-tenant role and a learner session are denied with the
 * uniform policy 403 (a missing learner answers exactly the same), and a
 * policy lookup failure is a 503 `authorization_unavailable`. Every
 * revision/acknowledgement/snapshot query is scoped to the LEARNER's tenant,
 * and every response is `cache-control: private, no-store`.
 */
import { FastifyInstance } from "fastify";
import { createHash } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { familyLearningProfileViewV2_1Schema } from "@aivo/aivo-intelligence-contracts/schema";
import {
  assessmentBundleSnapshots,
  learnerAdaptiveProfiles,
  learnerProfileAcknowledgements,
  PROFILE_ACKNOWLEDGEMENT_DECISIONS,
  resolveGuardianSeat,
  selectGoverningRevision,
  selectNewerRevisionContext,
} from "@aivo/db";
import { createLogger } from "@aivo/observability";
import { emitAssessmentAudit } from "../lib/audit.js";
import {
  AUTHORIZATION_UNAVAILABLE_BODY,
  PROFILE_READ_CACHE_CONTROL,
  auditPlatformSupportRead,
  authenticateProfileCaller,
  authorizationUnavailable,
  authorizeProfileRead,
  guardianSeatId,
  isLearnerSessionClaim,
  loadProfileLearner,
  profileLearnerOf,
  sendProfileReadDenial,
  supportReasonFrom,
  type ProfileReadDecision,
} from "../lib/profile-read-authorization.js";
import { loadMeasuredFromRevision } from "../lib/measured-from-revision.js";
import { projectFamilyLearningProfile } from "../services/family-profile-projection.js";
import { loadServedPlacementBank, type ServedPlacementBank } from "../services/placement-area-bank.js";

// The service logger: the app runs Fastify with `logger: false`, so a
// request logger would drop these drift signals.
const logger = createLogger("assessment-svc");

type AcknowledgingGuardian =
  | { ok: true; actorRole: "parent" | "guardian"; relationshipId: string | null }
  | { ok: false; code: string };

/**
 * The acknowledging guardian: the owner (learners.parent_id, actorRole
 * "parent") or a guardian seat decided by the canonical engine
 * (`resolveGuardianSeat` — a primary or valid secondary guardian, tombstoned
 * by an ended row in either store; actorRole "guardian", relationshipId = the
 * live learner_parents seat when one exists). LEARNER sessions never
 * acknowledge — the route refuses them before any learner lookup. Throws on a
 * lookup failure.
 */
async function acknowledgingGuardian(
  db: any,
  claims: any,
  learner: { id: string; parentId: string | null },
): Promise<AcknowledgingGuardian> {
  if (typeof claims.sub === "string" && learner.parentId !== null && learner.parentId === claims.sub) {
    return { ok: true, actorRole: "parent", relationshipId: null };
  }
  const seat = await resolveGuardianSeat(db, { sub: claims.sub, tenantId: claims.tenantId }, learner.id);
  if (!seat.allow) return { ok: false, code: seat.reason };
  return { ok: true, actorRole: "guardian", relationshipId: await guardianSeatId(db, claims.sub, learner.id) };
}


/* ------------------------ 2.1 serialization schema ---------------------- */

const nullableString = { type: ["string", "null"] } as const;
const nullableNumber = { type: ["number", "null"] } as const;
const stringArray = { type: "array", items: { type: "string" } } as const;
/** An opaque 1.0 passthrough value (JSON as stored — its shape is the writer's). */
const openArray = { type: "array", items: {} } as const;
const openObject = { type: "object", additionalProperties: true } as const;

function closed(properties: Record<string, unknown>, optional: readonly string[] = []) {
  return {
    type: "object",
    additionalProperties: false,
    required: Object.keys(properties).filter((k) => !optional.includes(k)),
    properties,
  } as const;
}

const nullable = <T extends Record<string, unknown>>(schema: T) => ({ ...schema, nullable: true });

const subdomainCoverage = closed({
  key: { type: "string" },
  state: { type: "string" },
  reason: { type: "string" },
  itemsIndependent: { type: "integer" },
  itemsNeeded: { type: "integer" },
});

const MEASUREMENT_CLAIM_RESPONSE_SCHEMA = closed({
  kind: { type: "string" },
  value: nullableNumber,
  lower: nullableNumber,
  upper: nullableNumber,
  resolution: nullableNumber,
  unit: nullableString,
  bandLabel: nullableString,
  storedPolicyLevel: nullableString,
  reason: { type: "string" },
  artifact: nullable(
    closed(
      {
        artifactId: { type: "string" },
        key: { type: "string" },
        version: { type: "string" },
        digest: { type: "string" },
        scope: { type: "string" },
        approvedAt: { type: "string" },
      },
      ["approvedAt"],
    ),
  ),
});

const PLACEMENT_RESPONSE_SCHEMA = closed(
  {
    subjectKey: { type: "string" },
    targetGrade: nullableString,
    currentIndependentLevel: nullableString,
    currentSupportedLevel: nullableString,
    currentInstructionalLevel: nullableString,
    confidence: nullableNumber,
    evidenceSources: stringArray,
    calibration: { type: "string" },
    bandLabel: nullableString,
    exactGradeEquivalent: nullableString,
    precisionReason: nullableString,
    lastUpdatedAt: nullableString,
    precision: MEASUREMENT_CLAIM_RESPONSE_SCHEMA,
    estimate: closed({
      independentCount: { type: "integer" },
      supportedCount: { type: "integer" },
      evidenceCount: { type: "integer" },
    }),
    calibrationArtifact: nullable(
      closed({ artifactId: { type: "string" }, scope: { type: "string" }, approvedAt: { type: "string" } }, [
        "approvedAt",
      ]),
    ),
    evidence: closed({
      assessedAt: nullableString,
      stale: { type: "boolean" },
      staleSince: nullableString,
      sufficiency: { type: "string" },
    }),
    supportedEvidence: nullable(closed({ conditionKeys: stringArray })),
    baselineArea: nullableString,
    subdomain: { type: "string" },
    source: { type: "string" },
    baselineScope: { type: "string" },
    // K-T4: the language the placement was measured in (null = not measured).
    measuredInLanguage: nullableString,
  },
  ["subdomain", "measuredInLanguage"],
);

const SEL_SOURCE_SHAPE = { role: { type: "string" }, setting: { type: "string" } } as const;

/**
 * Closed serialization schema for the 200 body — the contracts
 * FamilyLearningProfileViewV2_1 shape (2.0 plus `placementAreas`). Fastify's
 * serializer drops any key not declared here, so a value the projector did
 * not put on the wire (θ, SE, lineage, evidence ids) cannot reach it even if
 * a later edit spreads one in.
 * The 1.0 passthrough fields whose shape is the writer's (access profile,
 * accommodations, gaps, synthesis lists, provenance) stay open, as in 1.0.
 */
export const FAMILY_VIEW_RESPONSE_SCHEMA = closed({
  familyViewVersion: { type: "string" },
  learnerId: { type: "string" },
  revisionId: { type: "string" },
  profileVersion: { type: "integer" },
  revisionReason: { type: "string" },
  exactEnrolledGrade: nullableString,
  normalizedAssessmentBand: nullableString,
  targetCurriculumGrade: nullableString,
  curriculumFramework: nullableString,
  assessmentMethod: nullableString,
  calibrationVersion: nullableString,
  academicPlacements: { type: "array", items: PLACEMENT_RESPONSE_SCHEMA },
  accessProfile: openObject,
  accommodations: openArray,
  prerequisiteGaps: openArray,
  communicationProfile: nullable(
    closed(
      {
        measure: closed(
          {
            id: { type: "string" },
            version: { type: "string" },
            kind: { type: "string" },
            yieldsGradeEquivalent: { type: "boolean" },
          },
          ["yieldsGradeEquivalent"],
        ),
        dimensions: {
          type: "array",
          items: closed(
            { key: { type: "string" }, level: { type: "string" }, note: { type: "string" }, independent: { type: "boolean" } },
            ["note"],
          ),
        },
        accessMode: { type: "string" },
        supports: stringArray,
        evidence: closed({ taskCount: { type: "integer" }, sources: stringArray, assessedAt: { type: "string" } }),
        gradeEquivalent: closed({ value: { type: "string" }, measureId: { type: "string" } }),
      },
      ["gradeEquivalent"],
    ),
  ),
  reportedCommunication: nullable(
    closed(
      {
        expressiveForms: stringArray,
        aacAvailable: { type: "boolean" },
        bySetting: {
          type: "array",
          items: closed({ setting: { type: "string" }, forms: stringArray, sourceRole: { type: "string" } }),
        },
        receptiveNotes: { type: "string" },
        languageOfInstruction: { type: "string" },
        homeLanguage: { type: "string" },
      },
      ["receptiveNotes", "languageOfInstruction", "homeLanguage"],
    ),
  ),
  selProfile: nullable(
    closed(
      {
        strengths: stringArray,
        skills: {
          type: "array",
          items: closed(
            {
              key: { type: "string" },
              description: nullableString,
              sources: { type: "array", items: closed({ ...SEL_SOURCE_SHAPE, observedAt: { type: "string" } }) },
              conflict: closed({
                entries: { type: "array", items: closed({ ...SEL_SOURCE_SHAPE, description: { type: "string" } }) },
              }),
            },
            ["conflict"],
          ),
        },
        supports: stringArray,
        observedAt: { type: "string" },
        learnerTaskEvidence: closed({
          tasksResponded: { type: "integer" },
          bySkill: { type: "object", additionalProperties: { type: "integer" } },
        }),
      },
      ["learnerTaskEvidence"],
    ),
  ),
  regulationSupports: openArray,
  strengths: stringArray,
  interestsAndMotivators: stringArray,
  evidenceSufficiency: { type: ["array", "null"], items: {} },
  contradictions: openArray,
  missingEvidence: openArray,
  fieldProvenanceSummary: {
    type: "object",
    additionalProperties: closed({
      evidenceCount: { type: "integer" },
      sourceRoles: stringArray,
      contradiction: { type: "boolean" },
    }),
  },
  evidenceProvenance: openArray,
  createdAt: { type: "string" },
  effectiveAt: { type: "string" },
  guardianReviewStatus: { type: "string" },
  guardianAcknowledgement: nullable(
    closed({
      decision: { type: "string" },
      actorUserId: { type: "string" },
      actorRole: { type: "string" },
      note: nullableString,
      at: { type: "string" },
    }),
  ),
  professionalReviewStatus: { type: "string" },
  newerPendingRevision: nullable(closed({ revisionId: { type: "string" }, profileVersion: { type: "integer" } })),
  assessment: nullable(closed({ assessedAt: { type: "string" }, startedAt: { type: "string" } }, ["startedAt"])),
  discovery: closed(
    {
      bundleId: { type: "string" },
      coverageBlueprintVersion: { type: "string" },
      coverageBlueprintHash: { type: "string" },
      status: { type: "string" },
      resumable: { type: "boolean" },
      breaksTaken: { type: "integer" },
      pausedAfterSection: { type: "integer" },
      basis: { type: "string" },
      areas: {
        type: "array",
        minItems: 4,
        maxItems: 4,
        items: closed(
          {
            key: { type: "string" },
            state: { type: "string" },
            reason: { type: "string" },
            itemsIndependent: { type: "integer" },
            itemsNeeded: { type: "integer" },
            subdomains: { type: "array", items: subdomainCoverage },
          },
          ["subdomains"],
        ),
      },
      evaluatedAt: { type: "string" },
    },
    ["pausedAfterSection"],
  ),
  newerRevisions: closed({
    newestPending: nullable(
      closed({ revisionId: { type: "string" }, profileVersion: { type: "integer" }, createdAt: { type: "string" } }),
    ),
    newerNonGoverningCount: { type: "integer" },
  }),
  authorization: closed({ audience: { type: "string" }, fingerprint: { type: "string" } }),
  placementAreas: closed({
    version: { type: "string" },
    servedBank: nullable(closed({ bankId: { type: "string" }, bankVersion: { type: "string" } })),
    areas: {
      type: "array",
      items: closed(
        {
          subject: { type: "string" },
          discoveryArea: nullableString,
          subdomain: { type: "string" },
          state: { type: "string" },
          reason: { type: "string" },
          placementSubjectKey: nullableString,
        },
        ["subdomain"],
      ),
    },
  }),
});

const ERROR_RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["error"],
  properties: { error: { type: "string" }, message: { type: "string" } },
} as const;

/**
 * The governing revision's bundle-snapshot contributors — ROLE and completion
 * date only (the SEL section's source dates); contributor ids, relationships
 * and source ids are never selected out of the entries.
 */
async function loadBundleContributors(
  db: any,
  scope: { tenantId: string; learnerId: string },
  snapshotId: string,
): Promise<Array<{ role: unknown; completedAt: unknown }> | null> {
  const [row] = await db
    .select({ contributorSummary: assessmentBundleSnapshots.contributorSummary })
    .from(assessmentBundleSnapshots)
    .where(
      and(
        eq(assessmentBundleSnapshots.id, snapshotId),
        eq(assessmentBundleSnapshots.tenantId, scope.tenantId),
        eq(assessmentBundleSnapshots.learnerId, scope.learnerId),
      ),
    )
    .limit(1);
  if (!row || !Array.isArray(row.contributorSummary)) return null;
  return (row.contributorSummary as Array<Record<string, unknown>>).map((c) => ({
    role: c?.role,
    completedAt: c?.completedAt,
  }));
}

export async function registerFamilyLearningProfileRoutes(app: FastifyInstance) {
  app.get(
    "/api/assessments/learner/:learnerId/profile/family-view",
    {
      schema: {
        tags: ["Family Learning Profile"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        response: {
          200: FAMILY_VIEW_RESPONSE_SCHEMA,
          404: ERROR_RESPONSE_SCHEMA,
          500: ERROR_RESPONSE_SCHEMA,
        },
      },
    },
    async (req, reply) => {
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);
      const claims = await authenticateProfileCaller(req, reply);
      if (!claims) return;
      // The verified caller is the audit actor (emitAssessmentAudit reads req.auth).
      (req as any).auth = claims;
      const db = (app as any).db;
      const { learnerId } = req.params as { learnerId: string };
      const now = new Date();

      let row: any | null = null;
      let decision: ProfileReadDecision;
      try {
        row = await loadProfileLearner(db, learnerId);
        decision = await authorizeProfileRead(db, claims, profileLearnerOf(row), {
          surface: "family_view",
          supportReason: supportReasonFrom(req),
        });
      } catch {
        decision = authorizationUnavailable();
      }
      const profileLearner = profileLearnerOf(row);
      if (!decision.allow) {
        return sendProfileReadDenial(req, reply, db, {
          decision,
          surface: "family_view",
          learner: profileLearner,
          requestedLearnerId: learnerId,
          claims,
        });
      }
      // Only audited platform support reaches a missing learner.
      if (!row || !profileLearner) return reply.status(404).send({ error: "Learner not found" });
      await auditPlatformSupportRead(req, db, decision, profileLearner);
      const learner = row;

      // The revision that GOVERNS instruction: newest approved, tenant-scoped
      // (the shared @aivo/db selector every governing reader uses). What sits
      // above it — the newest pending revision and the count of newer
      // non-governing ones — comes from its own queries and is reported
      // beside it, never substituted and never able to hide it.
      const scope = { tenantId: learner.tenantId, learnerId: learner.id };
      const governing = await selectGoverningRevision(db, scope);
      if (!governing) {
        return reply.status(404).send({
          error: "no_profile_revision",
          message: "No canonical learning-profile revision exists yet for this learner.",
        });
      }
      const newer = await selectNewerRevisionContext(db, { ...scope, governingVersion: governing.profileVersion });
      // A synthesis / recommendation revision carries the baseline's
      // placements: its measurement dates and coverage are that baseline's
      // (the shared loader the care-team view uses too).
      const measuredFrom = await loadMeasuredFromRevision(db, scope, governing);
      const bundleContributors = governing.bundleSnapshotId
        ? await loadBundleContributors(db, scope, governing.bundleSnapshotId)
        : null;

      const [latestAck] = await db
        .select()
        .from(learnerProfileAcknowledgements)
        .where(
          and(
            eq(learnerProfileAcknowledgements.tenantId, learner.tenantId),
            eq(learnerProfileAcknowledgements.learnerId, learner.id),
            eq(learnerProfileAcknowledgements.profileRevisionId, governing.id),
          ),
        )
        .orderBy(desc(learnerProfileAcknowledgements.createdAt))
        .limit(1);

      // The served bank's placement subjects (the placement areas' bank half).
      // A read failure is an unknown area set, reported — never a failed view.
      let servedPlacementBank: ServedPlacementBank | null = null;
      try {
        servedPlacementBank = await loadServedPlacementBank(db);
      } catch (err) {
        logger.warn("family_view_served_bank_unavailable", { revisionId: governing.id, error: (err as Error)?.name ?? "Error" });
      }

      const drift = (event: string) => (issues: unknown, subjectKey?: string) =>
        // Paths and codes only — never the offending values (learner data).
        logger.warn(event, { revisionId: governing.id, ...(subjectKey ? { subjectKey } : {}), issues });
      const view = projectFamilyLearningProfile(
        {
          revision: governing,
          measuredFrom,
          learner: { id: learner.id, gradeLevel: learner.gradeLevel ?? null },
          acknowledgement: latestAck
            ? {
                decision: latestAck.decision,
                actorUserId: latestAck.actorUserId,
                actorRole: latestAck.actorRole,
                note: latestAck.note ?? null,
                createdAt: latestAck.createdAt,
              }
            : null,
          newerRevisions: newer,
          bundleContributors,
          authorization: { audience: decision.audience, fingerprint: decision.fingerprint },
          now,
          servedPlacementBank,
        },
        {
          // A persisted coverage / measurement record failing the contracts
          // schema is drift, not a legacy row: say so before the legacy rule
          // (or the record-less projection) decides.
          onInvalidPersistedCoverage: (issues) => drift("family_view_persisted_coverage_invalid")(issues),
          onInvalidMeasurementRecord: (subjectKey, issues) =>
            drift("family_view_measurement_record_invalid")(issues, subjectKey),
          onInvalidProfileSection: (section, issues) =>
            logger.warn("family_view_profile_section_invalid", { revisionId: governing.id, section, issues }),
        },
      );
      const parsed = familyLearningProfileViewV2_1Schema.safeParse(view);
      if (!parsed.success) {
        logger.error("family_view_projection_invalid", {
          revisionId: governing.id,
          issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })),
        });
        return reply.status(500).send({ error: "family_view_unavailable" });
      }
      return reply.send(parsed.data);
    },
  );

  app.post(
    "/api/assessments/learner/:learnerId/profile/revisions/:revisionId/acknowledge",
    {
      schema: {
        tags: ["Family Learning Profile"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId", "revisionId"],
          properties: { learnerId: { type: "string" }, revisionId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["decision"],
          properties: {
            decision: { type: "string", enum: [...PROFILE_ACKNOWLEDGEMENT_DECISIONS] },
            note: { type: "string", maxLength: 4000 },
          },
          additionalProperties: false,
        },
      },
    },
    async (req, reply) => {
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);
      const claims = await authenticateProfileCaller(req, reply);
      if (!claims) return;
      // The verified caller is the audit actor: the acknowledgement audit row
      // records who decided (user_id was NULL while req.auth was never set).
      (req as any).auth = claims;
      const db = (app as any).db;
      const { learnerId, revisionId } = req.params as { learnerId: string; revisionId: string };
      const { decision, note } = req.body as { decision: string; note?: string };
      const userId = claims.sub;

      // GUARDIAN-ONLY: acknowledgement is a parent/guardian decision — a
      // teacher/caregiver/therapist relationship cannot acknowledge. A
      // missing learner answers exactly like a learner the caller holds no
      // seat for (no existence oracle) — so a learner session is refused from
      // its claims alone, BEFORE the id is looked up: refusing it only once a
      // learner row was found would answer a missing id differently.
      if (isLearnerSessionClaim(claims)) {
        return reply.status(403).send({ error: "guardian_seat_required", code: "learner_token_refused" });
      }
      let learner: any | null = null;
      let seat: AcknowledgingGuardian;
      try {
        learner = await loadProfileLearner(db, learnerId);
        seat = learner ? await acknowledgingGuardian(db, claims, learner) : { ok: false, code: "policy.denied_no_grant" };
      } catch {
        return reply.status(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
      }
      if (!seat.ok || !learner) {
        return reply.status(403).send({ error: "guardian_seat_required", code: seat.ok ? "policy.denied_no_grant" : seat.code });
      }

      const [revision] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.id, revisionId),
            eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
            eq(learnerAdaptiveProfiles.learnerId, learner.id),
          ),
        )
        .limit(1);
      if (!revision) return reply.status(404).send({ error: "revision_not_found" });

      // The guardian must be acknowledging the revision that GOVERNS
      // instruction — resolved by the same shared selector the family view
      // serves, so the two can never disagree. A stale acknowledgement of a
      // superseded revision is a typed conflict carrying the current one,
      // never a silent re-target.
      const governing = await selectGoverningRevision(db, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
      });
      if (!governing || governing.id !== revision.id) {
        return reply.status(409).send({
          error: "revision_superseded",
          currentRevisionId: governing?.id ?? null,
          currentProfileVersion: governing?.profileVersion ?? null,
        });
      }

      const clientKey = req.headers["x-idempotency-key"];
      const idempotencyKey = (typeof clientKey === "string" && clientKey.length > 0
        ? createHash("sha256").update(`client|${clientKey}`)
        : createHash("sha256").update(
            `ack|${revision.id}|${userId}|${decision}|${(note ?? "").trim()}`,
          )
      )
        .digest("hex")
        .slice(0, 64);

      const inserted = await db
        .insert(learnerProfileAcknowledgements)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          profileRevisionId: revision.id,
          profileVersion: revision.profileVersion,
          actorUserId: String(userId),
          actorRole: seat.actorRole,
          relationshipId: seat.relationshipId,
          decision,
          note: note?.trim() || null,
          idempotencyKey,
        })
        .onConflictDoNothing({
          target: learnerProfileAcknowledgements.idempotencyKey,
          // Match the PARTIAL unique index (uq_learner_profile_ack_idempotency)
          // — Postgres requires the predicate to select it as arbiter. The
          // installed drizzle emits the predicate only via this key.
          where: sql`${learnerProfileAcknowledgements.idempotencyKey} IS NOT NULL`,
        })
        .returning();
      const replayed = inserted.length === 0;

      // Denormalized fast-read status on the revision row. context_added
      // never changes the status — context is additive, not a decision.
      if (decision === "approved" || decision === "changes_requested") {
        await db
          .update(learnerAdaptiveProfiles)
          .set({
            guardianReviewStatus: decision === "approved" ? "acknowledged" : "changes_requested",
            guardianReviewedBy: String(userId),
            guardianReviewedAt: new Date(),
            guardianReviewNote: note?.trim() || null,
          })
          .where(
            and(
              eq(learnerAdaptiveProfiles.id, revision.id),
              eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
              eq(learnerAdaptiveProfiles.learnerId, learner.id),
            ),
          );
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "PROFILE_GUARDIAN_ACKNOWLEDGED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: revision.id,
        details: {
          profileVersion: revision.profileVersion,
          decision,
          replayed,
          actorRole: seat.actorRole,
        },
      });

      return reply.send({
        acknowledged: true,
        replayed,
        revisionId: revision.id,
        profileVersion: revision.profileVersion,
        decision,
        guardianReviewStatus:
          decision === "approved"
            ? "acknowledged"
            : decision === "changes_requested"
              ? "changes_requested"
              : (revision.guardianReviewStatus ?? "pending"),
      });
    },
  );
}
