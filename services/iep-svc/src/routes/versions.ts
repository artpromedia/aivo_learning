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
  learners,
  spedComplianceResults,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedObjectives,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { actionAuditStamp, authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { assembleVersionContent, computeVersionContentHash } from "../lib/version-content.js";
import { commitVersionActivation, MEETING_TYPE_FOR_REASON, previewImplementationCoverage, resolveActivationMeeting } from "../lib/activation.js";
import { evaluateSignerPolicy, signerPolicyAllowsActivation } from "../lib/signer-policy.js";
import { effectiveConsentStateByKind, listOwnPlanConsentsResolved } from "../lib/consent-binding.js";
import { canTransition, IEP_LIFECYCLE_STATES, validateTransition } from "../domain/lifecycle.js";
import { ensureFederalBaselinePackSeeded } from "../lib/compliance-pack-seed.js";
import { resolveActiveCompliance } from "../lib/active-compliance.js";
import { resolveAgeApplicability } from "../domain/compliance/applicability.js";
import { FEDERAL_BASELINE_PACK } from "../domain/compliance/packs/federal-baseline.js";
import {
  evaluateConsentRules,
  evaluateFederalBaseline,
  type ComplianceFinding,
  type EvaluateVersionInput,
} from "../domain/compliance/evaluate.js";
import {
  activateIepPlanSchema,
  createIepVersionSchema,
  getIepVersionSchema,
  listIepPlanVersionsSchema,
} from "./schemas.js";
import { iepRouteLog } from "../lib/route-log.js";

interface CreateVersionBody {
  reason: "initial" | "annual_review" | "reevaluation" | "amendment" | "correction" | "migration";
  effectivePeriod?: { start: string; end?: string };
  amendmentOfVersionId?: string;
  evidenceSnapshotId?: string;
  evidenceSnapshotHash?: string;
}

/** Lifecycle states from which the gate may activate a version (the legal `-> active` moves). */
const ACTIVATABLE_PLAN_STATES = IEP_LIFECYCLE_STATES.filter((s) => canTransition(s, "active"));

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

      const access = await authorizeIepAction(req, reply, db, "version.create", { learnerId: plan.learnerId, planId: planId });
      if (!access) return;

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
      const body = (req.body as { meetingId?: string; dryRun?: boolean; expectedVersionId?: string; expectedContentHash?: string }) ?? {};

      const plan = await loadPlan(db, claims.tenantId ?? "", planId);
      if (!plan) return reply.status(404).send({ error: "Not found" });

      const access = await authorizeIepAction(req, reply, db, "version.activate", { learnerId: plan.learnerId, planId: planId });
      if (!access) return;

      const [latestVersion] = await db
        .select()
        .from(spedIepVersions)
        .where(eq(spedIepVersions.planId, planId))
        .orderBy(desc(spedIepVersions.versionNumber))
        .limit(1);

      // Exact-target binding: a client that reviewed version X with content
      // hash H activates X@H or nothing. A newer draft, or an edit since the
      // review, is a 409 the client must re-review — never an activation of
      // whatever the plan's latest draft happens to be now.
      if (
        (body.expectedVersionId && body.expectedVersionId !== latestVersion?.id) ||
        (body.expectedContentHash && body.expectedContentHash !== latestVersion?.contentHash)
      ) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_VERSION_ACTIVATION_BLOCKED",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          resourceId: planId,
          details: { reason: "expected_version_mismatch", dryRun: !!body.dryRun },
        });
        return reply.status(409).send({
          error: "The plan's current draft is not the version and content that was reviewed — reload and review the current draft.",
          code: "conflict",
          reason: "expected_version_mismatch",
          currentVersionId: latestVersion?.id ?? null,
          currentContentHash: latestVersion?.contentHash ?? null,
        });
      }

      const checks: ComplianceFinding[] = [];
      const blocking = (ruleId: string, passed: boolean, finding?: string) =>
        checks.push({ ruleId, ruleLayer: "federal_baseline", severity: "blocking", passed, finding });

      const toActive = validateTransition(plan.lifecycleState, "active");
      blocking(
        "WAVE1-PLAN-APPROVED",
        toActive.ok,
        toActive.ok
          ? undefined
          : `Plan lifecycle is "${plan.lifecycleState}" — activation requires an approved plan, or an active plan with an amendment under review.`,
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

      // ONE interpretation of policy for the gate and the read models: the
      // tenant's ACTIVE rule set (federal baseline tightened by any active
      // state / district overlay — lib/active-compliance.ts), not the fixed
      // federal evaluator alone.
      const activeRules = await resolveActiveCompliance(db, plan.tenantId, { log: iepRouteLog.logger });

      // Applicability from governed learner facts (domain/compliance/
      // applicability.ts): the learner's date of birth and the version's
      // effective window decide whether the transition requirements apply —
      // never whether a transition plan row happens to exist, which let a
      // MISSING transition plan suppress the requirement to have one. An
      // unknown date of birth is reported, and only then is the old
      // content-derived signal used.
      const [learnerFacts] = await db.select({ dateOfBirth: learners.dateOfBirth }).from(learners).where(and(eq(learners.id, plan.learnerId), eq(learners.tenantId, plan.tenantId)));
      const ageApplicability = resolveAgeApplicability({
        dateOfBirth: learnerFacts?.dateOfBirth ?? null,
        effectiveStart: latestVersion.effectiveStart,
        effectiveEnd: latestVersion.effectiveEnd,
        today: new Date().toISOString(),
        transitionAge: activeRules.transitionAgeDefault,
        fallback: { hasTransitionPlan: !!transitionPlan, ageOfMajorityRecorded: !!transitionPlan?.ageOfMajorityProvidedAt },
      });
      if (ageApplicability.unknownFacts.length > 0) {
        checks.push({
          ruleId: "FACT-LEARNER-DATE-OF-BIRTH",
          ruleLayer: "federal_baseline",
          severity: "required",
          passed: false,
          finding: "The learner's date of birth is not on record, so whether the transition requirements apply could not be decided from the learner's age; it was inferred from the draft's own content. Record the date of birth to settle it.",
        });
      }
      const applicability: EvaluateVersionInput["applicability"] = {
        alternateAssessment,
        transitionAge: ageApplicability.transitionAge.applies,
        ageOfMajorityWindow: ageApplicability.ageOfMajorityWindow.applies,
        initialActivation: latestVersion.reason === "initial",
      };

      // One meeting validator for a named and an auto-selected meeting alike
      // (`lib/activation.ts`): this tenant + plan, the type this version's
      // reason requires, actually held, attendance = attended or a
      // parent-agreed excusal.
      const meetingType = MEETING_TYPE_FOR_REASON[latestVersion.reason];
      let meetingRoleSatisfied: Record<string, boolean> = {};
      if (meetingType) {
        const meetingVerdict = await resolveActivationMeeting(db, { plan, meetingType, meetingId: body.meetingId, requiredRoles: activeRules.requiredRoles });
        blocking("WAVE1-MEETING-RECORDED", !!meetingVerdict.meetingId, meetingVerdict.finding ?? undefined);
        meetingRoleSatisfied = meetingVerdict.roleSatisfied;
        // Roles an active overlay requires beyond the federal baseline are
        // enforced here (the federal evaluator below only knows its own).
        if (meetingVerdict.meetingId) {
          const federalRuleIds = new Set(FEDERAL_BASELINE_PACK.requiredRoles.map((r) => r.ruleId));
          for (const rule of activeRules.requiredRoles) {
            if (federalRuleIds.has(rule.ruleId) || (rule.meetingType !== "*" && rule.meetingType !== meetingType)) continue;
            const satisfied = meetingRoleSatisfied[rule.role] ?? false;
            checks.push({ ruleId: rule.ruleId, ruleLayer: rule.layer as ComplianceFinding["ruleLayer"], severity: rule.severity, passed: satisfied, finding: satisfied ? undefined : `Required role "${rule.role}" was not attended and has no valid excusal for the recorded meeting.` });
          }
        }
      }

      // The consents that may satisfy this activation (FB-CONSENT-*) are the
      // plan's learner's OWN (C07): scoped by tenant + learner + plan and
      // re-resolved through the canonical resolver, so a legacy row of
      // another learner carrying this plan's id never clears the gate —
      // `initial_services` is APPLIED here, and the apply must re-verify the
      // binding just as the recommendation saga does. Rows come newest-first;
      // the latest request per kind decides that kind's state — the
      // EFFECTIVE state: a grant whose bound version is stale (retired,
      // moved past, content edited after the family granted) or is not the
      // version being activated reads as `stale`, never as a standing grant.
      const consentStateByKind = effectiveConsentStateByKind(await listOwnPlanConsentsResolved(db, plan), { applyingVersionId: latestVersion.id });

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
        iepRouteLog.logger.error({ err, tenantId: plan.tenantId }, "[iep-svc] federal-baseline pack seed failed");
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
            iepRouteLog.logger.error({ err, planId, versionId: latestVersion.id }, "[iep-svc] compliance-results persistence failed");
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

      // Signatures: the shared signer policy (`lib/signer-policy.ts`) — every
      // required signer on the plan's ACTIVE roster has a valid signature
      // bound to this exact version's content hash, in the role they still
      // hold, and at least one valid signature exists on that exact content.
      // A signature for stale content never satisfies activation.
      const signerPolicy = await evaluateSignerPolicy(db, { planId, versionId: latestVersion.id, contentHash: latestVersion.contentHash });
      const signerVerdict = signerPolicyAllowsActivation(signerPolicy);
      blocking("WAVE1-SIGNATURES-VALID", signerVerdict.ok, signerVerdict.finding);

      // Implementation coverage (design handoff S12 / red-team P0-08): every
      // accommodation, service prescription, and measured goal needs a live
      // responsibility before the plan becomes accountable classroom work.
      // A prescription that NAMES a provider counts as explicitly assigned
      // and is materialized below; nothing is ever assigned from a role.
      const coverage = await previewImplementationCoverage(db, { plan, version: latestVersion, actorId: claims.sub });
      blocking(
        "JOURNEY-RESPONSIBILITIES-ASSIGNED",
        coverage.uncovered.length === 0,
        coverage.uncovered.length === 0
          ? undefined
          : `${coverage.uncovered.length} item(s) requiring an implementer have no responsibility assigned: ${coverage.uncovered.map((u) => `${u.subjectKind}:${u.summary}`).join("; ")}`,
      );
      // Structured blockers with deep links to the owning authoring section
      // (GateChecklist, Surface E) — the client renders these verbatim.
      const readinessBlockers = coverage.uncovered.map((u) => ({
        code: "responsibility_missing",
        ruleId: "JOURNEY-RESPONSIBILITIES-ASSIGNED",
        subjectKind: u.subjectKind,
        subjectId: u.subjectId,
        summary: u.summary,
        section: u.section,
        action: "responsibility.assign",
      }));

      const canActivate = checks.every((c) => c.severity !== "blocking" || c.passed);
      // What this evaluation was decided under — pinned on the response and
      // the audit record, so a later reader can tell which rule layers and
      // which learner facts produced the verdict.
      const policyReceipt = {
        appliedLayers: activeRules.appliedLayers,
        compliancePack: compliancePack ? { id: compliancePack.id, version: compliancePack.version } : null,
        transitionAgeThreshold: activeRules.transitionAgeDefault,
        applicability: {
          transitionAge: ageApplicability.transitionAge,
          ageOfMajorityWindow: ageApplicability.ageOfMajorityWindow,
          evaluatedThrough: ageApplicability.evaluatedThrough,
          unknownFacts: ageApplicability.unknownFacts,
        },
      };

      if (!canActivate || body.dryRun) {
        await emitIepAudit({
          db,
          request: req,
          eventType: canActivate ? "IEP_PLAN_READ" : "IEP_VERSION_ACTIVATION_BLOCKED",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          resourceId: planId,
          details: { dryRun: !!body.dryRun, canActivate, failedChecks: checks.filter((c) => !c.passed).map((c) => c.ruleId), uncoveredResponsibilities: coverage.uncovered.length },
        });
        return reply.send({
          canActivate,
          checks,
          policy: policyReceipt,
          readinessBlockers,
          implementation: { liveResponsibilityCount: coverage.liveResponsibilityCount, namedProviderAssignments: coverage.providerAutoAssignments.length, uncoveredCount: coverage.uncovered.length },
          plan,
          version: latestVersion,
        });
      }

      const result = await db.transaction(async (tx) => {
        // Apply-time check-AND-act for the consent rules (C07): the gate
        // above evaluated FB-CONSENT-* OUTSIDE this transaction. Re-read the
        // plan's own consent rows here `FOR SHARE` (a decision / revoke holds
        // them `FOR UPDATE`, so it serializes with this activation) and
        // re-evaluate the same rules on what is committed NOW, with the same
        // effective-state verdict as the gate. A consent revoked in between,
        // or whose binding went stale (an edit COMMITTED since the gate), is
        // seen — the plan is never activated on it.
        const lockedConsentStateByKind = effectiveConsentStateByKind(await listOwnPlanConsentsResolved(tx, plan, { lock: "share" }), { applyingVersionId: latestVersion.id });
        const consentRecheck = evaluateConsentRules({ ...evalInput, consentStateByKind: lockedConsentStateByKind });
        const consentNoLongerPassing = consentRecheck.filter((c) => c.severity === "blocking" && !c.passed);
        if (consentNoLongerPassing.length > 0) {
          return { conflict: "consent_changed" as const, detail: "A consent this activation depends on changed while the activation was being applied — re-run the activation check.", failedChecks: consentNoLongerPassing };
        }

        // Then commit through the ONE activation operation
        // (`lib/activation.ts`): it holds the version (`FOR UPDATE`, consent
        // → version → plan — the order every writer of these rows takes)
        // and requires the exact record the gate validated — still a draft,
        // same content hash — so an in-place draft edit that was IN FLIGHT
        // during the gate is seen as drift; holds the plan head; re-reads
        // the signer policy and duty coverage under those locks; and writes
        // the active pointer, the old version's disposition, the duties and
        // every outbox event atomically.
        const committed = await commitVersionActivation(tx, {
          plan,
          versionId: latestVersion.id,
          expectedContentHash: latestVersion.contentHash,
          allowedPlanStates: ACTIVATABLE_PLAN_STATES,
          expectedActiveVersionId: plan.activeVersionId ?? null,
          signatures: "required",
          actorId: claims.sub,
          authorityBasis: access.authorityBasis ?? null,
          correlationId: req.id,
          reason: `Version ${latestVersion.versionNumber} activated through the activation gate.`,
        });
        if (!committed.ok) {
          return { conflict: committed.conflict, detail: committed.detail, failedChecks: [] as typeof consentNoLongerPassing };
        }
        return { plan: committed.plan, version: committed.version, responsibilitiesDelivered: committed.responsibilitiesDelivered, carriedForward: committed.carriedForward.length };
      });

      if ("conflict" in result && result.conflict) {
        // Nothing was written (the transaction only read under its locks).
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_VERSION_ACTIVATION_BLOCKED",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          resourceId: planId,
          details: { dryRun: false, canActivate: false, reason: result.conflict, failedChecks: result.failedChecks.map((c) => c.ruleId) },
        });
        return reply.status(409).send({
          error: result.detail,
          code: "conflict",
          reason: result.conflict,
          checks: result.failedChecks,
        });
      }

      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_VERSION_ACTIVATED",
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        resourceId: latestVersion.id,
        resourceType: "sped_iep_version",
        details: { ...actionAuditStamp(access, { learnerId: plan.learnerId, planId }), contentHash: latestVersion.contentHash, responsibilitiesDelivered: result.responsibilitiesDelivered, policy: policyReceipt },
      });

      return reply.send({
        canActivate: true,
        checks,
        policy: policyReceipt,
        readinessBlockers,
        implementation: { liveResponsibilityCount: result.responsibilitiesDelivered, namedProviderAssignments: coverage.providerAutoAssignments.length, uncoveredCount: 0 },
        plan: result.plan,
        version: result.version,
        receipt: { id: latestVersion.id, actorId: claims.sub, authorityBasis: access.authorityBasis ?? null, policyVersion: access.policyVersion, at: result.version.activatedAt, contentHash: latestVersion.contentHash, responsibilitiesDelivered: result.responsibilitiesDelivered, responsibilitiesCarriedForward: result.carriedForward },
      });
    },
  );
}
