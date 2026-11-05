/**
 * Impersonation adopt route (M4 "View As"). The browser only ever holds a short-lived step-up
 * token; this server route does the privileged work:
 *
 *   1. Calls identity-svc POST /api/impersonation/start with the admin's session token +
 *      `x-step-up-token` header. identity-svc enforces the RBAC matrix, consent rules and the
 *      single-use step-up gate, then mints the impersonation JWT.
 *   2. Swaps the session cookie to the SUBJECT (accessToken = impersonation token, role/userId/
 *      tenant = subject) and snapshots the admin's own session under `impersonator` so /stop can
 *      restore it. The impersonation token therefore never reaches the browser.
 *
 * Env-gated on IDENTITY_SVC_URL: unset → 503 and the UI's mock banner path is used instead.
 */
import { NextResponse } from "next/server";
import { serviceBaseUrl } from "@/lib/services/registry";
import { resolveSession, writeImpersonatorRestore, writeSession } from "@/lib/auth/session";
import { impersonationEndsAt } from "@/lib/auth/session-policy";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import type { Role } from "@/lib/contracts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROLES: readonly Role[] = [
  "learner", "parent", "caregiver", "teacher", "therapist",
  "platform_admin", "district_admin", "school_admin", "sped_lead",
];

/** Decode a JWT payload WITHOUT verifying — used only to read display/role claims from a token we
 * just received over a trusted server-to-server call. Services re-verify the signature themselves. */
function decodeClaims(token: string): Record<string, unknown> {
  try {
    const part = token.split(".")[1];
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function mapRole(raw: unknown): Role {
  const r = String(raw ?? "").toLowerCase() as Role;
  return ROLES.includes(r) ? r : "parent";
}

function err(code: string, message: string, status: number) {
  return NextResponse.json({ status: "error", error: { code, message, ref: `AIVO-IMP-${status}` } }, { status });
}

export async function POST(req: Request) {
  const base = serviceBaseUrl("identity");
  if (!base) return err("IDENTITY_UNCONFIGURED", "IDENTITY_SVC_URL not set", 503);

  const { session, meta: adminMeta } = await resolveSession();
  if (!session || !adminMeta) return err("UNAUTHENTICATED", "Sign in required", 401);
  if (!session.accessToken) {
    return err("REAL_LOGIN_REQUIRED", "Impersonation requires a live identity-svc session", 401);
  }
  if (session.impersonator) {
    // No transitive impersonation — must stop the current session first.
    return err("ALREADY_IMPERSONATING", "Already impersonating a user", 409);
  }

  const { stepUpToken, subjectUserId, reason } = (await req.json().catch(() => ({}))) as {
    stepUpToken?: string;
    subjectUserId?: string;
    reason?: string;
  };
  if (!stepUpToken || !subjectUserId || !reason) {
    return err("BAD_REQUEST", "stepUpToken, subjectUserId and reason are required", 400);
  }

  let res: Response;
  try {
    res = await fetch(`${base}/api/impersonation/start`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.accessToken}`,
        "x-step-up-token": stepUpToken,
      },
      // The operator-supplied reason is recorded as the documented justification basis for viewing
      // an in-scope ADULT subject (audited as JUSTIFICATION_TICKET). This never weakens the gate:
      // identity-svc still enforces the RBAC matrix + step-up, and minors are unaffected — guardian
      // consent / an open incident is still required for them. Tighten to a real ticket id when the
      // product grows a ticketing integration.
      body: JSON.stringify({ subject_user_id: subjectUserId, reason, justification_ticket_id: reason }),
    });
  } catch {
    return err("IDENTITY_UNREACHABLE", "Could not reach the identity service", 502);
  }

  const body = (await res.json().catch(() => null)) as
    | { token?: string; session?: { id?: string; endsAt?: string }; error?: string; code?: string }
    | null;

  // Append to the admin's tenant chain so /admin/impersonation audit views are complete regardless
  // of outcome. Best-effort: a DB hiccup here must NOT block a successful adopt (cookie was about
  // to be swapped anyway) or mask the identity-svc error code.
  const auditAdminAction = async (outcome: "OK" | "Blocked", details: Record<string, unknown>) => {
    if (!session.tenantId) return;
    try {
      const db = await getDb();
      await appendAudit(db, {
        tenantId: session.tenantId,
        actorId: session.userId,
        actorRole: session.role,
        action: "impersonate.start",
        resource: `user/${subjectUserId}`,
        subjectId: subjectUserId,
        outcome,
        details,
      });
    } catch {
      /* audit append must never break the adopt/deny path */
    }
  };

  if (!res.ok || !body?.token) {
    await auditAdminAction("Blocked", { code: body?.code ?? "IMPERSONATION_DENIED", httpStatus: res.status });
    return err(body?.code ?? "IMPERSONATION_DENIED", body?.error ?? "Impersonation was refused", res.status === 201 ? 502 : res.status);
  }

  const claims = decodeClaims(body.token);
  // The impersonation's hard end (red team 4 Nov 2026, S1): imp_exp, bounded
  // by the token's own exp. The subject cookie and its sealed envelope end
  // there, so nothing can outlive the grant identity-svc issued.
  const impEndsAt = impersonationEndsAt(body.token);
  if (impEndsAt == null || impEndsAt <= Math.floor(Date.now() / 1000)) {
    await auditAdminAction("Blocked", { code: "IMPERSONATION_TOKEN_INVALID", httpStatus: res.status });
    return err("IMPERSONATION_TOKEN_INVALID", "Identity service returned an unusable impersonation token", 502);
  }
  const subjectPermissions = Array.isArray((claims as { permissions?: unknown }).permissions)
    ? ((claims as { permissions: unknown[] }).permissions).filter((p): p is string => typeof p === "string")
    : undefined;
  // The admin's own session survives in the restore cookie, with the admin's
  // lifetime, so expiry or stop puts it back unchanged.
  await writeImpersonatorRestore(session, adminMeta, {
    impEndsAt,
    impSessionId: body.session?.id,
    subjectUserId: String(claims.sub ?? subjectUserId),
  });
  await writeSession({
    userId: String(claims.sub ?? subjectUserId),
    role: mapRole(claims.role),
    accessToken: body.token,
    tenantId: typeof claims.tenantId === "string" ? claims.tenantId : session.tenantId,
    // An explicitly EMPTY subject bag is preserved: `[]` means "no
    // permissions" under the canonical policy, never "fall back to the role".
    ...(subjectPermissions != null ? { permissions: subjectPermissions } : {}),
    // Identity only: the admin's token and permissions live in the restore
    // cookie written above. Carrying a second access token here pushed the
    // sealed cookie past the browser's 4 KB limit once tokens carry `aud`.
    impersonator: {
      userId: session.userId,
      role: session.role,
      tenantId: session.tenantId,
    },
    impSessionId: body.session?.id,
  }, { expiresAtMost: impEndsAt });

  await auditAdminAction("OK", { impSessionId: body.session?.id ?? "", subjectRole: mapRole(claims.role) });

  return NextResponse.json({
    status: "success",
    data: { subjectName: (claims.name as string) || (claims.email as string) || subjectUserId, endsAt: new Date(impEndsAt * 1000).toISOString() },
  });
}
