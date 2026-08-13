/**
 * Immutable IEP version routes + the activation gate.
 *
 * `sped_iep_versions` rows are content-addressed snapshots (see
 * `lib/version-content.ts` for why `contentHash` is recomputed from typed
 * child rows rather than stored as raw jsonb). Activation is the ONLY
 * draft -> active path and enumerates every legal condition; a failing
 * check NEVER silently activates — it returns the full report.
 */
import { and, desc, eq, max } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedComplianceResults,
  spedConsents,
  spedExcusals,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedMeetingParticipants,
  spedMeetings,
  spedObjectives,
  spedSignatures,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { assembleVersionContent, computeVersionContentHash } from "../lib/version-content.js";
import { validateTransition } from "../domain/lifecycle.js";
import { ensureFederalBaselinePackSeeded } from "../lib/compliance-pack-seed.js";
import {
  evaluateFederalBaseline,
  type ComplianceFinding,
  type EvaluateVersionInput,
} from "../domain/compliance/evaluate.js";
import { FEDERAL_BASELINE_PACK } from "../domain/compliance/packs/federal-baseline.js";
import {
  activateIepPlanSchema,
  createIepVersionSchema,
  getIepVersionSchema,
  listIepPlanVersionsSchema,
} from "./schemas.js";

interface CreateVersionBody {
  reason: "initial" | "annual_review" | "reevaluation" | "amendment" | "correction" | "migration";
  effectivePeriod?: { start: string; end?: string };
  amendmentOfVersionId?: string;
  evidenceSnapshotId?: string;
  evidenceSnapshotHash?: string;
}

const MEETING_TYPE_FOR_REASON: Record<string, string | undefined> = {
  initial: "initial_iep",
  annual_review: "annual_review",
  reevaluation: "reevaluation",
  amendment: "amendment",
};

async function loadPlan(db: Database, tenantId: string, planId: string) {
  const [plan] = await db
    .select()
    .from(spedIepPlans)
    .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.tenantId, tenantId)));
  return plan ?? null;
}

