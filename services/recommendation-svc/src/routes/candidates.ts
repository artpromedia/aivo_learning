/**
 * Candidate generation (ADR 0011 §4).
 *
 * Callable ONLY by explicitly authorized evidence-producing services — a
 * browser user must never submit raw mastery, regression, or telemetry
 * signals. Every request is validated against the authoritative learner
 * row (existence, tenant, school when supplied), the calling service must
 * be authorized for the evidence sources it reports, and signal timestamps
 * must sit inside policy. Tenant scope comes from the verified service
 * context or the learner row — the body's tenantId is only ever
 * cross-checked, never trusted.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, gt, inArray, isNotNull, lte } from "drizzle-orm";
import { adaptiveMasteryEvidence, learners, lessonSessions, type Database } from "@aivo/db";
import {
  generateRecommendations,
  type GenerateCandidatesInput,
} from "../services/recommendation-generator.js";
import {
  buildRebaselineCandidate,
  buildUpwardDeliveryCandidates,
  dedupeAgainstPending,
  type CompletedProgressionEvidence,
} from "../services/progression-candidates.js";
import type { RecommendationStore } from "../services/recommendation-store.js";
import { notifyCareTeamOfPending } from "../services/recommendation-notifier.js";
import { requireServiceFrom } from "./require-service-token.js";
import {
  validateCandidatesBody,
  validationFailedEnvelope,
  assertRegisteredPolicyVersion,
} from "../services/runtime-validation.js";
import {
  CANDIDATE_POLICY_VERSION,
  DOWNWARD_DELIVERY_POLICY_VERSION,
} from "../services/progression-candidates.js";

// Boot-time contract gate (GL-A7-4 consumed at runtime): the policy ids this
// service stamps on candidate rows must be registered in the frozen contract.
assertRegisteredPolicyVersion(CANDIDATE_POLICY_VERSION);
assertRegisteredPolicyVersion(DOWNWARD_DELIVERY_POLICY_VERSION);
import { defaultStore } from "./recommendations.js";
import { emitAuditEvent } from "@aivo/audit-svc";
import type { EvidenceSource } from "../services/types.js";
import { recommendationRouteLog } from "../lib/route-log.js";
import { INDEPENDENT_MAX_SUPPORT_LEVEL } from "../services/lesson-evidence-window.js";

export interface CandidateRouteDeps {
  store?: RecommendationStore;
  /** Drizzle handle for learner validation + notification tasks. */
  db?: Database;
  /**
   * Event-driven monitor hook: after evidence-bearing signals are
   * ingested, the Main Brain evaluates the learner (classification,
   * findings, observed-state checkpoint). Injected by the server; absent
   * in unit tests.
   */
  evaluateLearner?: (learnerId: string) => Promise<unknown>;
}

/**
 * Which evidence sources each authorized service may report. A service
 * sending a source outside its column is rejected — provenance is part of
 * the trust contract, not a label.
 */
export const AUTHORIZED_SIGNAL_SOURCES: Readonly<Record<string, readonly EvidenceSource[]>> = {
  "learning-svc": ["lesson", "baseline", "tutor_session"],
  // Problem sessions originate from lesson/homework surfaces too; the
  // verified sourceService still records who produced the evidence.
  "problem-session-svc": ["problem_session", "homework", "lesson"],
  "homework-svc": ["homework"],
  "tutor-svc": ["tutor_session"],
  "assessment-svc": ["baseline"],
  // brain-svc's on-demand /regression-check route is retired (410; E3a) —
  // the in-process Main Brain monitor below detects regression. The grant
  // stays for brain-svc's retained, gate-pinned durable signal mapping.
  "brain-svc": ["regression_check"],
  "family-svc": [
    "teacher_observation",
    "parent_observation",
    "caregiver_observation",
    "therapist_observation",
    "curriculum",
  ],
  // The in-process Main Brain monitor submits through the same validated
  // pipeline under its own identity.
  "recommendation-svc": ["monitor", "regression_check"],
};

