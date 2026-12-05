/**
 * Internal instructional-focus read (Classroom Sync, ADR 0016).
 *
 * GET /api/internal/classroom-sync/learners/:learnerId/instructional-focus
 *   ?subject=math (optional) →
 *   {
 *     learnerId,
 *     focusEnabled,          // classroomSyncFocus flag state
 *     entries: [{            // ACTIVE/SELECTED queue rows, priority order
 *       id, sourceType, priority, priorityReason, state,
 *       dueAt, availableAt, selectedAt,
 *       item: { id, title, itemKind, alternateUrl } | null,
 *       provenance,          // provider/connection/course/alignment block
 *     }],
 *   }
 *
 * The external OVERLAY companion to brain-svc's published-curriculum
 * resolver: learning-svc / tutor-svc call this to know whether an approved
 * external item should shape the next session (teacher pin > due-soon >
 * new material — always below the published curriculum's authority, and
 * only while AIVO_FEATURE_CLASSROOM_SYNC_FOCUS is on). Consumers treat
 * `focusEnabled: false` (or an empty list) as "no overlay" and fall back
 * to the resolver alone; they must never invent authority from this route.
 *
 * Auth: INTERNAL_SERVICE_TOKEN bearer only; 503 fail-closed when unset.
 * Subject filtering matches the alignment's subject when one exists —
 * unaligned/supplemental rows only surface without a subject filter.
 */
import type { FastifyInstance } from "fastify";
import { matchesLegacyInternalSecret } from "@aivo/security";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  capTeacherMaterial,
  sanitizeTeacherMaterialText,
  teacherMaterialContentHash,
  type TeacherMaterialExcerpt,
} from "@aivo/aivo-intelligence-contracts";
import {
  externalClassworkItems,
  externalContentAlignments,
  learnerInstructionalQueue,
  learners,
} from "@aivo/db";
import { isFeatureKilled } from "../lib/feature-gate.js";
import { resolveTenantSyncFlags } from "../instructional/capabilities.js";

async function requireServiceToken(req: any, reply: any) {
  const expected = process.env.INTERNAL_SERVICE_TOKEN;
  if (!expected) {
    return reply.status(503).send({ error: "INTERNAL_SERVICE_TOKEN is not configured" });
  }
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ") || !matchesLegacyInternalSecret(auth.slice(7), expected)) {
    return reply.status(401).send({ error: "Service token required" });
  }
}

function plainClassworkText(value: string): string {
  return sanitizeTeacherMaterialText(
    value
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/\[([^\]]+)\]\((?:https?:\/\/|www\.)[^)]+\)/gi, "$1")
      .replace(/<[^>]*>/g, " ")
      .replace(/\b(?:https?:\/\/|www\.)[^\s<)]+/gi, " "),
  );
}

function classworkMethodMaterial(item: any, alignment: any): TeacherMaterialExcerpt[] | undefined {
  if (!item || alignment?.machineState !== "ALIGNED" || typeof item.description !== "string") return undefined;
  const text = plainClassworkText(item.description);
  if (!text) return undefined;
  const section = plainClassworkText(String(item.title ?? "")).replace(/\s+/g, " ").slice(0, 80) || null;
  const excerpts = capTeacherMaterial([
    {
      kind: "method",
      text,
      anchor: { documentId: String(item.id), page: null, section },
      unitId: String(item.id),
      objectiveId: null,
      contentHash: teacherMaterialContentHash(text),
    },
  ]);
  return excerpts.length > 0 ? excerpts : undefined;
}

