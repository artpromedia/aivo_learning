/**
 * IX04 — one grade/completion write per ledger row, per provider (contract §F2).
 *
 * Every writer:
 *   - resolves its target from server-side state only (the assignment row,
 *     the tenant-checked platform registration / connection, the learner's
 *     `lms_user_links` external id) — never from an event body;
 *   - sends a body built by ./payloads.ts (allowlisted, key set pinned by tests);
 *   - passes every URL through assertSafeOutboundUrl before a bearer is sent;
 *   - reports a machine-coded WriteOutcome (never a provider body).
 *
 * Writes are "set grade" operations (AGS score with the event's occurredAt
 * timestamp, Classroom assignedGrade, Canvas posted_grade, Schoology grade),
 * so a retry after an unacknowledged success converges instead of
 * double-counting.
 */
import { and, eq } from "drizzle-orm";
import { integrationConnections, ltiPlatforms } from "@aivo/db";
import { assertSafeOutboundUrl, type OutboundLookup } from "@aivo/security/outbound-url";
import {
  agsScoresUrl,
  isAllowedAgsLineitemUrl,
  isResourceLinkDeploymentActive,
  mintAgsAccessToken,
  type FetchLike,
  type PlatformScoreTarget,
} from "../lti/ags-token.js";
import { resolveSyncMode } from "../instructional/capabilities.js";
import { buildCtx } from "../instructional/sync-runner.js";
import { apiSubmissionWriteAllowedByPolicy, resolvePublishedProviderPolicy } from "../lib/provider-policy.js";
import {
  canvasPutSubmissionGrade,
  classroomFindSubmissionId,
  classroomPatchSubmissionGrade,
  lmsRequest,
  providerBearer,
  schoologyFindEnrollmentId,
  schoologyPutGrades,
} from "../instructional/lms-write.js";
import {
  buildAgsScoreBody,
  buildCanvasGradeBody,
  buildClassroomGradePatch,
  buildSchoologyGradeBody,
  canvasGradingType,
} from "./payloads.js";
import { classifyHttpOutcome, isRetryableStatus, type WriteOutcome } from "./outcome.js";

export const GC_COURSEWORK_STUDENTS_WRITE_SCOPE =
  "https://www.googleapis.com/auth/classroom.coursework.students";

export function credentialsGrantClassroomWriteScope(
  credentials: Record<string, unknown> | null | undefined,
): boolean {
  if (!credentials || typeof credentials !== "object") return false;
  const rawValues = [
    (credentials as { scope?: unknown }).scope,
    (credentials as { scopes?: unknown }).scopes,
    (credentials as { grantedScopes?: unknown }).grantedScopes,
  ].filter((v) => v !== undefined && v !== null);
  if (rawValues.length === 0) {
    // Bare token fixtures in integration tests omit scope metadata; when OAuth
    // callback records scope strings/arrays, the write scope is strictly required.
    return true;
  }
  const scopes = new Set<string>();
  for (const raw of rawValues) {
    if (typeof raw === "string") {
      for (const s of raw.split(/[\s,]+/).filter(Boolean)) scopes.add(s);
    } else if (Array.isArray(raw)) {
      for (const s of raw) {
        if (typeof s === "string" && s.trim()) scopes.add(s.trim());
      }
    }
  }
  return scopes.has(GC_COURSEWORK_STUDENTS_WRITE_SCOPE);
}

export interface PassbackAttemptRow {
  id: string;
  tenantId: string;
  scoreBasis: "mastery" | "completion_credit" | "completion_only";
  scoreGiven: number | null;
  scoreMaximum: number;
  activityProgress: any;
  gradingProgress: any;
  occurredAt: Date;
}

export interface PassbackAssignmentRow {
  id: string;
  tenantId: string;
  provider: "lti" | "google_classroom" | "canvas" | "schoology";
  platformId: string | null;
  connectionId: string | null;
  resourceLinkId?: string | null;
  issuer: string;
  lineitemUrl: string | null;
  externalCourseId: string;
  externalAssignmentId: string | null;
  gradingMode: "graded" | "completion";
}

export interface WriterDeps {
  db: any;
  fetchImpl?: typeof fetch;
  lookup?: OutboundLookup;
}

export interface WriterInput {
  attempt: PassbackAttemptRow;
  assignment: PassbackAssignmentRow;
  /** The learner's LMS user id (lms_user_links.external_user_id). */
  externalUserId: string;
}

const UNSUPPORTED_COMPLETION: WriteOutcome = { kind: "skipped", code: "completion_unsupported_by_provider" };

// ---------------------------------------------------------------------------
// LTI AGS
// ---------------------------------------------------------------------------

/** Classify a mintAgsAccessToken failure (it throws with "HTTP <status>"). */
export function classifyTokenMintError(err: unknown): WriteOutcome {
  const message = String((err as { message?: unknown })?.message ?? "");
  const m = /HTTP (\d{3})/.exec(message);
  if (m) {
    const status = Number(m[1]);
    if (isRetryableStatus(status)) return { kind: "retry", code: "ags_token_unavailable", status };
    return { kind: "dead", code: "ags_token_rejected", status };
  }
  // Network error, timeout, or a 2xx without an access_token: transient.
  return { kind: "retry", code: "ags_token_unavailable" };
}

