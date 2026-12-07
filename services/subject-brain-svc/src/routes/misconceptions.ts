/**
 * Learner-specific misconception hypothesis lifecycle — internal HTTP
 * surface (Day-One Workstream 4). Adult/internal plane only: every route
 * here is service-token guarded and returns internal ids/reason codes —
 * no learner-safe copy, no "diagnosis" language. A learner-facing surface
 * would translate these into the UI's "AIVO is checking an idea" copy
 * (packet §6.3); that translation is out of scope here.
 *
 * Routes:
 *   POST /api/subject-brain/misconceptions/evidence
 *     Detector ingestion seam. Any evidence-producing detector (math work
 *     recognizer, science reasoning analyzer, a future distractor-pattern
 *     detector, subject-brain's own topic-match refresh) reports one
 *     evidence point here; the lifecycle engine decides the resulting
 *     status. Idempotent on (tenantId, misconceptionId, skillId,
 *     learnerId, evidenceId).
 *   GET /api/subject-brain/misconceptions
 *     Tenant-scoped learner hypothesis list, optional status filter.
 *   GET /api/subject-brain/misconceptions/:id
 *     Single hypothesis with its full evidence + transition-audit chain.
 *   POST /api/subject-brain/misconceptions/:id/remediation
 *     Explicit remediation start (requires an evidence-backed status).
 *   POST /api/subject-brain/misconceptions/:id/verify
 *     Delayed-verification resolution (the only path to `resolved`).
 */
import type { FastifyInstance } from "fastify";
import { lessonMisconceptionEntry } from "@aivo/db";
import { audited } from "@aivo/audit-client";
import {
  getHypothesisWithEvidenceChain,
  ingestDetectorEvidence,
  listLearnerHypotheses,
  resolveWithDelayedVerification,
  startHypothesisRemediation,
  type DetectorEvidenceInput,
} from "../services/misconception-service.js";
import type { MisconceptionRepository } from "../services/misconception-repository.js";
import {
  MISCONCEPTION_EVIDENCE_SPECIFICITIES,
  MISCONCEPTION_HYPOTHESIS_STATUSES,
  type MisconceptionEvidenceSpecificity,
  type MisconceptionHypothesisStatus,
} from "../services/misconception-types.js";
import { requireServiceToken } from "./require-service-token.js";

export interface MisconceptionRoutesOptions {
  /** Undefined when no persistence is configured — routes 503 (fail-closed, never fabricated). */
  repository: MisconceptionRepository | undefined;
}

function isSpecificity(v: unknown): v is MisconceptionEvidenceSpecificity {
  return typeof v === "string" && (MISCONCEPTION_EVIDENCE_SPECIFICITIES as readonly string[]).includes(v);
}

function isStatus(v: unknown): v is MisconceptionHypothesisStatus {
  return typeof v === "string" && (MISCONCEPTION_HYPOTHESIS_STATUSES as readonly string[]).includes(v);
}

const UNCONFIGURED = { error: "subject-brain-svc: misconception persistence is not configured (DATABASE_URL unset)" };

interface EvidenceBody {
  tenantId?: string;
  learnerId?: string;
  subjectId?: string;
  skillId?: string;
  standardRefs?: { framework: string; code: string }[];
  misconceptionId?: string;
  evidenceId?: string;
  sessionId?: string | null;
  sourceService?: string | null;
  reasonCode?: string | null;
  detectorVersion?: string | null;
  specificity?: string;
  isContradiction?: boolean;
  isAccessBarrier?: boolean;
  observedAt?: string;
}

