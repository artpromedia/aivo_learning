/**
 * LTI 1.3 launch → platform session exchange.
 *
 * integration-svc validates an LTI launch (JWKS signature, state + nonce
 * single-use, role mapping, context persistence) and 302s the browser here
 * with a short-lived `aivo_lti_session` token (HS256, LTI_SESSION_SECRET —
 * the secret shared with integration-svc, see services/integration-svc
 * src/routes/lti.ts). This route closes the loop: it verifies that token and
 * establishes the platform session EXACTLY the way the login route does —
 * `writeSession` seals the same httpOnly `aivo_session` cookie — then
 * forwards into the role's surface (`next` from the deep-linked launch
 * target, else the role home).
 *
 * The LTI-launched identity is the role-mapped identity integration-svc
 * embedded in the token (`sub` = the platform's stable user id, uppercase
 * AIVO role, tenant of the registered platform). No identity-svc access
 * token exists for these sessions; the BFF treats them like any other
 * token-less session and mints a stand-in service token from the session
 * claims (see src/lib/services/auth.ts mintServiceToken).
 *
 * GET  — browser handoff from the launch redirect: sets the cookie and 303s
 *        to the surface.
 * POST — programmatic exchange ({ aivo_lti_session, next? } JSON or form):
 *        sets the cookie and returns JSON.
 *
 * Failure is always fail-closed: tampered/expired/absent tokens never write
 * a cookie.
 */
import { NextResponse } from "next/server";
import * as jose from "jose";
import { writeSession } from "@/lib/auth/session";
import { mapIdentityRole } from "@/lib/auth/identity";
import { roleHome } from "@/lib/auth/roles";
import type { Role } from "@/lib/contracts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Mirrors integration-svc: dev fallback only outside production (fail closed there). */
const LTI_SESSION_DEV_SECRET = "lti-launch-dev-secret";

function ltiSessionSecret(): Uint8Array | null {
  const configured = process.env.LTI_SESSION_SECRET;
  if (configured) return new TextEncoder().encode(configured);
  if (process.env.NODE_ENV === "production") return null;
  return new TextEncoder().encode(LTI_SESSION_DEV_SECRET);
}

/** Roles integration-svc mints into aivo_lti_session (lti/role-mapping.ts).
 * BX11: an LMS-asserted role is never an AIVO admin role — TEACHER is the
 * ceiling, so a DISTRICT_ADMIN claim in a launch session is refused here too. */
const LTI_ROLES = new Set(["TEACHER", "CAREGIVER", "LEARNER"]);

interface LtiSessionClaims extends jose.JWTPayload {
  role?: string;
  email?: string;
  name?: string;
  tenantId?: string;
  lti?: {
    issuer?: string;
    deploymentId?: string;
    contextId?: string;
    contextTitle?: string;
    resourceLinkId?: string;
    resourceLinkDbId?: string | null;
  };
}

/** Only same-app relative paths may be forwarded to — never an open redirect. */
function sanitizeNext(next: string | null | undefined, fallback: string): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}

type Exchange =
  | { ok: true; userId: string; role: Role; next: string }
  | { ok: false; status: number; code: string; message: string };

async function exchangeToken(token: string | null, next: string | null): Promise<Exchange> {
  if (!token) {
    return { ok: false, status: 400, code: "MISSING_TOKEN", message: "aivo_lti_session required" };
  }
  const secret = ltiSessionSecret();
  if (!secret) {
    return {
      ok: false,
      status: 503,
      code: "LTI_UNCONFIGURED",
      message: "LTI_SESSION_SECRET not set",
    };
  }

  let claims: LtiSessionClaims;
  try {
    const verified = await jose.jwtVerify(token, secret, { algorithms: ["HS256"] });
    claims = verified.payload as LtiSessionClaims;
  } catch {
    // Tampered, wrong key, malformed, or expired — one uniform rejection.
    return {
      ok: false,
      status: 401,
      code: "INVALID_LTI_SESSION",
      message: "LTI session token is invalid or expired",
    };
  }

  const userId = typeof claims.sub === "string" ? claims.sub : "";
  const rawRole = typeof claims.role === "string" ? claims.role : "";
  if (!userId || !LTI_ROLES.has(rawRole)) {
    return {
      ok: false,
      status: 401,
      code: "INVALID_LTI_SESSION",
      message: "LTI session token is missing its identity claims",
    };
  }
  const role = mapIdentityRole(rawRole);

  // Same mechanism as the real login route: seal the session cookie. The BFF
  // forwards/mints tokens from these fields on subsequent requests.
  await writeSession({
    userId,
    role,
    ...(claims.tenantId ? { tenantId: claims.tenantId } : {}),
    ...(claims.email ? { email: claims.email } : {}),
    ...(claims.name ? { name: claims.name } : {}),
  });

  // LTI launches are sign-ins: audit session issuance like the login route.
  try {
    const { getDb } = await import("@/server/db/client");
    const { appendAudit } = await import("@/server/core/audit");
    await appendAudit(await getDb(), {
      tenantId: typeof claims.tenantId === "string" ? claims.tenantId : "",
      actorId: userId,
      actorRole: role,
      action: "auth.lti_session_issued",
      resource: "integrations/lti/session",
      subjectId: userId,
      details: { via: "lti_launch", role },
    });
  } catch {
    // Session issuance must not fail on audit-store hiccups mid-login; the
    // launch itself is already audited in integration-svc.
  }

  return { ok: true, userId, role, next: sanitizeNext(next, roleHome(role)) };
}

function errorResponse(result: Extract<Exchange, { ok: false }>): NextResponse {
  return NextResponse.json(
    {
      status: "error",
      error: { code: result.code, message: result.message, ref: "AIVO-LTI-SESSION" },
    },
    { status: result.status },
  );
}

/** Browser handoff from the integration-svc launch redirect. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const result = await exchangeToken(
    url.searchParams.get("aivo_lti_session"),
    url.searchParams.get("next"),
  );
  if (!result.ok) return errorResponse(result);
  // 303 so the browser lands on the surface with a clean GET (token never
  // lingers in the visible URL beyond this hop).
  return NextResponse.redirect(new URL(result.next, req.url), 303);
}

/** Programmatic exchange (fetch/form). Sets the cookie and returns JSON. */
export async function POST(req: Request) {
  let token: string | null = null;
  let next: string | null = null;
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const form = new URLSearchParams(await req.text().catch(() => ""));
    token = form.get("aivo_lti_session");
    next = form.get("next");
  } else {
    const body = (await req.json().catch(() => ({}))) as {
      aivo_lti_session?: string;
      next?: string;
    };
    token = typeof body.aivo_lti_session === "string" ? body.aivo_lti_session : null;
    next = typeof body.next === "string" ? body.next : null;
  }
  const result = await exchangeToken(token, next);
  if (!result.ok) return errorResponse(result);
  return NextResponse.json({
    status: "success",
    data: { userId: result.userId, role: result.role, next: result.next },
  });
}
