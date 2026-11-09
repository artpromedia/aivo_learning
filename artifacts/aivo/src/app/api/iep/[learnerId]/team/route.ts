import { and, desc, eq } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { computeApprovalState, configureTeamForProfile } from "@/server/services/iep/approvals";
import { assertCanReadLearner, scopeActorToLearner } from "@/server/core/scope";
import { assertLegacyIepWritesAllowed } from "@/server/services/iep/cutover";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/team — team roster + server-computed approval state for the current version. */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    const [profile] = await db
      .select()
      .from(s.iepProfiles)
      .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)))
      .orderBy(desc(s.iepProfiles.updatedAt));
    if (!profile) return fail("NOT_FOUND", "No IEP on file", 404);
    const people = await db.select().from(s.people).where(eq(s.people.tenantId, actor.tenantId));
    const peopleById = new Map(people.map((p) => [p.id, p]));
    const approval = profile.currentVersionId
      ? await computeApprovalState(db, actor.tenantId, profile.id, profile.currentVersionId)
      : null;
    const members = (approval?.members ?? []).map((m) => ({
      ...m,
      name: peopleById.get(m.personId)?.name ?? "Unknown",
      avatarColor: peopleById.get(m.personId)?.avatarColor ?? "#7C3AED",
    }));
    return ok({
      profileId: profile.id,
      lifecycleState: profile.lifecycleState,
      currentVersionId: profile.currentVersionId,
      approval: approval ? { ...approval, members } : null,
    });
  });
}

/** POST /api/iep/:learnerId/team — re-derive the team from active relationships + policy (staff action). */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    // configureTeamForProfile is ALSO called from the AI-generation pipeline
    // and dev seeding, so the guard cannot
    // live inside that shared function — only THIS manual re-derive route.
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/meetings/:id/participants");
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    const [profile] = await db
      .select()
      .from(s.iepProfiles)
      .where(and(eq(s.iepProfiles.tenantId, actor.tenantId), eq(s.iepProfiles.learnerId, learnerId)))
      .orderBy(desc(s.iepProfiles.updatedAt));
    if (!profile) return fail("NOT_FOUND", "No IEP on file", 404);
    const team = await configureTeamForProfile(db, actor.tenantId, learnerId, profile.id);
    return ok({ members: team.length });
  });
}
