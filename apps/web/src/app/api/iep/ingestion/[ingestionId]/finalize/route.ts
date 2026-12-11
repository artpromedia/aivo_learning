import { authorize, ok, fail, guard } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import { persistDraftFromAccepted, type AcceptedIngestionItem } from "@/server/services/iep/ingestion";
import { assertLegacyIepWritesAllowed } from "@/server/services/iep/cutover";
import { getSession } from "@/lib/auth/session";
import { serviceBaseUrl } from "@/lib/services/registry";
import { mintServiceToken } from "@/lib/services/auth";
import { reviewedDate } from "@/lib/iep/import-schedule";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Review = {
  learnerId: string;
  reviewToken: string;
  items: Array<AcceptedIngestionItem & { decision: string }>;
  draftProfileId?: string;
};

class AssessmentFinalizeError extends Error {
  constructor(readonly status: number, readonly code?: string) { super("Assessment did not confirm the reviewed ingestion"); }
}

/** Read the review, verify the schedule and scope, then ask assessment to
 * finalize that exact snapshot before creating the web-local draft. */
export async function POST(req: Request, { params }: { params: Promise<{ ingestionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const { ingestionId } = await params;
    if (!/^[0-9a-f-]{36}$/i.test(ingestionId)) return fail("NOT_FOUND", "Ingestion not found", 404);
    await assertLegacyIepWritesAllowed(auth.actor.tenantId, "POST /api/iep/plans/:planId/versions");

    const base = serviceBaseUrl("assessment");
    if (!base) return fail("SERVICE_UNCONFIGURED", "Assessment service is not configured", 503);
    const session = await getSession();
    const token = session ? ((session.accessToken as string | undefined) ?? (await mintServiceToken(session))) : null;
    if (!token) return fail("UNAUTHENTICATED", "Sign in required", 401);

    const url = `${base}/api/iep/ingestions/${encodeURIComponent(ingestionId)}`;
    const headers = { "content-type": "application/json", authorization: `Bearer ${token}` };
    const read = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (read.status === 404) return fail("NOT_FOUND", "Ingestion not found", 404);
    if (!read.ok) return fail("SVC_ERROR", "Could not read the ingestion review", 502);
    const review = (await read.json()) as Review;
    if (!review?.learnerId || !Array.isArray(review.items) || !/^[0-9a-f]{64}$/.test(review.reviewToken)) {
      return fail("SVC_ERROR", "Assessment did not return a verifiable ingestion review", 502);
    }
    const db = await getDb();
    // Verify scope before revealing whether there are outstanding decisions.
    if (!(await assertCanReadLearner(db, auth.actor, review.learnerId))) return fail("FORBIDDEN", "No access to this learner", 403);
    if (review.draftProfileId) {
      return ok({ profileId: review.draftProfileId, learnerId: review.learnerId, importedCount: 0 });
    }

    const incomplete = () => fail("REVIEW_INCOMPLETE", "Review every item before creating a draft.", 409);
    if (review.items.some((item) => !["accepted", "amended", "rejected"].includes(item?.decision))) {
      return incomplete();
    }

    const supplied = await req.json().catch(() => null);
    const reviewDate = reviewedDate(supplied?.reviewDate);
    if (!reviewDate) return fail("INVALID_REVIEW_DATE", "Confirm the review date from the document.", 422);
    const finalize = async (draftProfileId?: string) => {
      const res = await fetch(`${url}/finalize`, {
        method: "POST", headers, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ expectedReview: review.reviewToken, draftProfileId }),
      });
      if (!res.ok) {
        const problem = res.status === 409 ? await res.json().catch(() => null) : null;
        throw new AssessmentFinalizeError(res.status, problem?.code);
      }
    };
    let result;
    try {
      result = await persistDraftFromAccepted(db, auth.actor, {
        ingestionId, learnerId: review.learnerId,
        acceptedItems: review.items.filter((item) => item.decision === "accepted" || item.decision === "amended"),
        schedule: { reviewDate, weeklyMinutes: supplied.weeklyMinutes ?? {} },
      }, () => finalize());
    } catch (err) {
      if (err instanceof AssessmentFinalizeError) {
        if (err.status === 404) return fail("NOT_FOUND", "Ingestion not found", 404);
        if (err.status === 409 && err.code === "review_incomplete") return incomplete();
        if (err.status === 409) return fail("REVIEW_CHANGED", "The review changed. Reload it before creating a draft.", 409);
        return fail("SVC_ERROR", "Assessment could not finalize the review", 502);
      }
      if (err instanceof Error && err.message === "no_accepted_items") {
        return fail("NO_ACCEPTED_ITEMS", "Accept at least one item before creating the draft", 400);
      }
      if (err instanceof Error && err.message === "iep_service_schedule_required") {
        return fail("SERVICE_SCHEDULE_REQUIRED", "Confirm the weekly minutes for each service from the document.", 422);
      }
      throw err;
    }
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    // The local draft is keyed to the ingestion; a lost pointer write can be retried.
    await finalize(result.profileId).catch(() => {});
    return ok(result);
  });
}