export function registerInternalInstructionalFocusRoutes(app: FastifyInstance, db: any): void {
  app.get<{ Params: { learnerId: string }; Querystring: { subject?: string } }>(
    "/api/internal/classroom-sync/learners/:learnerId/instructional-focus",
    { preHandler: requireServiceToken },
    async (req, reply) => {
      if (!db) {
        return reply
          .status(503)
          .send({ error: "integration-svc: database is not provisioned — focus reads are unavailable" });
      }
      const { learnerId } = req.params;
      const subject = req.query.subject ? String(req.query.subject).toLowerCase() : null;

      // Immediate break-glass kill switch check before any DB work.
      if (isFeatureKilled("classroomSync") || isFeatureKilled("classroomSyncFocus")) {
        return { learnerId, focusEnabled: false, entries: [] };
      }

      let tenantId: string | null = null;
      try {
        const [learner] = await db
          .select({ tenantId: learners.tenantId })
          .from(learners)
          .where(eq(learners.id, learnerId))
          .limit(1);
        tenantId = learner?.tenantId ? String(learner.tenantId) : null;
      } catch {
        tenantId = null;
      }
      if (!tenantId) return { learnerId, focusEnabled: false, entries: [] };

      const syncFlags = await resolveTenantSyncFlags(db, tenantId);
      if (!syncFlags.classroomSync || !syncFlags.classroomSyncFocus) {
        return { learnerId, focusEnabled: false, entries: [] };
      }
      const focusEnabled = true;

      const rows = await db
        .select({
          entry: learnerInstructionalQueue,
          item: externalClassworkItems,
          alignment: externalContentAlignments,
        })
        .from(learnerInstructionalQueue)
        .leftJoin(
          externalClassworkItems,
          and(
            eq(learnerInstructionalQueue.classworkItemId, externalClassworkItems.id),
            eq(externalClassworkItems.tenantId, tenantId),
          ),
        )
        .leftJoin(
          externalContentAlignments,
          and(
            eq(learnerInstructionalQueue.alignmentId, externalContentAlignments.id),
            eq(externalContentAlignments.tenantId, tenantId),
          ),
        )
        .where(
          and(
            eq(learnerInstructionalQueue.tenantId, tenantId),
            eq(learnerInstructionalQueue.learnerId, learnerId),
            inArray(learnerInstructionalQueue.sourceType, [
              "EXTERNAL_ASSIGNMENT",
              "EXTERNAL_MATERIAL",
            ]),
            inArray(learnerInstructionalQueue.state, ["ACTIVE", "SELECTED"]),
            // B05: a stale ACTIVE queue row is not authority — eligibility is
            // decided against the item's and alignment's CURRENT state at
            // every read. A withdrawn/unpublished item, a not-yet-available
            // item, or an alignment that moved to EXCLUDED/UNAVAILABLE/
            // SUPERSEDED never shapes a session, whatever the queue row says.
            sql`${externalClassworkItems.deletedAt} IS NULL`,
            sql`${externalClassworkItems.sourceState} = 'PUBLISHED'`,
            sql`(${externalClassworkItems.availableAt} IS NULL OR ${externalClassworkItems.availableAt} <= now())`,
            sql`(${externalContentAlignments.machineState} IS NULL OR ${externalContentAlignments.machineState} IN ('ALIGNED','UNRESOLVED'))`,
            subject
              ? sql`lower(coalesce(${externalContentAlignments.subject}, '')) = ${subject}`
              : sql`true`,
          ),
        )
        .orderBy(asc(learnerInstructionalQueue.priority))
        .limit(20);

      return {
        learnerId,
        focusEnabled,
        entries: rows.map(({ entry, item, alignment }: any) => {
          const teacherMaterial = classworkMethodMaterial(item, alignment);
          return {
            id: entry.id,
            sourceType: entry.sourceType,
            priority: entry.priority,
            priorityReason: entry.priorityReason,
            state: entry.state,
            dueAt: entry.dueAt,
            availableAt: entry.availableAt,
            selectedAt: entry.selectedAt,
            item: item
              ? {
                  id: item.id,
                  title: item.title,
                  itemKind: item.itemKind,
                  alternateUrl: item.alternateUrl,
                  ...(teacherMaterial ? { teacherMaterial } : {}),
                }
              : null,
            provenance: entry.provenance,
          };
        }),
      };
    },
  );
}
