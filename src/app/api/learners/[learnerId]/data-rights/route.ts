import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { isAdmin } from "@/server/core/rbac";
import { getDb } from "@/server/db/client";
import { exportLearnerData, correctLearnerField, eraseLearnerData } from "@/server/services/compliance/dataRights";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  action: z.enum(["export", "correct", "erase"]),
  field: z.string().max(40).optional(),
  value: z.string().max(200).optional(),
});

/** FERPA data-subject rights: export (read-scoped), correct (staff), erase (admin only). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const { learnerId } = await params;
    const db = await getDb();

    if (parsed.data.action === "export") {
      const auth = await authorize("iep:read");
      if (auth instanceof NextResponse) return auth;
      return ok(await exportLearnerData(db, auth.actor, learnerId));
    }
    if (parsed.data.action === "correct") {
      const auth = await authorize("iep:write");
      if (auth instanceof NextResponse) return auth;
      if (!parsed.data.field || parsed.data.value === undefined) return fail("VALIDATION", "field and value required", 400);
      return ok(await correctLearnerField(db, auth.actor, learnerId, parsed.data.field, parsed.data.value));
    }
    // erase — admin only (most sensitive)
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    if (!isAdmin(auth.actor.role)) return fail("FORBIDDEN", "Erasure requires an administrator", 403);
    return ok(await eraseLearnerData(db, auth.actor, learnerId));
  });
}
