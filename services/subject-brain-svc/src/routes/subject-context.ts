import type { FastifyInstance } from "fastify";
import { buildSubjectContext } from "../services/index.js";
import type { SubjectContextRequest } from "../services/types.js";
import type { MisconceptionRepository } from "../services/misconception-repository.js";
import { refreshConsideredFromTopicMatch } from "../services/misconception-service.js";
import { requireServiceToken } from "./require-service-token.js";
import { subjectBrainRouteLog } from "../lib/route-log.js";

export interface SubjectContextRoutesOptions {
  /** Undefined when misconception persistence isn't configured — the topic-match wiring below then no-ops. */
  misconceptionRepository?: MisconceptionRepository;
}

function resolveTenantId(body: SubjectContextRequest, request: { enterpriseContext?: { tenant?: { tenantId?: string } } }): string | undefined {
  return body.tenantId ?? request.enterpriseContext?.tenant?.tenantId;
}

export function registerSubjectContextRoutes(
  app: FastifyInstance,
  options: SubjectContextRoutesOptions = {},
): void {
  app.post<{ Body: SubjectContextRequest }>(
    "/api/subject-brain/context",
    { preHandler: requireServiceToken },
    async (request, reply) => {
      const body = request.body;
      if (!body || !body.learnerId || !body.subject) {
        return reply.code(400).send({ error: "learnerId and subject are required" });
      }
      const result = buildSubjectContext(body);
      if (!result) {
        return reply.code(400).send({ error: `Unsupported subject: ${body.subject}` });
      }

      // Day-One Workstream 4 — extend the EXISTING math topic-match path:
      // reuse the SAME `misconceptionRisks` this response already computed
      // (via findMisconceptionsForTopic, in MathSubjectBrain.context) to
      // create/refresh a learner-specific `considered` hypothesis per risk,
      // instead of only returning static risk text. This never forks the
      // topic-matching logic — it consumes its output. A topic match alone
      // can only ever produce/refresh `considered` (misconception-lifecycle
      // .ts's `refreshFromTopicMatch`); real confirmation requires detector
      // evidence via POST /api/subject-brain/misconceptions/evidence.
      if (
        options.misconceptionRepository &&
        result.subject === "math" &&
        result.misconceptionRisks.length > 0
      ) {
        const tenantId = resolveTenantId(body, request);
        if (tenantId) {
          const skillId = result.relevantSkills[0] ?? `topic:${body.topic ?? "unknown"}`;
          for (const risk of result.misconceptionRisks) {
            try {
              await refreshConsideredFromTopicMatch(options.misconceptionRepository, {
                tenantId,
                learnerId: body.learnerId,
                subjectId: result.subject,
                skillId,
                misconceptionId: risk.id,
                standardRefs: result.standards.map((s) => ({ framework: s.framework, code: s.code })),
              });
            } catch (err) {
              // Soft-dependency degradation (house convention, see
              // require-service-token.ts / CURRENT_STATE_AUDIT §6): the
              // context response itself must still succeed even if
              // misconception persistence hiccups (e.g. the misconception
              // id isn't yet in the curriculum_misconceptions vocabulary
              // for a subject/topic not covered by the 0239 seed).
              subjectBrainRouteLog.logger.warn(
                { err, misconceptionId: risk.id, learnerId: body.learnerId },
                "subject-brain-svc: topic-match misconception hypothesis refresh failed",
              );
            }
          }
        }
      }

      return result;
    },
  );
}
