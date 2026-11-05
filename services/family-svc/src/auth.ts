import { FastifyRequest, FastifyReply } from "fastify";
import { eq } from "drizzle-orm";
import {
  learners,
  authorizeLearnerRead,
  resolveTeacherLink,
  type LearnerReadDecision,
  type LearnerReadPolicy,
} from "@aivo/db";
import {
  verifyJWT,
  JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
} from "@aivo/security";
import { BEARER_AUDIENCE } from "./lib/bearer-audience.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export interface AuthUser {
  sub: string;
  tenantId: string;
  role: string;
  email?: string;
  name?: string;
  /** LEARNER tokens: the learners-ROW id (sub is the learner's users.id). */
  learnerId?: string;
}

export function extractToken(request: FastifyRequest): string | null {
  const auth = request.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  return null;
}

export async function authenticateRequest(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<AuthUser | null> {
  const token = extractToken(request);
  if (!token) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  let payload: JWTPayload;
  try {
    payload = await verifyJWT(token, { audience: BEARER_AUDIENCE, impersonationRequest: { method: request.method, path: request.url.split("?")[0], service: "family-svc" } });
  } catch (_err: any) {
    reply.code(_err?.statusCode === 503 ? 503 : 401).send({ error: "Invalid token" });
    return null;
  }

  // ADR 0020 — the `x-aivo-active-role` header is a hint only, never a
  // privilege grant. Reject (and audit) a header naming a role the token
  // does not grant. Single-role tokens make this a no-op for normal
  // callers (their app sends its own role); it catches spoofed headers.
  const activeRole = checkActiveRole(payload.role, request.headers[ACTIVE_ROLE_HEADER], {
    availableRoles: payload.availableRoles,
  });
  if (!activeRole.ok) {
    request.log?.warn?.(
      {
        event: ACTIVE_ROLE_SPOOFING_EVENT,
        userId: payload.sub,
        tenantId: payload.tenantId,
        requested: activeRole.requested,
        granted: activeRole.granted,
      },
      "rejected x-aivo-active-role header (token does not grant the requested role)",
    );
    reply.code(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
    return null;
  }

  return payload as AuthUser;
}

/**
 * Parent-ownership check (learners.parent_id, RLS-scoped to the tenant claim)
 * and the principal-scoped transaction seam every route file uses
 * (`runScoped`). Both moved verbatim to @aivo/db
 * (packages/db/src/learner-policy/principal.ts) with the learner policy
 * engine, whose owner fast-path decides on the same check — so family routes
 * and the engine can never disagree about who owns a learner.
 */
export { verifyParentOwnership, runPrincipalScoped as runScoped } from "@aivo/db";

/**
 * The learners-ROW id a LEARNER token acts for. pin-login mints `sub` as the
 * learner's users.id while every relationship table (learner_teachers,
 * quiz_submissions…) keys on learners.id — run #176's PIN session saw an
 * empty quiz list because the list route trusted `sub` verbatim. Resolution
 * order: the signed learnerId claim, then sub AS a learners.id (legacy
 * tokens), then sub as the learner's users.id. Null = not resolvable.
 */
export async function resolveLearnerRowId(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: Pick<AuthUser, "sub" | "role" | "learnerId">,
): Promise<string | null> {
  if (claims.role !== "LEARNER") return null;
  if (isUuid(claims.learnerId ?? "")) return claims.learnerId as string;
  if (!isUuid(claims.sub)) return null;
  try {
    const [byRow] = await db
      .select({ id: learners.id })
      .from(learners)
      .where(eq(learners.id, claims.sub))
      .limit(1);
    if (byRow) return byRow.id;
    const [byUser] = await db
      .select({ id: learners.id })
      .from(learners)
      .where(eq(learners.userId, claims.sub))
      .limit(1);
    return byUser?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * True iff `userSub` holds a LIVE teacher relationship to `learnerId`.
 *
 * Audit A01 (C01 fix round 1): this used to answer on the legacy
 * `learner_teachers` row alone, so a parent who REVOKED / SUSPENDED the
 * teacher's canonical `learner_access_grants` row (or whose grant
 * time-expired) left the teacher reading through the stale link. It now
 * delegates to `resolveTeacherLink` (./lib/policy.ts), which applies the
 * canonical tombstone rules before honouring an ACCEPTED legacy link. Every
 * caller (whats-working, teacher-quizzes, the learner-read fast path) gets
 * the same decision. Lookup failure is a deny.
 */
export async function verifyTeacherAccess(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  tenantId: string,
  userSub: string,
  learnerId: string,
): Promise<boolean> {
  if (!isUuid(tenantId) || !isUuid(userSub) || !isUuid(learnerId)) {
    return false;
  }
  try {
    const decision = await resolveTeacherLink(db, { sub: userSub, tenantId }, learnerId);
    return decision.allow;
  } catch {
    return false;
  }
}

/**
 * Learner-scoped READ authorization — RETIRED relationship-existence union.
 *
 * Audit A01: this helper used to answer "does ANY accepted relationship row
 * exist?" — an ACCEPTED `learner_access_grants` row with ZERO permission keys
 * or a past `expires_at` passed, and every accepted relationship read the same
 * payload (functioning level, IEP existence, clinical profile). It now
 * DELEGATES to the canonical per-action decision in
 * ./lib/learner-read-access.ts (`authorizeLearnerRead` → `resolveLearnerAccess`)
 * and REQUIRES the caller to declare the read's policy, so no endpoint can
 * authorize on relationship existence again. The signature keeps the
 * `(db, claims, learnerId, …)` shape so existing call sites (and the source
 * locks that pin them) migrate by naming a policy.
 *
 * C01 fix round 2 (F3): the Boolean is retired for good — this returns the
 * STRUCTURED decision, so every caller sends the uniform denial body
 * (`sendLearnerReadDenied`: `{ error, code: <policy reason> }`) and the web
 * layer can tell "access expired / revoked / wrong category" apart from "no
 * relationship yet". A lookup failure is `authorization_unavailable`
 * (denied), never a throw.
 *
 * Still not a mutation gate: routes keep explicit write authority (parent
 * ownership, or an explicitly named write policy constant).
 */
export async function verifyLearnerAccess(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  claims: Pick<AuthUser, "tenantId" | "sub" | "role" | "learnerId">,
  learnerId: string,
  policy: LearnerReadPolicy,
): Promise<LearnerReadDecision> {
  try {
    return await authorizeLearnerRead(db, claims, learnerId, policy);
  } catch {
    return { allow: false, reason: "authorization_unavailable" };
  }
}