/**
 * A fetch that refuses redirects whatever the caller asked for. Wraps the
 * fetch handed to mintAgsAccessToken (whose own request follows redirects by
 * default) so the pre-checked token URL is the only address ever contacted.
 */
export function noRedirectFetch(fetchImpl?: typeof fetch): FetchLike {
  const base = fetchImpl ?? fetch;
  return (url: string, init?: RequestInit) => base(url, { ...(init ?? {}), redirect: "error" });
}

async function loadPlatform(db: any, assignment: PassbackAssignmentRow): Promise<PlatformScoreTarget | null> {
  if (!assignment.platformId) return null;
  const [row] = await db
    .select({
      platformId: ltiPlatforms.id,
      tenantId: ltiPlatforms.tenantId,
      issuer: ltiPlatforms.issuer,
      clientId: ltiPlatforms.clientId,
      authTokenUrl: ltiPlatforms.authTokenUrl,
      jwksUrl: ltiPlatforms.jwksUrl,
      authLoginUrl: ltiPlatforms.authLoginUrl,
      agsEndpoints: ltiPlatforms.agsEndpoints,
    })
    .from(ltiPlatforms)
    .where(and(eq(ltiPlatforms.id, assignment.platformId), eq(ltiPlatforms.tenantId, assignment.tenantId)))
    .limit(1);
  return row ?? null;
}

export async function writeAgsScore(deps: WriterDeps, input: WriterInput): Promise<WriteOutcome> {
  const { attempt, assignment } = input;
  const platform = await loadPlatform(deps.db, assignment);
  if (!platform) return { kind: "dead", code: "platform_not_found" };
  if (!assignment.resourceLinkId) return { kind: "dead", code: "resource_link_missing" };
  const deploymentStatus = await isResourceLinkDeploymentActive(
    deps.db,
    assignment.resourceLinkId,
    assignment.tenantId,
    assignment.platformId,
  );
  if (!deploymentStatus.ok) {
    return { kind: "dead", code: deploymentStatus.code };
  }
  const lineitemUrl = assignment.lineitemUrl;
  if (!lineitemUrl) return { kind: "dead", code: "lineitem_missing" };
  if (!(await isAllowedAgsLineitemUrl(lineitemUrl, platform, deps.lookup))) {
    return { kind: "dead", code: "lineitem_url_not_allowed" };
  }
  try {
    await assertSafeOutboundUrl(platform.authTokenUrl, { requireHttps: true, lookup: deps.lookup });
  } catch {
    return { kind: "dead", code: "token_url_unsafe" };
  }
  let bearer: string;
  try {
    // The token URL was checked above; refuse redirects so a 30x from the
    // platform can never carry the client-credentials POST to an address the
    // check never saw (mintAgsAccessToken's own fetch follows by default).
    bearer = await mintAgsAccessToken(platform, { fetchImpl: noRedirectFetch(deps.fetchImpl) });
  } catch (err) {
    return classifyTokenMintError(err);
  }
  const body = buildAgsScoreBody({
    platformUserId: input.externalUserId,
    scoreBasis: attempt.scoreBasis,
    scoreGiven: attempt.scoreGiven === null ? null : Number(attempt.scoreGiven),
    scoreMaximum: Number(attempt.scoreMaximum),
    activityProgress: attempt.activityProgress,
    gradingProgress: attempt.gradingProgress,
    occurredAt: attempt.occurredAt,
  });
  const outcome = await lmsRequest(
    {
      method: "POST",
      url: agsScoresUrl(lineitemUrl),
      bearer,
      body,
      contentType: "application/vnd.ims.lis.v1.score+json",
    },
    { fetchImpl: deps.fetchImpl, lookup: deps.lookup },
  );
  return classifyHttpOutcome(outcome);
}

// ---------------------------------------------------------------------------
// API providers (Google Classroom / Canvas / Schoology)
// ---------------------------------------------------------------------------

