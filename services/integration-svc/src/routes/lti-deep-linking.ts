/**
 * IX04 §G5 — teachers assign AIVO work from the LMS (LTI Deep Linking 2.0).
 *
 * A verified LtiDeepLinkingRequest launch by a TEACHER mints a signed
 * 30-minute deep-link session that now also names the tenant, platform,
 * LTI context, AIVO classroom and AIVO teacher (see lti.ts). With it:
 *
 *   GET  /api/lti/deeplinking/activities?deep_link_session=…  → the AIVO
 *        activities that teacher may assign (bounded, filterable pages of
 *        the platform catalogue — src/lti/activity-catalog.ts).
 *   POST /api/lti/deeplinking/select  { deep_link_session, selections:[…] }
 *        → one `lms_assignments` row per selection (status pending_link)
 *        and an ltiResourceLink content item carrying a lineItem (score
 *        maximum, the assignment id as resourceId) and the AIVO custom
 *        params the platform will send back on every launch of the link.
 *
 * Both require the caller's identity JWT to be the session's AIVO teacher in
 * the session's tenant. Content-item URLs are built server-side from APP_URL
 * and must pass resolveLaunchTarget — a selection never carries a URL.
 */
import type { FastifyInstance, FastifyReply } from "fastify";
import * as jose from "jose";
import { verifyJWT } from "@aivo/security";
import { LMS_ACTIVITY_TYPES, type LmsActivityType } from "@aivo/db";
import { createTenantFeatureGate, type TenantFeatureGate } from "../lib/tenant-feature-gate.js";
import { isNamedDeploymentActiveForPlatform } from "../lti/ags-token.js";
import { isUuid } from "../lti/jit.js";
import {
  assertLtiNotKilled,
  assertTenantLtiAllowed,
  extractBearerTenantId,
} from "../lti/tenant-runtime-gate.js";
import {
  listCatalogActivities,
  resolveCatalogActivity,
  unassignableActivityReason,
  DEFAULT_SCORE_MAXIMUM,
} from "../lti/activity-catalog.js";
import {
  boundedTitle,
  effectiveGradingMode,
  parseGradingMode,
  parseScoreMaximum,
  type DeepLinkAssignmentInput,
} from "../lti/assignment-binding.js";
import type { LtiRuntimeStore } from "../lti/store.js";

export const DEEP_LINK_TOKEN_USE = "lti_deep_link";
export const MAX_SELECTIONS = 20;

/** The IX04 deep-link session (signed by the launch leg). */
export interface DeepLinkSession {
  platformIss: string;
  clientId: string;
  deploymentId: string;
  returnUrl?: string;
  dlData?: string;
  tenantId: string | null;
  platformId: string | null;
  /** LTI context.id (lms_assignments.external_course_id). */
  contextId: string | null;
  contextDbId: string | null;
  classroomId: string | null;
  aivoUserId: string | null;
}

/** Verify a deep_link_session token; null when invalid/expired/foreign. */
export async function verifyDeepLinkSession(
  token: unknown,
  secret: Uint8Array,
): Promise<DeepLinkSession | null> {
  if (typeof token !== "string" || !token) return null;
  let dl: jose.JWTPayload;
  try {
    dl = (await jose.jwtVerify(token, secret, { algorithms: ["HS256"] })).payload;
  } catch {
    return null;
  }
  if (
    dl.use !== DEEP_LINK_TOKEN_USE ||
    typeof dl.platform_iss !== "string" ||
    typeof dl.client_id !== "string" ||
    typeof dl.deployment_id !== "string"
  ) {
    return null;
  }
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  return {
    platformIss: dl.platform_iss,
    clientId: dl.client_id,
    deploymentId: dl.deployment_id,
    ...(typeof dl.return_url === "string" ? { returnUrl: dl.return_url } : {}),
    ...(typeof dl.dl_data === "string" ? { dlData: dl.dl_data } : {}),
    tenantId: isUuid(dl.tenant_id) ? dl.tenant_id : null,
    platformId: isUuid(dl.platform_id) ? dl.platform_id : null,
    contextId: str(dl.context_id),
    contextDbId: isUuid(dl.context_db_id) ? dl.context_db_id : null,
    classroomId: isUuid(dl.classroom_id) ? dl.classroom_id : null,
    aivoUserId: isUuid(dl.aivo_user_id) ? dl.aivo_user_id : null,
  };
}

/**
 * The caller must be the session's AIVO teacher, in the session's tenant.
 * Sends the refusal and returns false otherwise.
 */
