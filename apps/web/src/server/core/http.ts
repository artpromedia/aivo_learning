/**
 * Route-handler helpers: actor resolution from the session cookie, the {status,data} Result
 * envelope (identical to src/lib/contracts/types Result<T>), permission gating, and error capture.
 */
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import type { Role } from "@/lib/contracts/types";
import { type Actor, type Permission, can, DEFAULT_TENANT_ID } from "./rbac";
import { verifyServiceToken } from "@/lib/services/auth";
import { checkRateLimit, DEFAULT_LIMIT, DEFAULT_WINDOW_MS } from "./ratelimit";
import { newCorrelationId, recordRequest, logEvent } from "./observability";

const SESSION_COOKIE = "aivo_session";

/**
 * Resolve the signed-in actor. Web is same-origin and authenticates via the httpOnly
 * `aivo_session` cookie. React Native / native clients have no cookie jar, so they
 * present the identity token as a `Authorization: Bearer <token>` header instead —
 * verified with the shared key, exactly like the BFF. Tenant comes from the session /
 * token (real multi-tenant scope) and falls back to the demo tenant only when the
 * session predates real tenant resolution (mock/dev) — so production sessions are
 * isolated by their actual tenant, not collapsed onto one shared demo tenant.
 */
export async function getActor(): Promise<Actor | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (raw) {
    try {
      const parsed = JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as {
        userId: string;
        role: Role;
        tenantId?: string;
        permissions?: unknown;
      };
      if (parsed && typeof parsed.userId === "string" && typeof parsed.role === "string") {
        const permissions = Array.isArray(parsed.permissions)
          ? parsed.permissions.filter((p): p is string => typeof p === "string")
          : undefined;
        return {
          id: parsed.userId,
          role: parsed.role,
          tenantId: parsed.tenantId ?? DEFAULT_TENANT_ID,
          ...(permissions && permissions.length > 0 ? { permissions } : {}),
        };
      }
    } catch {
      /* malformed cookie → fall through to a bearer token */
    }
  }
  try {
    const presented = (await headers()).get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (presented) {
      const claims = await verifyServiceToken(presented);
      if (claims) {
        return {
          id: claims.userId,
          role: claims.role,
          tenantId: claims.tenantId ?? DEFAULT_TENANT_ID,
          ...(claims.permissions && claims.permissions.length > 0
            ? { permissions: claims.permissions }
            : {}),
        };
      }
    }
  } catch {
    /* no header context → unauthenticated */
  }
  return null;
}

export function ok<T>(data: T) {
  return NextResponse.json({ status: "success", data });
}

export function fail(code: string, message: string, status = 400) {
  return NextResponse.json(
    { status: "error", error: { code, message, ref: `AIVO-${status}-${code}` } },
    { status },
  );
}

/**
 * 401 if unauthenticated, 403 if the actor lacks the permission, 429 if over the per-actor rate
 * budget, else returns the actor. Deny-by-default: every enterprise route calls this first.
 */
export async function authorize(perm: Permission): Promise<{ actor: Actor } | NextResponse> {
  const actor = await getActor();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in required", 401);
  if (!can(actor, perm)) return fail("FORBIDDEN", `Missing permission: ${perm}`, 403);
  const rl = await checkRateLimit(`${actor.id}:${perm}`, DEFAULT_LIMIT, DEFAULT_WINDOW_MS);
  if (!rl.ok) return fail("RATE_LIMITED", "Too many requests — slow down", 429);
  return { actor };
}

/**
 * Wrap a handler with observability + error capture: generates a correlation id, times the call,
 * records request metrics, tags the response with `x-correlation-id`, and turns a thrown error into
 * a 500 Result (never an unhandled rejection).
 */
export async function guard(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  const correlationId = newCorrelationId();
  const start = performance.now();
  try {
    const res = await fn();
    recordRequest(res.status, performance.now() - start);
    res.headers.set("x-correlation-id", correlationId);
    return res;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error";
    const res = fail("INTERNAL", message, 500);
    recordRequest(500, performance.now() - start);
    res.headers.set("x-correlation-id", correlationId);
    logEvent({ level: "error", msg: "route handler threw", correlationId, error: message });
    return res;
  }
}
