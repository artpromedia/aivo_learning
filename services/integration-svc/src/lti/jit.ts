/**
 * IX04 — just-in-time AIVO accounts for verified LTI launches.
 *
 * After a launch is verified against the stored registration and persisted,
 * the launching LMS user becomes an AIVO user in the platform's tenant:
 *
 *   TEACHER  identity-svc link-user (roster → email → create)
 *            → tenant-svc course-link (LMS course ⇒ AIVO classroom)
 *   LEARNER  tenant-svc course-link → identity-svc link-user (the
 *            classroom's school) → tenant-svc enroll
 *
 * (IX04 contract §B1 / §C2 / §C3 / §G2.) The tenant ALWAYS comes from the
 * verified platform registration, never from a request body. Any failure
 * fails the launch closed: no partial session is ever minted — except the one
 * typed course-link refusal `school_unresolved`, which mints the session with
 * no classroom and the CLASSROOM_UNRESOLVED warning (see below).
 *
 * Transport is plain fetch with `Authorization: Bearer INTERNAL_SERVICE_TOKEN`
 * — the identity/tenant internal routes authenticate the bearer, like the SIS
 * HttpRosterWriter. These are cluster-internal sibling services (not an LMS),
 * so the public-address SSRF guard does not apply; redirects are refused.
 */
import { internalServiceToken } from "@aivo/security";

export type JitRole = "TEACHER" | "LEARNER";

export interface LinkUserRequest {
  tenantId: string;
  provider: "lti";
  issuer: string;
  externalUserId: string;
  role: JitRole;
  email?: string;
  name?: string;
  rosterSourcedId?: string;
  schoolId?: string;
}
export interface LinkUserResponse {
  userId: string;
  learnerId: string | null;
  matchedBy: string;
  created: boolean;
}

export interface CourseLinkRequest {
  tenantId: string;
  provider: "lti";
  issuer: string;
  externalCourseId: string;
  title: string;
  teacherUserId?: string;
  ltiContextId?: string;
  /**
   * §C2: only ever from verified registration config, never a launch claim.
   * The LTI registration has no such field yet, so a launch never sends it.
   */
  defaultSchoolId?: string;
}
export interface CourseLinkResponse {
  classroomId: string;
  created: boolean;
}

export interface EnrollRequest {
  tenantId: string;
  classroomId: string;
  learnerId: string;
}
export interface EnrollResponse {
  enrollmentId: string;
  created: boolean;
}

/** A sibling-service outcome: data, or the typed launch refusal it maps to. */
export type JitResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: 403 | 409 | 503; error: string };

export interface LtiJitProvisioner {
  linkUser(input: LinkUserRequest): Promise<JitResult<LinkUserResponse>>;
  courseLink(input: CourseLinkRequest): Promise<JitResult<CourseLinkResponse>>;
  enroll(input: EnrollRequest): Promise<JitResult<EnrollResponse>>;
}

export const JIT_UNAVAILABLE = "jit_provisioning_unavailable";
const MACHINE_CODE = /^[a-z0-9_.:-]{1,120}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

function unavailable(): { ok: false; status: 503; error: string } {
  return { ok: false, status: 503, error: JIT_UNAVAILABLE };
}

