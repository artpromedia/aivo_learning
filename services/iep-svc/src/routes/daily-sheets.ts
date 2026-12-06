/**
 * DV11 (TM7, DB-13): the daily home-school sheet, school side. Staff on the
 * learner's plan write the school sheet for a date; family-svc writes the
 * home sheet. Staff read both sides. Entries are `DAILY_SHEET_TOPICS` notes.
 * FORCE ROW LEVEL SECURITY: queries run inside `withTenantContext`.
 */
import type { FastifyInstance } from "fastify";
import { and, desc, eq, gte, lte } from "drizzle-orm";
import { homeSchoolDailySheets, withTenantContext, type Database } from "@aivo/db";
import { DAILY_SHEET_TOPICS } from "@aivo/iep-contracts";
import { authenticate } from "../lib/auth.js";
import { authorizeIepAction } from "../lib/iep-actions.js";
import { emitIepAudit } from "../lib/audit.js";
import { inlineOperation } from "./schemas.js";

const obj = { type: "object", additionalProperties: true } as const;
const uuid = { type: "string", format: "uuid" } as const;
const day = { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } as const;
export const dailySheetEntriesSchema = {
  type: "array",
  maxItems: 30,
  items: {
    type: "object",
    required: ["topic", "text"],
    additionalProperties: false,
    properties: { topic: { type: "string", enum: [...DAILY_SHEET_TOPICS] }, text: { type: "string", minLength: 1, maxLength: 1000 } },
  },
} as const;

export function registerDailySheetRoutes(app: FastifyInstance, db: Database): void {
  app.put(
    "/api/iep/learners/:learnerId/daily-sheets/:sheetDate",
    {
      preHandler: authenticate,
      schema: {
        tags: ["Home-school"],
        operationId: inlineOperation("writeSchoolDailySheet"),
        summary: "Write the school side of the daily home-school sheet",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId", "sheetDate"], properties: { learnerId: uuid, sheetDate: day } },
        body: { type: "object", required: ["entries"], additionalProperties: false, properties: { entries: dailySheetEntriesSchema } },
        response: { 200: obj, 400: obj, 403: obj },
      },
    },
    async (req, reply) => {
      const claims = req.auth!;
      const { learnerId, sheetDate } = req.params as { learnerId: string; sheetDate: string };
      const { entries } = req.body as { entries: Array<{ topic: string; text: string }> };
      const access = await authorizeIepAction(req, reply, db, "observation.create", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const [sheet] = await withTenantContext(db, tenantId, (tx) =>
        tx
          .insert(homeSchoolDailySheets)
          .values({ tenantId, learnerId, sheetDate, authorRole: "school", authorId: claims.sub, entries })
          .onConflictDoUpdate({
            target: [homeSchoolDailySheets.learnerId, homeSchoolDailySheets.sheetDate, homeSchoolDailySheets.authorRole],
            set: { entries, updatedBy: claims.sub },
          })
          .returning(),
      );
      await emitIepAudit({ db, request: req, eventType: "IEP_DAILY_SHEET_WRITTEN", tenantId, learnerId, resourceType: "home_school_daily_sheet", resourceId: sheet!.id, details: { sheetDate, side: "school", entries: entries.length } });
      return sheet;
    },
  );

  app.get(
    "/api/iep/learners/:learnerId/daily-sheets",
    {
      preHandler: authenticate,
      schema: {
        tags: ["Home-school"],
        operationId: inlineOperation("listDailySheets"),
        summary: "Read both sides of the daily sheets for a date range",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId"], properties: { learnerId: uuid } },
        querystring: { type: "object", additionalProperties: false, properties: { from: day, to: day } },
        response: { 200: obj, 403: obj },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params as { learnerId: string };
      const q = req.query as { from?: string; to?: string };
      const access = await authorizeIepAction(req, reply, db, "implementation.read", { learnerId });
      if (!access) return;
      if (!access.learner) return reply.status(403).send({ error: "forbidden", code: "IEP_CAPABILITY_REQUIRED" });
      const tenantId = access.learner.tenantId;
      const conds = [eq(homeSchoolDailySheets.tenantId, tenantId), eq(homeSchoolDailySheets.learnerId, learnerId)];
      if (q.from) conds.push(gte(homeSchoolDailySheets.sheetDate, q.from));
      if (q.to) conds.push(lte(homeSchoolDailySheets.sheetDate, q.to));
      const sheets = await withTenantContext(db, tenantId, (tx) =>
        tx.select().from(homeSchoolDailySheets).where(and(...conds)).orderBy(desc(homeSchoolDailySheets.sheetDate)).limit(120),
      );
      await emitIepAudit({ db, request: req, eventType: "IEP_DAILY_SHEETS_READ", tenantId, learnerId, details: { count: sheets.length } });
      reply.header("cache-control", "private, no-store");
      return { sheets };
    },
  );
}
