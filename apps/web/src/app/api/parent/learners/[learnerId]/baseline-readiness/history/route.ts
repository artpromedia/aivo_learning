/**
 * GET /api/parent/learners/:learnerId/baseline-readiness/history
 *
 * Thin parent-scoped BFF proxy over assessment-svc
 * `GET /api/assessments/baseline/:learnerId/readiness/history` — the
 * snapshot timeline behind the Readiness Center's "Requirement & evidence
 * history" section. The BFF verifies the parent owns the learner (fail
 * closed) and forwards the parent's identity token, so the upstream
 * full-access authorization stays authoritative; nothing is cached and
 * nothing is reshaped beyond the platform envelope.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { resolveParentLearnerAccess } from "@/server/services/family/access";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl } from "@/lib/services/registry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ learnerId: string }> },
) {
  return guard(async () => {
    const { learnerId } = await params;
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "parent") {
      return fail("FORBIDDEN", "Only the learner’s parent can view readiness history.", 403);
    }
    const access = await resolveParentLearnerAccess(auth.actor, learnerId);
    if (!access.allowed) return fail("NOT_FOUND", "Learner not found", 404);

    const base = serviceBaseUrl("assessment");
    if (!base) {
      return fail(
        "SERVICE_UNCONFIGURED",
        "Readiness history needs the assessment service, which is not configured in this deployment.",
        503,
      );
    }
    const session = await getSession();
    const token = session ? (session.accessToken ?? (await mintServiceToken(session))) : null;
    if (!token) {
      return fail("TOKEN_UNAVAILABLE", "Could not establish your identity with the platform services.", 503);
    }

    const rawLimit = new URL(req.url).searchParams.get("limit");
    const limit = Math.min(Math.max(Number.parseInt(rawLimit ?? "20", 10) || 20, 1), 100);

    let upstream: Response;
    try {
      upstream = await fetch(
        `${base}/api/assessments/baseline/${encodeURIComponent(learnerId)}/readiness/history?limit=${limit}`,
        {
          headers: { accept: "application/json", authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: AbortSignal.timeout(15000),
        },
      );
    } catch {
      return fail("SERVICE_UNREACHABLE", "The assessment service could not be reached.", 502);
    }
    const body = (await upstream.json().catch(() => null)) as
      | { learnerId?: string; snapshots?: unknown[]; error?: string }
      | null;
    if (!upstream.ok || !body || !Array.isArray(body.snapshots)) {
      // Pass the upstream refusal through honestly — never an empty timeline.
      return fail(
        "READINESS_HISTORY_UNAVAILABLE",
        body?.error ?? `Readiness history is unavailable (upstream ${upstream.status}).`,
        upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502,
      );
    }
    return ok({ learnerId: body.learnerId ?? learnerId, snapshots: body.snapshots });
  });
}
