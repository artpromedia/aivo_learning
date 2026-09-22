/**
 * Immutable IEP version routes + the activation gate.
 *
 * `sped_iep_versions` rows are content-addressed snapshots (see
 * `lib/version-content.ts` for why `contentHash` is recomputed from typed
 * child rows rather than stored as raw jsonb). Activation is the ONLY
 * draft -> active path and enumerates every legal condition; a failing
 * check NEVER silently activates — it returns the full report.
 */
import { and, desc, eq, inArray, max } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import {
  spedComplianceResults,
  spedExcusals,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedMeetingParticipants,
  spedMeetings,
  spedObjectives,
  spedSignatures,
  type Database,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { requireStaffOnLearner } from "../lib/authz.js";
import { actionAuditStamp, authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { enqueueOutboxEvent } from "../lib/outbox.js";
import { assembleVersionContent, computeVersionContentHash } from "../lib/version-content.js";
import { evaluateImplementationCoverage, LIVE_RESPONSIBILITY_STATES } from "../lib/implementation.js";
import { effectiveConsentStateByKind, listOwnPlanConsentsResolved } from "../lib/consent-binding.js";
import { validateTransition } from "../domain/lifecycle.js";
import { ensureFederalBaselinePackSeeded } from "../lib/compliance-pack-seed.js";
import {
  evaluateConsentRules,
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
      const body = (req.body as { meetingId?: string; dryRun?: boolean }) ?? {};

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

      // Implementation coverage (design handoff S12 / red-team P0-08): every
      // accommodation, service prescription, and measured goal needs a live
      // responsibility before the plan becomes accountable classroom work.
      // A prescription that NAMES a provider counts as explicitly assigned
      // and is materialized below; nothing is ever assigned from a role.
      const coverage = await evaluateImplementationCoverage(db, latestVersion.id);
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
          return { conflict: "consent_changed" as const, failedChecks: consentNoLongerPassing };
        }

        // Then HOLD the version being activated (`FOR UPDATE`, consent →
        // version → plan — the order every writer of these rows takes) and
        // require it to be the record the gate validated: the content hash
        // the signature was checked against and the consent pins were
        // compared with, still a draft. The consent re-check above read the
        // version's hash without a lock, so an in-place draft edit that is
        // IN FLIGHT (its UPDATE of `content_hash` uncommitted — the section
        // / goal / prescription routes touch nothing else) is invisible to
        // it; this lock waits for that edit to commit and then reads the
        // drifted hash, so the plan is never activated on content the
        // family did not consent to and nobody signed. An edit arriving
        // second waits for this activation to commit.
        const [heldVersion] = await tx
          .select({ contentHash: spedIepVersions.contentHash, state: spedIepVersions.state })
          .from(spedIepVersions)
          .where(eq(spedIepVersions.id, latestVersion.id))
          .for("update");
        if (!heldVersion || heldVersion.contentHash !== latestVersion.contentHash || heldVersion.state !== "draft") {
          return { conflict: "content_changed" as const, failedChecks: [] as typeof consentNoLongerPassing };
        }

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
          // Stale duties end with the version (P0-08 / flow F5): every live
          // responsibility on the superseded version is closed — history
          // kept — and projection access flips immediately.
          const staleRows = await tx
            .update(spedImplementationResponsibilities)
            .set({ state: "superseded", supersededAt: new Date(), updatedBy: claims.sub, updatedAt: new Date() })
            .where(and(eq(spedImplementationResponsibilities.versionId, priorActive.id), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])))
            .returning({ id: spedImplementationResponsibilities.id, personId: spedImplementationResponsibilities.personId });
          if (staleRows.length > 0) {
            await enqueueOutboxEvent(tx, {
              eventType: "iep.responsibility.superseded",
              tenantId: plan.tenantId,
              learnerId: plan.learnerId,
              correlationId: req.id,
              payload: { versionId: priorActive.id, supersededByVersionId: latestVersion.id, responsibilityIds: staleRows.map((r) => r.id), assigneeIds: [...new Set(staleRows.map((r) => r.personId))] },
            });
          }
          await enqueueOutboxEvent(tx, {
            eventType: "iep.access.superseded",
            tenantId: plan.tenantId,
            learnerId: plan.learnerId,
            correlationId: req.id,
            payload: { subjectId: priorActive.id, subjectKind: "version", causeCode: "version_superseded", supersededByVersionId: latestVersion.id },
          });
        }
        // Materialize the explicitly named providers' responsibilities so
        // they are delivered and acknowledged like everyone else's.
        for (const auto of coverage.providerAutoAssignments) {
          await tx.insert(spedImplementationResponsibilities).values({
            tenantId: plan.tenantId,
            districtId: plan.districtId,
            schoolId: plan.schoolId,
            learnerId: plan.learnerId,
            planId,
            versionId: latestVersion.id,
            personId: auto.providerId,
            staffRole: auto.providerRole,
            subjectKind: "service_prescription",
            subjectId: auto.prescriptionId,
            subjectSummary: auto.summary,
            state: "pending_ack",
            effectiveStart: latestVersion.effectiveStart ?? auto.startDate,
            effectiveEnd: latestVersion.effectiveEnd ?? undefined,
            assignedBy: claims.sub,
            assignedAt: new Date(),
            revision: 1,
            createdBy: claims.sub,
            source: "human_entry",
          });
        }
        // Deliver: every live responsibility on the now-active version lands
        // in its assignee's inbox (one event per row, ids only).
        const delivered = await tx
          .select({ id: spedImplementationResponsibilities.id, personId: spedImplementationResponsibilities.personId, subjectKind: spedImplementationResponsibilities.subjectKind, subjectId: spedImplementationResponsibilities.subjectId, state: spedImplementationResponsibilities.state })
          .from(spedImplementationResponsibilities)
          .where(and(eq(spedImplementationResponsibilities.versionId, latestVersion.id), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])));
        for (const r of delivered) {
          await enqueueOutboxEvent(tx, {
            eventType: "iep.responsibility.assigned",
            tenantId: plan.tenantId,
            learnerId: plan.learnerId,
            correlationId: req.id,
            payload: { responsibilityId: r.id, versionId: latestVersion.id, planId, assigneeId: r.personId, subjectKind: r.subjectKind, subjectId: r.subjectId, state: r.state, delivered: true, idemKey: null },
          });
        }
        const responsibilitiesDelivered = delivered.length;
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
          payload: {
            versionId: latestVersion.id,
            planId,
            versionNumber: latestVersion.versionNumber,
            contentHash: latestVersion.contentHash,
            effectiveStart: activated!.effectiveStart ?? null,
            responsibilitiesDelivered,
            actorId: claims.sub,
            authorityBasis: access.authorityBasis ?? null,
          },
        });
        return { plan: updatedPlan, version: activated!, responsibilitiesDelivered };
      }).catch((err) => {
        if (err instanceof Error && err.message === "concurrent_plan_transition") return null;
        throw err;
      });

      if (!result) {
        return reply.status(409).send({ error: "Plan lifecycle changed concurrently — retry.", code: "conflict" });
      }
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
          error:
            result.conflict === "content_changed"
              ? "The version's content changed while the activation was being applied — re-run the activation check against the current draft."
              : "A consent this activation depends on changed while the activation was being applied — re-run the activation check.",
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
        details: { ...actionAuditStamp(access, { learnerId: plan.learnerId, planId }), contentHash: latestVersion.contentHash, responsibilitiesDelivered: result.responsibilitiesDelivered },
      });

      return reply.send({
        canActivate: true,
        checks,
        readinessBlockers,
        implementation: { liveResponsibilityCount: result.responsibilitiesDelivered, namedProviderAssignments: coverage.providerAutoAssignments.length, uncoveredCount: 0 },
        plan: result.plan,
        version: result.version,
        receipt: { id: latestVersion.id, actorId: claims.sub, authorityBasis: access.authorityBasis ?? null, policyVersion: access.policyVersion, at: result.version.activatedAt, contentHash: latestVersion.contentHash, responsibilitiesDelivered: result.responsibilitiesDelivered },
      });
    },
  );
}
