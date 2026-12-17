/**
 * Clerk → AIVO token exchange (ADR 0022, Phase 4) + Clerk-authenticated
 * invitation acceptance (Phase 8).
 *
 * POST /api/auth/clerk/exchange
 *   Authorization: Bearer <Clerk session token>. No client-supplied Clerk user
 *   id, role, or tenant is ever read. Verifies the Clerk token, resolves the
 *   AIVO user through the fixed trust hierarchy, and mints the EXISTING AIVO
 *   RS256 access-token contract — `sub` is the AIVO UUID, issuer and claim
 *   names unchanged, so every downstream service keeps working untouched.
 *   Lifetime = the existing adult max (15 min) — see aivoTokenTtlSeconds for
 *   why the presented token's residual life is NOT the cap.
 *   No adult refresh token is issued in Clerk mode: refresh = re-exchange.
 *
 * POST /api/auth/clerk/accept-invite
 *   Explicit invitation acceptance for a Clerk-authenticated adult. The
 *   invitation token stays single-use/server-validated; the invited role,
 *   tenant, school, learner scope are read-only from the invite row; the
 *   authenticated Clerk account must hold the invited email as a VERIFIED
 *   address (a mismatched identity gets `identity_mismatch` — switch account,
 *   never mutate the invitation).
 *
 * Every failure body is enumeration-safe: token problems are one generic 401;
 * resolution collisions are one generic 409.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  users,
  tenants,
  learners,
  learnerParents,
  identityLinks,
  tenantMemberships,
  userRoles,
  assignSchoolAdmin,
  districtAdminInvites,
  auditEvents,
  appendAudit,
} from "@aivo/db";
import { eq, and, sql, isNull, inArray } from "drizzle-orm";
import crypto from "crypto";
import { isPlanId } from "@aivo/billing-entitlements";
import { authEntryV2 } from "../lib/auth-entry.js";
import { clerkEnabled, clerkConfig } from "../lib/clerk/config.js";
import {
  verifyClerkSessionToken,
  aivoTokenTtlSeconds,
  type VerifiedClerkToken,
} from "../lib/clerk/verify.js";
import { fetchClerkUserProfile, isClerkKeyRejection } from "../lib/clerk/client.js";
import {
  resolveClerkIdentity,
  syncContactMethods,
  type ClerkResolutionDeps,
} from "../services/clerk-account-resolution.js";
import { bootstrapClerkCollaborationInvite } from "../services/clerk-collaboration-invite.js";
import { invitationContext } from "../lib/invitation-context.js";
import { MFA_FRESHNESS_MS } from "../services/admin-session.js";
import { buildWorkspaces } from "../lib/workspace-membership.js";
import { buildAccessTokenClaims, mfaRequiredFor, mintAccessToken } from "./auth.js";
import { signJWT, isPlatformRole } from "@aivo/security";
import { platformAdminLoginUrl } from "../lib/platform-links.js";
import {
  recordExchangeRequest,
  recordExchangeSuccess,
  recordExchangeFailure,
  recordExchangeFault,
  recordResolutionThrow,
  recordAuditAppendFailure,
  recordInvitationAcceptance,
  recordClerkApiUnavailable,
  type ExchangeFailureReason,
  type ExchangeFaultCode,
} from "../lib/clerk-observability.js";
import { recordDistrictInviteAccepted } from "../lib/district-onboarding-observability.js";
import { supportRefFromRequestId } from "../lib/support-ref.js";
import {
  decideTenantSessionAccess,
  tenantSessionRefusalBody,
} from "../lib/released-family.js";

/** Generic enumeration-safe bodies. */
const UNAUTHORIZED = { error: "unauthorized" };
const REVIEW = { error: "identity_review" };

/**
 * Typed operator classification of a resolution throw (workstream 3/6): the
 * user body stays the enumeration-safe {error:"exchange_failed"}, but the
 * envelope carries a `code` naming the INFRASTRUCTURE class (never account
 * state) so the web bridge can stop auto-retrying deterministic faults, plus
 * a `ref` the user can read to support — resolvable only in server logs.
 *   schema_missing   42P01/42703 — migration 0228 objects absent on this DB
 *   db_permission    42501 — role lacks privileges on a required object
 *   db_unavailable   connection/pool/startup classes — genuinely transient
 *   clerk_key_invalid Clerk's Backend API refused the SECRET KEY (401, or a
 *                    403 with a parsed Clerk body) — revoked or foreign key;
 *                    deterministic until an operator reseeds it
 *   resolution_error anything else this service threw
 */
