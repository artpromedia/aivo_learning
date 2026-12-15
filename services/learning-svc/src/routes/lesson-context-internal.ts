/**
 * DV2-12 (SE-03): GET /api/learning/internal/lesson-context
 *   ?tenantId=&learnerId=&refs=skillGraphId::skillId,...
 *
 * Service-to-service read-only endpoint behind the internal service token
 * (`x-service-token` + `x-internal-service: iep-svc`). Returns, per serving
 * skill reference, the learner's latest BKT mastery estimate (`p_mastery` —
 * the same 0..1 probability DV2-1 emits on `brain.mastery.updated`), when it
 * was computed, the number of independent lesson completions in the last 30
 * days (`support_level = 0` and non-barrier/non-supported outcome, distinct
 * `lesson_session_id`), and the date of last practice.
 *
 * Follows learning-svc's adult mastery read rules:
 * - learner must belong to `tenantId` (else 404);
 * - `lookupGoverningProfile` enforces `child_data_collection` consent
 *   withdrawal/expiry and guardian `changes_requested` holds (409
 *   `profile_authority_withdrawn`);
 * - reads existing tables only (`learner_skill_mastery`,
 *   `adaptive_mastery_evidence`); writes nothing.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, gte, inArray, or, isNull } from "drizzle-orm";
import { adaptiveMasteryEvidence, learners, learnerSkillMastery } from "@aivo/db";
import { matchesInternalServiceToken } from "@aivo/security";
import { learningRouteLog } from "../lib/route-log.js";
import { lookupGoverningProfile } from "../services/governing-profile-lookup.js";
import { graphSkillRefsFor } from "../services/serving-subject-graphs.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbLike = any;

export const LESSON_CONTEXT_INTERNAL_PATH = "/api/learning/internal/lesson-context";
const INTERNAL_CALLERS = new Set(["iep-svc"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const NON_INDEPENDENT_OUTCOMES = new Set([
  "access_barrier",
  "supported_mastery",
  "supported_practice",
  "participation_only",
]);

interface ParsedRef {
  skillGraphId: string;
  skillId: string;
}

function parseRefs(raw: string): ParsedRef[] {
  if (!raw || !raw.trim()) return [];
  const out: ParsedRef[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const sep = trimmed.indexOf("::");
    if (sep <= 0) continue;
    const skillGraphId = trimmed.slice(0, sep).trim();
    const skillId = trimmed.slice(sep + 2).trim();
    if (!skillGraphId || !skillId) continue;
    const key = `${skillGraphId}\0${skillId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ skillGraphId, skillId });
    if (out.length >= 50) break;
  }
  return out;
}

export interface InternalLessonContextSkillRow {
  skillGraphId: string;
  skillId: string;
  hasPractice: boolean;
  estimate: number | null;
  computedAt: string | null;
  independentCompletions30d: number;
  lastPracticedAt: string | null;
}

export function registerLessonContextInternalRoutes(app: FastifyInstance, db: DbLike): void {
  app.get(
    LESSON_CONTEXT_INTERNAL_PATH,
    {
      schema: {
        tags: ["LessonShell"],
        operationId: "getLessonContextInternal",
        querystring: {
          type: "object",
          required: ["tenantId", "learnerId", "refs"],
          properties: {
            tenantId: { type: "string" },
            learnerId: { type: "string" },
            refs: { type: "string", minLength: 1, maxLength: 4000 },
          },
        },
      },
    },
    async (request, reply) => {
      const token = request.headers["x-service-token"];
      const caller = request.headers["x-internal-service"];
      if (
        typeof caller !== "string" ||
        !INTERNAL_CALLERS.has(caller) ||
        typeof token !== "string" ||
        !matchesInternalServiceToken(token)
      ) {
        return reply.code(403).send({ code: "forbidden" });
      }

      const q = request.query as { tenantId: string; learnerId: string; refs: string };
      if (!UUID_RE.test(q.tenantId) || !UUID_RE.test(q.learnerId)) {
        return reply.code(400).send({ code: "invalid_request" });
      }
      const refs = parseRefs(q.refs);
      if (refs.length === 0) {
        return reply.code(400).send({ code: "invalid_request" });
      }

      try {
        const [learner] = await db
          .select({ id: learners.id })
          .from(learners)
          .where(and(eq(learners.id, q.learnerId), eq(learners.tenantId, q.tenantId)))
          .limit(1);
        if (!learner) {
          return reply.code(404).send({ code: "learner_not_found" });
        }

        const profileLookup = await lookupGoverningProfile(db, {
          tenantId: q.tenantId,
          learnerId: q.learnerId,
        });
        if (profileLookup.status === "authority_withdrawn") {
          return reply.code(409).send({
            code: "profile_authority_withdrawn",
            reason: profileLookup.reason,
          });
        }
        if (profileLookup.status === "temporarily_unavailable") {
          return reply.code(503).send({
            code: "profile_temporarily_unavailable",
            retryable: true,
          });
        }

        const skillIds = [...new Set(refs.map((r) => r.skillId))];
        const now = new Date();
        const cutoff30d = new Date(now.getTime() - THIRTY_DAYS_MS);

        const [masteryRows, evidenceRows] = await Promise.all([
          db
            .select({
              skillId: learnerSkillMastery.skillId,
              subject: learnerSkillMastery.subject,
              pMastery: learnerSkillMastery.pMastery,
              nObs: learnerSkillMastery.nObs,
              lastEvidenceAt: learnerSkillMastery.lastEvidenceAt,
              updatedAt: learnerSkillMastery.updatedAt,
            })
            .from(learnerSkillMastery)
            .where(
              and(
                eq(learnerSkillMastery.learnerId, q.learnerId),
                or(eq(learnerSkillMastery.tenantId, q.tenantId), isNull(learnerSkillMastery.tenantId)),
                inArray(learnerSkillMastery.skillId, skillIds),
              ),
            ),
          db
            .select({
              skillId: adaptiveMasteryEvidence.skillId,
              subjectKey: adaptiveMasteryEvidence.subjectKey,
              lessonSessionId: adaptiveMasteryEvidence.lessonSessionId,
              supportLevel: adaptiveMasteryEvidence.supportLevel,
              outcome: adaptiveMasteryEvidence.outcome,
              createdAt: adaptiveMasteryEvidence.createdAt,
            })
            .from(adaptiveMasteryEvidence)
            .where(
              and(
                eq(adaptiveMasteryEvidence.tenantId, q.tenantId),
                eq(adaptiveMasteryEvidence.learnerId, q.learnerId),
                inArray(adaptiveMasteryEvidence.skillId, skillIds),
                gte(adaptiveMasteryEvidence.createdAt, cutoff30d),
              ),
            ),
        ]);

        const skills: InternalLessonContextSkillRow[] = refs.map((ref) => {
          const matchingMastery = masteryRows.find((row: { skillId: string; subject: string }) => {
            if (row.skillId !== ref.skillId) return false;
            const emitted = graphSkillRefsFor(row.subject, row.skillId);
            return emitted.some((e) => e.skillGraphId === ref.skillGraphId && e.skillId === ref.skillId);
          });

          const matchingEvidence = evidenceRows.filter((row: { skillId: string; subjectKey: string }) => {
            if (row.skillId !== ref.skillId) return false;
            const emitted = graphSkillRefsFor(row.subjectKey, row.skillId);
            return emitted.some((e) => e.skillGraphId === ref.skillGraphId && e.skillId === ref.skillId);
          });

          const independentSessions = new Set<string>();
          let latestEvidenceMs = 0;
          for (const ev of matchingEvidence) {
            const ts = ev.createdAt ? new Date(ev.createdAt).getTime() : 0;
            if (ts > latestEvidenceMs) latestEvidenceMs = ts;
            if (ev.supportLevel === 0 && !NON_INDEPENDENT_OUTCOMES.has(String(ev.outcome))) {
              independentSessions.add(String(ev.lessonSessionId));
            }
          }

          const hasMastery = Boolean(matchingMastery && Number(matchingMastery.nObs ?? 0) > 0);
          const hasPractice = hasMastery || matchingEvidence.length > 0;
          const computedDate = matchingMastery?.lastEvidenceAt ?? matchingMastery?.updatedAt ?? null;
          const computedAt = hasMastery && computedDate ? new Date(computedDate).toISOString() : null;
          const masteryLastMs = matchingMastery?.lastEvidenceAt ? new Date(matchingMastery.lastEvidenceAt).getTime() : 0;
          const lastPracticedMs = Math.max(latestEvidenceMs, hasMastery ? masteryLastMs : 0);

          return {
            skillGraphId: ref.skillGraphId,
            skillId: ref.skillId,
            hasPractice,
            estimate: hasMastery ? Number(matchingMastery.pMastery) : null,
            computedAt,
            independentCompletions30d: independentSessions.size,
            lastPracticedAt: lastPracticedMs > 0 ? new Date(lastPracticedMs).toISOString() : null,
          };
        });

        return { skills };
      } catch (err) {
        learningRouteLog.logger.warn(
          { event: "lesson_context.unavailable", learnerId: q.learnerId, err },
          "lesson context could not be computed",
        );
        return reply.code(503).send({ code: "lesson_context_unavailable", retryable: true });
      }
    },
  );
}
