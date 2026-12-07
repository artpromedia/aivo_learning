/**
 * DV11 (TM7, DB-13): the daily home-school sheet, home side. The learner's
 * own parent writes the home sheet for a date and reads both sides; iep-svc
 * writes the school side. Entries are `DAILY_SHEET_TOPICS` notes.
 * FORCE ROW LEVEL SECURITY: queries run inside `withTenantContext`.
 */
import type { FastifyInstance } from "fastify";
import { putLearnerDailySheetSchema, listLearnerDailySheetsSchema } from "./schemas.js";
import { DAILY_SHEET_TOPICS } from "@aivo/iep-contracts";
import { homeSchoolDailySheets, learners, withTenantContext } from "@aivo/db";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { authenticateRequest, isUuid } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";

const TOPICS = new Set<string>(DAILY_SHEET_TOPICS);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export async function registerDailySheetRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: any }).db;

  const ownLearner = async (learnerId: string, claims: any) => {
    if (String(claims.role).toUpperCase() !== "PARENT" || !isUuid(learnerId) || !claims.tenantId) return null;
    const [row] = await db
      .select({ id: learners.id, tenantId: learners.tenantId, parentId: learners.parentId })
      .from(learners)
      .where(and(eq(learners.id, learnerId), eq(learners.tenantId, claims.tenantId)))
      .limit(1);
    return row && row.parentId === claims.sub ? row : null;
  };

  app.put("/api/family/learners/:learnerId/daily-sheets/:sheetDate", { schema: putLearnerDailySheetSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId, sheetDate } = request.params as { learnerId: string; sheetDate: string };
    const learner = await ownLearner(learnerId, claims);
    if (!learner) return reply.code(403).send({ error: "FORBIDDEN", code: "policy.denied_no_grant" });
    if (!DAY.test(sheetDate) || Number.isNaN(Date.parse(sheetDate))) return reply.code(400).send({ error: "invalid_date" });
    const entries = (request.body as { entries?: unknown })?.entries;
    const valid =
      Array.isArray(entries) &&
      entries.length <= 30 &&
      entries.every(
        (e: any) => e && typeof e === "object" && Object.keys(e).every((k) => k === "topic" || k === "text") &&
          TOPICS.has(e.topic) && typeof e.text === "string" && e.text.trim().length > 0 && e.text.length <= 1000,
      );
    if (!valid) return reply.code(400).send({ error: "invalid_entries", topics: [...TOPICS] });
    const [sheet] = await withTenantContext<any[]>(db, learner.tenantId, (tx: any) =>
      tx
        .insert(homeSchoolDailySheets)
        .values({ tenantId: learner.tenantId, learnerId: learner.id, sheetDate, authorRole: "home", authorId: claims.sub, entries })
        .onConflictDoUpdate({
          target: [homeSchoolDailySheets.learnerId, homeSchoolDailySheets.sheetDate, homeSchoolDailySheets.authorRole],
          set: { entries, updatedBy: claims.sub },
        })
        .returning(),
    );
    await emitFamilyAudit({
      db,
      request,
      eventType: "DAILY_SHEET_WRITTEN",
      tenantId: learner.tenantId,
      learnerId: learner.id,
      actor: { userId: claims.sub, role: claims.role },
      details: { sheetDate, side: "home", entries: (entries as unknown[]).length },
    });
    return sheet;
  });

  app.get("/api/family/learners/:learnerId/daily-sheets", { schema: listLearnerDailySheetsSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId } = request.params as { learnerId: string };
    const learner = await ownLearner(learnerId, claims);
    if (!learner) return reply.code(403).send({ error: "FORBIDDEN", code: "policy.denied_no_grant" });
    const q = request.query as { from?: string; to?: string };
    const conds = [eq(homeSchoolDailySheets.tenantId, learner.tenantId), eq(homeSchoolDailySheets.learnerId, learner.id)];
    if (q.from && DAY.test(q.from)) conds.push(gte(homeSchoolDailySheets.sheetDate, q.from));
    if (q.to && DAY.test(q.to)) conds.push(lte(homeSchoolDailySheets.sheetDate, q.to));
    const sheets = await withTenantContext(db, learner.tenantId, (tx: any) =>
      tx.select().from(homeSchoolDailySheets).where(and(...conds)).orderBy(desc(homeSchoolDailySheets.sheetDate)).limit(120),
    );
    reply.header("cache-control", "private, no-store");
    return { sheets };
  });
}
