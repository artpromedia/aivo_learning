import type { FastifyInstance } from "fastify";
import {
  authenticateProfileCaller,
  authorizeRawProfileRead,
} from "../lib/profile-read-authorization.js";
import { assessmentAttempts, assessmentResponses } from "@aivo/db";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  entryWire,
  respondEntryDiagnostic,
  startEntryDiagnostic,
} from "../services/subject-entry-diagnostic.js";

export async function registerSubjectEntryDiagnosticRoutes(
  app: FastifyInstance,
) {
  app.get<{ Params: { learnerId: string }; Querystring: { limit?: number } }>(
    "/api/assessments/learner/:learnerId/profile/entry-work-samples",
    {
      schema: {
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string", format: "uuid" } },
        },
        querystring: {
          type: "object",
          properties: { limit: { type: "integer", minimum: 1, maximum: 100 } },
        },
      },
    },
    async (req, reply) => {
      reply.header("cache-control", "private, no-store");
      const caller = await authenticateProfileCaller(req, reply);
      if (!caller) return;
      const db = (app as any).db;
      const authorized = await authorizeRawProfileRead(
        req,
        reply,
        db,
        caller,
        req.params.learnerId,
      );
      if (!authorized) return;
      const attempts = await db
        .select()
        .from(assessmentAttempts)
        .where(
          and(
            eq(assessmentAttempts.tenantId, authorized.row.tenantId),
            eq(assessmentAttempts.learnerId, authorized.row.id),
            eq(assessmentAttempts.type, "SUBJECT_ENTRY"),
            eq(assessmentAttempts.status, "COMPLETED"),
          ),
        )
        .orderBy(desc(assessmentAttempts.completedAt))
        .limit(req.query.limit ?? 50);
      const responses = attempts.length
        ? await db
            .select()
            .from(assessmentResponses)
            .where(
              inArray(
                assessmentResponses.attemptId,
                attempts.map((a: any) => a.id),
              ),
            )
        : [];
      return {
        workSamples: attempts.map((a: any) => ({
          ...entryWire(a),
          profileRevisionId: a.metadata.profileRevisionId,
          consentId: a.metadata.consentId,
          completedAt: a.completedAt,
          curriculumProvenance: a.curriculumProvenance,
          responses: responses
            .filter((r: any) => r.attemptId === a.id)
            .map((r: any) => ({
              id: r.id,
              evidence: r.response,
              objectiveId: r.curriculumObjectiveId,
            })),
        })),
      };
    },
  );
  app.post<{ Body: { sessionId: string } }>(
    "/api/assessment/subject-entry",
    {
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["sessionId"],
          properties: { sessionId: { type: "string", format: "uuid" } },
        },
      },
    },
    async (req, reply) => {
      const caller = await authenticateProfileCaller(req, reply);
      if (!caller) return;
      return startEntryDiagnostic((app as any).db, caller, req.body.sessionId);
    },
  );
  app.post<{
    Params: { attemptId: string };
    Body: {
      work: string;
      assistance: "independent" | "partner_transcribed" | "supported";
    };
  }>(
    "/api/assessment/subject-entry/:attemptId/respond",
    {
      preValidation: async (req, reply) => {
        if (
          req.body &&
          typeof req.body === "object" &&
          Object.keys(req.body).some(
            (key) => !["work", "assistance"].includes(key),
          )
        ) {
          return reply.code(400).send({ error: "unsupported_response_field" });
        }
      },
      schema: {
        params: {
          type: "object",
          required: ["attemptId"],
          properties: { attemptId: { type: "string", format: "uuid" } },
        },
        body: {
          type: "object",
          additionalProperties: false,
          required: ["work", "assistance"],
          properties: {
            work: {
              type: "string",
              minLength: 1,
              maxLength: 4000,
              pattern: "\\S",
            },
            assistance: {
              type: "string",
              enum: ["independent", "partner_transcribed", "supported"],
            },
          },
        },
      },
    },
    async (req, reply) => {
      const caller = await authenticateProfileCaller(req, reply);
      if (!caller) return;
      return respondEntryDiagnostic(
        (app as any).db,
        caller,
        req.params.attemptId,
        req.body,
      );
    },
  );
}