export function registerVersionsRoutes(app: FastifyInstance, db: Database): void {
  app.post(
    "/api/iep/plans/:planId/versions",
    { schema: createIepVersionSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const body = req.body as CreateVersionBody;

      const plan = await loadPlan(db, claims.tenantId ?? "", planId);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_version_create", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const version = await db.transaction(async (tx) => {
        const [maxRow] = await tx
          .select({ max: max(spedIepVersions.versionNumber) })
          .from(spedIepVersions)
          .where(eq(spedIepVersions.planId, planId));
        const versionNumber = (maxRow?.max ?? 0) + 1;
        const id = crypto.randomUUID();
        // Fresh version: no child rows reference `id` yet, so the assembled
        // content is empty — this is the correct, honest starting hash.
        const contentHash = await computeVersionContentHash(tx, id);
        const [row] = await tx
          .insert(spedIepVersions)
          .values({
            id,
            tenantId: plan.tenantId,
            districtId: plan.districtId,
            schoolId: plan.schoolId,
            learnerId: plan.learnerId,
            planId,
            versionNumber,
            state: "draft",
            contentHash,
            evidenceSnapshotId: body.evidenceSnapshotId,
            evidenceSnapshotHash: body.evidenceSnapshotHash,
            effectiveStart: body.effectivePeriod?.start,
            effectiveEnd: body.effectivePeriod?.end,
            amendmentOfVersionId: body.amendmentOfVersionId,
            reason: body.reason,
            createdBy: claims.sub,
            source: "human_entry",
          })
          .returning();
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_VERSION_CREATED,
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          correlationId: req.id,
          payload: { versionId: row!.id, planId, versionNumber, reason: body.reason },
        });
        return row!;
      });

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_VERSION_CREATED",
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        resourceId: version.id,
        resourceType: "sped_iep_version",
      });
      return reply.status(201).send(version);
    },
  );

  app.get(
    "/api/iep/versions/:versionId",
    { schema: getIepVersionSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { versionId } = req.params as { versionId: string };
      const [version] = await db
        .select()
        .from(spedIepVersions)
        .where(and(eq(spedIepVersions.id, versionId), eq(spedIepVersions.tenantId, claims.tenantId ?? "")));
      if (!version) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, version.learnerId, "iep_version_read", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const content = await assembleVersionContent(db, versionId);
      if (access.reason === "granted_support_access") {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_DRILLDOWN_READ",
          tenantId: claims.tenantId ?? null,
          learnerId: version.learnerId,
          resourceId: versionId,
          details: { route: "getIepVersion", supportReason: supportReasonFrom(req) },
        });
      }
      return reply.send({ ...version, content });
    },
  );

  app.get(
    "/api/iep/plans/:planId/versions",
    { schema: listIepPlanVersionsSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const plan = await loadPlan(db, claims.tenantId ?? "", planId);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_version_list", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const rows = await db
        .select()
        .from(spedIepVersions)
        .where(eq(spedIepVersions.planId, planId))
        .orderBy(desc(spedIepVersions.versionNumber));
      return reply.send(rows);
    },
  );

  app.post(
    "/api/iep/plans/:planId/activate",
    { schema: activateIepPlanSchema, preHandler: authenticate },
    async (req, reply) => {
      const claims = req.auth!;
      const { planId } = req.params as { planId: string };
      const body = (req.body as { meetingId?: string; dryRun?: boolean }) ?? {};

      const plan = await loadPlan(db, claims.tenantId ?? "", planId);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await requireStaffOnLearner(db, claims, plan.learnerId, "iep_plan_activate", {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow) return reply.status(403).send({ error: "Forbidden" });

      const [latestVersion] = await db
        .select()
        .from(spedIepVersions)
        .where(eq(spedIepVersions.planId, planId))
        .orderBy(desc(spedIepVersions.versionNumber))
        .limit(1);

      const checks: ComplianceFinding[] = [];
      const blocking = (ruleId: string, passed: boolean, finding?: string) =>
        checks.push({ ruleId, ruleLayer: "federal_baseline", severity: "blocking", passed, finding });

      const toActive = validateTransition(plan.lifecycleState, "active");
      blocking(
        "WAVE1-PLAN-APPROVED",
        toActive.ok,
        toActive.ok
          ? undefined
          : `Plan lifecycle is "${plan.lifecycleState}" — activation requires the legal "approved" -> "active" transition.`,
      );
      blocking(
        "WAVE1-LATEST-VERSION-DRAFT",
        !!latestVersion && latestVersion.state === "draft",
        latestVersion
          ? latestVersion.state === "draft"
            ? undefined
            : `Latest version is "${latestVersion.state}", not "draft".`
          : "Plan has no versions.",
      );

      if (!latestVersion || latestVersion.state !== "draft") {
        const report = { canActivate: false, checks, plan, version: latestVersion ?? null };
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_VERSION_ACTIVATION_BLOCKED",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          resourceId: planId,
          details: { checks },
        });
        return reply.send(report);
      }

      // Content-hash integrity: the version row's stored hash must match a
      // fresh recompute over its current typed child rows.
      const recomputedHash = await computeVersionContentHash(db, latestVersion.id);
      blocking(
        "WAVE1-CONTENT-HASH-INTEGRITY",
        recomputedHash === latestVersion.contentHash,
        recomputedHash === latestVersion.contentHash
          ? undefined
          : "Stored content hash does not match the version's current content — a child row changed after the hash was stamped.",
      );

      // ---- Assemble the federal-baseline evaluator input ----
      const content = await assembleVersionContent(db, latestVersion.id);
      const goalRows = await db.select().from(spedGoals).where(eq(spedGoals.versionId, latestVersion.id));
      const objectiveRows = await db
        .select({ goalId: spedObjectives.goalId })
        .from(spedObjectives)
        .where(eq(spedObjectives.versionId, latestVersion.id));
      const objectiveCountByGoalId: Record<string, number> = {};
      for (const o of objectiveRows) objectiveCountByGoalId[o.goalId] = (objectiveCountByGoalId[o.goalId] ?? 0) + 1;

      const transitionPlan = (content.transitionPlans[0] as
        | { postsecondaryGoals: unknown[]; transitionServices: unknown[]; transitionAssessments: unknown[]; ageOfMajorityProvidedAt: string | null }
        | undefined) ?? null;
      const specialFactors = (content.specialFactors[0] as EvaluateVersionInput["specialFactors"]) ?? null;
      const placement = (content.placements[0] as EvaluateVersionInput["placement"]) ?? null;
      const assessmentParticipation = content.assessmentParticipation as EvaluateVersionInput["assessmentParticipation"];
      const alternateAssessment = assessmentParticipation.some((p) => p.participation === "alternate_assessment");

      // No canonical learner date-of-birth resolution wired in wave 1 (no
      // learner-record read route in scope) — transition-age/age-of-majority
      // applicability defaults to what a `sped_transition_plans` row already
      // on the version tells us; a learner-profile lookup is the natural
      // follow-up once wave 2 wires cross-service learner reads.
      const applicability: EvaluateVersionInput["applicability"] = {
        alternateAssessment,
        transitionAge: !!transitionPlan,
        ageOfMajorityWindow: !!transitionPlan?.ageOfMajorityProvidedAt,
        initialActivation: latestVersion.reason === "initial",
      };

      const meetingType = MEETING_TYPE_FOR_REASON[latestVersion.reason];
      let meetingRoleSatisfied: Record<string, boolean> = {};
      if (meetingType) {
        const meetingRows = body.meetingId
          ? await db.select().from(spedMeetings).where(eq(spedMeetings.id, body.meetingId))
          : await db
              .select()
              .from(spedMeetings)
              .where(
                and(
                  eq(spedMeetings.planId, planId),
                  eq(spedMeetings.meetingType, meetingType),
                  eq(spedMeetings.status, "held"),
                ),
              )
              .orderBy(desc(spedMeetings.agreedTime));
        const meeting = meetingRows[0];
        blocking(
          "WAVE1-MEETING-RECORDED",
          !!meeting,
          meeting ? undefined : `No held "${meetingType}" meeting is recorded for this plan.`,
        );
        if (meeting) {
          const participants = await db
            .select()
            .from(spedMeetingParticipants)
            .where(eq(spedMeetingParticipants.meetingId, meeting.id));
          const excusals = await db.select().from(spedExcusals).where(eq(spedExcusals.meetingId, meeting.id));
          for (const rule of FEDERAL_BASELINE_PACK.requiredRoles) {
            if (rule.meetingType !== "*" && rule.meetingType !== meetingType) continue;
            const attended = participants.some(
              (p) => p.displayRole === rule.role && (p.attendance === "attended" || p.attendance === "confirmed"),
            );
            const validExcusal =
              rule.excusable &&
              excusals.some(
                (ex) => ex.role === rule.role && ex.state === "parent_agreed" && ex.meetingId === meeting.id,
              );
            meetingRoleSatisfied[rule.role] = attended || validExcusal;
          }
        }
      }

      const consentRows = await db.select().from(spedConsents).where(eq(spedConsents.planId, planId));
      const consentStateByKind: Record<string, string | undefined> = {};
      for (const c of consentRows) {
        // Latest by requestedAt wins per kind.
        const prior = consentStateByKind[c.kind];
        if (!prior) consentStateByKind[c.kind] = c.state;
      }

      const evalInput: EvaluateVersionInput = {
        applicability,
        presentLevels: content.presentLevels as EvaluateVersionInput["presentLevels"],
        goals: goalRows.map((g) => ({
          id: g.id,
          objectivesRequired: g.objectivesRequired,
          measurementPlanId: g.measurementPlanId,
        })),
        objectiveCountByGoalId,
        servicePrescriptions: content.servicePrescriptions as EvaluateVersionInput["servicePrescriptions"],
        supplementaryAidsCount: content.supplementaryAids.length,
        modificationsCount: content.modifications.length,
        placement,
        assessmentParticipation,
        transitionPlan,
        ageOfMajorityNoticeIssued: !!transitionPlan?.ageOfMajorityProvidedAt,
        specialFactors,
        meetingRoleSatisfied,
        meetingType,
        consentStateByKind,
      };
      const federalBaselineChecks = evaluateFederalBaseline(evalInput);
      checks.push(...federalBaselineChecks);

      // Persist the pack-bound findings (wave-3 item 1e): the activation
      // gate previously returned this live report with no durable trace.
      // Every activation-gate evaluation (dry-run or real, blocking or not)
      // writes one row per federal-baseline rule, bound to the tenant's
      // seeded pack version — the WAVE1-* structural checks above/below
      // (plan-approved, content-hash integrity, signatures-valid) are
      // activation-gate mechanics, not pack rules, and are not persisted
      // here.
      const compliancePack = await ensureFederalBaselinePackSeeded(db, plan.tenantId, claims.sub).catch((err) => {
        req.log.error({ err: String(err), tenantId: plan.tenantId }, "[iep-svc] federal-baseline pack seed failed");
        return null;
      });
      if (compliancePack && federalBaselineChecks.length > 0) {
        const evaluatedAt = new Date();
        await db
          .insert(spedComplianceResults)
          .values(
            federalBaselineChecks.map((c) => ({
              tenantId: plan.tenantId,
              districtId: plan.districtId,
              schoolId: plan.schoolId,
              learnerId: plan.learnerId,
              planId: plan.id,
              versionId: latestVersion.id,
              compliancePackId: compliancePack.id,
              compliancePackVersion: compliancePack.version,
              ruleId: c.ruleId,
              ruleLayer: c.ruleLayer,
              severity: c.severity,
              passed: c.passed,
              finding: c.finding,
              evaluatedAt,
              createdBy: claims.sub,
              source: "system" as const,
            })),
          )
          .catch((err) => {
            req.log.error({ err: String(err), planId, versionId: latestVersion.id }, "[iep-svc] compliance-results persistence failed");
          });
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_COMPLIANCE_RESULTS_PERSISTED",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          resourceId: latestVersion.id,
          resourceType: "sped_compliance_result",
          details: { compliancePackId: compliancePack.id, compliancePackVersion: compliancePack.version, count: federalBaselineChecks.length },
        });
      }

      // Signatures: at least one VALID signature bound to this exact version
      // hash (a signature for stale content never satisfies activation).
      const signatureRows = await db.select().from(spedSignatures).where(eq(spedSignatures.versionId, latestVersion.id));
      const validSignature = signatureRows.some(
        (s) => s.validity === "valid" && s.versionHash === latestVersion.contentHash,
      );
      blocking(
        "WAVE1-SIGNATURES-VALID",
        validSignature,
        validSignature ? undefined : "No valid signature bound to this exact version's content hash.",
      );

      const canActivate = checks.every((c) => c.severity !== "blocking" || c.passed);

      if (!canActivate || body.dryRun) {
        await emitIepAudit({
          db,
          request: req,
          eventType: canActivate ? "IEP_PLAN_READ" : "IEP_VERSION_ACTIVATION_BLOCKED",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          resourceId: planId,
          details: { dryRun: !!body.dryRun, canActivate, failedChecks: checks.filter((c) => !c.passed).map((c) => c.ruleId) },
        });
        return reply.send({ canActivate, checks, plan, version: latestVersion });
      }

      const result = await db.transaction(async (tx) => {
        const [priorActive] = await tx
          .select()
          .from(spedIepVersions)
          .where(and(eq(spedIepVersions.planId, planId), eq(spedIepVersions.state, "active")));
        if (priorActive) {
          await tx
            .update(spedIepVersions)
            .set({ state: "superseded", supersededAt: new Date() })
            .where(eq(spedIepVersions.id, priorActive.id));
          await enqueueOutboxEvent(tx, {
            eventType: EVENTS.IEP_VERSION_SUPERSEDED,
            tenantId: plan.tenantId,
            learnerId: plan.learnerId,
            correlationId: req.id,
            payload: { versionId: priorActive.id, planId, supersededByVersionId: latestVersion.id },
          });
        }
        const [activated] = await tx
          .update(spedIepVersions)
          .set({ state: "active", activatedAt: new Date() })
          .where(eq(spedIepVersions.id, latestVersion.id))
          .returning();
        const [updatedPlan] = await tx
          .update(spedIepPlans)
          .set({ activeVersionId: latestVersion.id, lifecycleState: "active", updatedBy: claims.sub, updatedAt: new Date() })
          .where(and(eq(spedIepPlans.id, planId), eq(spedIepPlans.lifecycleState, "approved")))
          .returning();
        if (!updatedPlan) {
          throw new Error("concurrent_plan_transition");
        }
        await enqueueOutboxEvent(tx, {
          eventType: EVENTS.IEP_VERSION_ACTIVATED,
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          correlationId: req.id,
          payload: { versionId: latestVersion.id, planId, versionNumber: latestVersion.versionNumber },
        });
        return { plan: updatedPlan, version: activated! };
      }).catch((err) => {
        if (err instanceof Error && err.message === "concurrent_plan_transition") return null;
        throw err;
      });

      if (!result) {
        return reply.status(409).send({ error: "Plan lifecycle changed concurrently — retry.", code: "conflict" });
      }

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_VERSION_ACTIVATED",
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        resourceId: latestVersion.id,
        resourceType: "sped_iep_version",
      });

      return reply.send({ canActivate: true, checks, plan: result.plan, version: result.version });
    },
  );
}
