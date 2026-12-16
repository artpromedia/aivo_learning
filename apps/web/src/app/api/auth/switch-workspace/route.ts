/**
 * Workspace switch route (multi-tenant admin). An admin who holds memberships in
 * more than one tenant can re-scope their session to another workspace. The
 * browser never does the privileged work; this server route:
 *
 *   1. Calls identity-svc POST /api/auth/switch-workspace with the caller's
 *      session token. identity-svc authorizes the move SERVER-SIDE against the
 *      tenant_memberships table (home tenant or an active membership) and mints a
 *      NEW access token scoped to the target tenant + the role held there.
 *   2. Swaps the httpOnly session cookie to the new tenant/role/token (a genuine
 *      re-scope of the SAME user — NOT impersonation, so no `impersonator`
 *      snapshot). The new token never reaches the browser.
 *
 * Env-gated on IDENTITY_SVC_URL: unset → 503.
 */
import { NextResponse } from "next/server";
import { serviceBaseUrl } from "@/lib/services/registry";
import { getSession, writeSession } from "@/lib/auth/session";
import { extractSchoolScopeClaims, mapIdentityRoleStrict } from "@/lib/auth/identity";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import type { Role } from "@/lib/contracts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES: readonly Role[] = [
  "learner", "parent", "caregiver", "teacher", "therapist",
  "counselor", "paraprofessional", "case_manager", "community_facilitator",
  "platform_admin", "district_admin", "sponsor_admin", "school_admin", "sped_lead",
];

/** Decode a JWT payload WITHOUT verifying — only to read display/role/tenant
 * claims from a token we just received over a trusted server-to-server call.
 * identity-svc re-verifies the signature itself. */
function decodeClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1];
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function mapRole(raw: unknown, fallback: Role): Role {
  if (typeof raw === "string") {
    const mapped = mapIdentityRoleStrict(raw);
    if (mapped) return mapped;
  }
  const r = String(raw ?? "").toLowerCase() as Role;
  return ROLES.includes(r) ? r : fallback;
}

function err(code: string, message: string, status: number) {
  return NextResponse.json({ status: "error", error: { code, message, ref: `AIVO-WS-${status}` } }, { status });
}

export async function POST(req: Request) {
  const base = serviceBaseUrl("identity");
  if (!base) return err("IDENTITY_UNCONFIGURED", "IDENTITY_SVC_URL not set", 503);

  const session = await getSession();
  if (!session) return err("UNAUTHENTICATED", "Sign in required", 401);
  if (!session.accessToken) {
    return err("REAL_LOGIN_REQUIRED", "Switching workspace requires a live identity-svc session", 401);
  }
  if (session.impersonator) {
    // Can't re-scope while viewing as another user — exit assisted access first.
    return err("IMPERSONATING", "Exit assisted access before switching workspace", 409);
  }

  const { tenantId } = (await req.json().catch(() => ({}))) as { tenantId?: string };
  if (!tenantId) return err("BAD_REQUEST", "tenantId is required", 400);

  // No-op fast path: already on this workspace.
  if (tenantId === session.tenantId) {
    return NextResponse.json({ status: "success", data: { id: tenantId, name: session.name ?? "", role: session.role } });
  }

  let res: Response;
  try {
    res = await fetch(`${base}/api/auth/switch-workspace`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.accessToken}`,
      },
      body: JSON.stringify({ tenantId }),
    });
  } catch {
    return err("IDENTITY_UNREACHABLE", "Could not reach the identity service", 502);
  }

  const body = (await res.json().catch(() => null)) as
    | { token?: string; tenant?: { id: string; name: string; role: string }; error?: string }
    | null;

  if (!res.ok || !body?.token) {
    return err("SWITCH_DENIED", body?.error ?? "Could not switch workspace", res.status >= 400 ? res.status : 502);
  }

  const claims = decodeClaims(body.token);
  const newRole = mapRole(claims.role, session.role);
  const newTenantId = typeof claims.tenantId === "string" ? claims.tenantId : tenantId;
  const permissions = Array.isArray((claims as { permissions?: unknown }).permissions)
    ? ((claims as { permissions: unknown[] }).permissions).filter((p): p is string => typeof p === "string")
    : undefined;

  // School-scope claims must be RE-DERIVED from the NEW token — carrying the
  // old workspace's schoolId/availableSchoolIds across tenants would scope a
  // session to another tenant's campuses, and dropping them (the previous
  // behavior) silently broke the campus switcher after every re-scope
  // (school-scope canonicalization).
  const schoolClaims = extractSchoolScopeClaims(body.token);

  // Re-scope the session to the new workspace. This OVERWRITES the cookie (no
  // impersonator carry-through — this is the same user in a different tenant).
  // Preserve the user's email/name; refresh role/tenant/token/permissions.
  await writeSession({
    userId: session.userId,
    role: newRole,
    accessToken: body.token,
    tenantId: newTenantId,
    ...(schoolClaims.schoolId ? { schoolId: schoolClaims.schoolId } : {}),
    ...(schoolClaims.availableSchoolIds
      ? { availableSchoolIds: schoolClaims.availableSchoolIds }
      : {}),
    ...(session.email ? { email: session.email } : typeof claims.email === "string" ? { email: claims.email } : {}),
    ...(session.name ? { name: session.name } : typeof claims.name === "string" ? { name: claims.name } : {}),
    ...(permissions != null ? { permissions } : {}),
    // Preserve the auth provider (ADR 0022 Phase 6): a Clerk-backed session
    // stays Clerk-backed after a re-scope, so getSession keeps requiring the
    // live Clerk session instead of silently downgrading to a 7-day cookie.
    ...(session.provider ? { provider: session.provider } : {}),
  });

  // Best-effort audit on the SOURCE tenant chain (identity-svc audits the target
  // authoritatively). A DB hiccup must never block a successful switch.
  if (session.tenantId) {
    try {
      const db = await getDb();
      await appendAudit(db, {
        tenantId: session.tenantId,
        actorId: session.userId,
        actorRole: session.role,
        action: "workspace.switch",
        resource: `tenant/${newTenantId}`,
        subjectId: session.userId,
        outcome: "OK",
        details: { toTenantId: newTenantId, toRole: newRole },
      });
    } catch {
      /* audit append must never break the switch */
    }
  }

  return NextResponse.json({
    status: "success",
    data: { id: newTenantId, name: body.tenant?.name ?? "", role: newRole },
  });
}
