/**
 * POST /api/lesson-shell/homework/intake/:intakeId/confirm — confirm a local
 * homework intake so web-local prepare can bind the learner's exact typed
 * objective without falling back to an unrelated generic template (HWI-02).
 */
import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { confirmLocalHomeworkIntake, getLocalHomeworkIntake } from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  objective: z.record(z.unknown()).nullable().optional(),
});

export async function POST(req: Request, { params }: { params: Promise<{ intakeId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const { intakeId } = await params;
    const db = await getDb();
    const existing = await getLocalHomeworkIntake(db, { tenantId: auth.actor.tenantId, intakeId });
    if (!existing) return fail("NOT_FOUND", "Homework intake not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, existing.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const confirmed = await confirmLocalHomeworkIntake(db, {
      tenantId: auth.actor.tenantId,
      intakeId,
      objective: parsed.data.objective ?? null,
    });
    if (!confirmed) return fail("intake_not_pending", "This homework choice has already been made.", 409);
    return ok({
      intakeId: confirmed.intakeId,
      status: confirmed.status,
      objective: confirmed.objective,
      tutorSlug: confirmed.tutorSlug,
    });
  });
}