export function classifyResolutionError(err: unknown): ExchangeFaultCode {
  if (isClerkKeyRejection(err)) return "clerk_key_invalid";
  const e = err as { code?: unknown; errno?: unknown };
  const code = typeof e?.code === "string" ? e.code : "";
  if (code === "42P01" || code === "42703") return "schema_missing";
  if (code === "42501") return "db_permission";
  if (
    code.startsWith("08") || // connection_exception family
    code.startsWith("57P") || // admin shutdown / cannot_connect_now
    code === "53300" || // too_many_connections
    code === "3D000" || // invalid_catalog_name (database does not exist)
    code === "28P01" ||
    code === "28000" || // auth failed
    code === "ECONNREFUSED" ||
    code === "ECONNRESET" ||
    code === "ENOTFOUND" ||
    code === "ETIMEDOUT" ||
    code === "EAI_AGAIN" ||
    code === "CONNECT_TIMEOUT"
  ) {
    return "db_unavailable";
  }
  return "resolution_error";
}

/** Deterministic faults the client must NOT auto-retry (mirrored by the web bridge). */
const DETERMINISTIC_FAULTS: ReadonlySet<ExchangeFaultCode> = new Set([
  "schema_missing",
  "db_permission",
  "clerk_key_invalid",
]);

/**
 * Per-subject sliding-window limiter. The global Redis-backed IP limiter
 * (index.ts) still applies in front of this; this adds the Clerk-subject and
 * AIVO-user dimensions the contract requires. Per-pod by design — the global
 * limiter is the distributed backstop.
 */
const WINDOW_MS = 60_000;
const SUBJECT_MAX = 30;
const buckets = new Map<string, number[]>();
function overLimit(key: string, max = SUBJECT_MAX): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= max) {
    buckets.set(key, hits);
    return true;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) {
      if (v.every((t) => now - t >= WINDOW_MS)) buckets.delete(k);
    }
  }
  return false;
}
/** Test hook. */
export function _resetClerkExchangeLimiter(): void {
  buckets.clear();
}

function bearerFrom(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  if (!h || Array.isArray(h)) return null;
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1]! : null;
}

async function refuse(
  reply: FastifyReply,
  status: number,
  body: Record<string, unknown>,
  reason: ExchangeFailureReason,
) {
  recordExchangeFailure(reason);
  // Deterministic and terminal refusals carry a support reference (contract
  // 03): a short hash of the request id, resolvable ONLY in server logs —
  // no PII by construction. Transient/credential refusals (401/429) don't;
  // there is nothing for support to look up that a retry won't answer.
  const withRef =
    status === 403 || status === 409 || status >= 500
      ? { ...body, ref: supportRefFromRequestId(String(reply.request.id)) }
      : body;
  reply.header("x-request-id", String(reply.request.id));
  if (status === 429 && !reply.getHeader("retry-after")) {
    // The per-subject sliding window is 60s; a full window always permits.
    // Truthful upper bound — the client contract counts this down visibly.
    reply.header("retry-after", "60");
  }
  return reply.status(status).send(withRef);
}

type TenantRow = typeof tenants.$inferSelect;

/**
 * Tenant gating for a Clerk-authenticated adult. B2C family tenants follow the
 * global AUTH_PROVIDER mode; B2B tenants additionally require their own
 * tenants.auth_provider to be `dual` or `clerk` (existing district tenants
 * default to `legacy` and keep their SSO/password doors until explicitly
 * migrated). Suspension is decided BEFORE this gate by the shared
 * `decideTenantSessionAccess` (the same answer every session door gives).
 */
function tenantGate(tenant: TenantRow | null):
  | { ok: true }
  | { ok: false; status: number; error: string; reason: ExchangeFailureReason } {
  if (!tenant) return { ok: true };
  const isB2B = typeof tenant.type === "string" && tenant.type.startsWith("B2B");
  if (isB2B && tenant.authProvider === "legacy") {
    return { ok: false, status: 403, error: "tenant_legacy_only", reason: "tenant_legacy_only" };
  }
  return { ok: true };
}

async function loadTenant(db: any, tenantId: string | null): Promise<TenantRow | null> {
  if (!tenantId) return null;
  const [t] = await db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1);
  return t ?? null;
}

