/**
 * IX04 — LMS WRITE calls for the API-connected providers (Google Classroom,
 * Canvas, Schoology): create coursework/assignments for a teacher, and set a
 * learner's grade on one. The read adapters (google-classroom.ts, canvas.ts,
 * schoology.ts) are untouched; these helpers share only their credential
 * conventions (ConnectorContext) and base-URL rules.
 *
 * Safety rules every call here obeys:
 *   - the target URL passes `assertSafeOutboundUrl` (@aivo/security/outbound-url:
 *     https only, no userinfo, public addresses only) BEFORE a bearer is
 *     attached — the same SSRF guard the AGS token path uses;
 *   - redirects are refused (`redirect: "error"`): a redirect could carry the
 *     bearer off the verified origin;
 *   - bounded timeout; provider response bodies are parsed only for the ids
 *     we need and are NEVER logged, returned to a client, or stored — callers
 *     get an HTTP status / machine code only;
 *   - request bodies come from the allowlisted builders in
 *     ../passback/payloads.ts and nowhere else.
 */
import { assertSafeOutboundUrl, type OutboundLookup } from "@aivo/security/outbound-url";
import { assertSafeConnectorUrl } from "../lib/outbound-guard.js";
import type { ConnectorContext } from "./contract.js";

export const GOOGLE_CLASSROOM_API_ORIGIN = "https://classroom.googleapis.com";
const GOOGLE_CLASSROOM_DEFAULT_BASE = `${GOOGLE_CLASSROOM_API_ORIGIN}/v1`;
const SCHOOLOGY_DEFAULT_BASE = "https://api.schoology.com/v1";
const WRITE_TIMEOUT_MS = 15_000;

/** Classroom scope that allows grading (studentSubmissions.patch) and courseWork.create. */
export const GC_COURSEWORK_STUDENTS_SCOPE = "https://www.googleapis.com/auth/classroom.coursework.students";

/** Outcome of one outbound LMS request — status/codes only, never a provider body. */
export type LmsHttpOutcome =
  | { kind: "ok"; status: number; json: unknown }
  | { kind: "http"; status: number; retryAfterSeconds?: number }
  | { kind: "network" }
  | { kind: "timeout" }
  | { kind: "unsafe_url" };

export interface LmsWriteOptions {
  fetchImpl?: typeof fetch;
  /** DNS lookup override (tests); production resolves for real. */
  lookup?: OutboundLookup;
}

async function assertSafe(url: string, lookup?: OutboundLookup): Promise<void> {
  if (lookup) {
    await assertSafeOutboundUrl(url, { requireHttps: true, lookup });
  } else {
    await assertSafeConnectorUrl(url);
  }
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds;
  const at = Date.parse(value);
  if (Number.isFinite(at)) return Math.max(0, Math.round((at - Date.now()) / 1000));
  return undefined;
}

/**
 * One SSRF-guarded, redirect-refusing, bounded request. `body` must already
 * be an allowlisted object (see passback/payloads.ts).
 */
export async function lmsRequest(
  input: {
    method: "GET" | "POST" | "PUT" | "PATCH";
    url: string;
    bearer: string;
    body?: unknown;
    contentType?: string;
  },
  opts: LmsWriteOptions = {},
): Promise<LmsHttpOutcome> {
  try {
    await assertSafe(input.url, opts.lookup);
  } catch {
    return { kind: "unsafe_url" };
  }
  const doFetch = opts.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    authorization: `Bearer ${input.bearer}`,
    accept: "application/json",
  };
  if (input.body !== undefined) headers["content-type"] = input.contentType ?? "application/json";
  let res: Response;
  try {
    res = await doFetch(input.url, {
      method: input.method,
      headers,
      body: input.body === undefined ? undefined : JSON.stringify(input.body),
      redirect: "error",
      signal: AbortSignal.timeout(WRITE_TIMEOUT_MS),
    });
  } catch (err: any) {
    const name = String(err?.name ?? "");
    return name === "TimeoutError" || name === "AbortError" ? { kind: "timeout" } : { kind: "network" };
  }
  if (res.ok) {
    const json = await res.json().catch(() => null);
    return { kind: "ok", status: res.status, json };
  }
  // Drain the body without reading it into any surface.
  await res.arrayBuffer().catch(() => undefined);
  return { kind: "http", status: res.status, retryAfterSeconds: parseRetryAfter(res.headers.get("retry-after")) };
}

// ---------------------------------------------------------------------------
// Provider bases + bearers (same rules as the read adapters)
// ---------------------------------------------------------------------------

export function googleClassroomBase(ctx: Pick<ConnectorContext, "config">): string {
  const override = (ctx.config as { googleClassroomBaseUrl?: string }).googleClassroomBaseUrl;
  return (override || GOOGLE_CLASSROOM_DEFAULT_BASE).replace(/\/$/, "");
}