export interface HttpJitConfig {
  identityUrl: string;
  tenantUrl: string;
  serviceToken: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * HTTP provisioner against identity-svc / tenant-svc. A sibling 403/409 is
 * relayed with its own machine code (e.g. consent_basis_missing,
 * role_conflict, email_in_other_tenant); every other failure — network,
 * timeout, 4xx validation, 5xx, a malformed body — is 503
 * jit_provisioning_unavailable. Upstream bodies are never echoed beyond a
 * machine-code `error`.
 */
export function createHttpJitProvisioner(config: HttpJitConfig): LtiJitProvisioner {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 10_000;

  async function post(base: string, path: string, body: unknown): Promise<JitResult<Record<string, unknown>>> {
    if (!base || !config.serviceToken) return unavailable();
    let res: Response;
    try {
      res = await fetchImpl(`${base.replace(/\/+$/, "")}${path}`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          authorization: `Bearer ${config.serviceToken}`,
          "content-type": "application/json",
          ...(typeof (body as { tenantId?: unknown })?.tenantId === "string"
            ? { "x-tenant-id": (body as { tenantId: string }).tenantId }
            : {}),
        },
        body: JSON.stringify(body),
      });
    } catch {
      return unavailable();
    }
    const parsed = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok) {
      return parsed && typeof parsed === "object" ? { ok: true, data: parsed } : unavailable();
    }
    if (res.status === 403 || res.status === 409) {
      const code = typeof parsed?.error === "string" && MACHINE_CODE.test(parsed.error) ? parsed.error : null;
      return {
        ok: false,
        status: res.status,
        error: code ?? (res.status === 403 ? "jit_provisioning_forbidden" : "jit_provisioning_conflict"),
      };
    }
    return unavailable();
  }

  return {
    async linkUser(input) {
      const r = await post(config.identityUrl, "/internal/lms/link-user", input);
      if (!r.ok) return r;
      const { userId, learnerId, matchedBy, created } = r.data;
      if (!isUuid(userId)) return unavailable();
      if (input.role === "LEARNER" && !isUuid(learnerId)) return unavailable();
      return {
        ok: true,
        data: {
          userId,
          learnerId: isUuid(learnerId) ? learnerId : null,
          matchedBy: typeof matchedBy === "string" ? matchedBy : "created",
          created: created === true,
        },
      };
    },
    async courseLink(input) {
      const r = await post(config.tenantUrl, "/internal/lms/course-link", input);
      if (!r.ok) return r;
      if (!isUuid(r.data.classroomId)) return unavailable();
      return { ok: true, data: { classroomId: r.data.classroomId, created: r.data.created === true } };
    },
    async enroll(input) {
      const r = await post(config.tenantUrl, "/internal/lms/enroll", input);
      if (!r.ok) return r;
      if (!isUuid(r.data.enrollmentId)) return unavailable();
      return { ok: true, data: { enrollmentId: r.data.enrollmentId, created: r.data.created === true } };
    },
  };
}

function isProdLike(): boolean {
  return process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
}

/**
 * The provisioner for a route registration: the injected one (tests /
 * composition), else HTTP from IDENTITY_SVC_URL / TENANT_SVC_URL /
 * INTERNAL_SERVICE_TOKEN. Production has no fallbacks (boot-env requires all
 * three; a missing one here answers every launch 503). Dev/test fall back to
 * the local sibling ports and the shared dev service token.
 */
export function resolveJitProvisioner(injected?: LtiJitProvisioner): LtiJitProvisioner {
  if (injected) return injected;
  const prod = isProdLike();
  // Read per call so env set after module load (tests, late config) applies.
  return createLazyProvisioner(() => ({
    identityUrl: process.env.IDENTITY_SVC_URL || (prod ? "" : "http://localhost:3001"),
    tenantUrl: process.env.TENANT_SVC_URL || (prod ? "" : "http://localhost:3067"),
    serviceToken: process.env.INTERNAL_SERVICE_TOKEN || (prod ? "" : internalServiceToken()),
  }));
}

function createLazyProvisioner(config: () => HttpJitConfig): LtiJitProvisioner {
  return {
    linkUser: (input) => createHttpJitProvisioner(config()).linkUser(input),
    courseLink: (input) => createHttpJitProvisioner(config()).courseLink(input),
    enroll: (input) => createHttpJitProvisioner(config()).enroll(input),
  };
}

export interface LaunchJitInput {
  provisioner: LtiJitProvisioner;
  tenantId: string;
  issuer: string;
  role: JitRole;
  /** The platform's stable user id (id_token `sub`). */
  platformSub: string;
  email?: string;
  name?: string;
  rosterSourcedId?: string;
  /** LTI `context` claim; absent ⇒ no classroom, nothing assignable. */
  context?: { id: string; title?: string };
  /** Persisted lti_contexts row id for the launch context. */
  contextDbId: string | null;
  /** Resolve the AIVO classroom's school (tenant-scoped) for a learner link. */
  classroomSchoolId: (classroomId: string) => Promise<string | null>;
}

