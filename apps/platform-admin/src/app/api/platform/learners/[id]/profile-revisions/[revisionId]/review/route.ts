import { NextResponse, type NextRequest } from "next/server";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { actorFromSession, can, Permission } from "@/lib/auth/rbac";
import { buildHighRiskAuditEvent, emitPlatformAudit } from "@/lib/auth/audit";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { serviceBaseUrl } from "@/lib/platform-api/service-registry";
import { SESSION } from "@/lib/env";
import {
  REVIEW_NOTE_MAX,
  SUPPORT_REASON_HEADER,
  adaptRevisionSummary,
  decodeSupportReason,
  encodeSupportReason,
  type ProfileReviewAction,
} from "@/lib/platform-api/learner-profile-revisions";

/**
 * AUDITED, STEP-UP-GATED placement review of one adaptive-profile revision.
 * ------------------------------------------------------------------
 * Approving makes the revision the one that governs the learner's placement,
 * so beyond the session + `learner:profile_review` re-check this route needs:
 *   · an operator note (assessment-svc stores it as the review note),
 *   · the need-to-know reason (`x-support-reason`), and
 *   · a fresh MFA step-up grant (`x-step-up-token`, operation
 *     `learner.profile_review`, scope `config:update`) minted by
 *     /api/auth/step-up. Without one the console gets the fleet's
 *     `step_up_required` marker and opens the step-up dialog; the grant is
 *     forwarded verbatim and assessment-svc verifies + consumes it.
 * Every outcome after authentication emits a `learner.profile_revision.*`
 * platform audit event.
 */

const STEP_UP_OPERATION = "learner.profile_review";
const STEP_UP_SCOPE = "config:update";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string; revisionId: string }> },
) {
  const { id, revisionId } = await ctx.params;

  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, { audience: SESSION.audience, issuer: SESSION.issuer });
  if (!verdict.ok || !session) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const raw = (await req.json().catch(() => null)) as { action?: unknown; note?: unknown } | null;
  const action: ProfileReviewAction | null =
    raw?.action === "approve" || raw?.action === "reject" ? raw.action : null;
  const note = typeof raw?.note === "string" ? raw.note.trim() : "";
  const reason = decodeSupportReason(req.headers.get(SUPPORT_REASON_HEADER));

  const auditBase = {
    actor: session.userId,
    role: session.role,
    permission: Permission.LearnerProfileReview,
    action: `learner.profile_revision.${action ?? "review"}`,
    reason: reason || "console:learner-profile-revision-review",
    targetTenant: session.tenantId ?? null,
    targetResource: `learner:${id}/profile_revision:${revisionId}`,
    mfaAssurance: session.assuranceLevel,
    requestId: crypto.randomUUID(),
    requestContext: {
      ip: req.headers.get("x-forwarded-for") ?? undefined,
      userAgent: req.headers.get("user-agent") ?? undefined,
      cfAccessEmail: req.headers.get("x-aivo-cf-access-email") ?? undefined,
    },
    timestamp: new Date().toISOString(),
  };
  const audit = (result: "ok" | "blocked" | "error", afterState?: unknown) =>
    emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result, afterState }));

  // Re-check the REAL permission from the validated session — not a client claim.
  if (!can(actorFromSession(session), Permission.LearnerProfileReview)) {
    await audit("blocked");
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  if (!action) {
    await audit("blocked");
    return NextResponse.json({ error: "INVALID_ACTION" }, { status: 400 });
  }
  if (!note || note.length > REVIEW_NOTE_MAX) {
    await audit("blocked");
    return NextResponse.json({ error: "NOTE_REQUIRED" }, { status: 400 });
  }
  if (!reason) {
    await audit("blocked");
    return NextResponse.json({ error: "SUPPORT_REASON_REQUIRED" }, { status: 400 });
  }
  const stepUp = req.headers.get("x-step-up-token")?.trim() || null;
  if (!stepUp) {
    await audit("blocked");
    return NextResponse.json(
      { error: "step_up_required", code: "step_up_required", scope: STEP_UP_SCOPE, operation: STEP_UP_OPERATION },
      { status: 401 },
    );
  }

  const base = serviceBaseUrl("assessment");
  if (!base) {
    await audit("error");
    return NextResponse.json({ error: "SERVICE_UNCONFIGURED" }, { status: 503 });
  }
  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (!minted) {
      await audit("error");
      return NextResponse.json({ error: "session_expired", code: "SESSION_EXPIRED" }, { status: 401 });
    }
    bearer = minted;
  }

  const url =
    `${base}/api/assessments/learner/${encodeURIComponent(id)}` +
    `/profile/revisions/${encodeURIComponent(revisionId)}/review`;
  try {
    const upstream = await fetch(url, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "x-aivo-user": session.userId,
        "x-aivo-active-role": session.role,
        "x-aivo-surface": "platform-admin",
        [SUPPORT_REASON_HEADER]: encodeSupportReason(reason),
        "x-step-up-token": stepUp,
        ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify({ action, note }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const body = (await upstream.json().catch(() => ({}))) as {
      revision?: unknown;
      error?: unknown;
      code?: unknown;
      reviewStatus?: unknown;
    };
    if (upstream.ok) {
      const revision = adaptRevisionSummary(body.revision);
      await audit("ok", { reviewStatus: revision.reviewStatus, profileVersion: revision.profileVersion });
      return NextResponse.json({ revision }, { headers: { "cache-control": "no-store, private" } });
    }
    if (upstream.status === 401 && (body.code === "STEP_UP_REQUIRED" || body.code === "STEP_UP_REPLAYED")) {
      // Expired, foreign or already-consumed grant: ask the operator for a fresh one.
      await audit("blocked");
      return NextResponse.json(
        { error: "step_up_required", code: "step_up_required", scope: STEP_UP_SCOPE, operation: STEP_UP_OPERATION },
        { status: 401 },
      );
    }
    if (upstream.status === 403) {
      await audit("blocked");
      return NextResponse.json({ error: "FORBIDDEN_UPSTREAM" }, { status: 403 });
    }
    await audit("error");
    if (upstream.status === 404) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    if (upstream.status === 409 && body.error === "already_reviewed") {
      return NextResponse.json(
        { error: "ALREADY_REVIEWED", reviewStatus: typeof body.reviewStatus === "string" ? body.reviewStatus : null },
        { status: 409 },
      );
    }
    return NextResponse.json({ error: `UPSTREAM_${upstream.status}` }, { status: upstream.status });
  } catch {
    await audit("error");
    return NextResponse.json({ error: "SERVICE_UNREACHABLE" }, { status: 502 });
  }
}
