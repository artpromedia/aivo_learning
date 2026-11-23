/**
 * Suggestion-only "Help me write" route (`POST /api/iep/learners/:learnerId/writing-assist`).
 *
 * Scoped to the caller's live server-verified authority on the learner:
 *   1. `family_private` — authorized guardian/eligible student when no school
 *      assignment or no school IEP plan exists. Reads ONLY the approved
 *      adaptive profile (enrolledGrade distinct from instructional levels) and
 *      the caller's own caregiver observations. Never fabricates a planId or
 *      versionId.
 *   2. `school_pre_version` — school IEP plan exists (evidence gathering) with
 *      no version yet. Scoped to learner, plan, purpose, and permitted
 *      evidence (family sees shared/own items only; staff sees permitted
 *      classroom/assessment evidence).
 *   3. `school_version_bound` — plan + verified version exist. Reads version
 *      goals/accommodations/notices, approved adaptive profile, and audience-
 *      filtered observations.
 *
 * Security & honesty invariants:
 *   - NEVER creates, sends, signs, consents, or approves any official record.
 *   - `staff_response` requires live `family_request.respond` capability via
 *     `assertIepAction`; an ordinary teacher without response authority is
 *     refused (403).
 *   - Routes through the existing governed `buildAiSvcModelClient()` when a
 *     version-bound or school envelope is eligible, validating every citation
 *     against the server-retrieved reference set; degrades cleanly to an
 *     evidence-grounded or neutral starter when the model is unavailable.
 *   - Audit metadata records actor, learnerId, scope, purpose, outcome, and
 *     referenced source IDs ONLY — NEVER prompt text, free-text observations,
 *     or raw profile dumps.
 */
import { and, desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  assessmentEvidence,
  caregiverObservations,
  learnerAdaptiveProfiles,
  spedAccommodations,
  spedFamilyRequests,
  spedGoalObservations,
  spedGoals,
  spedIepPlans,
  spedIepVersions,
  spedNotices,
  type Database,
} from "@aivo/db";
import type { AgentAudience, ModelTurnRequest } from "@aivo/iep-contracts";
import { authenticate, supportReasonFrom } from "../lib/auth.js";
import { resolveIepLearnerAccess, STAFF_RELATIONSHIPS } from "../lib/authz.js";
import { assertIepAction, IEP_DENIED_MESSAGE } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { deriveAgentAudience } from "../domain/agent-audience.js";
import { buildAiSvcModelClient } from "../lib/ai-client.js";
import { truncateExcerpt } from "../lib/agent-tools.js";
import {
  ALL_WRITING_PURPOSES,
  buildDeterministicWritingSuggestion,
  extractValidatedModelSuggestion,
  isFamilyAudience,
  isPurposeAllowedForAudience,
  projectApprovedAdaptiveProfile,
  type PermittedWritingReference,
  type WritingAssistMode,
  type WritingAssistPurpose,
  type WritingAssistResponse,
  type WritingAssistScope,
} from "../domain/agent/writing-assist.js";

const writingAssistSchema = {
  tags: ["Agent"],
  params: {
    type: "object",
    required: ["learnerId"],
    properties: { learnerId: { type: "string", minLength: 1 } },
  },
  body: {
    type: "object",
    required: ["purpose", "requestId"],
    additionalProperties: false,
    properties: {
      purpose: { type: "string", enum: [...ALL_WRITING_PURPOSES] },
      mode: { type: "string", enum: ["help_write", "make_clearer"] },
      currentText: { type: "string", maxLength: 4000 },
      sectionKey: { type: "string", maxLength: 64 },
      threadRequestId: { type: "string", minLength: 1, maxLength: 64 },
      baseVersionId: { type: "string", minLength: 1, maxLength: 64 },
      language: { type: "string", maxLength: 16 },
      requestId: { type: "string", minLength: 4, maxLength: 100 },
    },
  },
} as const;

const noStore = async (_req: FastifyRequest, reply: FastifyReply) => {
  reply.header("cache-control", "private, no-store");
};

const EMPTY_UUID = "00000000-0000-0000-0000-000000000000";

