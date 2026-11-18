/**
 * POST /api/learn/enrichment/:contentId/done — finish or decline optional
 * enrichment at any time with zero academic or daily-plan penalty (G9).
 */
import { z } from "zod";
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { TodayIdSchema } from "@aivo/tutor-surface-protocol";
import { FIRST_PARTY_ENRICHMENT_CATALOG } from "@/server/services/adaptive-plan/enrichmentResolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z
  .object({
    declined: z.boolean().optional(),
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

    let parsedBody: z.infer<typeof Body> = {};
    const rawText = await req.text();
    if (rawText.trim().length > 0) {
      try {
        const res = Body.safeParse(JSON.parse(rawText));
        if (!res.success) return fail("VALIDATION", "Invalid request body", 400);
        parsedBody = res.data;
      } catch {
        return fail("VALIDATION", "Body must be JSON", 400);
      }
    }

    const catalogMatch = FIRST_PARTY_ENRICHMENT_CATALOG.find((c) => c.contentId === contentId);
    const now = new Date();
    const civilDay = parsedBody.civilDay ?? now.toISOString().slice(0, 10);
    const nextStatus = parsedBody.declined ? "declined" : "done";

    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx
        .insert(s.webLearnerEnrichmentProgress)
        .values({
          tenantId: auth.actor.tenantId,
          learnerId: auth.actor.id,
          offerId: `enrich:${civilDay}:${contentId}`,
          activityKind: catalogMatch?.kind ?? "reading_chapter",
          subjectKey: catalogMatch?.subjectKey ?? "reading",
          tutorSlug: catalogMatch?.tutorSlug ?? null,
          contentId,
          contentVersion: catalogMatch?.contentVersion ?? "v1",
          status: nextStatus,
          positionUnit: catalogMatch?.positionUnit ?? "page",
          positionIndex: 0,
          civilDay,
          completedAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [
            s.webLearnerEnrichmentProgress.tenantId,
            s.webLearnerEnrichmentProgress.learnerId,
            s.webLearnerEnrichmentProgress.contentId,
          ],
          set: {
            status: nextStatus,
            civilDay,
            completedAt: now,
            updatedAt: now,
          },
        });

      await appendAudit(tx as unknown as typeof db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: nextStatus === "declined" ? "enrichment_declined" : "enrichment_completed",
        resource: `enrichment/${contentId}`,
        subjectId: auth.actor.id,
        details: {
          contentId,
          status: nextStatus,
          civilDay,
          affectsMastery: false,
          affectsDailyRequirement: false,
        },
      });
    });

    return ok({
      contentId,
      status: nextStatus,
      completedAt: now.toISOString(),
      affectsMastery: false,
      affectsDailyRequirement: false,
      penaltyApplied: false,
    });
  });
}
