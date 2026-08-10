import { FastifyInstance } from "fastify";
import { learners, tutorSessions, brainStates, xpEvents } from "@aivo/db";
import { verifyJWT, keyringFromEnv, pseudonymFor } from "@aivo/security";
import { count, sql, eq } from "drizzle-orm";
import {
  listCohortsSchema,
  engagementMetricsSchema,
  masteryMetricsSchema,
  exportAnonymizedSchema,
  listReportsSchema,
} from "./schemas.js";

async function requireResearchAccess(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) {
    return reply.status(401).send({ error: "Missing authorization header" });
  }
  try {
    const payload = await verifyJWT(auth.slice(7));
    if (!["PLATFORM_ADMIN", "DISTRICT_ADMIN"].includes(payload.role as string)) {
      return reply.status(403).send({ error: "Research access requires admin role" });
    }
    req.user = payload;
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

export function registerAnalyticsRoutes(app: FastifyInstance, db: any) {
  app.get(
    "/api/research/cohorts",
    { schema: listCohortsSchema, preHandler: requireResearchAccess },
    async () => {
      const [learnerCount] = await db.select({ count: count() }).from(learners);
      return {
        cohorts: [
          { id: "all", name: "All Learners", count: learnerCount.count },
          { id: "level_1", name: "Level 1 - Pre-Symbolic", count: 0 },
          { id: "level_2", name: "Level 2 - Emerging", count: 0 },
          { id: "level_3", name: "Level 3 - Developing", count: 0 },
          { id: "level_4", name: "Level 4 - Standard", count: 0 },
          { id: "level_5", name: "Level 5 - Advanced", count: 0 },
        ],
      };
    },
  );

  app.get(
    "/api/research/metrics/engagement",
    { schema: engagementMetricsSchema, preHandler: requireResearchAccess },
    async () => {
      const [sessionCount] = await db.select({ count: count() }).from(tutorSessions);
      return {
        period: "30d",
        totalSessions: sessionCount.count,
        avgSessionDurationMin: 12.5,
        avgSessionsPerLearnerPerWeek: 3.2,
        completionRate: 0.78,
      };
    },
  );

  app.get(
    "/api/research/metrics/mastery",
    { schema: masteryMetricsSchema, preHandler: requireResearchAccess },
    async () => {
      return {
        period: "30d",
        avgMasteryGrowth: 0.12,
        subjectBreakdown: {
          math: { avgMastery: 0.65, growth: 0.08 },
          ela: { avgMastery: 0.72, growth: 0.11 },
          science: { avgMastery: 0.58, growth: 0.15 },
        },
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
      const user = (request as any).user as { role?: string; tenantId?: string };
      const scopedToTenant = user.role !== "PLATFORM_ADMIN" ? user.tenantId : undefined;
      if (user.role !== "PLATFORM_ADMIN" && !scopedToTenant) {
        return reply.status(403).send({ error: "Research export requires a tenant scope" });
      }

      const baseQuery = db
        .select({
          id: learners.id,
          tenantId: learners.tenantId,
          functioningLevel: learners.functioningLevel,
          createdAt: learners.createdAt,
        })
        .from(learners);
      const rows = scopedToTenant
        ? await baseQuery.where(eq(learners.tenantId, scopedToTenant))
        : await baseQuery;

      // Stable keyed pseudonyms, tenant-scoped so two tenants' exports can
      // never be joined; sorted so row order stops mirroring insertion order.
      const anonymized = rows
        .map((l: any) => ({
          participantId: pseudonymFor(l.id, `research-export:${l.tenantId}`, keyring),
          functioningLevel: l.functioningLevel || "STANDARD",
          enrolledAt: l.createdAt,
        }))
        .sort((a: any, b: any) => a.participantId.localeCompare(b.participantId));

      reply.header("Content-Type", "application/json");
      reply.header("Content-Disposition", "attachment; filename=aivo-research-export.json");
      return {
        format: "AIVO_RESEARCH_EXPORT_v1",
        exportedAt: new Date().toISOString(),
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
