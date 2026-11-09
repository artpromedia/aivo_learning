import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { isAdmin } from "@/server/core/rbac";
import { getDb } from "@/server/db/client";
import {
  exportLearnerData,
  correctLearnerField,
  eraseLearnerData,
  LearnerExportInvalidError,
} from "@/server/services/compliance/dataRights";
import { logEvent } from "@/server/core/observability";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  action: z.enum(["export", "correct", "erase"]),
  field: z.string().max(40).optional(),
  value: z.string().max(200).optional(),
});

/**
 * One answer for "no such learner" and "not your learner" (missing, foreign
 * tenant, revoked guardian, unlinked teacher), so the route never confirms
 * that a learner id exists to someone who may not see it.
 */
const learnerNotFound = () => fail("NOT_FOUND", "Learner not found", 404);

/** Education records are never cached by browsers or intermediaries. */
const noStore = (res: NextResponse) => {
  res.headers.set("Cache-Control", "no-store");
  return res;
};

/**
 * FERPA data-subject rights: export (read-scoped), correct (staff), erase (admin only).
 *
 * B07 export contract (`{ action: "export" }`):
 *   200 { status: "success", data: LearnerRecordExport }  — the validated record bundle
 *   404 NOT_FOUND       — learner missing or not readable by the caller (indistinguishable)
 *   500 EXPORT_INVALID  — the assembled bundle failed its DTO contract; nothing was returned
 * A successful response always carries a bundle; `data: null` is never sent.
 */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const { learnerId } = await params;
    const db = await getDb();

    if (parsed.data.action === "export") {
      const auth = await authorize("iep:read");
      if (auth instanceof NextResponse) return auth;
      try {
        const bundle = await exportLearnerData(db, auth.actor, learnerId);
        if (!bundle) return noStore(learnerNotFound());
        return noStore(ok(bundle));
      } catch (err) {
        if (err instanceof LearnerExportInvalidError) {
          // Field paths only; the record itself is never logged.
          logEvent({ level: "error", msg: "ferpa export failed DTO validation", issues: err.issues.slice(0, 20) });
          return noStore(fail("EXPORT_INVALID", "The export could not be assembled. Please try again or contact support.", 500));
        }
        throw err;
      }
    }
    if (parsed.data.action === "correct") {
      const auth = await authorize("iep:write");
      if (auth instanceof NextResponse) return auth;
      if (!parsed.data.field || parsed.data.value === undefined) return fail("VALIDATION", "field and value required", 400);
      try {
        return ok(await correctLearnerField(db, auth.actor, learnerId, parsed.data.field, parsed.data.value));
      } catch (err) {
        const message = err instanceof Error ? err.message : "";
        if (message === "forbidden") return learnerNotFound();
        if (message === "field_not_correctable") return fail("FIELD_NOT_CORRECTABLE", "This field cannot be corrected here", 400);
        throw err;
      }
    }
    // erase — admin only (most sensitive)
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    if (!isAdmin(auth.actor.role)) return fail("FORBIDDEN", "Erasure requires an administrator", 403);
    try {
      return ok(await eraseLearnerData(db, auth.actor, learnerId));
    } catch (err) {
      if (err instanceof Error && err.message === "forbidden") return learnerNotFound();
      throw err;
    }
  });
}
