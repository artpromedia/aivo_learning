/**
 * POST /api/learn/enrichment/:contentId/progress — save optional enrichment
 * reading/project/practice position across devices (G9).
 *
 * Strictly isolated from `brain_states` academic mastery, `active_seconds`
 * Free weekly quota, and daily completion requirements.
 */
import { z } from "zod";
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { TodayIdSchema } from "@aivo/tutor-surface-protocol";
import { FIRST_PARTY_ENRICHMENT_CATALOG } from "@/server/services/adaptive-plan/enrichmentResolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z
  .object({
    offerId: TodayIdSchema.optional(),
    activityKind: z.enum(["skill_practice", "reading_chapter", "project"]).optional(),
    subjectKey: z.string().min(1).max(64).optional(),
    tutorId: z.string().min(1).max(64).optional(),
    contentVersion: TodayIdSchema.optional(),
    positionUnit: z.enum(["chapter", "page", "step", "milestone"]),
    positionIndex: z.number().int().min(0).max(10_000),
    narrationEnabled: z.boolean().optional(),
    civilDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export async function POST(
  req: Request,
  { params }: { params: Promise<{ contentId: string }> },
) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "Enrichment is a learner surface", 403);
    }

    const { contentId } = await params;
    if (!TodayIdSchema.safeParse(contentId).success) {
      return fail("VALIDATION", "Invalid contentId", 400);
    }
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const body = parsed.data;

    const catalogMatch = FIRST_PARTY_ENRICHMENT_CATALOG.find((c) => c.contentId === contentId);
    const now = new Date();
    const civilDay = body.civilDay ?? now.toISOString().slice(0, 10);
    const offerId = body.offerId ?? `enrich:${civilDay}:${contentId}`;
    const activityKind = body.activityKind ?? catalogMatch?.kind ?? "reading_chapter";
    const subjectKey = body.subjectKey ?? catalogMatch?.subjectKey ?? "reading";
    const tutorSlug = body.tutorId ?? catalogMatch?.tutorSlug ?? null;
    const contentVersion = body.contentVersion ?? catalogMatch?.contentVersion ?? "v1";

    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx
        .insert(s.webLearnerEnrichmentProgress)
        .values({
          tenantId: auth.actor.tenantId,
          learnerId: auth.actor.id,
          offerId,
          activityKind,
          subjectKey,
          tutorSlug,
          contentId,
          contentVersion,
          status: "in_progress",
          narrationEnabled: body.narrationEnabled ?? false,
          positionUnit: body.positionUnit,
          positionIndex: body.positionIndex,
          civilDay,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            s.webLearnerEnrichmentProgress.tenantId,
            s.webLearnerEnrichmentProgress.learnerId,
            s.webLearnerEnrichmentProgress.contentId,
          ],
          set: {
            offerId,
            status: "in_progress",
            narrationEnabled: body.narrationEnabled ?? false,
            positionUnit: body.positionUnit,
            positionIndex: body.positionIndex,
            civilDay,
            completedAt: null,
            updatedAt: now,
          },
        });

      await appendAudit(tx as unknown as typeof db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "enrichment_progress_saved",
        resource: `enrichment/${contentId}`,
        subjectId: auth.actor.id,
        details: {
          contentId,
          offerId,
          activityKind,
          positionUnit: body.positionUnit,
          positionIndex: body.positionIndex,
          civilDay,
          affectsMastery: false,
          affectsDailyRequirement: false,
        },
      });
    });

    return ok({
      contentId,
      status: "in_progress",
      savedPosition: {
        unit: body.positionUnit,
        index: body.positionIndex,
        updatedAt: now.toISOString(),
      },
      affectsMastery: false,
      affectsDailyRequirement: false,
    });
  });
}