/** Assemble the authorized-context summary returned by the exchange. */
async function buildContexts(db: any, user: typeof users.$inferSelect, claims: any) {
  const membershipRows = await db
    .select({
      tenantId: tenantMemberships.tenantId,
      role: tenantMemberships.role,
      status: tenantMemberships.status,
    })
    .from(tenantMemberships)
    .where(and(eq(tenantMemberships.userId, user.id), eq(tenantMemberships.status, "active")));
  const tenantIds = [
    ...new Set([user.tenantId, ...membershipRows.map((m: { tenantId: string }) => m.tenantId)]),
  ].filter(Boolean) as string[];
  const tenantRows: TenantRow[] =
    tenantIds.length > 0
      ? await db.select().from(tenants).where(inArray(tenants.id, tenantIds))
      : [];
  const workspaces = buildWorkspaces({
    homeTenantId: user.tenantId,
    homeRole: user.role,
    memberships: membershipRows,
    tenants: tenantRows.map((t) => ({ id: t.id, name: t.name, type: t.type, status: t.status })),
    currentTenantId: user.tenantId,
  });
  let learnerContexts: Array<{ id: string; name: string }> | undefined;
  if (user.role === "PARENT" || (claims.availableRoles ?? []).includes("PARENT")) {
    const primaryRows = await db
      .select({ id: learners.id, name: learners.name })
      .from(learners)
      .where(eq(learners.parentId, user.id));
    const coParentRows = await db
      .select({ id: learners.id, name: learners.name })
      .from(learnerParents)
      .innerJoin(learners, eq(learnerParents.learnerId, learners.id))
      .where(
        and(
          eq(learnerParents.userId, user.id),
          inArray(learnerParents.status, ["ACTIVE", "ACCEPTED"]),
        ),
      );
    const byId = new Map<string, { id: string; name: string }>();
    for (const row of [...primaryRows, ...coParentRows]) {
      if (!byId.has(row.id)) byId.set(row.id, row);
    }
    learnerContexts = [...byId.values()];
  }
  return {
    workspaces,
    learners: learnerContexts,
    schools:
      claims.availableSchoolIds ??
      (claims.schoolId ? [claims.schoolId] : []),
  };
}

function factorTime(token: VerifiedClerkToken, index: 0 | 1): number | undefined {
  const age = token.factorAge?.[index];
  if (age === undefined || age < 0 || token.issuedAt === undefined) return undefined;
  return Math.min(token.issuedAt * 1000, Date.now()) - age * 60_000;
}

function hasVerifiedSecondFactor(token: VerifiedClerkToken, maximumAge = MFA_FRESHNESS_MS): boolean {
  const time = factorTime(token, 1);
  return time !== undefined && Date.now() - time < maximumAge;
}

function clerkSessionContext(token: VerifiedClerkToken) {
  const mfa = authEntryV2() && hasVerifiedSecondFactor(token);
  return {
    sid: `clerk:${token.sessionId}`, amr: mfa ? ["clerk", "mfa"] : ["clerk"],
    acr: mfa ? "aal2" : "aal1",
    authTime: authEntryV2() ? factorTime(token, mfa ? 1 : 0) : Date.now(),
  };
}

async function verifyOr401(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<VerifiedClerkToken | null> {
  const raw = bearerFrom(req);
  if (!raw) {
    await refuse(reply, 401, UNAUTHORIZED, "token_invalid");
    return null;
  }
  const verified = await verifyClerkSessionToken(raw);
  if (!verified.ok) {
    if (verified.reason === "clerk_unconfigured") {
      await refuse(reply, 503, { error: "auth_provider_unavailable" }, "clerk_unconfigured");
      return null;
    }
    // One generic 401 for every token failure — reason goes to metrics only.
    await refuse(reply, 401, UNAUTHORIZED, verified.reason);
    return null;
  }
  if (overLimit(`sub:${verified.token.subject}`)) {
    await refuse(reply, 429, { error: "rate_limited" }, "rate_limited");
    return null;
  }
  return verified.token;
}

async function acceptCollaboration(
  db: any, rawToken: string, token: VerifiedClerkToken, deps: ClerkResolutionDeps, reply: FastifyReply,
) {
  const origin = process.env.FAMILY_SVC_URL;
  if (!origin) return refuse(reply, 503, { error: "invitation_service_unavailable" }, "internal_error");

  let profile;
  try {
    profile = await deps.fetchProfile(token.subject);
  } catch {
    return refuse(reply, 502, { error: "identity_temporarily_unavailable" }, "clerk_api_error");
  }
  const recipient = await bootstrapClerkCollaborationInvite(db, rawToken, token, profile);
  if (!recipient.ok) return reply.code(recipient.status).send({ error: recipient.error });
  // A collaboration session must resolve to the recipient's own workspace.
  if (!recipient.user.tenantId) return reply.code(409).send({ error: "identity_review" });
  const user = { ...recipient.user, tenantId: recipient.user.tenantId };
  if (user.deactivatedAt || user.role === "LEARNER" || isPlatformRole(user.role)) {
    return reply.code(403).send({ error: "account_unavailable" });
  }
  const access = await decideTenantSessionAccess(db, user);
  if (!access.allowed) return reply.code(access.status).send(tenantSessionRefusalBody());
  const gate = tenantGate(await loadTenant(db, user.tenantId));
  if (!gate.ok) return reply.code(gate.status).send({ error: gate.error });
  if (!hasVerifiedSecondFactor(token, 10 * 60_000) && await mfaRequiredFor(db, user)) {
    return refuse(reply, 403, { error: "mfa_required" }, "mfa_required");
  }
  // Every collaboration target (lockedTargets) is a family seat or a family
  // access invitation, so the accepted grant's source is always "family".
  // The web client needs it to open the shared learner instead of the
  // recipient's own (empty) workspace.
  if (recipient.alreadyAccepted) {
    return reply.send({ ok: true, alreadyAccepted: true, learnerId: recipient.learnerId, source: "family" });
  }

  const session = clerkSessionContext(token);
  // This bearer is for the family service. It is sent only to its configured
  // origin, only after verifying the specific recipient mailbox with Clerk.
  const assertion = await mintAccessToken(db, { ...user, email: recipient.invitedEmail }, "1m", session);
  let response: Response;
  try {
    response = await fetch(new URL("/api/family/collaboration/accept-invite", origin), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8_000),
      headers: { authorization: `Bearer ${assertion}`, "content-type": "application/json" },
      body: JSON.stringify({ token: rawToken }),
    });
  } catch {
    return refuse(reply, 503, { error: "invitation_service_unavailable" }, "internal_error");
  }
  if (!response.ok) {
    const status = [403, 409, 410, 429].includes(response.status) ? response.status : 503;
    return reply.code(status).send({ error: status === 503 ? "invitation_service_unavailable" : "invite_not_accepted" });
  }
  const receipt = await response.json().catch(() => null) as {accepted?: Array<{learnerId: string; role: string}>} | null;
  const rolesForReceipt: Record<string, string> = {
    caregiver: "CAREGIVER", parent: "PARENT", guardian: "PARENT", teacher: "TEACHER",
    parent_invited_teacher: "TEACHER", therapist: "THERAPIST", parent_invited_therapist: "THERAPIST", district_therapist: "THERAPIST",
  };
  if (!receipt?.accepted?.some(item => item.learnerId === recipient.learnerId && rolesForReceipt[item.role] === recipient.role)) {
    return reply.code(409).send({ error: "invite_not_accepted" });
  }
  recordInvitationAcceptance("accepted");
  const expiresIn = aivoTokenTtlSeconds();
  return reply.send({
    ok: true, learnerId: recipient.learnerId, source: "family", expiresIn,
    accessToken: await mintAccessToken(db, user, `${expiresIn}s`, session),
    user: { id: user.id, email: user.email, name: user.name, role: user.role, tenantId: user.tenantId },
  });
}

