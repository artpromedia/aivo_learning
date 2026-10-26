/**
 * CARE-EVIDENCE-02 forwards to the canonical family-owned, supports-only
 * store. No web-local mirror or profile/mastery side effect is created.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard } from "@/server/core/http";
import { getServiceSession, mintServiceToken } from "@/lib/services/auth";
import { buildUpstreamUrl, serviceBaseUrl } from "@/lib/services/registry";
import { deadlineSignal, WRITE_TIMEOUT_MS } from "@/lib/api/wire/timeout";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  const result = await guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "caregiver" && auth.actor.role !== "therapist") {
      return fail("FORBIDDEN", "Care evidence is a care-team surface", 403);
    }
    const session = await getServiceSession();
    if (!session || session.userId !== auth.actor.id) return fail("UNAUTHENTICATED", "Sign in required", 401);
    const token = (await mintServiceToken(session)) ?? session.accessToken;
    if (!token) return fail("UNAUTHENTICATED", "Sign in required", 401);
    const base = serviceBaseUrl("family");
    if (!base) return fail("SERVICE_UNCONFIGURED", "Recording care observations is not configured here", 503);
    let body: unknown;
    try { body = await req.json(); } catch { return fail("VALIDATION", "Body must be JSON", 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("VALIDATION", "Body must be an object", 400);
    const { learnerId } = await params;
    const key = req.headers.get("idempotency-key");
    const deadline = deadlineSignal(WRITE_TIMEOUT_MS, req.signal);
    try {
      const response = await fetch(buildUpstreamUrl(base, ["api", "family", "learners", learnerId, "care-support-evidence"], ""), {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
          accept: "application/json",
          ...(key ? { "idempotency-key": key } : {}),
        },
        body: JSON.stringify(body),
        signal: deadline.signal,
      });
      const payload = await response.json().catch(() => null);
      if (!payload || (payload.status !== "success" && payload.status !== "error")) {
        return fail("UPSTREAM_INVALID", "The contribution outcome could not be confirmed; retry with the same request key", 502);
      }
      if (!response.ok && payload.status === "success") {
        return fail("UPSTREAM_INVALID", "The contribution outcome could not be confirmed; retry with the same request key", 502);
      }
      const receipt = payload.data?.receipt;
      if (response.ok && (payload.status !== "success" || typeof receipt?.id !== "string" ||
          !receipt.id.trim() || receipt?.kind !== "care_evidence_recorded" ||
          typeof receipt?.actor !== "string" || !receipt.actor.trim() ||
          typeof receipt?.at !== "string" || Number.isNaN(Date.parse(receipt.at)))) {
        return fail("UPSTREAM_INVALID", "The contribution outcome could not be confirmed; retry with the same request key", 502);
      }
      return NextResponse.json(payload, { status: response.status });
    } catch {
      return deadline.timedOut()
        ? fail("REQUEST_TIMEOUT", "The contribution outcome is uncertain; retry with the same request key", 504)
        : fail("SERVICE_UNREACHABLE", "The contribution outcome could not be confirmed; retry with the same request key", 502);
    } finally {
      deadline.clear();
    }
  });
  result.headers.set("cache-control", "private, no-store");
  return result;
}

