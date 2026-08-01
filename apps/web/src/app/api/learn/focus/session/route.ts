import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import * as s from "@/server/db/schema";
import { activeFocusSession } from "@/server/services/focus/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/learn/focus/session?learnerId= — lightweight learner-scoped read
 * of the learner's ACTIVE Focus session, if any. The web lesson shell mounts
 * its Focus chip and navigation guard from this server truth; absence of a
 * session (or of any Focus data at all) is a normal, non-breaking answer of
 * { active: null }. Same learn:participate + learner-access scoping as the
 * lesson-shell routes; lazy expiry is applied through the session service so
 * a stale row never blocks a child's exit.
 */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const learnerId = new URL(req.url).searchParams.get("learnerId") ?? "";
    if (!learnerId) return fail("VALIDATION", "learnerId is required", 400);
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const links = await db
      .select({ deviceId: s.learnerDeviceLinks.deviceId })
      .from(s.learnerDeviceLinks)
      .where(
        and(
          eq(s.learnerDeviceLinks.tenantId, auth.actor.tenantId),
          eq(s.learnerDeviceLinks.learnerId, learnerId),
          eq(s.learnerDeviceLinks.state, "active"),
        ),
      );
    if (links.length === 0) return ok({ active: null });

    const devices = await db
      .select()
      .from(s.devices)
      .where(and(eq(s.devices.tenantId, auth.actor.tenantId), inArray(s.devices.id, links.map((l) => l.deviceId))));
    for (const device of devices) {
      const session = await activeFocusSession(db, device);
      if (session && session.learnerId === learnerId) return ok({ active: session });
    }
    return ok({ active: null });
  });
}
