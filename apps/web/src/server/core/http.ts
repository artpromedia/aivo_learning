/**
 * Route-handler helpers: actor resolution from the session cookie, the {status,data} Result
 * envelope (identical to src/lib/contracts/types Result<T>), permission gating, and error capture.
 */
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import type { Role } from "@/lib/contracts/types";
import { type Actor, type Permission, can, canWriteDistrictBrainReview, isAdmin, DEFAULT_TENANT_ID } from "./rbac";
import { verifyServiceToken } from "@/lib/services/auth";
import { mapIdentityRoleStrict } from "@/lib/auth/identity";
import { openSession } from "@/lib/auth/cookie-crypto";
import { normalizeLegacySponsorSession, type SessionData } from "@/lib/auth/session";
import { impersonationExpired, isImpersonationSessionData } from "@/lib/auth/impersonation-policy";
import {
  checkRateLimitPolicy,
  DEFAULT_LIMIT,
  DEFAULT_TENANT_LIMIT,
  DEFAULT_WINDOW_MS,
} from "./ratelimit";
import { newCorrelationId, recordRequest, logEvent } from "./observability";

const SESSION_COOKIE = "aivo_session";

/**
 * Resolve a tenant for an actor. In production a session/token WITHOUT a resolved
 * tenantId is denied (returns null) rather than collapsed onto the shared demo
 * tenant — a missing tenant means the request cannot be authoritatively scoped, so
 * failing closed is safer than cross-tenant leakage (F-13). Outside production the
 * demo tenant keeps mock/dev sessions (which predate real tenant resolution)
 * ergonomic.
 */
function resolveTenant(tenantId: string | undefined): string | null {
  if (tenantId) return tenantId;
  return process.env.NODE_ENV === "production" ? null : DEFAULT_TENANT_ID;
}

/**
 * Resolve the signed-in actor. Web is same-origin and authenticates via the httpOnly
 * `aivo_session` cookie — now a SIGNED JWS, so a forged/tampered cookie fails
 * verification and yields null (F-01). React Native / native clients have no cookie
 * jar, so they present the identity token as an `Authorization: Bearer <token>`
 * header instead — verified with the shared key, exactly like the BFF. Tenant comes
 * from the verified session / token; a session without a real tenant is denied in
 * production (F-13).
 */
