import { NextResponse, type NextRequest } from "next/server";
import { readPlatformSession } from "@/lib/auth/session";
import { validatePlatformClaims } from "@/lib/auth/claims";
import { actorFromSession, can, Permission } from "@/lib/auth/rbac";
import { buildHighRiskAuditEvent, emitPlatformAudit } from "@/lib/auth/audit";
import { isJwtExpired, mintPlatformServiceToken } from "@/lib/auth/mint";
import { serviceBaseUrl } from "@/lib/platform-api/service-registry";
import { SESSION } from "@/lib/env";
import {
  SUPPORT_REASON_HEADER,
  adaptRevisionDetail,
  adaptRevisionSummary,
  decodeSupportReason,
  encodeSupportReason,
  type LearnerProfileRevisions,
} from "@/lib/platform-api/learner-profile-revisions";

/**
 * AUDITED read of a learner's adaptive-profile revisions for platform
 * placement review (assessment-svc raw revision surface). Consumer learners
 * have no school reviewer, so a platform admin is the only possible approver.
 * ------------------------------------------------------------------
 *   1. validates the platform session (audience-pinned, MFA'd),
 *   2. re-checks the real `learner:profile_review` permission,
 *   3. requires the operator's need-to-know reason (`x-support-reason`,
 *      percent-encoded) — assessment-svc refuses a PLATFORM_ADMIN raw read
 *      without one (403 admin_requires_reason) and audits the read itself,
 *   4. reads the revision list, the latest pending revision and the governing
 *      revision, returning a field-minimised projection, and
 *   5. emits a `learner.profile_revisions.view` platform audit event on every
 *      outcome after authentication.
 */

const OPERATION = "learner.profile_revisions.view";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const session = await readPlatformSession();
  const verdict = validatePlatformClaims(session, { audience: SESSION.audience, issuer: SESSION.issuer });
  if (!verdict.ok || !session) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const reason = decodeSupportReason(req.headers.get(SUPPORT_REASON_HEADER));
  const auditBase = {
    actor: session.userId,
    role: session.role,
    permission: Permission.LearnerProfileReview,
    action: OPERATION,
    reason: reason || "console:learner-profile-revisions-view",
    targetTenant: session.tenantId ?? null,
    targetResource: `learner:${id}`,
    mfaAssurance: session.assuranceLevel,
    requestId: crypto.randomUUID(),
    requestContext: {
      ip: req.headers.get("x-forwarded-for") ?? undefined,
      userAgent: req.headers.get("user-agent") ?? undefined,
      cfAccessEmail: req.headers.get("x-aivo-cf-access-email") ?? undefined,
    },
    timestamp: new Date().toISOString(),
  } as const;
  const audit = (result: "ok" | "blocked" | "error") =>
    emitPlatformAudit(buildHighRiskAuditEvent({ ...auditBase, result }));

  // Re-check the REAL permission from the validated session — not a client claim.
  if (!can(actorFromSession(session), Permission.LearnerProfileReview)) {
    await audit("blocked");
    return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  }
  if (!reason) {
    await audit("blocked");
    return NextResponse.json({ error: "SUPPORT_REASON_REQUIRED" }, { status: 400 });
  }

  const base = serviceBaseUrl("assessment");
  if (!base) {
    await audit("error");
    return NextResponse.json({ error: "SERVICE_UNCONFIGURED" }, { status: 503 });
  }

  let bearer = session.accessToken;
  if (isJwtExpired(bearer)) {
    const minted = await mintPlatformServiceToken(session);
    if (minted) bearer = minted;
  }
  const headers: Record<string, string> = {
    accept: "application/json",
    "x-aivo-user": session.userId,
    "x-aivo-active-role": session.role,
    "x-aivo-surface": "platform-admin",
    [SUPPORT_REASON_HEADER]: encodeSupportReason(reason),
    ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
  };
  const root = `${base}/api/assessments/learner/${encodeURIComponent(id)}/profile/revisions`;
  const read = (path: string) =>
    fetch(`${root}${path}`, { headers, cache: "no-store", signal: AbortSignal.timeout(15000) });

  try {
    const [list, pending, governing] = await Promise.all([
      read("?limit=20"),
      read("/latest?status=pending_review"),
      read("/latest?status=approved"),
    ]);
    // No pending / no governing revision is a normal `404 no_revision`.
    const failed = [list, pending, governing].find((r) => !r.ok && (r === list || r.status !== 404));
    if (failed) {
      const body = (await failed.json().catch(() => ({}))) as { code?: unknown };
      if (failed.status === 403) {
        await audit("blocked");
        const error = body.code === "admin_requires_reason" ? "SUPPORT_REASON_REQUIRED" : "FORBIDDEN_UPSTREAM";
        return NextResponse.json({ error }, { status: 403 });
      }
      await audit("error");
      if (failed.status === 404) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
      return NextResponse.json({ error: `UPSTREAM_${failed.status}` }, { status: failed.status });
    }

    const listWire = (await list.json().catch(() => ({}))) as { revisions?: unknown };
    const pendingWire = pending.ok ? ((await pending.json().catch(() => ({}))) as { revision?: any }) : {};
    const governingWire = governing.ok ? ((await governing.json().catch(() => ({}))) as { revision?: any }) : {};
    const g = governingWire.revision;
    const out: LearnerProfileRevisions = {
      revisions: Array.isArray(listWire.revisions) ? listWire.revisions.map(adaptRevisionSummary) : [],
      pending: pendingWire.revision ? adaptRevisionDetail(pendingWire.revision) : null,
      governing: g
        ? {
            id: String(g.id ?? ""),
            profileVersion: Number(g.profileVersion ?? 0),
            effectiveAt: typeof g.effectiveAt === "string" ? g.effectiveAt : null,
          }
        : null,
    };
    await audit("ok");
    return NextResponse.json(out, { headers: { "cache-control": "no-store, private" } });
  } catch {
    await audit("error");
    return NextResponse.json({ error: "SERVICE_UNREACHABLE" }, { status: 502 });
  }
}
