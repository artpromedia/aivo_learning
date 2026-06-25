import { and, arrayContains, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { learners } from "@/server/db/schema";
import { hashPin, normalizePin } from "@/server/core/learner-pin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/parent/learners/:learnerId/pin — set the learner's stage PIN.
 *
 * Guardian-only and scoped: the actor must guard the learner. The raw 4-digit PIN
 * is hashed (scrypt) before it ever touches the row, so the kid-safe gate can
 * verify it without the PIN being recoverable.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const body = (await req.json().catch(() => null)) as { pin?: string } | null;
    const pin = normalizePin(body?.pin);
    if (!pin) return fail("INVALID_PIN", "PIN must be 4 digits", 400);

    const db = await getDb();
    const [learner] = await db
      .select({ id: learners.id })
      .from(learners)
      .where(and(
        eq(learners.id, learnerId),
        eq(learners.tenantId, auth.actor.tenantId),
        arrayContains(learners.guardianIds, [auth.actor.id]),
      ));
    if (!learner) return fail("NOT_FOUND", "Learner not found", 404);

    await db
      .update(learners)
      .set({ pinHash: await hashPin(pin), updatedAt: new Date() })
      .where(eq(learners.id, learnerId));

    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "learner_pin_set",
      resource: `learner/${learnerId}/pin`,
      subjectId: learnerId,
    });

    return ok({ saved: true });
  });
}
