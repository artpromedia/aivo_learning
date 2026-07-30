/**
 * Shared plumbing for the district baseline-policy admin BFF (board 1h).
 *
 * Thin proxy over assessment-svc's baseline policy-template APIs
 * (`/api/assessments/baseline/policy-templates*`): the BFF authenticates a
 * DISTRICT/SCHOOL ADMIN session (follows the /api/admin/brain-status
 * precedent), forwards the admin's identity token so upstream tenant-scoped
 * authorization stays authoritative, and passes status + body through
 * unchanged — it never reshapes, caches, or invents policy data. Tenant
 * scoping happens upstream from the verified token claims; the browser never
 * names a tenant.
 */
import { NextResponse } from "next/server";
import { authorize, fail } from "@/server/core/http";
import { isAdmin } from "@/server/core/rbac";
import { getSession } from "@/lib/auth/session";
import { mintServiceToken } from "@/lib/services/auth";
import { serviceBaseUrl } from "@/lib/services/registry";

const UPSTREAM_ROOT = "/api/assessments/baseline-policy-templates";

/** The authorized admin actor, for route-level audit emission. */
export interface BaselinePolicyAdmin {
  actor: { id: string; role: string; tenantId: string };
}

/**
 * Route-level gate: authenticated session with brain:write scope AND an
 * admin role. Every route in this directory calls this FIRST — the auth
 * check lives in the route file (auditable at the route boundary), and the
 * proxy takes the authorized actor as a required argument so no caller can
 * reach upstream without it.
 */
export async function requireBaselinePolicyAdmin(): Promise<BaselinePolicyAdmin | NextResponse> {
  const auth = await authorize("brain:write");
  if (auth instanceof NextResponse) return auth;
  if (!isAdmin(auth.actor.role)) {
    return fail("FORBIDDEN", "District/school administrators only", 403);
  }
  return auth as BaselinePolicyAdmin;
}

export async function proxyBaselinePolicyRequest(
  req: Request,
  subPath: string,
  auth: BaselinePolicyAdmin,
  init?: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" },
): Promise<NextResponse> {
  const base = serviceBaseUrl("assessment");
  if (!base) {
    return fail(
      "SERVICE_UNCONFIGURED",
      "Baseline policies need the assessment service, which is not configured in this deployment.",
      503,
    );
  }
  const session = await getSession();
  const token = session ? (session.accessToken ?? (await mintServiceToken(session))) : null;
  if (!token) {
    return fail("TOKEN_UNAVAILABLE", "Could not establish your identity with the platform services.", 503);
  }

  const method = init?.method ?? (req.method as "GET" | "POST" | "PUT" | "PATCH" | "DELETE");
  const search = new URL(req.url).search;
  const target = `${base}${UPSTREAM_ROOT}${subPath}${search}`;

  const headers: Record<string, string> = {
    accept: "application/json",
    authorization: `Bearer ${token}`,
    "x-aivo-user": auth.actor.id,
    "x-aivo-active-role": auth.actor.role,
  };
  // Gated mutations carry the admin's five-minute step-up grant — forward it
  // verbatim so assessment-svc (the authority) can verify scope + freshness.
  const stepUp = req.headers.get("x-step-up-token");
  if (stepUp) headers["x-step-up-token"] = stepUp;
  let body: string | undefined;
  if (method !== "GET") {
    body = await req.text();
    if (body) headers["content-type"] = "application/json";
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method,
      headers,
      ...(body ? { body } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    return fail("SERVICE_UNREACHABLE", "The assessment service could not be reached.", 502);
  }

  const text = await upstream.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!upstream.ok) {
    const rec = json && typeof json === "object" ? (json as Record<string, unknown>) : null;
    const message =
      (typeof rec?.message === "string" && rec.message) ||
      (typeof rec?.error === "string" && rec.error) ||
      `Baseline policy request failed (upstream ${upstream.status}).`;
    // Preserve the upstream machine code (e.g. STEP_UP_REQUIRED,
    // template_immutable) so the console can branch on it.
    const code =
      (typeof rec?.code === "string" && rec.code) ||
      (typeof rec?.error === "string" && rec.error === "template_immutable" ? "template_immutable" : null) ||
      "BASELINE_POLICY_UPSTREAM";
    return fail(code, message, upstream.status);
  }
  return NextResponse.json({ status: "success", data: json }, { status: upstream.status });
}