export async function requireDeepLinkTeacher(
  headers: Record<string, unknown>,
  dl: DeepLinkSession,
  reply: FastifyReply,
): Promise<boolean> {
  if (!dl.tenantId || !dl.aivoUserId || !dl.platformId) {
    // A pre-IX04 session carries no AIVO identity: it can only sign raw
    // content items (the BX11 path), never create assignments.
    reply.code(401).send({ error: "invalid_deep_link_session" });
    return false;
  }
  const auth = headers["authorization"];
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_authorization" });
    return false;
  }
  let claims: { sub?: unknown; tenantId?: unknown; role?: unknown };
  try {
    claims = (await verifyJWT(auth.slice(7))) as { sub?: unknown; tenantId?: unknown; role?: unknown };
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return false;
  }
  if (claims.role && claims.role !== "TEACHER" && claims.role !== "SCHOOL_ADMIN" && claims.role !== "DISTRICT_ADMIN") {
    reply.code(403).send({ error: "deep_linking_requires_teacher" });
    return false;
  }
  if (claims.sub !== dl.aivoUserId || claims.tenantId !== dl.tenantId) {
    reply.code(403).send({ error: "deep_link_session_mismatch" });
    return false;
  }
  return true;
}

/** The session's platform must still be registered, to the session's tenant. */
async function sessionPlatformStillOwned(store: LtiRuntimeStore, dl: DeepLinkSession): Promise<boolean> {
  const [platform] = await store.findPlatforms({ issuer: dl.platformIss, clientId: dl.clientId });
  return !!platform && platform.id === dl.platformId && platform.tenantId === dl.tenantId;
}

function isActivityType(v: unknown): v is LmsActivityType {
  return typeof v === "string" && (LMS_ACTIVITY_TYPES as readonly string[]).includes(v);
}

export interface DeepLinkingRouteOptions {
  secret: () => Uint8Array;
  db?: any;
  gate?: TenantFeatureGate;
}

/** GET /api/lti/deeplinking/activities (secured scope). */
export function registerLtiDeepLinkingRoutes(
  app: FastifyInstance,
  store: LtiRuntimeStore,
  opts: DeepLinkingRouteOptions,
): void {
  const gate = opts.gate ?? createTenantFeatureGate(opts.db ?? null);

  app.get<{
    Querystring: {
      deep_link_session?: string;
      activityType?: string;
      subject?: string;
      q?: string;
      limit?: string;
      offset?: string;
    };
  }>("/api/lti/deeplinking/activities", async (request, reply) => {
    if (!assertLtiNotKilled(reply)) return;
    const q = request.query ?? {};
    const dl = await verifyDeepLinkSession(q.deep_link_session, opts.secret());
    const candidateTenant = dl?.tenantId ?? (await extractBearerTenantId(request.headers));
    const gateCheck = await assertTenantLtiAllowed({
      db: opts.db,
      gate,
      tenantId: candidateTenant,
      reply,
    });
    if (!gateCheck.ok) return;
    if (!dl) return reply.code(401).send({ error: "invalid_deep_link_session" });
    if (!(await requireDeepLinkTeacher(request.headers, dl, reply))) return;
    if (!(await sessionPlatformStillOwned(store, dl))) {
      return reply.code(401).send({ error: "invalid_deep_link_session" });
    }
    if (opts.db && dl.platformId && dl.deploymentId) {
      const active = await isNamedDeploymentActiveForPlatform(opts.db, dl.platformId, dl.deploymentId);
      if (!active) {
        return reply.code(409).send({ error: "deployment_inactive" });
      }
    }
    if (q.activityType !== undefined && !isActivityType(q.activityType)) {
      return reply.code(400).send({ error: "invalid_request", field: "activityType" });
    }
    const page = listCatalogActivities({
      activityType: q.activityType as LmsActivityType | undefined,
      subject: typeof q.subject === "string" && q.subject ? q.subject.slice(0, 64) : undefined,
      q: typeof q.q === "string" ? q.q : undefined,
      limit: q.limit !== undefined ? Number(q.limit) : undefined,
      offset: q.offset !== undefined ? Number(q.offset) : undefined,
    });
    return reply.send({
      activities: page.activities,
      total: page.total,
      classroomId: dl.classroomId,
      deploymentId: dl.deploymentId,
      contextId: dl.contextId,
      returnUrl: dl.returnUrl ?? null,
      // What POST /select will answer, so the picker can say so up front.
      ...(dl.contextId && dl.classroomId
        ? { assignable: true }
        : { assignable: false, reason: dl.contextId ? "classroom_unresolved" : "deep_link_context_missing" }),
    });
  });
}

export type SelectionValidation =
  | { ok: true; selections: DeepLinkAssignmentInput[] }
  | { ok: false; error: string; index?: number; field?: string; reason?: string };