export async function registerClerkExchangeRoutes(
  app: FastifyInstance,
  deps: ClerkResolutionDeps = { fetchProfile: fetchClerkUserProfile },
) {
  app.post(
    "/api/auth/clerk/exchange",
    {
      config: {
        // Route-scoped IP limit on top of the global limiter.
        rateLimit: { max: 60, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          // A plan and an explicit family-registration intent are the only
          // client hints used. Role, tenant and subject stay server-owned.
          properties: {
            plan: { type: "string", maxLength: 32 },
            intent: { type: "string", enum: ["sign_in", "family_signup"] },
          },
          additionalProperties: true,
        },
      },
    },
    async (req, reply) => {
      recordExchangeRequest();
      const started = Date.now();
      if (!clerkEnabled()) {
        return refuse(reply, 503, { error: "auth_provider_unavailable" }, "clerk_unconfigured");
      }
      const token = await verifyOr401(req, reply);
      if (!token) return;
      const db = (app as any).db;

      let faultCode: ExchangeFaultCode | null = null;
      const { intent } = (req.body ?? {}) as { intent?: "sign_in" | "family_signup" };
      const outcome = await resolveClerkIdentity(db, token, req as any, deps, intent).catch(
        (err: unknown) => {
          // Otherwise nothing anywhere names the cause: the body is deliberately
          // opaque and refuse() only records reason="internal_error", so a
          // resolution throw is unrecoverable from logs after the fact. NOTE:
          // recordResolutionThrow, not req.log — this service registers Fastify
          // with `logger: false`, so req.log is a silent no-op (the incident's
          // cause vanished through exactly that hole).
          faultCode = classifyResolutionError(err);
          recordResolutionThrow({
            err,
            faultCode,
            requestId: String(req.id),
            ref: supportRefFromRequestId(String(req.id)),
          });
          return null;
        },
      );
      if (!outcome) {
        // Typed operator code + correlation reference (workstream 3): the
        // `code` names infrastructure only — which 5xx already admits — and
        // lets the bridge/client refuse to auto-retry deterministic faults
        // (a missing schema does not heal between backoffs). The user-facing
        // `error` stays the enumeration-safe exchange_failed.
        const code = faultCode ?? "resolution_error";
        recordExchangeFault(code);
        return refuse(
          reply,
          500,
          {
            error: "exchange_failed",
            code,
            deterministic: DETERMINISTIC_FAULTS.has(code),
          },
          "internal_error",
        );
      }
      if (!outcome.ok) {
        // The wrong-surface refusal names the one supported door (round 3,
        // gap B) — same contract as the pre-linked gate below and the
        // legacy district door.
        const body: Record<string, unknown> =
          outcome.error === "platform_surface_required"
            ? { error: outcome.error, next: platformAdminLoginUrl() }
            : { error: outcome.error };
        return refuse(reply, outcome.status, body, outcome.reason);
      }
      const user = outcome.user;
      if (overLimit(`user:${user.id}`, 60)) {
        return refuse(reply, 429, { error: "rate_limited" }, "rate_limited");
      }
      if (user.deactivatedAt) {
        return refuse(reply, 403, { error: "account_deactivated" }, "account_deactivated");
      }
      if (isPlatformRole(user.role)) {
        // Platform-plane identities never receive a customer session or token
        // from this public exchange (§4 admin separation): the customer BFF is
        // not authorized to host the control plane, so a platform-role token
        // here would be a confused deputy. `next` names the supported door —
        // disclosed only to the verified platform account itself, which is a
        // §17 carve-out: this is not an external administrator, and nothing is
        // revealed on any unauthenticated or customer-role path.
        return refuse(
          reply,
          403,
          { error: "platform_surface_required", next: platformAdminLoginUrl() },
          "platform_surface_required",
        );
      }
      // Suspension: the shared decision every session door uses (a family
      // the district fully released is exempt; the other tenant gates below
      // still apply).
      const tenantAccess = await decideTenantSessionAccess(db, user);
      if (!tenantAccess.allowed) {
        return refuse(reply, tenantAccess.status, tenantSessionRefusalBody(), tenantAccess.code);
      }
      const tenant = await loadTenant(db, user.tenantId);
      const gate = tenantGate(tenant);
      if (!gate.ok) {
        return refuse(reply, gate.status, { error: gate.error }, gate.reason);
      }

      if (authEntryV2() && !hasVerifiedSecondFactor(token) && await mfaRequiredFor(db, user)) {
        return refuse(reply, 403, { error: "mfa_required" }, "mfa_required");
      }
      const ttlSeconds = aivoTokenTtlSeconds();
      // Stable session id (round 9): the Clerk SESSION id anchors the sid,
      // so re-exchanging a fresh Clerk token within the SAME Clerk session
      // keeps the same sid (step-up grants survive the re-mint) while a
      // new login gets a different one. In the new flow, only signed, current
      // Clerk second-factor evidence can raise this assertion to AAL2.
      const claims = await buildAccessTokenClaims(db, user as any, clerkSessionContext(token));
      const accessToken = await signJWT(claims, `${ttlSeconds}s`);
      const contexts = await buildContexts(db, user, claims);

      const rawPlan = (req.body as any)?.plan;
      const plan = typeof rawPlan === "string" && isPlanId(rawPlan) ? rawPlan : null;

      recordExchangeSuccess({
        resolution: outcome.resolution,
        aivoUserId: user.id,
        durationMs: Date.now() - started,
      });
      // No refresh token, no cookies: the Clerk session is the only durable
      // credential; clients refresh by re-exchanging a current Clerk token.
      return reply.send({
        accessToken,
        expiresIn: ttlSeconds,
        tokenType: "Bearer",
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
          ...(claims.schoolId ? { schoolId: claims.schoolId } : {}),
        },
        availableRoles: claims.availableRoles,
        activeContext: {
          tenantId: user.tenantId,
          tenantType: tenant?.type ?? null,
          role: user.role,
          ...(claims.schoolId ? { schoolId: claims.schoolId } : {}),
        },
        contexts,
        onboarding: {
          state:
            outcome.resolution === "bootstrap" || (contexts.learners?.length ?? 0) === 0
              ? user.role === "PARENT"
                ? "parent_onboarding"
                : "active"
              : "active",
          emailVerified: !!user.emailVerified,
          isNewUser: outcome.resolution === "bootstrap" || outcome.resolution === "invitation",
          resolution: outcome.resolution,
          ...(outcome.requiredActions ? { requiredActions: outcome.requiredActions } : {}),
          ...(plan ? { plan } : {}),
        },
      });
    },
  );

  app.post(
    "/api/auth/clerk/accept-invite",
    {
      config: { rateLimit: { max: 20, timeWindow: "1 minute" } },
      schema: {
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["token"],
          properties: { token: { type: "string", minLength: 16, maxLength: 512 } },
        },
      },
    },
    async (req, reply) => {
      if (!clerkEnabled()) {
        return refuse(reply, 503, { error: "auth_provider_unavailable" }, "clerk_unconfigured");
      }
      const clerkToken = await verifyOr401(req, reply);
      if (!clerkToken) return;
      const db = (app as any).db;
      const { token: inviteToken } = req.body as { token: string };

      const tokenHash = crypto.createHash("sha256").update(inviteToken).digest("hex");
      const [invite] = await db
        .select()
        .from(districtAdminInvites)
        .where(eq(districtAdminInvites.tokenHash, tokenHash))
        .limit(1);
      if (!invite && authEntryV2()) {
        return acceptCollaboration(db, inviteToken, clerkToken, deps, reply);
      }
      if (!invite || invite.revokedAt) {
        recordInvitationAcceptance("invalid");
        return reply.status(400).send({ error: "invite_invalid" });
      }
      if (invite.acceptedAt && !authEntryV2()) {
        recordInvitationAcceptance("invalid");
        return reply.status(409).send({ error: "invite_already_accepted" });
      }
      if (authEntryV2() && invite.declinedAt) {
        return reply.status(410).send({ error: "invite_unavailable" });
      }
      if (!invite.acceptedAt && invite.expiresAt < new Date()) {
        recordInvitationAcceptance("invalid");
        return reply.status(410).send({ error: "invite_expired" });
      }
      if (isPlatformRole(invite.role)) {
        // No invitation path mints platform-plane roles today, and none may:
        // control-plane operators are provisioned on the isolated platform
        // surface, never through the public customer exchange. Checked BEFORE
        // any mutation so a mis-seeded invite row cannot be claimed here.
        return refuse(
          reply,
          403,
          { error: "platform_surface_required", next: platformAdminLoginUrl() },
          "platform_surface_required",
        );
      }

      // The authenticated Clerk account must hold the invited email VERIFIED.
      let profile;
      try {
        profile = await deps.fetchProfile(clerkToken.subject);
      } catch (e) {
        // Same cause-naming as the exchange path: a revoked key and a Clerk
        // outage answer the same 502 here, but the log line tells them apart
        // (isClerkKeyRejection throws land in the exchange path's alert first
        // — invite acceptance is never the only traffic).
        recordClerkApiUnavailable({
          err: e,
          requestId: String(req.id),
          ref: supportRefFromRequestId(String(req.id)),
        });
        return refuse(reply, 502, { error: "identity_temporarily_unavailable" }, "clerk_api_error");
      }
      const inviteEmail = String(invite.email).toLowerCase();
      if (profile.clerkUserId !== clerkToken.subject || !profile.verifiedEmails.includes(inviteEmail)) {
        // Signed into the wrong account (or the email is unverified). The
        // invitation is never mutated; the client offers switch-account or
        // add-and-verify-email, then retries.
        recordInvitationAcceptance("mismatch");
        return reply.status(403).send({ error: "identity_mismatch" });
      }

      if (authEntryV2() && !hasVerifiedSecondFactor(clerkToken, 10 * 60_000) &&
          await mfaRequiredFor(db, { role: invite.role, tenantId: invite.tenantId })) {
        return refuse(reply, 403, { error: "mfa_required" }, "mfa_required");
      }

      // The verified issuer and subject, never a user ID from the request, identify the recipient.
      const [link] = await db
        .select()
        .from(identityLinks)
        .where(
          and(
            eq(identityLinks.provider, "clerk"),
            eq(identityLinks.issuer, clerkToken.issuer),
            eq(identityLinks.externalId, clerkToken.subject),
            eq(identityLinks.status, "active"),
          ),
        )
        .limit(1);

      if (authEntryV2() && invite.acceptedAt) {
        if (!link || link.userId !== invite.acceptedUserId) {
          return reply.code(409).send({ error: "invite_already_accepted" });
        }
        // The grant might have been revoked since acceptance. Resume through
        // the ordinary exchange, which rechecks live workspace authority.
        return reply.send({ ok: true, alreadyAccepted: true });
      }
      // Suspension (shared decision): acceptance mints a session in the
      // inviting tenant, so a suspended inviting workspace refuses BEFORE
      // the invitation is claimed or any account is moved or created. The
      // linked account (when there is one) is the subject, so a released
      // family gets the same answer as on every other door.
      const inviteTenantAccess = await decideTenantSessionAccess(db, {
        id: link?.userId ?? null,
        role: invite.role,
        tenantId: invite.tenantId,
      });
      if (!inviteTenantAccess.allowed) {
        recordInvitationAcceptance("invalid");
        return refuse(
          reply,
          inviteTenantAccess.status,
          tenantSessionRefusalBody(),
          inviteTenantAccess.code,
        );
      }

      const accepted = await db.transaction(async (tx: any) => {
        if (authEntryV2()) {
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${inviteEmail}, 51))`);
          const preview = await invitationContext(tx, inviteToken);
          if (preview.status !== 200 || !("kind" in preview.body) || preview.body.kind !== "identity") {
            throw new InviteAbort(409, "invite_unavailable");
          }
          const lockedAccess = await decideTenantSessionAccess(tx, {
            id: link?.userId ?? null, role: invite.role, tenantId: invite.tenantId,
          }, { lock: true });
          if (!lockedAccess.allowed) throw new InviteAbort(lockedAccess.status, lockedAccess.code);
          if (link) {
            const [active] = await tx.select({ id: identityLinks.id }).from(identityLinks).where(and(
              eq(identityLinks.id, link.id), eq(identityLinks.userId, link.userId), eq(identityLinks.status, "active"),
              eq(identityLinks.issuer, clerkToken.issuer), eq(identityLinks.externalId, clerkToken.subject),
            )).limit(1).for("share");
            if (!active) throw new InviteAbort(409, "identity_review");
          }
        }
        const claimed = await tx
          .update(districtAdminInvites)
          .set({ acceptedAt: new Date() })
          .where(
            and(
              eq(districtAdminInvites.id, invite.id), eq(districtAdminInvites.tokenHash, tokenHash),
              isNull(districtAdminInvites.acceptedAt), isNull(districtAdminInvites.revokedAt),
              isNull(districtAdminInvites.declinedAt), sql`${districtAdminInvites.expiresAt} > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')`,
            ),
          )
          .returning({ id: districtAdminInvites.id });
        if (claimed.length === 0) return null;

        let user: typeof users.$inferSelect;
        if (link) {
          const [existing] = await tx
            .select()
            .from(users)
            .where(eq(users.id, link.userId))
            .limit(1).for("share");
          if (!existing || existing.deactivatedAt) throw new InviteAbort(403, "account_unavailable");
          if (authEntryV2()) {
            if (isPlatformRole(existing.role) || existing.role === "LEARNER") throw new InviteAbort(403, "identity_mismatch");
            if (!hasVerifiedSecondFactor(clerkToken, 10 * 60_000) && await mfaRequiredFor(tx, existing)) throw new InviteAbort(403, "mfa_required");
            if (existing.tenantId !== invite.tenantId) {
              await tx.insert(tenantMemberships).values({
                userId: existing.id, tenantId: invite.tenantId, role: invite.role, grantedBy: invite.invitedBy,
              }).onConflictDoNothing();
              const [membership] = await tx.select().from(tenantMemberships)
                .where(and(eq(tenantMemberships.userId, existing.id), eq(tenantMemberships.tenantId, invite.tenantId)))
                .limit(1);
              if (membership?.status !== "active" || membership.role !== invite.role) throw new InviteAbort(409, "identity_review");
            } else if (existing.role !== invite.role) {
              await tx.insert(userRoles).values({
                userId: existing.id, tenantId: invite.tenantId, role: invite.role,
              }).onConflictDoNothing();
              const [granted] = await tx.select().from(userRoles).where(and(
                eq(userRoles.userId, existing.id), eq(userRoles.tenantId, invite.tenantId), eq(userRoles.role, invite.role),
              )).limit(1);
              if (!granted) throw new InviteAbort(409, "identity_review");
            }
            // The transient result is scoped to the invitation. The home role,
            // home tenant, learner records and primary school remain intact.
            user = { ...existing, tenantId: invite.tenantId, role: invite.role, schoolId: invite.schoolId ?? null };
            if (!hasVerifiedSecondFactor(clerkToken, 10 * 60_000) && await mfaRequiredFor(tx, user)) {
              throw new InviteAbort(403, "mfa_required");
            }
          } else {
            const [updated] = await tx.update(users).set({
              tenantId: invite.tenantId, role: invite.role, schoolId: invite.schoolId ?? null, updatedAt: new Date(),
            }).where(eq(users.id, existing.id)).returning();
            user = updated;
          }
        } else {
          const [pending] = await tx
            .select()
            .from(users)
            .where(and(sql`lower(${users.email}) = ${inviteEmail}`, authEntryV2() ? undefined : isNull(users.deactivatedAt)))
            .limit(1).for("update");
          if (authEntryV2()) {
            const addresses = sql.join(profile.verifiedEmails.map(email => sql`${email}`), sql`, `);
            const collisions = await tx.execute(sql`
              SELECT id FROM users WHERE lower(email) IN (${addresses})
                AND id IS DISTINCT FROM ${pending?.id ?? null}::uuid
              UNION ALL SELECT user_id FROM user_contact_methods WHERE type = 'email' AND value_normalized IN (${addresses})
                AND user_id IS DISTINCT FROM ${pending?.id ?? null}::uuid
              UNION ALL SELECT user_id FROM clerk_migration_ledger WHERE clerk_user_id = ${clerkToken.subject}
              LIMIT 1`);
            if (profile.externalId || (Array.isArray(collisions) ? collisions : collisions.rows).length) {
              throw new InviteAbort(409, "identity_review");
            }
          }
          if (pending) {
            // A fresh verified mailbox cannot rebind a regular/privileged or
            // cross-tenant identity. Only activate a local, pre-provisioned
            // recipient whose invitation was issued for this same role.
            if (authEntryV2() && (pending.deactivatedAt || pending.role !== invite.role || pending.tenantId !== invite.tenantId ||
                pending.passwordHash || pending.emailVerified || isPlatformRole(pending.role))) {
              throw new InviteAbort(409, "identity_review");
            }
            // Pending-guardian / pre-provisioned activation.
            const [updated] = await tx
              .update(users)
              .set({
                tenantId: invite.tenantId,
                role: invite.role,
                schoolId: invite.schoolId ?? null,
                emailVerified: true,
                updatedAt: new Date(),
              })
              .where(eq(users.id, pending.id))
              .returning();
            user = updated;
          } else {
            const [created] = await tx
              .insert(users)
              .values({
                tenantId: invite.tenantId,
                email: inviteEmail,
                name: invite.name || profile.firstName || inviteEmail.split("@")[0],
                role: invite.role,
                emailVerified: true,
                schoolId: invite.schoolId ?? null,
                provisionedBy: "clerk",
              } as any)
              .returning();
            user = created;
          }
          const inserted = await tx
            .insert(identityLinks)
            .values({
              userId: user.id,
              tenantId: invite.tenantId,
              provider: "clerk",
              issuer: clerkToken.issuer,
              externalId: clerkToken.subject,
              email: inviteEmail,
              emailVerified: true,
              displayName: user.name,
              status: "active",
              migrationSource: "invitation",
              lastUsedAt: new Date(),
            })
            .onConflictDoNothing()
            .returning({ id: identityLinks.id });
          if (inserted.length === 0) throw new InviteAbort(409, "identity_review");
        }
        if (authEntryV2() && invite.schoolId && ["SCHOOL_ADMIN", "SPED_LEAD"].includes(invite.role)) {
          await assignSchoolAdmin(tx, { userId: user.id, tenantId: invite.tenantId,
            schoolId: invite.schoolId, role: invite.role, assignedBy: invite.invitedBy });
        }
        if (authEntryV2() && invite.role === "PARENT" && invite.learnerId) {
          const attached = await tx.update(learners).set({ parentId: user.id }).where(and(
            eq(learners.id, invite.learnerId), eq(learners.tenantId, invite.tenantId),
            sql`(${learners.parentId} IS NULL OR ${learners.parentId} = ${user.id})`,
          )).returning({ id: learners.id });
          if (!attached.length) throw new InviteAbort(409, "identity_review");
        }
        await tx
          .update(districtAdminInvites)
          .set({ acceptedUserId: user.id })
          .where(eq(districtAdminInvites.id, invite.id));
        return user;
      }).catch((e: unknown) => {
        if (e instanceof InviteAbort) return e;
        throw e;
      });

      if (accepted === null) {
        recordInvitationAcceptance("invalid");
        return reply.status(409).send({ error: "invite_already_accepted" });
      }
      if (accepted instanceof InviteAbort) {
        recordInvitationAcceptance("invalid");
        return reply.status(accepted.status).send({ error: accepted.code });
      }
      const user = accepted;

      await syncContactMethods(db, user.id, profile).catch(() => {});
      // The invitation is claimed and the user updated — a lost audit mirror
      // line must not fail the acceptance (recordAuditAppendFailure pages
      // operators instead).
      await appendAudit(db, "audit_events", auditEvents, {
        tenantId: invite.tenantId,
        userId: user.id,
        eventType: "CLERK_INVITE_ACCEPTED",
        resourceType: "invite",
        resourceId: invite.id,
        details: { role: invite.role, schoolId: invite.schoolId ?? null },
        ipAddress:
          String(req.headers["x-forwarded-for"] ?? "")
            .split(",")[0]
            ?.trim() ||
          req.ip ||
          null,
        userAgent: (req.headers["user-agent"] as string) || null,
      }).catch((e: unknown) => recordAuditAppendFailure("invite_accept_route", e));
      recordInvitationAcceptance("accepted");
      recordDistrictInviteAccepted({
        inviteId: invite.id,
        tenantId: invite.tenantId,
        role: invite.role,
      });

      const ttlSeconds = aivoTokenTtlSeconds();
      // Stable session id (round 9): acceptance is authenticated by the
      // caller's Clerk session, so its sid anchors here too — the client's
      // follow-up re-exchanges of the same Clerk session keep it. Same
      // honest federation-marker assurance as the exchange door.
      const accessToken = await mintAccessToken(db, user as any, `${ttlSeconds}s`, clerkSessionContext(clerkToken));
      return reply.send({
        ok: true,
        accessToken,
        expiresIn: ttlSeconds,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          tenantId: user.tenantId,
          ...(user.schoolId ? { schoolId: user.schoolId } : {}),
        },
      });
    },
  );
}

class InviteAbort extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