/** Signals older than this are stale for candidate generation. */
const MAX_SIGNAL_AGE_DAYS = 45;
/** Allow modest clock skew on producers. */
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

export function signalTimestampsWithinPolicy(
  signals: Array<{ occurredAt?: string }>,
  now = new Date(),
): { ok: true } | { ok: false; detail: string } {
  for (const s of signals) {
    if (!s.occurredAt) continue; // occurredAt optional; absent = at-ingest
    const t = Date.parse(s.occurredAt);
    if (Number.isNaN(t)) return { ok: false, detail: `unparseable occurredAt: ${s.occurredAt}` };
    if (t > now.getTime() + MAX_FUTURE_SKEW_MS) {
      return { ok: false, detail: "signal timestamp in the future" };
    }
    if (now.getTime() - t > MAX_SIGNAL_AGE_DAYS * 24 * 60 * 60 * 1000) {
      return { ok: false, detail: `signal older than ${MAX_SIGNAL_AGE_DAYS} days` };
    }
  }
  return { ok: true };
}

async function loadCompletedProgressionEvidence(
  db: Database,
  learnerId: string,
  tenantId: string,
  signals: GenerateCandidatesInput["signals"],
): Promise<CompletedProgressionEvidence[]> {
  const skillIds = [...new Set(signals.flatMap((signal) => {
    const skillId = signal.metadata?.skillId;
    return signal.metric === "mastery_signal" && typeof skillId === "string" ? [skillId] : [];
  }))];
  if (skillIds.length === 0) return [];
  return db.select({
    subjectKey: adaptiveMasteryEvidence.subjectKey,
    skillId: adaptiveMasteryEvidence.skillId,
    sessionId: adaptiveMasteryEvidence.lessonSessionId,
  }).from(adaptiveMasteryEvidence)
    .innerJoin(lessonSessions, and(
      eq(lessonSessions.id, adaptiveMasteryEvidence.lessonSessionId),
      eq(lessonSessions.tenantId, adaptiveMasteryEvidence.tenantId),
      eq(lessonSessions.learnerId, adaptiveMasteryEvidence.learnerId),
    ))
    .where(and(
      eq(adaptiveMasteryEvidence.learnerId, learnerId),
      eq(adaptiveMasteryEvidence.tenantId, tenantId),
      inArray(adaptiveMasteryEvidence.skillId, skillIds),
      eq(lessonSessions.status, "COMPLETED"),
      isNotNull(lessonSessions.completedAt),
      gt(adaptiveMasteryEvidence.attempted, 0),
      gt(adaptiveMasteryEvidence.correct, 0),
      inArray(adaptiveMasteryEvidence.outcome, ["mastered_independent", "emerging", "prerequisite_gap"]),
      lte(adaptiveMasteryEvidence.supportLevel, INDEPENDENT_MAX_SUPPORT_LEVEL),
      eq(adaptiveMasteryEvidence.hintsUsed, 0),
    ));
}