export async function getActor(): Promise<Actor | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  const parsed = await openSession<{
    userId: string;
    role: Role;
    tenantId?: string;
    permissions?: unknown;
    impersonator?: unknown;
    impSessionId?: unknown;
    accessToken?: string;
  }>(raw);
  // A "View As" session past its hard expiry (red team 4 Nov 2026, S1) acts
  // for nobody: the request was made as the subject, so it is neither run as
  // the subject nor silently as the admin. getSession restores the admin.
  if (parsed && isImpersonationSessionData(parsed) && impersonationExpired(parsed.accessToken)) return null;
  if (parsed && typeof parsed.userId === "string" && typeof parsed.role === "string") {
    // A sponsor cookie issued before sponsor_admin existed still says
    // district_admin. getSession() resolves its pages as sponsor_admin, so the
    // API actor must too, or role-default authorization would keep
    // district-wide IEP/progress access (#607 review thread 4948358611).
    const role = normalizeLegacySponsorSession(parsed as SessionData).role;
    const tenantId = resolveTenant(parsed.tenantId);
    if (tenantId) {
      const permissions = Array.isArray(parsed.permissions)
        ? parsed.permissions.filter((p): p is string => typeof p === "string")
        : undefined;
      return {
        id: parsed.userId,
        role,
        tenantId,
        // Canonical policy (Phase 1): explicit empty bags survive decoding.
        ...(permissions != null ? { permissions } : {}),
      };
    }
  }
  try {
    const presented = (await headers()).get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (presented) {
      const claims = await verifyServiceToken(presented);
      if (claims) {
        const tenantId = resolveTenant(claims.tenantId);
        if (tenantId) {
          // identity-svc mints its role claim as the UPPERCASE user_role enum
          // ("PARENT"), while ROLE_PERMS — and every cookie-session actor — use
          // the web's lowercase Role union ("parent"). Left raw, the role-default
          // fallback in can() resolves to an empty set and EVERY authorized route
          // 403s for cookieless native clients (the App Review "error after
          // login"). Map the canonical enum here so a Bearer actor is
          // indistinguishable from the same user's cookie actor; unknown roles
          // (internal platform staff) stay un-mapped and keep failing closed
          // rather than inheriting a product role's baseline.
          const role = mapIdentityRoleStrict(claims.role) ?? claims.role;
          return {
            id: claims.userId,
            role,
            tenantId,
            ...(claims.permissions != null ? { permissions: claims.permissions } : {}),
          };
        }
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

/**
 * Base for domain errors that know their own HTTP response. `guard()` below
 * honors one of these before falling back to the generic 500 mapper, so a
 * cross-cutting error thrown from any call depth (a shared service-layer
 * helper, not just the route body) reaches the client with its exact typed
 * status/body — the route file itself needs no try/catch for it. The IEP
 * canonical-cutover retirement (src/server/services/iep/cutover.ts) is the
 * first user: it can throw from deep inside any legacy IEP write function,
 * and every one of those ~25 routes still answers the typed 410.
 */
export abstract class HttpDomainError extends Error {
  abstract toResponse(): NextResponse;
}

export function fail(code: string, message: string, status = 400) {
  return NextResponse.json(
    { status: "error", error: { code, message, ref: `AIVO-${status}-${code}` } },
    { status },
  );
}

/**
 * A typed error that tells the client what to do next, not just what went
 * wrong. `retryable` is always present: `true` means the outcome is unknown or
 * transient (retry the SAME operation, with the same idempotency key);
 * `false` means the server refused for certain (nothing was written; fix the
 * input or take `action` first). `detail` narrows the code (for example
 * INVALID_DATE_OF_BIRTH / `in_future`); `action` names the step that clears
 * it (for example `record_consent`). See
 * docs/onboarding/dob-grade-wire-contract.md.
 */
export function failTyped(
  code: string,
  message: string,
  status: number,
  opts: { retryable: boolean; detail?: string; action?: string; extra?: Record<string, unknown> },
) {
  return NextResponse.json(
    {
      status: "error",
      error: {
        code,
        message,
        ...(opts.detail ? { detail: opts.detail } : {}),
        retryable: opts.retryable,
        ...(opts.action ? { action: opts.action } : {}),
        ...(opts.extra ?? {}),
        ref: `AIVO-${status}-${code}`,
      },
    },
    { status },
  );
}

/**
 * 401 if unauthenticated, 403 if the actor lacks the permission, 429 if over the per-actor rate
 * budget, else returns the actor. Deny-by-default: every enterprise route calls this first.
 */
export async function authorize(
  perm: Permission,
  scope?: "district-brain-review",
): Promise<{ actor: Actor } | NextResponse> {
  const actor = await getActor();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in required", 401);
  const allowed = scope === "district-brain-review" && perm === "brain:write"
    ? canWriteDistrictBrainReview(actor)
    : can(actor, perm);
  if (!allowed) return fail("FORBIDDEN", `Missing permission: ${perm}`, 403);
  // Distributed budget, most-restrictive-of: per-actor (normal abuse) + per-tenant (a botnet of
  // actors inside one tenant). Shared across replicas via Redis; fails closed in production.
  const rl = await checkRateLimitPolicy([
    { scope: "user", id: actor.id, bucket: perm, limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    { scope: "tenant", id: actor.tenantId, bucket: perm, limit: DEFAULT_TENANT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
  ]);
  if (!rl.ok) {
    const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }
  return { actor };
}

/**
 * Like `authorize`, but ALSO admits a signed-in learner for a GET so they can
 * read their OWN record on learner-facing surfaces (F-15: "learner is scoped
 * to their own record"). The route MUST still scope the row to the learner
 * (e.g. `scopeLocalLearner`'s learner-self branch) — this gate never widens
 * what the scope helper allows, and a learner is never admitted for a write.
 */
export async function authorizeLearnerRead(perm: Permission): Promise<{ actor: Actor } | NextResponse> {
  const actor = await getActor();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in required", 401);
  if (!can(actor, perm) && actor.role !== "learner") {
    return fail("FORBIDDEN", `Missing permission: ${perm}`, 403);
  }
  const rl = await checkRateLimitPolicy([
    { scope: "user", id: actor.id, bucket: perm, limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    { scope: "tenant", id: actor.tenantId, bucket: perm, limit: DEFAULT_TENANT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
  ]);
  if (!rl.ok) {
    const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }
  return { actor };
}

/**
 * Like `authorize`, but additionally requires an org-oversight role
 * (platform/district/school admin or sped_lead). District-wide compliance and
 * roster surfaces enumerate EVERY learner in the tenant — data a parent /
 * caregiver / classroom teacher / therapist must not see across other
 * families' children — so the shared `iep:read` permission (which those
 * personas hold) is not a sufficient gate on its own.
 */
export async function authorizeDistrictOversight(
  perm: Permission,
): Promise<{ actor: Actor } | NextResponse> {
  const res = await authorize(perm);
  if (res instanceof NextResponse) return res;
  if (!isAdmin(res.actor.role)) {
    return fail("FORBIDDEN", "District oversight access required", 403);
  }
  return res;
}

/**
 * Like `authorize`, but for GET requests ALSO admits a bare `learner` role
 * that holds none of `iep:read`'s role default — used ONLY by the canonical
 * IEP proxy (`app/api/iep-canonical/[...path]/route.ts`) so an eligible
 * student can reach `/api/iep-canonical/*` for their OWN self-service reads
 * (`/family/:learnerId/transition`, `StudentTransition.tsx`).
 *
 * This is deliberately a ROUTE-SCOPED override, not a `ROLE_PERMS.learner`
 * grant: `iep:read` also gates several legacy `/api/iep/*` routes that do NO
 * further self-scoping of their own (e.g. `app/api/iep/[learnerId]/route.ts`
 * reads whatever `:learnerId` the URL carries) — granting the permission
 * globally would let a learner read an ARBITRARY learner's legacy record,
 * not just their own. Scoping the override to this one proxy, GET-only,
 * keeps that legacy contract intact while iep-svc re-enforces the REAL,
 * fine-grained authority on every canonical read (`requireGuardianOnLearner`'s
 * "self" branch grants a view path; `requireStaffOnLearner`-gated routes
 * still deny a bare self/guardian relationship no matter what this admits) —
 * this never widens what iep-svc allows, only what may attempt to reach it.
 * A learner is NEVER admitted for a write (POST/PUT/PATCH/DELETE).
 */
export async function authorizeIepCanonicalRead(
  perm: Permission,
  method: string,
): Promise<{ actor: Actor } | NextResponse> {
  const actor = await getActor();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in required", 401);
  const admitted = can(actor, perm) || (actor.role === "learner" && method === "GET");
  if (!admitted) return fail("FORBIDDEN", `Missing permission: ${perm}`, 403);
  const rl = await checkRateLimitPolicy([
    { scope: "user", id: actor.id, bucket: perm, limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    { scope: "tenant", id: actor.tenantId, bucket: perm, limit: DEFAULT_TENANT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
  ]);
  if (!rl.ok) {
    const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
    res.headers.set("retry-after", String(rl.retryAfterSeconds));
    return res;
  }
  return { actor };
}

/** What `guard` hands the handler it wraps. */
export interface GuardContext {
  /** The id this request's response carries as `x-correlation-id`; join log lines and audit rows to it. */
  correlationId: string;
}

/**
 * Wrap a handler with observability + error capture: generates a correlation id, times the call,
 * records request metrics, tags the response with `x-correlation-id`, and turns a thrown error into
 * a 500 Result (never an unhandled rejection). The handler is given the correlation id, so what it
 * logs or audits can be joined to the response the caller saw (C7).
 */
export async function guard(fn: (ctx: GuardContext) => Promise<NextResponse>): Promise<NextResponse> {
  const correlationId = newCorrelationId();
  const start = performance.now();
  try {
    const res = await fn({ correlationId });
    recordRequest(res.status, performance.now() - start);
    res.headers.set("x-correlation-id", correlationId);
    return res;
  } catch (err) {
    if (err instanceof HttpDomainError) {
      const res = err.toResponse();
      recordRequest(res.status, performance.now() - start);
      res.headers.set("x-correlation-id", correlationId);
      return res;
    }
    const message = err instanceof Error ? err.message : "Internal error";
    const res = fail("INTERNAL", message, 500);
    recordRequest(500, performance.now() - start);
    res.headers.set("x-correlation-id", correlationId);
    logEvent({ level: "error", msg: "route handler threw", correlationId, error: message });
    return res;
  }
}
