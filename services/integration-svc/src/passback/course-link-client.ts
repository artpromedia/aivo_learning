/**
 * IX04 — client for tenant-svc POST /internal/lms/course-link (contract §C2),
 * used when a teacher creates an AIVO assignment on an API connection: the
 * provider course must map to an AIVO classroom so learner completions can
 * be matched to the assignment.
 *
 * Transport: plain fetch with `Authorization: Bearer ${INTERNAL_SERVICE_TOKEN}`
 * (tenant-svc's internal routes authenticate the bearer, like HttpRosterWriter).
 * Production fails closed when TENANT_SVC_URL or the token is missing; there
 * is no dev fallback that pretends a course link exists.
 */
import type { LmsProvider } from "@aivo/db";

export interface CourseLinkRequest {
  tenantId: string;
  provider: LmsProvider;
  issuer: string;
  externalCourseId: string;
  /** The PROVIDER COURSE title when known — never an assignment title. */
  title?: string;
  teacherUserId?: string;
  defaultSchoolId?: string;
}

export type CourseLinkResult =
  | { ok: true; classroomId: string; created: boolean }
  | { ok: false; status: number; error: string };

export interface CourseLinkClientOptions {
  fetchImpl?: typeof fetch;
  tenantSvcUrl?: string;
  serviceToken?: string;
}

export async function requestCourseLink(
  input: CourseLinkRequest,
  opts: CourseLinkClientOptions = {},
): Promise<CourseLinkResult> {
  const base = (opts.tenantSvcUrl ?? process.env.TENANT_SVC_URL ?? "").replace(/\/$/, "");
  const token = opts.serviceToken ?? process.env.INTERNAL_SERVICE_TOKEN ?? "";
  if (!base || !token) {
    return { ok: false, status: 503, error: "course_link_unavailable" };
  }
  const doFetch = opts.fetchImpl ?? fetch;
  const body: Record<string, unknown> = {
    tenantId: input.tenantId,
    provider: input.provider,
    issuer: input.issuer,
    externalCourseId: input.externalCourseId,
  };
  if (input.title) body.title = input.title;
  if (input.teacherUserId) body.teacherUserId = input.teacherUserId;
  if (input.defaultSchoolId) body.defaultSchoolId = input.defaultSchoolId;
  let res: Response;
  try {
    res = await doFetch(`${base}/internal/lms/course-link`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        "x-tenant-id": input.tenantId,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return { ok: false, status: 503, error: "course_link_unavailable" };
  }
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.ok && json && typeof json.classroomId === "string") {
    return { ok: true, classroomId: json.classroomId, created: json.created === true };
  }
  const code = typeof json?.error === "string" && /^[a-z0-9_.:-]{1,120}$/.test(json.error) ? json.error : "course_link_failed";
  if (res.status === 403 || res.status === 409 || res.status === 422) {
    return { ok: false, status: res.status, error: code };
  }
  return { ok: false, status: 503, error: "course_link_unavailable" };
}