export function registerCandidateRoutes(app: FastifyInstance, deps: CandidateRouteDeps = {}): void {
  const store = deps.store ?? defaultStore;

  app.post<{ Body: GenerateCandidatesInput & { tenantId?: string; schoolId?: string } }>(
    "/api/recommendations/candidates",
    { preHandler: requireServiceFrom(Object.keys(AUTHORIZED_SIGNAL_SOURCES)) },
    async (request, reply) => {
      const body = request.body;
      // GL-A7-6: full runtime validation — every signal field checked, not
      // just the container shape; failures leave as the contract envelope.
      const issues = validateCandidatesBody(body);
      if (issues.length > 0) {
        return reply.code(400).send(validationFailedEnvelope(issues));
      }
      const ctx = request.enterpriseContext;
      const serviceName = ctx?.serviceName ?? "";

      // Source authorization: the verified calling service must be allowed
      // to report every evidence source present in the batch.
      const allowedSources = new Set(AUTHORIZED_SIGNAL_SOURCES[serviceName] ?? []);
      const offending = body.signals.find(
        (s) => typeof s.source === "string" && !allowedSources.has(s.source as EvidenceSource),
      );
      if (offending) {
        return reply.code(403).send({
          error: "signal_source_not_authorized",
          detail: `Service "${serviceName}" may not report source "${offending.source}"`,
        });
      }

      // Timestamp policy.
      const tsCheck = signalTimestampsWithinPolicy(body.signals);
      if (!tsCheck.ok) {
        return reply.code(422).send({ error: "signal_timestamp_out_of_policy", detail: tsCheck.detail });
      }

      // Authoritative learner validation. A service token does NOT bypass
      // this — internal authority is not learner authority.
      let tenantId = ctx?.tenant?.tenantId ?? null;
      if (deps.db) {
        const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        if (!UUID_RE.test(body.learnerId)) {
          return reply.code(404).send({ error: "Learner not found" });
        }
        const [row] = (await (deps.db as any)
          .select({ tenantId: learners.tenantId, schoolId: learners.schoolId })
          .from(learners)
          .where(eq(learners.id, body.learnerId))) as Array<{
          tenantId: string;
          schoolId: string | null;
        }>;
        if (!row) {
          return reply.code(404).send({ error: "Learner not found" });
        }
        // The learner row is authoritative for tenancy. A caller-supplied
        // scope (header or body) must MATCH it; mismatch is a hard error.
        if (tenantId && row.tenantId !== tenantId) {
          return reply.code(403).send({ error: "Learner does not belong to caller tenant scope" });
        }
        if (body.tenantId && body.tenantId !== row.tenantId) {
          return reply.code(403).send({ error: "Body tenantId does not match learner tenant" });
        }
        if (body.schoolId && row.schoolId && body.schoolId !== row.schoolId) {
          return reply.code(403).send({ error: "Body schoolId does not match learner school" });
        }
        tenantId = row.tenantId;
      } else if (!tenantId) {
        tenantId = body.tenantId ?? null;
      }
      if (!tenantId) {
        return reply.code(400).send({ error: "tenant scope unresolvable for learner" });
      }

      // Static support candidates + dynamic progression candidates, deduped
      // against open rows so per-lesson signal streams cannot spam parents.
      const rebaseline = buildRebaselineCandidate(body);
      const completedEvidence = deps.db
        ? await loadCompletedProgressionEvidence(deps.db, body.learnerId, tenantId, body.signals)
        : [];
      const candidates = [
        ...generateRecommendations(body),
        ...buildUpwardDeliveryCandidates(body, completedEvidence),
        ...(rebaseline ? [rebaseline] : []),
      ].map((rec) => ({ ...rec, tenantId: tenantId! }));
      const existing = await store.listByLearner(body.learnerId);
      const recommendations = dedupeAgainstPending(candidates, existing);
      const persisted = [];
      for (const rec of recommendations) {
        persisted.push(await store.create(rec));
      }
      if (persisted.length > 0) {
        void emitAuditEvent({
          tenantId,
          actorRole: "service",
          action: "profile_recommendations_generated",
          resourceType: "profile_recommendation",
          learnerId: body.learnerId,
          metadata: {
            sourceService: serviceName,
            count: persisted.length,
            recommendationIds: persisted.map((r) => r.id),
            types: persisted.map((r) => r.type),
            correlationId: ctx?.correlationId,
          },
        });
        if (deps.db) {
          // Durable care-team tasks + channel delivery; failures persist on
          // the task rows, never silently dropped.
          await notifyCareTeamOfPending(deps.db, recommendationRouteLog.logger, {
            learnerId: body.learnerId,
            recommendations: persisted,
          });
        }
      }
      // Event-driven Main Brain evaluation. Awaited: delivery to this route
      // is outbox-retried by producers, so a failure here is retried too.
      if (deps.evaluateLearner && serviceName !== "recommendation-svc") {
        try {
          await deps.evaluateLearner(body.learnerId);
        } catch (err) {
          recommendationRouteLog.logger.warn(
            { err },
            "[candidates] event-driven monitor evaluation failed (will reconcile on sweep)",
          );
        }
      }
      return { recommendations: persisted, tenantId };
    },
  );
}