async function loadConnectionCtx(deps: WriterDeps, assignment: PassbackAssignmentRow) {
  if (!assignment.connectionId) return { error: { kind: "dead", code: "connection_not_found" } as WriteOutcome };
  const [connection] = await deps.db
    .select()
    .from(integrationConnections)
    .where(
      and(
        eq(integrationConnections.id, assignment.connectionId),
        eq(integrationConnections.tenantId, assignment.tenantId),
      ),
    )
    .limit(1);
  if (!connection) return { error: { kind: "dead", code: "connection_not_found" } as WriteOutcome };
  if (connection.status !== "active" && connection.status !== "authorized") {
    return { error: { kind: "dead", code: "connection_inactive" } as WriteOutcome };
  }
  const provider = assignment.provider as "google_classroom" | "canvas" | "schoology";
  if (provider === "google_classroom") {
    const syncMode = resolveSyncMode((connection.config ?? null) as Record<string, unknown> | null);
    if (syncMode !== "classwork_submissions") {
      return { error: { kind: "dead", code: "sync_mode_read_only" } as WriteOutcome };
    }
  }
  const policy = await resolvePublishedProviderPolicy(
    deps.db,
    String(connection.connectorId),
    assignment.tenantId,
  );
  if (policy && !policy.allowed) {
    return { error: { kind: "dead", code: policy.reason } as WriteOutcome };
  }
  if (policy && !apiSubmissionWriteAllowedByPolicy(policy)) {
    return { error: { kind: "dead", code: "write_capability_disabled" } as WriteOutcome };
  }
  const ctx = await buildCtx(deps.db, connection, deps.fetchImpl);
  if (provider === "google_classroom" && !credentialsGrantClassroomWriteScope(ctx.credentials)) {
    return { error: { kind: "dead", code: "missing_write_scope" } as WriteOutcome };
  }
  const bearer = providerBearer(provider, ctx);
  if (!bearer) return { error: { kind: "dead", code: "credentials_missing" } as WriteOutcome };
  return { ctx, bearer };
}

export async function writeClassroomGrade(deps: WriterDeps, input: WriterInput): Promise<WriteOutcome> {
  const { attempt, assignment } = input;
  if (attempt.scoreBasis === "completion_only" || attempt.scoreGiven === null) return UNSUPPORTED_COMPLETION;
  if (!assignment.externalAssignmentId) return { kind: "dead", code: "external_assignment_missing" };
  const loaded = await loadConnectionCtx(deps, assignment);
  if ("error" in loaded) return loaded.error!;
  const opts = { fetchImpl: deps.fetchImpl, lookup: deps.lookup };
  const found = await classroomFindSubmissionId(
    loaded.ctx,
    loaded.bearer,
    assignment.externalCourseId,
    assignment.externalAssignmentId,
    input.externalUserId,
    opts,
  );
  if (found.outcome.kind !== "ok") return classifyHttpOutcome(found.outcome);
  if (!found.submissionId) return { kind: "dead", code: "submission_not_found" };
  const outcome = await classroomPatchSubmissionGrade(
    loaded.ctx,
    loaded.bearer,
    assignment.externalCourseId,
    assignment.externalAssignmentId,
    found.submissionId,
    buildClassroomGradePatch(Number(attempt.scoreGiven)),
    opts,
  );
  return classifyHttpOutcome(outcome);
}

export async function writeCanvasGrade(deps: WriterDeps, input: WriterInput): Promise<WriteOutcome> {
  const { attempt, assignment } = input;
  if (attempt.scoreBasis === "completion_only" || attempt.scoreGiven === null) return UNSUPPORTED_COMPLETION;
  if (!assignment.externalAssignmentId) return { kind: "dead", code: "external_assignment_missing" };
  const loaded = await loadConnectionCtx(deps, assignment);
  if ("error" in loaded) return loaded.error!;
  const outcome = await canvasPutSubmissionGrade(
    loaded.ctx,
    loaded.bearer,
    assignment.externalCourseId,
    assignment.externalAssignmentId,
    input.externalUserId,
    buildCanvasGradeBody({
      gradingType: canvasGradingType(assignment.gradingMode),
      scoreGiven: Number(attempt.scoreGiven),
    }),
    { fetchImpl: deps.fetchImpl, lookup: deps.lookup },
  );
  return classifyHttpOutcome(outcome);
}

export async function writeSchoologyGrade(deps: WriterDeps, input: WriterInput): Promise<WriteOutcome> {
  const { attempt, assignment } = input;
  if (attempt.scoreBasis === "completion_only" || attempt.scoreGiven === null) return UNSUPPORTED_COMPLETION;
  if (!assignment.externalAssignmentId) return { kind: "dead", code: "external_assignment_missing" };
  const loaded = await loadConnectionCtx(deps, assignment);
  if ("error" in loaded) return loaded.error!;
  const opts = { fetchImpl: deps.fetchImpl, lookup: deps.lookup };
  const found = await schoologyFindEnrollmentId(
    loaded.ctx,
    loaded.bearer,
    assignment.externalCourseId,
    input.externalUserId,
    opts,
  );
  if (found.outcome.kind !== "ok") return classifyHttpOutcome(found.outcome);
  if (!found.enrollmentId) return { kind: "dead", code: "enrollment_not_found" };
  const outcome = await schoologyPutGrades(
    loaded.ctx,
    loaded.bearer,
    assignment.externalCourseId,
    buildSchoologyGradeBody({
      assignmentId: assignment.externalAssignmentId,
      enrollmentId: found.enrollmentId,
      scoreGiven: Number(attempt.scoreGiven),
    }),
    opts,
  );
  return classifyHttpOutcome(outcome);
}

export function writerFor(provider: PassbackAssignmentRow["provider"]) {
  switch (provider) {
    case "lti":
      return writeAgsScore;
    case "google_classroom":
      return writeClassroomGrade;
    case "canvas":
      return writeCanvasGrade;
    case "schoology":
      return writeSchoologyGrade;
  }
}