/**
 * Typed launch warning: the LMS course could not be mapped to an AIVO
 * classroom because tenant-svc could not choose a school (§C2 409
 * school_unresolved — a multi-school district whose launching teacher has no
 * rostered users.school_id and no course link exists yet). The user is still
 * linked and the session minted, with `classroomId: null`: nothing in that
 * course is assignable (deep-link selections answer 409 classroom_unresolved)
 * and nothing posts until the course is linked (a rostered teacher's launch,
 * an SIS class sync, or a registration-level default school).
 */
export const CLASSROOM_UNRESOLVED = "classroom_unresolved";
export const SCHOOL_UNRESOLVED = "school_unresolved";
export type LaunchJitWarning = typeof CLASSROOM_UNRESOLVED;

export type LaunchJitOutcome =
  | {
      ok: true;
      userId: string;
      learnerId: string | null;
      classroomId: string | null;
      warnings: LaunchJitWarning[];
    }
  | { ok: false; status: 403 | 409 | 503; error: string };

/** The one course-link refusal a launch survives (see CLASSROOM_UNRESOLVED). */
function isSchoolUnresolved(r: JitResult<unknown>): boolean {
  return !r.ok && r.status === 409 && r.error === SCHOOL_UNRESOLVED;
}

const MAX_CLAIM_TEXT = 255;

function bounded(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, MAX_CLAIM_TEXT);
}

/**
 * Run the contract §G2 order for one verified launch. The caller has already
 * checked the tenant's consent basis for learners (before anything was
 * persisted); identity-svc re-checks it (defence in depth).
 */
export async function runLaunchJit(input: LaunchJitInput): Promise<LaunchJitOutcome> {
  const base = {
    tenantId: input.tenantId,
    provider: "lti" as const,
    issuer: input.issuer,
  };
  const email = bounded(input.email);
  const name = bounded(input.name);
  const rosterSourcedId = bounded(input.rosterSourcedId);
  const externalCourseId = bounded(input.context?.id);
  const courseTitle = bounded(input.context?.title) ?? externalCourseId ?? "";
  const warnings: LaunchJitWarning[] = [];

  if (input.role === "TEACHER") {
    const link = await input.provisioner.linkUser({
      ...base,
      externalUserId: input.platformSub,
      role: "TEACHER",
      ...(email ? { email } : {}),
      ...(name ? { name } : {}),
      ...(rosterSourcedId ? { rosterSourcedId } : {}),
    });
    if (!link.ok) return link;
    let classroomId: string | null = null;
    if (externalCourseId) {
      const course = await input.provisioner.courseLink({
        ...base,
        externalCourseId,
        title: courseTitle,
        teacherUserId: link.data.userId,
        ...(input.contextDbId ? { ltiContextId: input.contextDbId } : {}),
      });
      if (course.ok) classroomId = course.data.classroomId;
      else if (isSchoolUnresolved(course)) warnings.push(CLASSROOM_UNRESOLVED);
      else return course;
    }
    return { ok: true, userId: link.data.userId, learnerId: null, classroomId, warnings };
  }

  // LEARNER
  let classroomId: string | null = null;
  let schoolId: string | null = null;
  if (externalCourseId) {
    const course = await input.provisioner.courseLink({
      ...base,
      externalCourseId,
      title: courseTitle,
      ...(input.contextDbId ? { ltiContextId: input.contextDbId } : {}),
    });
    if (course.ok) {
      classroomId = course.data.classroomId;
      try {
        schoolId = await input.classroomSchoolId(classroomId);
      } catch {
        return unavailable();
      }
    } else if (isSchoolUnresolved(course)) {
      warnings.push(CLASSROOM_UNRESOLVED);
    } else {
      return course;
    }
  }
  const link = await input.provisioner.linkUser({
    ...base,
    externalUserId: input.platformSub,
    role: "LEARNER",
    ...(email ? { email } : {}),
    ...(name ? { name } : {}),
    ...(rosterSourcedId ? { rosterSourcedId } : {}),
    ...(schoolId ? { schoolId } : {}),
  });
  if (!link.ok) return link;
  if (!link.data.learnerId) return unavailable();
  if (classroomId) {
    const enrolled = await input.provisioner.enroll({
      tenantId: input.tenantId,
      classroomId,
      learnerId: link.data.learnerId,
    });
    if (!enrolled.ok) return enrolled;
  }
  return { ok: true, userId: link.data.userId, learnerId: link.data.learnerId, classroomId, warnings };
}