export function canvasBase(ctx: Pick<ConnectorContext, "config">): string | null {
  const url = (ctx.config as { canvasUrl?: string }).canvasUrl;
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function schoologyBase(ctx: Pick<ConnectorContext, "config">): string {
  const fromConfig = (ctx.config as { schoologyApiBase?: string }).schoologyApiBase;
  return (fromConfig || process.env.SCHOOLOGY_API_BASE || SCHOOLOGY_DEFAULT_BASE).replace(/\/$/, "");
}

/**
 * The `issuer` an API-provider row is keyed by (contract §A1): the provider
 * API origin. Google Classroom is always the public API origin (an
 * e2e/base-URL override changes where we call, not the identity namespace).
 */
export function apiProviderIssuer(
  provider: "google_classroom" | "canvas" | "schoology",
  config: Record<string, unknown>,
): string | null {
  if (provider === "google_classroom") return GOOGLE_CLASSROOM_API_ORIGIN;
  if (provider === "canvas") return canvasBase({ config });
  try {
    return new URL(schoologyBase({ config })).origin;
  } catch {
    return null;
  }
}

export function providerBearer(provider: "google_classroom" | "canvas" | "schoology", ctx: ConnectorContext): string | null {
  const creds = ctx.credentials as { accessToken?: string; apiToken?: string };
  const token = provider === "canvas" ? creds.apiToken || creds.accessToken : creds.accessToken || creds.apiToken;
  return typeof token === "string" && token.length > 0 ? token : null;
}

const enc = encodeURIComponent;

// ---------------------------------------------------------------------------
// Google Classroom
// ---------------------------------------------------------------------------

export function classroomCreateCourseWork(
  ctx: ConnectorContext,
  bearer: string,
  courseId: string,
  body: unknown,
  opts: LmsWriteOptions = {},
): Promise<LmsHttpOutcome> {
  return lmsRequest(
    { method: "POST", url: `${googleClassroomBase(ctx)}/courses/${enc(courseId)}/courseWork`, bearer, body },
    opts,
  );
}

/** studentSubmissions.list filtered to one student → the submission id (or null). */
export async function classroomFindSubmissionId(
  ctx: ConnectorContext,
  bearer: string,
  courseId: string,
  courseWorkId: string,
  userId: string,
  opts: LmsWriteOptions = {},
): Promise<{ outcome: LmsHttpOutcome; submissionId: string | null }> {
  const url = `${googleClassroomBase(ctx)}/courses/${enc(courseId)}/courseWork/${enc(courseWorkId)}/studentSubmissions?userId=${enc(userId)}`;
  const outcome = await lmsRequest({ method: "GET", url, bearer }, opts);
  if (outcome.kind !== "ok") return { outcome, submissionId: null };
  const subs = (outcome.json as { studentSubmissions?: Array<{ id?: unknown; userId?: unknown }> } | null)
    ?.studentSubmissions;
  const match = Array.isArray(subs)
    ? subs.find((s) => s && (s.userId === undefined || String(s.userId) === userId) && s.id != null)
    : undefined;
  return { outcome, submissionId: match ? String(match.id) : null };
}

export function classroomPatchSubmissionGrade(
  ctx: ConnectorContext,
  bearer: string,
  courseId: string,
  courseWorkId: string,
  submissionId: string,
  body: unknown,
  opts: LmsWriteOptions = {},
): Promise<LmsHttpOutcome> {
  const url = `${googleClassroomBase(ctx)}/courses/${enc(courseId)}/courseWork/${enc(courseWorkId)}/studentSubmissions/${enc(submissionId)}?updateMask=assignedGrade,draftGrade`;
  return lmsRequest({ method: "PATCH", url, bearer, body }, opts);
}

// ---------------------------------------------------------------------------
// Canvas
// ---------------------------------------------------------------------------

export function canvasCreateAssignment(
  ctx: ConnectorContext,
  bearer: string,
  courseId: string,
  body: unknown,
  opts: LmsWriteOptions = {},
): Promise<LmsHttpOutcome> {
  const base = canvasBase(ctx);
  if (!base) return Promise.resolve({ kind: "unsafe_url" });
  return lmsRequest(
    { method: "POST", url: `${base}/api/v1/courses/${enc(courseId)}/assignments`, bearer, body },
    opts,
  );
}

export function canvasPutSubmissionGrade(
  ctx: ConnectorContext,
  bearer: string,
  courseId: string,
  assignmentId: string,
  userId: string,
  body: unknown,
  opts: LmsWriteOptions = {},
): Promise<LmsHttpOutcome> {
  const base = canvasBase(ctx);
  if (!base) return Promise.resolve({ kind: "unsafe_url" });
  const url = `${base}/api/v1/courses/${enc(courseId)}/assignments/${enc(assignmentId)}/submissions/${enc(userId)}`;
  return lmsRequest({ method: "PUT", url, bearer, body }, opts);
}

// ---------------------------------------------------------------------------
// Schoology
// ---------------------------------------------------------------------------

export function schoologyCreateAssignment(
  ctx: ConnectorContext,
  bearer: string,
  sectionId: string,
  body: unknown,
  opts: LmsWriteOptions = {},
): Promise<LmsHttpOutcome> {
  return lmsRequest(
    { method: "POST", url: `${schoologyBase(ctx)}/sections/${enc(sectionId)}/assignments`, bearer, body },
    opts,
  );
}

export async function schoologyFindEnrollmentId(
  ctx: ConnectorContext,
  bearer: string,
  sectionId: string,
  uid: string,
  opts: LmsWriteOptions = {},
): Promise<{ outcome: LmsHttpOutcome; enrollmentId: string | null }> {
  const url = `${schoologyBase(ctx)}/sections/${enc(sectionId)}/enrollments?uid=${enc(uid)}`;
  const outcome = await lmsRequest({ method: "GET", url, bearer }, opts);
  if (outcome.kind !== "ok") return { outcome, enrollmentId: null };
  const rows = (outcome.json as { enrollment?: Array<{ id?: unknown; uid?: unknown }> } | null)?.enrollment;
  const match = Array.isArray(rows)
    ? rows.find((r) => r && r.id != null && (r.uid === undefined || String(r.uid) === uid))
    : undefined;
  return { outcome, enrollmentId: match ? String(match.id) : null };
}

export function schoologyPutGrades(
  ctx: ConnectorContext,
  bearer: string,
  sectionId: string,
  body: unknown,
  opts: LmsWriteOptions = {},
): Promise<LmsHttpOutcome> {
  return lmsRequest(
    { method: "PUT", url: `${schoologyBase(ctx)}/sections/${enc(sectionId)}/grades`, bearer, body },
    opts,
  );
}
