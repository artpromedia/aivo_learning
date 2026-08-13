/**
 * Self-serve registration — POST { name, email, password, role } proxies to identity-svc
 * /api/auth/register, which provisions a fresh tenant and sends a verification email. On success
 * we don't auto-sign-in the new user; the SignupForm sends them to /verify-email so they redeem
 * the link before the session is granted.
 */
import { NextResponse } from "next/server";
import { mapIdentityRole } from "@/lib/auth/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["PARENT", "TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN"]);

export async function POST(req: Request) {
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) {
    return NextResponse.json(
      { status: "error", error: { code: "IDENTITY_UNCONFIGURED", message: "IDENTITY_SVC_URL not set", ref: "AIVO-AUTH-503" } },
      { status: 503 },
    );
  }
  const body = (await req.json().catch(() => null)) as
    | { name?: string; email?: string; password?: string; role?: string }
    | null;
  if (!body || !body.email || !body.password || !body.name || !body.role) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_REQUEST", message: "name, email, password, and role are required", ref: "AIVO-AUTH-400" } },
      { status: 400 },
    );
  }
  const role = body.role.toUpperCase();
  if (!ALLOWED_ROLES.has(role)) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_ROLE", message: "Role not supported for self-serve signup", ref: "AIVO-AUTH-400" } },
      { status: 400 },
    );
  }
  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: body.name, email: body.email, password: body.password, role }),
    });
  } catch {
    return NextResponse.json(
      { status: "error", error: { code: "IDENTITY_UNREACHABLE", message: "Could not reach identity-svc", ref: "AIVO-AUTH-502" } },
      { status: 502 },
    );
  }
  const json = (await upstream.json().catch(() => null)) as
    | { user?: { id: string; email: string; name: string; role: string; tenantId: string }; accessToken?: string; error?: string; reasons?: string[]; minLength?: number }
    | null;
  if (!upstream.ok || !json || !json.user) {
    return NextResponse.json(
      {
        status: "error",
        error: {
          code: upstream.status === 409 ? "EMAIL_TAKEN" : "REGISTER_FAILED",
          message: json?.error ?? "Registration failed",
          ref: `AIVO-AUTH-${upstream.status}`,
          ...(json?.reasons ? { details: json.reasons } : {}),
          ...(typeof json?.minLength === "number" ? { minLength: json.minLength } : {}),
        },
      },
      { status: upstream.status || 500 },
    );
  }
  return NextResponse.json({
    status: "success",
    data: {
      userId: json.user.id,
      email: json.user.email,
      name: json.user.name,
      role: mapIdentityRole(json.user.role),
      tenantId: json.user.tenantId,
    },
  });
}
