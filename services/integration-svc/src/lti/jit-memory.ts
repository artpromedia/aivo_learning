/**
 * In-memory JIT provisioner — a test double for identity-svc link-user and
 * tenant-svc course-link / enroll (IX04 contract §B1 / §C2 / §C3), the same
 * role MemoryLtiStore plays for persistence. It is NEVER wired by default:
 * routes resolve the HTTP provisioner unless one is injected
 * (registerLtiRoutes `jit`, buildApp `ltiJit`).
 *
 * It mirrors the contract's observable behaviour the launch depends on:
 * idempotent links keyed by (tenant, provider, issuer, external id), a
 * learner refused 403 consent_basis_missing when the consent oracle says
 * no, role conflicts 409, one classroom per (tenant, issuer, course).
 */
import { randomUUID } from "node:crypto";
import type {
  CourseLinkRequest,
  EnrollRequest,
  JitResult,
  LinkUserRequest,
  LtiJitProvisioner,
} from "./jit.js";

export interface MemoryJitCall {
  op: "linkUser" | "courseLink" | "enroll";
  input: LinkUserRequest | CourseLinkRequest | EnrollRequest;
}

export interface MemoryJitProvisioner extends LtiJitProvisioner {
  readonly calls: MemoryJitCall[];
  /** Make the next call of `op` fail with this typed refusal. */
  failNext(op: MemoryJitCall["op"], failure: { status: 403 | 409 | 503; error: string }): void;
  /** The AIVO ids linked for an LMS identity, if any. */
  linked(tenantId: string, issuer: string, externalUserId: string): { userId: string; learnerId: string | null } | null;
  /** Give an AIVO user a users.school_id (as an SIS roster sync would). */
  setUserSchool(userId: string, schoolId: string): void;
}

export function createMemoryJitProvisioner(
  opts: {
    consentLive?: (tenantId: string) => boolean | Promise<boolean>;
    /**
     * The tenant's active schools. When given, a NEW course link resolves its
     * school like tenant-svc §C2 — the teacher's users.school_id, then
     * defaultSchoolId, then the tenant's only active school — else 409
     * school_unresolved. When omitted every course link resolves.
     */
    schoolsFor?: (tenantId: string) => string[];
  } = {},
): MemoryJitProvisioner {
  const calls: MemoryJitCall[] = [];
  const failures = new Map<string, { status: 403 | 409 | 503; error: string }>();
  const users = new Map<string, { userId: string; learnerId: string | null; role: string }>();
  const classrooms = new Map<string, string>();
  const enrollments = new Map<string, string>();
  const userSchools = new Map<string, string>();

  function takeFailure(op: string): { ok: false; status: 403 | 409 | 503; error: string } | null {
    const f = failures.get(op);
    if (!f) return null;
    failures.delete(op);
    return { ok: false, ...f };
  }

  return {
    calls,
    failNext(op, failure) {
      failures.set(op, failure);
    },
    setUserSchool(userId, schoolId) {
      userSchools.set(userId, schoolId);
    },
    linked(tenantId, issuer, externalUserId) {
      const u = users.get(`${tenantId}|lti|${issuer}|${externalUserId}`);
      return u ? { userId: u.userId, learnerId: u.learnerId } : null;
    },
    async linkUser(input): Promise<JitResult<{ userId: string; learnerId: string | null; matchedBy: string; created: boolean }>> {
      calls.push({ op: "linkUser", input });
      const failed = takeFailure("linkUser");
      if (failed) return failed;
      if (input.role === "LEARNER" && opts.consentLive && !(await opts.consentLive(input.tenantId))) {
        return { ok: false, status: 403, error: "consent_basis_missing" };
      }
      const key = `${input.tenantId}|${input.provider}|${input.issuer}|${input.externalUserId}`;
      const existing = users.get(key);
      if (existing) {
        if (existing.role !== input.role) return { ok: false, status: 409, error: "role_conflict" };
        return { ok: true, data: { userId: existing.userId, learnerId: existing.learnerId, matchedBy: "created", created: false } };
      }
      const row = {
        userId: randomUUID(),
        learnerId: input.role === "LEARNER" ? randomUUID() : null,
        role: input.role,
      };
      users.set(key, row);
      return { ok: true, data: { userId: row.userId, learnerId: row.learnerId, matchedBy: "created", created: true } };
    },
    async courseLink(input) {
      calls.push({ op: "courseLink", input });
      const failed = takeFailure("courseLink");
      if (failed) return failed;
      const key = `${input.tenantId}|${input.provider}|${input.issuer}|${input.externalCourseId}`;
      const existing = classrooms.get(key);
      if (existing) return { ok: true, data: { classroomId: existing, created: false } };
      if (opts.schoolsFor) {
        const schools = opts.schoolsFor(input.tenantId);
        const school =
          (input.teacherUserId ? userSchools.get(input.teacherUserId) : undefined) ??
          input.defaultSchoolId ??
          (schools.length === 1 ? schools[0] : undefined);
        if (!school) return { ok: false, status: 409, error: "school_unresolved" };
      }
      const classroomId = randomUUID();
      classrooms.set(key, classroomId);
      return { ok: true, data: { classroomId, created: true } };
    },
    async enroll(input) {
      calls.push({ op: "enroll", input });
      const failed = takeFailure("enroll");
      if (failed) return failed;
      const key = `${input.tenantId}|${input.classroomId}|${input.learnerId}`;
      const existing = enrollments.get(key);
      if (existing) return { ok: true, data: { enrollmentId: existing, created: false } };
      const enrollmentId = randomUUID();
      enrollments.set(key, enrollmentId);
      return { ok: true, data: { enrollmentId, created: true } };
    },
  };
}