export function registerWritingAssistRoutes(
  app: FastifyInstance,
  db: Database,
  opts?: { modelClient?: ReturnType<typeof buildAiSvcModelClient> },
): void {
  const modelClient = opts?.modelClient ?? buildAiSvcModelClient();

  app.post(
    "/api/iep/learners/:learnerId/writing-assist",
    { schema: writingAssistSchema, preHandler: authenticate, onRequest: noStore },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        purpose: WritingAssistPurpose;
        mode?: WritingAssistMode;
        currentText?: string;
        sectionKey?: string;
        threadRequestId?: string;
        baseVersionId?: string;
        language?: string;
        requestId: string;
      };
      const mode: WritingAssistMode = body.mode ?? "help_write";
      const currentText = (body.currentText ?? "").trim();

      // 1. Live reauthorization against the learner on every request.
      const access = await resolveIepLearnerAccess(db, claims, learnerId, {
        supportReason: supportReasonFrom(req),
      });
      if (!access.allow || !access.learner || !access.relationship) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_ACCESS_DENIED",
          tenantId: claims.tenantId ?? null,
          learnerId,
          details: { route: "writingAssist", reason: access.reason },
        });
        return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: "IEP_CAPABILITY_REQUIRED" });
      }

      const { learner } = access;
      const tenantId = learner.tenantId;
      const audience: AgentAudience = deriveAgentAudience(access.relationship, claims.role);
      const staff = access.relationships.some((r) => STAFF_RELATIONSHIPS.has(r));

      // 2. Audience-purpose enforcement.
      if (!isPurposeAllowedForAudience(body.purpose, audience)) {
        await emitIepAudit({
          db,
          request: req,
          eventType: "IEP_ACCESS_DENIED",
          tenantId,
          learnerId,
          details: { route: "writingAssist", reason: "purpose_audience_mismatch", purpose: body.purpose, audience },
        });
        return reply.status(403).send({
          error: "That writing task is not permitted for your role on this learner.",
          code: "purpose_not_allowed",
        });
      }

      // 3. Resolve actual plan & version scope — NEVER synthesize an ID.
      const [latestPlan] = learner.schoolId
        ? await db
            .select({ id: spedIepPlans.id, districtId: spedIepPlans.districtId, schoolId: spedIepPlans.schoolId, activeVersionId: spedIepPlans.activeVersionId })
            .from(spedIepPlans)
            .where(and(eq(spedIepPlans.tenantId, tenantId), eq(spedIepPlans.learnerId, learnerId)))
            .orderBy(desc(spedIepPlans.createdAt))
            .limit(1)
        : [];

      // Staff writing assistance requires an actual school assignment / plan relationship.
      if (staff && !learner.schoolId) {
        return reply.status(403).send({ error: "Staff writing assistance requires a school assignment.", code: "no_school_assignment" });
      }

      // Staff response requires explicit `family_request.respond` capability (ordinary teachers cannot impersonate case-manager responses).
      if (body.purpose === "staff_response") {
        const decision = await assertIepAction(db, claims, "family_request.respond", {
          learnerId,
          planId: latestPlan?.id,
        });
        if (!decision.allow) {
          await emitIepAudit({
            db,
            request: req,
            eventType: "IEP_ACCESS_DENIED",
            tenantId,
            learnerId,
            details: { route: "writingAssist", action: "family_request.respond", reason: decision.reason },
          });
          return reply.status(403).send({ error: IEP_DENIED_MESSAGE, code: decision.denialCode ?? "IEP_CAPABILITY_REQUIRED" });
        }
      }

      let verifiedVersionId: string | null = null;
      if (latestPlan && body.baseVersionId) {
        const [v] = await db
          .select({ id: spedIepVersions.id })
          .from(spedIepVersions)
          .where(
            and(
              eq(spedIepVersions.id, body.baseVersionId),
              eq(spedIepVersions.planId, latestPlan.id),
              eq(spedIepVersions.tenantId, tenantId),
            ),
          );
        if (!v) {
          return reply.status(400).send({ error: "baseVersionId does not belong to this learner's plan.", code: "invalid_base_version" });
        }
        verifiedVersionId = v.id;
      } else if (latestPlan?.activeVersionId) {
        verifiedVersionId = latestPlan.activeVersionId;
      }

      const scope: WritingAssistScope =
        !latestPlan || !learner.schoolId
          ? "family_private"
          : verifiedVersionId
            ? "school_version_bound"
            : "school_pre_version";

      // 4. Audience-filtered, minimum-necessary permitted source reads.
      const references: PermittedWritingReference[] = [];

      // 4a. Approved adaptive profile (only reviewStatus === 'approved' — never unapproved inferences).
      const [profileRow] = await db
        .select()
        .from(learnerAdaptiveProfiles)
        .where(
          and(
            eq(learnerAdaptiveProfiles.tenantId, tenantId),
            eq(learnerAdaptiveProfiles.learnerId, learnerId),
            eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
          ),
        )
        .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
        .limit(1);

      const profile = projectApprovedAdaptiveProfile(profileRow);
      if (profile) {
        const levelSummary = Object.entries(profile.instructionalLevels)
          .map(([k, v]) => `${k}: ${v}`)
          .join(", ");
        const excerptParts = [
          `Enrolled grade: ${profile.enrolledGrade}`,
          levelSummary ? `Instructional levels: ${levelSummary}` : "",
          profile.confirmedStrengths.length > 0 ? `Strengths: ${profile.confirmedStrengths.join(", ")}` : "",
          profile.confirmedAccommodations.length > 0 ? `Supports: ${profile.confirmedAccommodations.join(", ")}` : "",
        ].filter(Boolean);
        references.push({
          id: profile.profileId,
          kind: "adaptive_profile",
          label: `Approved learning profile v${profile.profileVersion}`,
          excerpt: truncateExcerpt(excerptParts.join(" · ")),
          date: profile.reviewedAt,
          visibility: "shared",
          revision: `v${profile.profileVersion}`,
          href: isFamilyAudience(audience)
            ? `/parent/learners/${learnerId}/learning-profile`
            : `/teacher/students/${learnerId}/adaptive`,
        });
      }

      // 4b. Parent/caregiver observations (family sees own/shared; staff sees shared caregiver observations on learner).
      const obsRows = await db
        .select()
        .from(caregiverObservations)
        .where(
          and(
            eq(caregiverObservations.tenantId, tenantId),
            eq(caregiverObservations.learnerId, learnerId),
            ...(isFamilyAudience(audience) && scope === "family_private"
              ? [eq(caregiverObservations.submittedBy, claims.sub)]
              : []),
          ),
        )
        .orderBy(desc(caregiverObservations.date))
        .limit(5);

      for (const row of obsRows) {
        references.push({
          id: row.id,
          kind: "parent_input",
          label: `Family note (${row.category})`,
          excerpt: truncateExcerpt(row.notes),
          date: row.date.toISOString().slice(0, 10),
          visibility: scope === "family_private" ? "family" : "shared",
          revision: null,
          href: null,
        });
      }

      // 4c. School-scoped evidence (ONLY when a school plan exists).
      if (latestPlan && scope !== "family_private") {
        // Released/verified goal observations (classroom notes) — non-excluded only; family never sees internal staff-only notes.
        const goalObsRows = await db
          .select()
          .from(spedGoalObservations)
          .where(and(eq(spedGoalObservations.tenantId, tenantId), eq(spedGoalObservations.learnerId, learnerId)))
          .orderBy(desc(spedGoalObservations.observedAt))
          .limit(6);

        for (const obs of goalObsRows) {
          if (obs.excludedBy) continue;
          const scorePart =
            obs.valueNumerator != null && obs.valueDenominator != null
              ? `${obs.valueNumerator} of ${obs.valueDenominator}`
              : obs.valueRaw != null
                ? String(obs.valueRaw)
                : "recorded";
          const supportPart = obs.supportDetail ? ` with ${obs.supportDetail}` : "";
          const summaryText = `${obs.instrument} (${obs.channel}${supportPart}): ${scorePart} in ${obs.setting}`;
          references.push({
            id: obs.id,
            kind: "classroom_note",
            label: `Classroom observation (${obs.instrument})`,
            excerpt: truncateExcerpt(summaryText),
            date: obs.observedAt.toISOString().slice(0, 10),
            visibility: "shared",
            revision: null,
            href: isFamilyAudience(audience)
              ? `/family/${learnerId}/progress`
              : `/teacher/implementation/${learnerId}`,
            channel: obs.channel === "independent" || obs.channel === "supported" ? obs.channel : "unknown",
            supportDetail: obs.supportDetail ?? null,
          });
        }

        // Staff-only assessment evidence (strictly excluded from family audiences).
        if (staff) {
          const assessments = await db
            .select()
            .from(assessmentEvidence)
            .where(and(eq(assessmentEvidence.tenantId, tenantId), eq(assessmentEvidence.learnerId, learnerId)))
            .orderBy(desc(assessmentEvidence.createdAt))
            .limit(5);
          for (const a of assessments) {
            references.push({
              id: a.id,
              kind: "assessment_evidence",
              label: `${a.constructId} (${a.domain})`,
              excerpt: truncateExcerpt(`${a.evidenceKind ?? "evidence"} by ${a.contributorRole}${a.independenceLevel ? ` [${a.independenceLevel}]` : ""}`),
              date: a.createdAt.toISOString().slice(0, 10),
              visibility: "staff",
              revision: null,
              href: null,
              channel: a.independenceLevel === "independent" ? "independent" : a.independenceLevel ? "supported" : "unknown",
            });
          }
        }

        // Version-bound goals, accommodations, and released notices.
        if (verifiedVersionId) {
          const [goals, accs, notices] = await Promise.all([
            db
              .select()
              .from(spedGoals)
              .where(and(eq(spedGoals.versionId, verifiedVersionId), eq(spedGoals.tenantId, tenantId), eq(spedGoals.learnerId, learnerId)))
              .limit(6),
            db
              .select()
              .from(spedAccommodations)
              .where(and(eq(spedAccommodations.versionId, verifiedVersionId), eq(spedAccommodations.tenantId, tenantId), eq(spedAccommodations.learnerId, learnerId)))
              .limit(6),
            db
              .select()
              .from(spedNotices)
              .where(and(eq(spedNotices.tenantId, tenantId), eq(spedNotices.learnerId, learnerId)))
              .orderBy(desc(spedNotices.createdAt))
              .limit(3),
          ]);

          for (const g of goals) {
            references.push({
              id: g.id,
              kind: "iep_goal",
              label: `IEP goal (${g.domain})`,
              excerpt: truncateExcerpt(g.statement),
              date: g.updatedAt.toISOString().slice(0, 10),
              visibility: "shared",
              revision: verifiedVersionId.slice(0, 8),
              href: isFamilyAudience(audience) ? `/family/${learnerId}/goals/${g.id}` : `/learners/${learnerId}/iep`,
            });
          }
          for (const a of accs) {
            references.push({
              id: a.id,
              kind: "accommodation",
              label: a.name,
              excerpt: truncateExcerpt(a.description),
              date: a.updatedAt.toISOString().slice(0, 10),
              visibility: "shared",
              revision: verifiedVersionId.slice(0, 8),
              href: isFamilyAudience(audience) ? `/parent/learners/${learnerId}/iep#supports` : `/teacher/implementation/${learnerId}`,
            });
          }
          for (const n of notices) {
            if (isFamilyAudience(audience) && (!n.issuedAt || n.deliveryState === "draft")) continue;
            references.push({
              id: n.id,
              kind: "notice",
              label: n.noticeType.replace(/_/g, " "),
              excerpt: `Notice status: ${n.deliveryState}`,
              date: (n.issuedAt ?? n.createdAt).toISOString().slice(0, 10),
              visibility: "shared",
              revision: null,
              href: isFamilyAudience(audience) ? `/family/${learnerId}/documents` : `/learners/${learnerId}/iep`,
            });
          }
        }

        // Optional authorized thread context (family sees own request; staff with respond sees learner's request).
        if (body.threadRequestId) {
          const [fr] = await db
            .select()
            .from(spedFamilyRequests)
            .where(
              and(
                eq(spedFamilyRequests.id, body.threadRequestId),
                eq(spedFamilyRequests.tenantId, tenantId),
                eq(spedFamilyRequests.learnerId, learnerId),
                ...(isFamilyAudience(audience) ? [eq(spedFamilyRequests.requesterPersonId, claims.sub)] : []),
              ),
            );
          if (fr) {
            references.push({
              id: fr.id,
              kind: "family_request",
              label: `Family request ${fr.reference} (${fr.topic})`,
              excerpt: truncateExcerpt(fr.concern),
              date: fr.createdAt.toISOString().slice(0, 10),
              visibility: "shared",
              revision: `v${fr.version}`,
              href: isFamilyAudience(audience) ? `/family/${learnerId}/requests/${fr.id}` : `/iep/family-requests`,
            });
          }
        }
      }

      // 5. Try governed ai-svc model routing when configured; fall back honestly if unavailable.
      let response: WritingAssistResponse | null = null;
      if (process.env.AI_SVC_URL && references.length > 0) {
        const modelReq: ModelTurnRequest = {
          envelope: {
            tenantId,
            districtId: latestPlan?.districtId ?? tenantId,
            schoolId: latestPlan?.schoolId ?? learner.schoolId ?? EMPTY_UUID,
            learnerId,
            audience,
            mode: isFamilyAudience(audience) ? "parent_explanation" : "iep_section_drafting",
            planId: latestPlan?.id ?? EMPTY_UUID,
            baseVersionId: verifiedVersionId ?? EMPTY_UUID,
            activeVersionId: verifiedVersionId ?? EMPTY_UUID,
            brainProfileRevisionId: profile?.profileId,
            agentProfileVersion: "writing-assist-v1",
            promptVersion: "writing-assist-v1",
            model: process.env.IEP_AGENT_MODEL || "aivo-iep-agent",
            modelVersion: "1",
            deploymentId: "iep-svc-writing-assist",
            hostingMode: "hosted",
            contractsVersion: "1",
            dataFreshAsOf: new Date().toISOString(),
            correlationId: req.id ?? randomUUID(),
          },
          mode: isFamilyAudience(audience) ? "parent_explanation" : "iep_section_drafting",
          audience,
          input: JSON.stringify({
            task: mode,
            purpose: body.purpose,
            sectionKey: body.sectionKey ?? null,
            draftText: currentText || null,
            rules: [
              "Return suggestion-only draft wording for the user to review and edit.",
              "Cite only evidence IDs provided in `evidence`.",
              "Never claim classroom notes happened at home, never generalize from diagnosis, never conflate enrolled grade with instructional level.",
              "Ask a neutral question when baseline evidence is missing; never generate consent, signature, diagnosis, eligibility, or placement decisions.",
            ],
          }),
          evidence: references.map((r) => ({
            id: r.id,
            kind: r.kind,
            label: `${r.label}${r.date ? ` (${r.date})` : ""}`,
            content: r.excerpt,
          })),
          facts: [
            { id: "scope", label: "Workspace scope", value: scope },
            { id: "purpose", label: "Field purpose", value: body.purpose },
            ...(profile ? [{ id: "enrolled_grade", label: "Enrolled grade (distinct from instructional level)", value: profile.enrolledGrade }] : []),
          ],
          allowedActions: ["draft_parent_summary", "draft_section", "answer_question", "request_additional_evidence"],
          refusalCodes: ["POL-IDEA-DX", "POL-IDEA-ELIG", "POL-IDEA-PLACE", "POL-IDEA-SERVICE", "POL-LEGAL-ADVICE", "POL-PRESSURE"],
          language: body.language,
        };

        try {
          const modelResult = await modelClient.turn(modelReq);
          const validated = extractValidatedModelSuggestion(modelResult, references);
          if (validated) {
            response = {
              scope,
              audience,
              purpose: body.purpose,
              mode,
              sourceKind: "model",
              personalized: validated.citedRefs.length > 0,
              proposedWording: validated.wording,
              references: validated.citedRefs,
              missingEvidence: validated.missing,
              disagreements: validated.disagreements,
              disclaimer:
                "Suggested wording for you to review and edit. Nothing is saved, sent, signed, or approved until you choose to submit.",
              generatedAt: new Date().toISOString(),
              requestId: body.requestId,
            };
          }
        } catch {
          // Honest fallback below — manual writing & deterministic starter stay available.
        }
      }

      if (!response) {
        response = buildDeterministicWritingSuggestion({
          scope,
          audience,
          purpose: body.purpose,
          mode,
          currentText,
          sectionKey: body.sectionKey,
          profile,
          references,
          requestId: body.requestId,
        });
      }

      // 6. Minimal audit metadata ONLY — NEVER prompt text, free-text input, or raw profile dumps.
      await emitIepAudit({
        db,
        request: req,
        eventType: "IEP_WRITING_ASSIST_GENERATED",
        tenantId,
        learnerId,
        resourceId: verifiedVersionId ?? latestPlan?.id ?? learnerId,
        resourceType: "iep_writing_assist",
        details: {
          scope,
          audience,
          purpose: body.purpose,
          mode,
          sourceKind: response.sourceKind,
          personalized: response.personalized,
          referenceIds: response.references.map((r) => r.id),
          requestId: body.requestId,
        },
      });

      return reply.send(response);
    },
  );
}