export function registerMisconceptionRoutes(app: FastifyInstance, options: MisconceptionRoutesOptions): void {
  const { repository } = options;

  app.post<{ Body: EvidenceBody }>(
    "/api/subject-brain/misconceptions/evidence",
    {
      preHandler: requireServiceToken,
      // Hash-chained audit event per mutation (auto-emitted onResponse by the
      // registerAuditHook wiring in server.ts): actor = the calling service
      // identity from the enterprise auth context, outcome from the status
      // code. Ids only in details — never free text.
      ...audited("subject_brain.misconception.evidence_ingested", {
        entityType: "misconception_hypothesis",
        entityId: (req) => (req.body as EvidenceBody | undefined)?.misconceptionId,
        details: (req) => {
          const b = req.body as EvidenceBody | undefined;
          return {
            tenantId: b?.tenantId,
            learnerId: b?.learnerId,
            skillId: b?.skillId,
            evidenceId: b?.evidenceId,
            sourceService: b?.sourceService,
          };
        },
        detailsAllowlist: ["tenantId", "learnerId", "skillId", "evidenceId", "sourceService"],
      }),
    },
    async (request, reply) => {
      if (!repository) return reply.code(503).send(UNCONFIGURED);
      const b = request.body;
      const required: (keyof EvidenceBody)[] = [
        "tenantId",
        "learnerId",
        "subjectId",
        "skillId",
        "misconceptionId",
        "evidenceId",
      ];
      const missing = required.filter((k) => !b?.[k]);
      if (!b || missing.length > 0) {
        return reply.code(400).send({ error: `missing required field(s): ${missing.join(", ")}` });
      }
      if (!isSpecificity(b.specificity)) {
        return reply.code(400).send({ error: "specificity must be one of low|medium|high" });
      }

      const input: DetectorEvidenceInput = {
        tenantId: b.tenantId!,
        learnerId: b.learnerId!,
        subjectId: b.subjectId!,
        skillId: b.skillId!,
        standardRefs: b.standardRefs,
        misconceptionId: b.misconceptionId!,
        evidenceId: b.evidenceId!,
        sessionId: b.sessionId ?? null,
        sourceService: b.sourceService ?? null,
        reasonCode: b.reasonCode ?? null,
        detectorVersion: b.detectorVersion ?? null,
        specificity: b.specificity,
        isContradiction: b.isContradiction ?? false,
        isAccessBarrier: b.isAccessBarrier ?? false,
        observedAt: b.observedAt ? new Date(b.observedAt) : undefined,
      };

      const lessonDetector = input.detectorVersion === "lesson-shell-answer/1" || input.detectorVersion === "subject-checker/1";
      if (input.sourceService === "learning-svc" && lessonDetector) {
        const entry = lessonMisconceptionEntry(input.reasonCode, input.subjectId);
        if (!entry || entry.id !== input.misconceptionId) {
          return reply.code(422).send({ error: "unregistered_lesson_misconception" });
        }
        if (!input.isAccessBarrier) await repository.ensureLessonMisconception?.(entry);
      }
      const outcome = await ingestDetectorEvidence(repository, input);
      return reply.send({
        accepted: outcome.accepted,
        rejectionReason: outcome.rejectionReason,
        idempotentReplay: outcome.idempotentReplay,
        hypothesis: outcome.hypothesis
          ? { id: outcome.hypothesis.id, ...outcome.hypothesis.identity, ...outcome.hypothesis.snapshot }
          : null,
      });
    },
  );

  app.get<{ Querystring: { tenantId?: string; learnerId?: string; status?: string } }>(
    "/api/subject-brain/misconceptions",
    { preHandler: requireServiceToken },
    async (request, reply) => {
      if (!repository) return reply.code(503).send(UNCONFIGURED);
      const { tenantId, learnerId, status } = request.query ?? {};
      if (!tenantId || !learnerId) {
        return reply.code(400).send({ error: "tenantId and learnerId are required" });
      }
      if (status !== undefined && !isStatus(status)) {
        return reply.code(400).send({ error: `status must be one of ${MISCONCEPTION_HYPOTHESIS_STATUSES.join("|")}` });
      }
      const rows = await listLearnerHypotheses(repository, tenantId, learnerId, status);
      return reply.send({
        hypotheses: rows.map((r) => ({ id: r.id, ...r.identity, ...r.snapshot })),
      });
    },
  );

  app.get<{ Params: { id: string }; Querystring: { tenantId?: string } }>(
    "/api/subject-brain/misconceptions/:id",
    { preHandler: requireServiceToken },
    async (request, reply) => {
      if (!repository) return reply.code(503).send(UNCONFIGURED);
      const { tenantId } = request.query ?? {};
      if (!tenantId) return reply.code(400).send({ error: "tenantId is required" });
      const found = await getHypothesisWithEvidenceChain(repository, tenantId, request.params.id);
      if (!found) return reply.code(404).send({ error: "not_found" });
      return reply.send({
        hypothesis: { id: found.hypothesis.id, ...found.hypothesis.identity, ...found.hypothesis.snapshot },
        evidence: found.evidence,
        events: found.events,
      });
    },
  );

  app.post<{
    Params: { id: string };
    Body: { tenantId?: string; remediationRecipeId?: string; remediationVersion?: string; verificationDueAt?: string };
  }>(
    "/api/subject-brain/misconceptions/:id/remediation",
    {
      preHandler: requireServiceToken,
      ...audited("subject_brain.misconception.remediation_started", {
        entityType: "misconception_hypothesis",
        entityId: (req) => (req.params as { id?: string } | undefined)?.id,
        details: (req) => {
          const b = req.body as { tenantId?: string; remediationRecipeId?: string } | undefined;
          return { tenantId: b?.tenantId, remediationRecipeId: b?.remediationRecipeId };
        },
        detailsAllowlist: ["tenantId", "remediationRecipeId"],
      }),
    },
    async (request, reply) => {
      if (!repository) return reply.code(503).send(UNCONFIGURED);
      const { tenantId, remediationRecipeId, remediationVersion, verificationDueAt } = request.body ?? {};
      if (!tenantId || !remediationRecipeId || !remediationVersion || !verificationDueAt) {
        return reply
          .code(400)
          .send({ error: "tenantId, remediationRecipeId, remediationVersion, verificationDueAt are required" });
      }
      const result = await startHypothesisRemediation(repository, {
        tenantId,
        hypothesisId: request.params.id,
        remediationRecipeId,
        remediationVersion,
        verificationDueAt: new Date(verificationDueAt),
      });
      if (!result.ok) return reply.code(422).send({ error: result.error });
      return reply.send({ hypothesis: { id: result.hypothesis.id, ...result.hypothesis.identity, ...result.hypothesis.snapshot } });
    },
  );

  app.post<{ Params: { id: string }; Body: { tenantId?: string; verificationEvidenceId?: string } }>(
    "/api/subject-brain/misconceptions/:id/verify",
    {
      preHandler: requireServiceToken,
      ...audited("subject_brain.misconception.verified", {
        entityType: "misconception_hypothesis",
        entityId: (req) => (req.params as { id?: string } | undefined)?.id,
        details: (req) => {
          const b = req.body as { tenantId?: string; verificationEvidenceId?: string } | undefined;
          return { tenantId: b?.tenantId, verificationEvidenceId: b?.verificationEvidenceId };
        },
        detailsAllowlist: ["tenantId", "verificationEvidenceId"],
      }),
    },
    async (request, reply) => {
      if (!repository) return reply.code(503).send(UNCONFIGURED);
      const { tenantId, verificationEvidenceId } = request.body ?? {};
      if (!tenantId || !verificationEvidenceId) {
        return reply.code(400).send({ error: "tenantId and verificationEvidenceId are required" });
      }
      const result = await resolveWithDelayedVerification(repository, {
        tenantId,
        hypothesisId: request.params.id,
        verificationEvidenceId,
      });
      if (!result.ok) return reply.code(422).send({ error: result.error });
      return reply.send({ hypothesis: { id: result.hypothesis.id, ...result.hypothesis.identity, ...result.hypothesis.snapshot } });
    },
  );
}
