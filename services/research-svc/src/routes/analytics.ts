/**
 * research-svc analytics routes.
 *
 * Honesty rules (F4): every figure here is either COMPUTED from a real
 * source in the database or reported as `null` with `status: "unavailable"`
 * and a reason. No literal placeholders. Nothing here computes growth,
 * improvement or any other efficacy-shaped figure — those are measured
 * only under a pre-declared protocol (routes/measurement.ts) and the
 * public `efficacy-metrics` claim stays withdrawn.
 *
 * Access: PLATFORM_ADMIN sees the platform; DISTRICT_ADMIN sees its own
 * tenant only (every query is scoped). Other roles are refused.
 */
import { FastifyInstance } from "fastify";
import { consents, learners, tutorSessions, lessonSessions, learnerSkillMastery } from "@aivo/db";
import { verifyJWT, keyringFromEnv, pseudonymFor } from "@aivo/security";
import { count, countDistinct, sql, eq, and, gte, avg, isNull } from "drizzle-orm";
import { emitMeasurementAudit } from "../lib/audit.js";
import { getProtocol, governanceRefsIssues, type ProtocolRow } from "../services/measurement/protocols.js";
import {
  listCohortsSchema,
  engagementMetricsSchema,
  masteryMetricsSchema,
  exportAnonymizedSchema,
  listReportsSchema,
} from "./schemas.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

export interface ResearchUser {
  sub: string;
  role: string;
  tenantId?: string;
  /** null = platform-wide; a uuid = scoped to this tenant. */
  tenantScope: string | null;
}

/**
 * Research access gate: PLATFORM_ADMIN platform-wide, DISTRICT_ADMIN for its
 * own tenant only. Attaches `req.user` with the resolved tenant scope.
 */
export async function requireResearchAccess(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7), { audience: BEARER_AUDIENCE });
    if (payload.role === "PLATFORM_ADMIN") {
      req.user = { ...payload, tenantScope: null } satisfies ResearchUser;
      return;
    }
    if (payload.role === "DISTRICT_ADMIN") {
      if (!payload.tenantId) return reply.status(403).send({ error: "Research access requires a tenant scope" });
      req.user = { ...payload, tenantScope: payload.tenantId } satisfies ResearchUser;
      return;
    }
    return reply.status(403).send({ error: "Research access requires admin role" });
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

const PERIOD_DAYS = 30;
const FUNCTIONING_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESEARCH_CONSENT_TYPE = "research_participation";

/**
 * A protocol releases functioningLevel only when it is an active (or amended)
 * research study whose governance refs pass activation rules (research
 * consent purpose + ethics approval) and whose population lists the field
 * in `exportFields`.
 */
export function protocolReleasesFunctioningLevel(
  p: Pick<ProtocolRow, "status" | "purpose" | "governanceRefs" | "population">,
): boolean {
  if (p.status !== "active" && p.status !== "amended") return false;
  if (p.purpose !== "research_study" || governanceRefsIssues(p).length > 0) return false;
  const population = p.population as { exportFields?: unknown } | null;
  return Array.isArray(population?.exportFields) && population.exportFields.includes("functioningLevel");
}

function periodStart(): Date {
  return new Date(Date.now() - PERIOD_DAYS * 24 * 60 * 60 * 1000);
}