/** Validate `selections` against the catalogue and vocabularies. */
export function validateSelections(raw: unknown): SelectionValidation {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_SELECTIONS) {
    return { ok: false, error: "invalid_selections", field: "selections" };
  }
  const out: DeepLinkAssignmentInput[] = [];
  for (let index = 0; index < raw.length; index++) {
    const s = raw[index] as Record<string, unknown> | null;
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      return { ok: false, error: "invalid_selection", index };
    }
    if (!isActivityType(s.activityType)) {
      return { ok: false, error: "invalid_selection", index, field: "activityType" };
    }
    // An activity that could never post a grade (activity-catalog.ts
    // SKILL_CHECKS_ASSIGNABLE) is refused with its reason, not just "unknown".
    const reason = unassignableActivityReason(s.activityType, s.activityId);
    if (reason) return { ok: false, error: "invalid_selection", index, field: "activityId", reason };
    const activity = resolveCatalogActivity(s.activityType, String(s.activityId ?? ""));
    if (typeof s.activityId !== "string" || !activity) {
      return { ok: false, error: "invalid_selection", index, field: "activityId" };
    }
    const gradingMode = s.gradingMode === undefined ? "graded" : parseGradingMode(s.gradingMode);
    if (!gradingMode) return { ok: false, error: "invalid_selection", index, field: "gradingMode" };
    const scoreMaximum =
      s.scoreMaximum === undefined ? DEFAULT_SCORE_MAXIMUM : parseScoreMaximum(s.scoreMaximum);
    if (scoreMaximum === null) {
      return { ok: false, error: "invalid_selection", index, field: "scoreMaximum" };
    }
    if (s.title !== undefined && (typeof s.title !== "string" || s.title.length > 500)) {
      return { ok: false, error: "invalid_selection", index, field: "title" };
    }
    out.push({
      activityType: activity.activityType,
      activityId: activity.activityId,
      title: boundedTitle(s.title, activity.title),
      gradingMode: effectiveGradingMode(activity.activityType, gradingMode),
      scoreMaximum,
    });
  }
  return { ok: true, selections: out };
}

/** The content item AIVO signs for one created assignment (§G5). */
export function assignmentContentItem(
  assignmentId: string,
  selection: DeepLinkAssignmentInput,
  url: string,
): Record<string, unknown> {
  return {
    type: "ltiResourceLink",
    title: selection.title,
    url,
    lineItem: {
      scoreMaximum: selection.scoreMaximum,
      label: selection.title,
      resourceId: assignmentId,
      tag: `aivo:${selection.activityType}`,
    },
    custom: {
      aivo_assignment_id: assignmentId,
      aivo_activity_type: selection.activityType,
      aivo_activity_id: selection.activityId,
      aivo_grading_mode: selection.gradingMode,
      aivo_score_maximum: String(selection.scoreMaximum),
    },
  };
}

export interface SelectionHandlingDeps {
  store: LtiRuntimeStore;
  /** The deployment's web origin (APP_URL). */
  appBaseUrl: () => string;
  /** BX11's launch-target allowlist check. */
  resolveLaunchTarget: (raw: string) => string | null;
  /** Throws/returns null when no signing key is configured (checked before any write). */
  hasSigningKey: () => Promise<boolean>;
}

/**
 * The IX04 `selections` leg of POST /api/lti/deeplinking/select: validates,
 * authorizes, creates the pending assignments and returns the content items
 * to sign — or sends the refusal and returns null.
 */
export async function handleDeepLinkSelections(
  headers: Record<string, unknown>,
  dl: DeepLinkSession,
  rawSelections: unknown,
  reply: FastifyReply,
  deps: SelectionHandlingDeps,
): Promise<Array<Record<string, unknown>> | null> {
  if (!(await requireDeepLinkTeacher(headers, dl, reply))) return null;
  if (!(await sessionPlatformStillOwned(deps.store, dl))) {
    reply.code(401).send({ error: "invalid_deep_link_session" });
    return null;
  }
  if (!dl.contextId) {
    reply.code(400).send({ error: "deep_link_context_missing" });
    return null;
  }
  if (!dl.classroomId) {
    // The launch could not map this course to an AIVO classroom (tenant-svc
    // school_unresolved — jit.ts CLASSROOM_UNRESOLVED). An assignment created
    // now would never reach a learner's work, so it would post nothing.
    reply.code(409).send({ error: "classroom_unresolved" });
    return null;
  }
  const validated = validateSelections(rawSelections);
  if (!validated.ok) {
    const { ok: _ok, ...refusal } = validated;
    reply.code(400).send(refusal);
    return null;
  }
  const base = deps.appBaseUrl().replace(/\/+$/, "");
  // Probe the URL shape BEFORE writing: an unconfigured APP_URL/allowlist
  // must not leave orphan pending assignments behind.
  if (deps.resolveLaunchTarget(`${base}/lti/activities/00000000-0000-4000-8000-000000000000`) === null) {
    reply.code(500).send({ error: "activity_url_not_allowed" });
    return null;
  }
  if (!(await deps.hasSigningKey())) {
    reply.code(500).send({ error: "LTI_PRIVATE_KEY not configured" });
    return null;
  }
  const ids = await deps.store.createDeepLinkAssignments(
    {
      tenantId: dl.tenantId!,
      platformId: dl.platformId!,
      issuer: dl.platformIss,
      contextId: dl.contextId,
      classroomId: dl.classroomId,
      createdByUserId: dl.aivoUserId!,
    },
    validated.selections,
  );
  const items: Array<Record<string, unknown>> = [];
  for (let i = 0; i < ids.length; i++) {
    const url = deps.resolveLaunchTarget(`${base}/lti/activities/${ids[i]}`);
    if (!url) {
      reply.code(500).send({ error: "activity_url_not_allowed" });
      return null;
    }
    items.push(assignmentContentItem(ids[i], validated.selections[i], url));
  }
  return items;
}
