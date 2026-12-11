/**
 * The public registration receipt is the same for a new and an existing
 * address. The browser must verify email and sign in separately.
 */
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_ROLES = new Set(["PARENT", "TEACHER", "SCHOOL_ADMIN", "DISTRICT_ADMIN"]);

const PUBLIC_POLICY_REASONS = new Set(["too_short", "too_weak", "breached", "reused", "missing_diversity"]);
const NO_STORE = { "cache-control": "no-store" };

export async function POST(req: Request) {
  const baseUrl = process.env.IDENTITY_SVC_URL;
  if (!baseUrl) {
    return NextResponse.json(
      { status: "error", error: { code: "IDENTITY_UNCONFIGURED", message: "Registration is unavailable", ref: "AIVO-AUTH-503" } },
      { status: 503, headers: NO_STORE },
    );
  }
  const body = (await req.json().catch(() => null)) as
    | { name?: string; email?: string; password?: string; role?: string }
    | null;
  if (!body || typeof body.email !== "string" || !body.email.trim() ||
      typeof body.name !== "string" || !body.name.trim() ||
      typeof body.password !== "string" || !body.password ||
      typeof body.role !== "string" || !body.role) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_REQUEST", message: "name, email, password, and role are required", ref: "AIVO-AUTH-400" } },
      { status: 400, headers: NO_STORE },
    );
  }
  const role = body.role.toUpperCase();
  if (!ALLOWED_ROLES.has(role)) {
    return NextResponse.json(
      { status: "error", error: { code: "BAD_ROLE", message: "Role not supported for self-serve signup", ref: "AIVO-AUTH-400" } },
      { status: 400, headers: NO_STORE },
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
      { status: "error", error: { code: "IDENTITY_UNREACHABLE", message: "Registration is unavailable", ref: "AIVO-AUTH-502" } },
      { status: 502, headers: NO_STORE },
    );
  }
  const json = (await upstream.json().catch(() => null)) as
    | { status?: string; user?: { id?: string }; error?: string; reasons?: string[]; minLength?: number }
    | null;
  // Rollout compatibility: neither legacy success data nor the old
  // duplicate-address conflict may cross this public boundary.
  const legacySuccess = json?.status === undefined && typeof json?.user?.id === "string" && !!json.user.id.trim();
  const accepted =
    (upstream.ok && (json?.status === "check_email" || legacySuccess)) ||
    (upstream.status === 409 && json?.error === "Email already registered");
  if (accepted) {
    return NextResponse.json(
      { status: "success", data: { next: "check_email" } },
      { headers: NO_STORE },
    );
  }
  const status = upstream.ok ? 502 : upstream.status;
  const details = status === 400 && Array.isArray(json?.reasons)
    ? json.reasons.filter(reason => PUBLIC_POLICY_REASONS.has(reason))
    : [];
  return NextResponse.json(
    {
      status: "error",
      error: {
        code: "REGISTER_FAILED",
        message: "Registration failed",
        ref: `AIVO-AUTH-${status}`,
        ...(details.length ? { details } : {}),
        ...(status === 400 && typeof json?.minLength === "number" ? { minLength: json.minLength } : {}),
      },
    },
    { status, headers: NO_STORE },
  );
}