function num(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round(v: number | null, places = 3): number | null {
  return v === null ? null : Math.round(v * 10 ** places) / 10 ** places;
}

/**
 * Round 2 / R: in a tenant-scoped read the district is the subject, so a
 * learner released from it (left / graduated) is excluded — their activity
 * continues in the district tenant (the learner row is not moved) but is the
 * family's. Platform-scoped reads keep every learner.
 */
function notReleasedLearner(learnerColumn: any, tenantId: string) {
  return sql`(${learnerColumn} IS NULL OR NOT EXISTS (
    SELECT 1 FROM learners rl
     WHERE rl.id = ${learnerColumn} AND rl.tenant_id = ${tenantId} AND rl.district_released_at IS NOT NULL
  ))`;
}

export function registerAnalyticsRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/research/cohorts",
    { schema: listCohortsSchema, preHandler: requireResearchAccess },
    async (request) => {
      const user = (request as any).user as ResearchUser;
      // Round 2 / R: a tenant-scoped read is about the district — learners
      // released from it (left / graduated) are not in its cohorts.
      const scope = user.tenantScope
        ? and(eq(learners.tenantId, user.tenantScope), isNull(learners.districtReleasedAt))
        : undefined;
      // Cohorts are the governed functioning levels, counted from the
      // learner ledger — never inferred from behaviour.
      const rows: Array<{ level: string | null; n: number }> = await db
        .select({ level: learners.functioningLevel, n: count() })
        .from(learners)
        .where(scope)
        .groupBy(learners.functioningLevel);
      const byLevel = new Map(rows.map((r) => [r.level ?? "STANDARD", Number(r.n)]));
      const total = rows.reduce((a, r) => a + Number(r.n), 0);
      return {
        asOf: new Date().toISOString(),
        scope: user.tenantScope ? "tenant" : "platform",
        cohorts: [
          { id: "all", name: "All Learners", count: total },
          ...FUNCTIONING_LEVELS.map((level) => ({
            id: `functioning_level:${level}`,
            name: `Functioning level - ${level.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}`,
            count: byLevel.get(level) ?? 0,
          })),
        ],
      };
    },
  );

  app.get(
    "/api/research/metrics/engagement",
    { schema: engagementMetricsSchema, preHandler: requireResearchAccess },
    async (request) => {
      const user = (request as any).user as ResearchUser;
      const since = periodStart();
      const tutorScope = user.tenantScope
        ? and(eq(tutorSessions.tenantId, user.tenantScope), notReleasedLearner(tutorSessions.learnerId, user.tenantScope))
        : undefined;
      const lessonScope = user.tenantScope
        ? and(eq(lessonSessions.tenantId, user.tenantScope), notReleasedLearner(lessonSessions.learnerId, user.tenantScope))
        : undefined;

      const [tutor] = await db
        .select({
          total: count(),
          learners: countDistinct(tutorSessions.learnerId),
          // Duration is only meaningful where a positive duration was recorded.
          avgDurationSeconds: sql<string | null>`avg(nullif(${tutorSessions.durationSeconds}, 0))`,
        })
        .from(tutorSessions)
        .where(and(gte(tutorSessions.startedAt, since), tutorScope));
      const [lesson] = await db
        .select({
          total: count(),
          completed: sql<string>`count(*) filter (where ${lessonSessions.status} = 'COMPLETED')`,
        })
        .from(lessonSessions)
        .where(and(gte(lessonSessions.startedAt, since), lessonScope));

      const totalSessions = Number(tutor?.total ?? 0);
      const distinctLearners = Number(tutor?.learners ?? 0);
      const avgDurationSeconds = num(tutor?.avgDurationSeconds);
      const lessonTotal = Number(lesson?.total ?? 0);
      const lessonCompleted = Number(lesson?.completed ?? 0);

      const avgSessionDurationMin = avgDurationSeconds === null ? null : round(avgDurationSeconds / 60);
      const avgSessionsPerLearnerPerWeek =
        distinctLearners === 0 ? null : round(totalSessions / distinctLearners / (PERIOD_DAYS / 7));
      const completionRate = lessonTotal === 0 ? null : round(lessonCompleted / lessonTotal);

      return {
        asOf: new Date().toISOString(),
        period: `${PERIOD_DAYS}d`,
        scope: user.tenantScope ? "tenant" : "platform",
        totalSessions,
        avgSessionDurationMin,
        avgSessionsPerLearnerPerWeek,
        completionRate,
        status: {
          totalSessions: { status: "actual", source: "tutor_sessions (period)" },
          avgSessionDurationMin:
            avgSessionDurationMin === null
              ? { status: "unavailable", reason: "no tutor session in the period recorded a duration" }
              : { status: "actual", source: "tutor_sessions.duration_seconds (period, recorded durations only)" },
          avgSessionsPerLearnerPerWeek:
            avgSessionsPerLearnerPerWeek === null
              ? { status: "unavailable", reason: "no tutor sessions in the period" }
              : { status: "actual", source: "tutor_sessions per distinct learner per week (period)" },
          completionRate:
            completionRate === null
              ? { status: "unavailable", reason: "no lesson sessions in the period" }
              : { status: "actual", source: "lesson_sessions.status = COMPLETED over lesson sessions started in the period" },
        },
      };
    },
  );

  app.get(
    "/api/research/metrics/mastery",
    { schema: masteryMetricsSchema, preHandler: requireResearchAccess },
    async (request) => {
      const user = (request as any).user as ResearchUser;
      const scope = user.tenantScope
        ? and(
            eq(learnerSkillMastery.tenantId, user.tenantScope),
            notReleasedLearner(learnerSkillMastery.learnerId, user.tenantScope),
          )
        : undefined;
      // Descriptive per-subject state from the mastery ledger: the mean BKT
      // posterior over (learner, skill) rows that carry evidence. This is a
      // snapshot, not a change over time.
      const rows: Array<{ subject: string; avgMastery: string | null; rows: number; learners: number }> = await db
        .select({
          subject: learnerSkillMastery.subject,
          avgMastery: avg(learnerSkillMastery.pMastery),
          rows: count(),
          learners: countDistinct(learnerSkillMastery.learnerId),
        })
        .from(learnerSkillMastery)
        .where(and(sql`${learnerSkillMastery.nObs} > 0`, scope))
        .groupBy(learnerSkillMastery.subject)
        .orderBy(learnerSkillMastery.subject);

      const subjectBreakdown: Record<string, { avgMastery: number | null; growth: null; learners: number; status: Record<string, unknown> }> = {};
      for (const r of rows) {
        subjectBreakdown[r.subject] = {
          avgMastery: round(num(r.avgMastery)),
          // Growth is an efficacy-shaped figure; it is never computed here.
          growth: null,
          learners: Number(r.learners),
          status: {
            avgMastery: { status: "actual", source: "learner_skill_mastery.p_mastery snapshot (rows with evidence)" },
            growth: { status: "unavailable", reason: "growth is measured only under a pre-declared protocol (/api/research/measurement); efficacy-metrics claim is withdrawn" },
          },
        };
      }
      return {
        asOf: new Date().toISOString(),
        period: `${PERIOD_DAYS}d`,
        scope: user.tenantScope ? "tenant" : "platform",
        avgMasteryGrowth: null,
        status: {
          avgMasteryGrowth: {
            status: "unavailable",
            reason: "growth is measured only under a pre-declared protocol (/api/research/measurement); efficacy-metrics claim is withdrawn",
          },
        },
        subjectBreakdown,
      };
    },
  );

  app.get(
    "/api/research/export/anonymized",
    { schema: exportAnonymizedSchema, preHandler: requireResearchAccess },
    async (request, reply) => {
      // Pseudonymization is keyed (GL-A3-5). No keyring ⇒ no export — never
      // fall back to positional or unkeyed identifiers.
      const keyring = keyringFromEnv();
      if (!keyring) {
        return reply.status(503).send({
          unavailable: {
            state: "unavailable",
            capabilityId: "research-svc.export-anonymized",
            reasonCodes: ["pseudonym-keyring-not-configured"],
            fallback: "none",
          },
        });
      }

      // Tenant scoping: only PLATFORM_ADMIN exports across tenants; a
      // district admin's export is limited to their own tenant.
      const user = (request as any).user as ResearchUser;
      const scopedToTenant = user.tenantScope ?? undefined;

      // functioningLevel is a disability-adjacent attribute: exported only
      // under a governed research protocol that lists it explicitly.
      const protocolId = (request.query as { protocolId?: unknown } | undefined)?.protocolId;
      let includeFunctioningLevel = false;
      if (protocolId !== undefined) {
        if (typeof protocolId !== "string" || !UUID_RE.test(protocolId)) {
          return reply.status(400).send({ error: "protocolId must be a UUID" });
        }
        const protocol = await getProtocol(db, protocolId);
        if (!protocol || (scopedToTenant && protocol.tenantId && protocol.tenantId !== scopedToTenant)) {
          return reply.status(404).send({ error: "protocol not found" });
        }
        includeFunctioningLevel = protocolReleasesFunctioningLevel(protocol);
      }

      // Only learners with an active, currently effective research_participation
      // consent on the canonical ledger are exported. Consent timestamps are
      // UTC wall-clock `timestamp without time zone`.
      const consented = sql`exists (
        select 1 from ${consents}
         where ${consents.subjectId} = ${learners.id}
           and ${consents.consentType} = ${RESEARCH_CONSENT_TYPE}
           and ${consents.granted} = true
           and ${consents.revokedAt} is null
           and (${consents.effectiveFrom} is null or ${consents.effectiveFrom} <= timezone('utc', now()))
           and (${consents.effectiveUntil} is null or ${consents.effectiveUntil} > timezone('utc', now()))
      )`;
      const rows = await db
        .select({
          id: learners.id,
          tenantId: learners.tenantId,
          functioningLevel: learners.functioningLevel,
          createdAt: learners.createdAt,
        })
        .from(learners)
        .where(
          scopedToTenant
            ? and(eq(learners.tenantId, scopedToTenant), isNull(learners.districtReleasedAt), consented)
            : consented,
        );

      // Stable keyed pseudonyms, tenant-scoped so two tenants' exports can
      // never be joined; sorted so row order stops mirroring insertion order.
      const anonymized = rows
        .map((l: any) => ({
          participantId: pseudonymFor(l.id, `research-export:${l.tenantId}`, keyring),
          ...(includeFunctioningLevel ? { functioningLevel: l.functioningLevel || "STANDARD" } : {}),
          enrolledAt: l.createdAt,
        }))
        .sort((a: any, b: any) => a.participantId.localeCompare(b.participantId));
      const fields = includeFunctioningLevel
        ? ["participantId", "functioningLevel", "enrolledAt"]
        : ["participantId", "enrolledAt"];

      // Access audit: scope and shape only, never exported rows.
      await emitMeasurementAudit({
        db,
        request,
        eventType: "RESEARCH_ANONYMIZED_EXPORT_ACCESSED",
        resourceType: "research_export",
        tenantId: scopedToTenant ?? null,
        resourceId: typeof protocolId === "string" ? protocolId : null,
        actor: { actorId: user.sub, role: user.role },
        details: {
          scope: scopedToTenant ? "tenant" : "platform",
          consentType: RESEARCH_CONSENT_TYPE,
          participantCount: anonymized.length,
          fields,
        },
      });

      reply.header("Content-Type", "application/json");
      reply.header("Content-Disposition", "attachment; filename=aivo-research-export.json");
      return {
        format: "AIVO_RESEARCH_EXPORT_v1",
        exportedAt: new Date().toISOString(),
        consentType: RESEARCH_CONSENT_TYPE,
        fields,
        participants: anonymized,
      };
    },
  );

  app.get(
    "/api/research/reports",
    { schema: listReportsSchema, preHandler: requireResearchAccess },
    async () => {
      return { reports: [] };
    },
  );
}
