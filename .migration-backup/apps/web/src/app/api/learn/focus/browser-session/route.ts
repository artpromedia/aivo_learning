import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import {
  startBrowserFocusSession,
  type BrowserFocusStartError,
} from "@/server/services/focus/browserSessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  learnerId: z.string().min(1),
  /** Browser-minted idempotency identity for this start (uuid-shaped). */
  operationId: z.string().min(8).max(64),
  /** Opaque per-tab context identity; meaningless outside this browser. */
  browserContextId: z.string().min(8).max(64),
  sessionType: z.string().min(1).max(40),
  sessionRef: z.string().min(1).max(128),
});

const START_ERRORS: Record<BrowserFocusStartError, { code: string; message: string; status: number }> = {
  ENTITLEMENT_DENIED: { code: "ENTITLEMENT_DENIED", message: "Focus is not enabled for this learner", status: 403 },
  POLICY_DISABLED: { code: "POLICY_DISABLED", message: "Focus policy does not protect this session", status: 409 },
  SESSION_REF_MISMATCH: { code: "SESSION_REF_MISMATCH", message: "Session reference does not belong to this learner", status: 409 },
  FOCUS_UNAVAILABLE: { code: "FOCUS_UNAVAILABLE", message: "Focus sessions are not available right now", status: 409 },
  INVALID: { code: "INVALID", message: "Invalid browser focus session start", status: 400 },
};

/**
 * POST /api/learn/focus/browser-session — start (or replay) THIS browser's
 * own Focus session (audit F10). Authenticated as the learner's web session
 * (learn:participate + learner access) — never a device credential. The
 * response's scope is always "tab": nothing here may read as a device claim.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, parsed.data.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const result = await startBrowserFocusSession(db, auth.actor, parsed.data);
    if ("error" in result) {
      const e = START_ERRORS[result.error];
      return fail(e.code, e.message, e.status);
    }
    return ok({ session: result.session, replayed: result.replayed });
  });
}
